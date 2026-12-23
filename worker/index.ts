// Vermittler für den Mehrspieler. Reicht Nachrichten nur weiter, die Spiellogik bleibt im Browser.
// Pro Raumcode gibt es ein Durable Object. Teilnehmer kommen per WebSocket oder per HTTP-Long-Polling, beliebig gemischt.
import { DurableObject } from 'cloudflare:workers';

interface Env { ROOMS: DurableObjectNamespace<Room>; ASSETS?: Fetcher }
type Rolle = 'host' | 'client';
type Fehler = 'nohost' | 'full' | 'taken';
interface Marke { role: Rolle; id: number; k: string }
interface HttpTeil extends Marke {
  queue: string[];                 // wartet auf die nächste Abholung
  wake: (() => void) | null;       // weckt die offene Abholung
  seen: number;                    // letzte Meldung in ms
  offen: { n: number; m: string[] }; // zuletzt ausgelieferter Stapel, falls die Antwort unterwegs verloren ging
  zuletzt: number;                 // Nummer des letzten angenommenen /send
}

const MAX_GAESTE = 3, POLL_MS = 8_000, ALARM_MS = 10_000, WEG_MS = 60_000, MAX_STAU = 3_000, MAX_TEXT = 1_000_000;
const PFAD = /^\/api\/room\/([A-Z0-9]{4})(?:\/h\/(join|send|poll|leave))?$/;
const nichtGefunden = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
const json = (daten: unknown) => Response.json(daten, { headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(request, env): Promise<Response> {
    const treffer = PFAD.exec(new URL(request.url).pathname);
    if (!treffer) return nichtGefunden();
    const [, code, aktion] = treffer;
    // Ein gewöhnlicher Aufruf ohne Upgrade ist die Erreichbarkeitsprobe und weckt kein Durable Object
    if (!aktion && request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return nichtGefunden();
    if (aktion && request.method !== (aktion === 'poll' ? 'GET' : 'POST')) return nichtGefunden();
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
} satisfies ExportedHandler<Env>;

export class Room extends DurableObject<Env> {
  /** HTTP-Teilnehmer liegen nur im Speicher. Vergisst das Objekt sie, bekommen sie { err: 'gone' }. */
  private http = new Map<string, HttpTeil>();

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url), aktion = PFAD.exec(url.pathname)?.[2];
    const role: Rolle = url.searchParams.get('role') === 'host' ? 'host' : 'client', k = (url.searchParams.get('k') ?? '').slice(0, 40);
    if (!aktion) return this.wsBeitritt(role, k);
    if (aktion === 'join') return this.httpBeitritt(role, k);

    const sid = url.searchParams.get('sid') ?? '', teil = this.http.get(sid);
    if (!teil) return json({ err: 'gone' });
    teil.seen = Date.now();
    if (aktion === 'leave') { this.httpWeg(sid); return json({ ok: 1 }); }
    if (aktion === 'poll') return this.abholen(teil, url.searchParams.get('a'));

    let m: unknown;
    try { m = ((await request.json()) as { m?: unknown }).m; } catch { return new Response('Bad request', { status: 400 }); }
    // Wiederholt der Browser ein /send, dessen Antwort verloren ging, wird es nur einmal weitergereicht
    const q = Number(url.searchParams.get('q')) || 0;
    if (!q || q > teil.zuletzt) { if (q) teil.zuletzt = q; if (Array.isArray(m)) for (const text of m) if (typeof text === 'string') this.weiter(teil, text); }
    return json({ ok: 1 });
  }

  // ------------------------------------------------------------ Teilnehmer
  private *wsTeile(): Generator<{ ws: WebSocket; marke: Marke }> {
    for (const ws of this.ctx.getWebSockets()) {
      const marke = ws.deserializeAttachment() as Marke | null;
      if (marke && ws.readyState === WebSocket.OPEN) yield { ws, marke };
    }
  }
  private belegt(id: number): boolean {
    for (const { marke } of this.wsTeile()) if (marke.id === id) return true;
    for (const t of this.http.values()) if (t.id === id) return true;
    return false;
  }
  private senden(id: number, daten: unknown): void {
    const text = JSON.stringify(daten);
    for (const { ws, marke } of this.wsTeile()) if (marke.id === id) { try { ws.send(text); } catch { /* wird gleich als geschlossen gemeldet */ } }
    for (const [sid, t] of this.http) if (t.id === id) {
      if (t.queue.length >= MAX_STAU) { this.httpWeg(sid); continue; }
      t.queue.push(text); t.wake?.();
    }
  }
  private anGaeste(daten: unknown): void { for (let id = 1; id <= MAX_GAESTE; id++) this.senden(id, daten); }

  private platz(role: Rolle, k: string): { id: number } | { err: Fehler } {
    this.alteLoeschen(k);
    if (role === 'host') return this.belegt(0) ? { err: 'taken' } : { id: 0 };
    if (!this.belegt(0)) return { err: 'nohost' };
    for (let id = 1; id <= MAX_GAESTE; id++) if (!this.belegt(id)) return { id };
    return { err: 'full' };
  }
  /** Derselbe Browser kommt nach einem halben WebSocket noch einmal per HTTP: alten Platz freigeben. */
  private alteLoeschen(k: string): void {
    if (!k) return;
    for (const { ws, marke } of [...this.wsTeile()]) if (marke.k === k) this.wsWeg(ws, 1000);
    for (const [sid, t] of [...this.http]) if (t.k === k) this.httpWeg(sid);
  }
  private gegangen({ role, id }: Marke): void {
    if (role === 'host') this.anGaeste({ ev: 'hostleft' }); else this.senden(0, { ev: 'close', id });
  }

  // ------------------------------------------------------------ Nachrichten
  private weiter(von: Marke, text: string): void {
    if (text.length > MAX_TEXT) return;
    let n: { to?: unknown; d?: unknown; kick?: unknown };
    try { n = JSON.parse(text); } catch { return; }
    if (!n || typeof n !== 'object') return;
    if (von.role === 'client') {
      if (typeof n.d !== 'string') return;
      if (this.belegt(0)) this.senden(0, { from: von.id, d: n.d }); else this.senden(von.id, { ev: 'hostleft' });
    } else if (typeof n.kick === 'number') this.rauswerfen(n.kick);
    else if (typeof n.to === 'number' && n.to > 0 && typeof n.d === 'string') this.senden(n.to, { d: n.d });
  }
  private rauswerfen(id: number): void {
    if (id < 1) return;
    for (const { ws, marke } of [...this.wsTeile()]) if (marke.id === id) this.wsWeg(ws, 4000);
    for (const [sid, t] of [...this.http]) if (t.id === id) this.httpWeg(sid);
  }

  // ------------------------------------------------------------ Weg 1: WebSocket mit Hibernation
  private wsBeitritt(role: Rolle, k: string): Response {
    const { 0: aussen, 1: innen } = new WebSocketPair(), p = this.platz(role, k);
    if ('err' in p) { innen.accept(); innen.send(JSON.stringify(p)); innen.close(4001, p.err); return new Response(null, { status: 101, webSocket: aussen }); }
    this.ctx.acceptWebSocket(innen); innen.serializeAttachment({ role, id: p.id, k } satisfies Marke);
    innen.send(JSON.stringify({ ev: 'hello', id: p.id }));
    if (role === 'client') this.senden(0, { ev: 'open', id: p.id });
    return new Response(null, { status: 101, webSocket: aussen });
  }
  /** Marke entfernen, damit webSocketClose den Weggang nicht ein zweites Mal meldet. */
  private wsWeg(ws: WebSocket, code: number): void {
    const marke = ws.deserializeAttachment() as Marke | null; if (!marke) return;
    ws.serializeAttachment(null);
    try { ws.close(code, 'bye'); } catch { /* war schon zu */ }
    this.gegangen(marke);
  }
  async webSocketMessage(ws: WebSocket, text: string | ArrayBuffer): Promise<void> {
    const marke = ws.deserializeAttachment() as Marke | null;
    if (marke && typeof text === 'string') this.weiter(marke, text);
  }
  async webSocketClose(ws: WebSocket): Promise<void> { this.wsWeg(ws, 1000); }
  async webSocketError(ws: WebSocket): Promise<void> { this.wsWeg(ws, 1011); }

  // ------------------------------------------------------------ Weg 2: HTTP-Long-Polling
  private async httpBeitritt(role: Rolle, k: string): Promise<Response> {
    const p = this.platz(role, k); if ('err' in p) return json(p);
    const sid = crypto.randomUUID();
    this.http.set(sid, { role, id: p.id, k, queue: [], wake: null, seen: Date.now(), offen: { n: 0, m: [] }, zuletzt: 0 });
    if (role === 'client') this.senden(0, { ev: 'open', id: p.id });
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + ALARM_MS);
    return json({ sid, id: p.id });
  }
  private async abholen(t: HttpTeil, a: string | null): Promise<Response> {
    // a = Nummer des letzten Stapels, der angekommen ist. Fehlt einer, kommt derselbe noch einmal.
    if (a !== null && Number(a) < t.offen.n) return json(t.offen);
    t.wake?.(); // höchstens eine offene Abholung je Teilnehmer
    if (!t.queue.length) await new Promise<void>((fertig) => {
      const ende = () => { clearTimeout(uhr); if (t.wake === ende) t.wake = null; fertig(); }, uhr = setTimeout(ende, POLL_MS);
      t.wake = ende;
    });
    t.seen = Date.now();
    if (!t.queue.length) return json({ m: [], n: t.offen.n });
    t.offen = { n: t.offen.n + 1, m: t.queue }; t.queue = [];
    return json(t.offen);
  }
  private httpWeg(sid: string): void {
    const t = this.http.get(sid); if (!t) return;
    this.http.delete(sid); t.wake?.(); this.gegangen(t);
  }
  async alarm(): Promise<void> {
    const grenze = Date.now() - WEG_MS;
    for (const [sid, t] of [...this.http]) if (t.seen < grenze) this.httpWeg(sid);
    // Wurde das Objekt neu gestartet, fehlt ein HTTP-Gastgeber: den übrigen Bescheid geben
    if (!this.belegt(0)) this.anGaeste({ ev: 'hostleft' });
    if (this.http.size) await this.ctx.storage.setAlarm(Date.now() + ALARM_MS);
  }
}
