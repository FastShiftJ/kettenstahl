// Verbindung zum Vermittler mit der Schnittstelle eines WebSocket. Zuerst wird ein echter WebSocket probiert.
// Kommt darüber nichts an, wechselt die Klasse von selbst auf gewöhnliche HTTP-Anfragen (Long-Polling).
const WS_FRIST = 4500, SENDE_TAKT = 40, FETCH_FRIST = 30000, MAX_FEHLER = 5;
const warten = (ms) => new Promise((r) => setTimeout(r, ms));
const zufallsText = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

export class RelaySocket {
  constructor(code, rolle, basis = location.origin) {
    this.readyState = 0; this.onopen = this.onmessage = this.onerror = this.onclose = null;
    this.weg = null; // 'ws' oder 'http', sobald verbunden
    this.url = `${basis}/api/room/${code}`; this.rolle = rolle; this.k = zufallsText(); // k erkennt denselben Browser beim Wechsel des Weges wieder
    this.aus = []; this.nr = 0; this.abbruch = new AbortController();
    this.#perWebSocket();
  }

  // ------------------------------------------------------------ Schnittstelle
  send(text) {
    if (this.readyState !== 1) return;
    if (this.ws) { try { this.ws.send(text); } catch { /* onclose folgt */ } return; }
    this.aus.push(text); this.sendeUhr ||= setTimeout(() => this.#abschicken(), SENDE_TAKT);
  }
  close() {
    if (this.readyState >= 2) return; const { ws, sid } = this;
    this.#ende(1000, 'geschlossen');
    if (ws) { try { ws.close(1000); } catch { /* egal */ } }
    // keepalive: kommt auch noch an, wenn die Seite gerade geschlossen wird
    if (sid) fetch(`${this.url}/h/leave?sid=${sid}`, { method: 'POST', keepalive: true }).catch(() => {});
  }

  // ------------------------------------------------------------ gemeinsam
  /** Ein Fehler im Spiel darf weder die Abholschleife noch die nächste Nachricht aufhalten. */
  #liefern(text) { try { this.onmessage?.({ data: text }); } catch (e) { console.error('Fehler beim Verarbeiten einer Nachricht:', e); } }
  #offen(weg) { this.weg = weg; this.readyState = 1; try { this.onopen?.({}); } catch (e) { console.error(e); } }
  #ende(code, grund) {
    if (this.readyState === 3) return; this.readyState = 3; clearTimeout(this.wsUhr); clearTimeout(this.sendeUhr); this.ws = null; this.sid = null; this.aus.length = 0; this.abbruch.abort();
    if (code !== 1000) { try { this.onerror?.({ message: grund }); } catch (e) { console.error(e); } }
    try { this.onclose?.({ code, reason: grund }); } catch (e) { console.error(e); }
  }

  // ------------------------------------------------------------ Weg 1: WebSocket
  #perWebSocket() {
    let ws, erste = true, gewechselt = false;
    const wechseln = () => { if (gewechselt || !erste) return; gewechselt = true; clearTimeout(this.wsUhr); if (ws) { ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch { /* war nie offen */ } } if (this.readyState === 0) this.#perHttp(); };
    this.wsUhr = setTimeout(wechseln, WS_FRIST);
    try { ws = new WebSocket(`${this.url.replace(/^http/, 'ws')}?role=${this.rolle}&k=${this.k}`); } catch { queueMicrotask(wechseln); return; }
    ws.onmessage = (e) => {
      if (this.readyState >= 2) { try { ws.close(1000); } catch { /* egal */ } return; }
      if (erste) { erste = false; clearTimeout(this.wsUhr); this.ws = ws; this.#offen('ws'); }
      if (typeof e.data === 'string') this.#liefern(e.data);
    };
    ws.onerror = () => { if (erste) wechseln(); };
    ws.onclose = (e) => { if (erste) wechseln(); else this.#ende(e.code || 1006, 'Verbindung getrennt'); };
  }

  // ------------------------------------------------------------ Weg 2: HTTP
  async #holen(pfad, opt = {}) {
    const frist = new AbortController(), uhr = setTimeout(() => frist.abort(), FETCH_FRIST), ab = () => frist.abort(); this.abbruch.signal.addEventListener('abort', ab);
    try { const r = await fetch(`${this.url}/h/${pfad}`, { cache: 'no-store', ...opt, signal: frist.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
    finally { clearTimeout(uhr); this.abbruch.signal.removeEventListener('abort', ab); }
  }
  async #perHttp() {
    let a = null;
    for (let i = 0; i < 3 && !a && this.readyState === 0; i++) { try { a = await this.#holen(`join?role=${this.rolle}&k=${this.k}`, { method: 'POST' }); } catch { await warten(400 * (i + 1)); } }
    if (this.readyState !== 0) { if (a?.sid) fetch(`${this.url}/h/leave?sid=${a.sid}`, { method: 'POST', keepalive: true }).catch(() => {}); return; }
    if (!a) { this.#ende(1006, 'Vermittler nicht erreichbar'); return; }
    if (a.err) { this.#offen('http'); this.#liefern(JSON.stringify({ err: a.err })); this.#ende(4001, a.err); return; }
    this.sid = a.sid; this.#offen('http'); this.#liefern(JSON.stringify({ ev: 'hello', id: a.id })); this.#abholen();
  }
  async #abholen() {
    let fehler = 0, n = 0;
    while (this.readyState === 1) {
      try {
        const a = await this.#holen(`poll?sid=${this.sid}&a=${n}`); fehler = 0;
        if (a.err) { this.#ende(4004, a.err); return; }
        if (typeof a.n === 'number') { if (a.m.length && a.n <= n) continue; n = a.n; }
        for (const text of a.m) { if (this.readyState !== 1) return; this.#liefern(text); }
      } catch { if (this.readyState !== 1) return; if (++fehler > MAX_FEHLER) { this.#ende(1006, 'Verbindung verloren'); return; } await warten(250 * fehler); }
    }
  }
  /** Gesammelte Nachrichten in einem Rutsch und streng nacheinander schicken, damit die Reihenfolge stimmt. */
  async #abschicken() {
    const m = this.aus; this.aus = []; const q = ++this.nr;
    for (let fehler = 0; this.readyState === 1; ) {
      try { const a = await this.#holen(`send?sid=${this.sid}&q=${q}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ m }) }); if (a.err) { this.#ende(4004, a.err); return; } break; }
      catch { if (this.readyState !== 1) return; if (++fehler > MAX_FEHLER) { this.#ende(1006, 'Verbindung verloren'); return; } await warten(250 * fehler); }
    }
    this.sendeUhr = this.aus.length && this.readyState === 1 ? setTimeout(() => this.#abschicken(), SENDE_TAKT) : 0;
  }
}
