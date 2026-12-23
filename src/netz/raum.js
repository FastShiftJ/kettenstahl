// Räume: Code erzeugen, als Gastgeber öffnen oder als Gast beitreten. Kennt das Protokoll des Vermittlers, aber nicht das Spiel.
import { RelaySocket } from './relay.js';

export const FRAME = 60000, HOECHSTENS = 4;
const VERSUCHE = 6, FRIST = 16000, STILLE = 25000;
const ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0 und 1, die man beim Vorlesen verwechselt
export const codeGueltig = (c) => /^[A-Z0-9]{4}$/.test(c);
export const codeSaeubern = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
export function neuerCode() { let c; do c = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => ZEICHEN[b % ZEICHEN.length]).join(''); while (c === 'PING'); return c; }

// ------------------------------------------------------------ Zerlegen großer Nachrichten
let frameNr = 0;
/** Kurze Texte gehen als "=Text", lange in Stücken "#Nummer,Stück,Anzahl:Text". */
export function zerlegen(text, max = FRAME) {
  if (text.length < max) return ['=' + text];
  const nr = ++frameNr, l = max - 40, n = Math.ceil(text.length / l), aus = []; for (let i = 0; i < n; i++) aus.push(`#${nr},${i},${n}:${text.slice(i * l, (i + 1) * l)}`); return aus;
}
export class Zusammensetzer {
  constructor() { this.nr = null; this.teile = []; }
  /** Gibt den vollständigen Text zurück oder null, solange noch Stücke fehlen. */
  nimm(d) {
    if (d[0] === '=') return d.slice(1); const m = /^#(\d+),(\d+),(\d+):/.exec(d); if (!m) return null; const i = +m[2], n = +m[3]; if (n > 200 || i >= n) return null;
    if (this.nr !== m[1]) { this.nr = m[1]; this.teile = []; this.da = 0; } if (this.teile[i] === undefined) { this.teile[i] = d.slice(m[0].length); this.da++; }
    if (this.da < n) return null; const t = this.teile.join(''); this.nr = null; this.teile = []; return t;
  }
}

// ------------------------------------------------------------ Fehler in klaren Worten
export class RaumFehler extends Error { constructor(art, text) { super(text); this.art = art; } }
const TEXT = {
  nohost: (c) => `Raum ${c} nicht gefunden. Prüfe den Code. Der Gastgeber muss sein Spiel geöffnet haben.`,
  full: (c) => `Raum ${c} ist voll. Es können höchstens ${HOECHSTENS} Spieler mitmachen.`,
  taken: () => 'Es war kein freier Raumcode zu finden. Bitte versuche es noch einmal.',
};
/** Der Worker beantwortet /api/room/PING mit 404 "Not found". Jede andere Antwort heißt: Hier läuft kein Vermittler. */
export async function vermittlerDa(basis = location.origin) {
  const ab = new AbortController(), uhr = setTimeout(() => ab.abort(), 5000);
  try { const r = await fetch(`${basis}/api/room/PING`, { cache: 'no-store', signal: ab.signal }); return r.status === 404 && (await r.text()).trim() === 'Not found'; } catch { return false; } finally { clearTimeout(uhr); }
}
async function verbindungsFehler() {
  if (!navigator.onLine) return new RaumFehler('offline', 'Du bist offline. Der Mehrspieler braucht eine Internetverbindung.');
  return (await vermittlerDa()) ? new RaumFehler('verbindung', 'Der Vermittler läuft, aber die Verbindung kam nicht zustande. Bitte versuche es noch einmal.')
    : new RaumFehler('vermittler', 'Vermittler nicht erreichbar. Unter dieser Adresse läuft kein Mehrspieler-Dienst, oder dein Netz blockiert ihn.');
}
/** Wartet auf die Begrüßung des Vermittlers. Ergebnis: { s, id } oder ein RaumFehler. */
function anklopfen(code, rolle, frist) {
  return new Promise((gut, schlecht) => {
    const s = new RelaySocket(code, rolle); let fertig = false; const ende = (f) => { if (fertig) return; fertig = true; clearTimeout(uhr); s.onmessage = s.onclose = null; f(); }, uhr = setTimeout(() => ende(() => { s.close(); schlecht(new RaumFehler('zeit', '')); }), frist);
    // Nach der Begrüßung können schon Nachrichten folgen, bevor der Aufrufer zuhört
    s.onmessage = (e) => { const n = JSON.parse(e.data); if (n.err) ende(() => { s.close(); schlecht(new RaumFehler(n.err, (TEXT[n.err] || TEXT.nohost)(code))); }); else if (n.ev === 'hello') { fertig = true; clearTimeout(uhr); const frueh = []; s.onmessage = (x) => frueh.push(x); s.onclose = null; gut({ s, id: n.id, frueh }); } };
    s.onclose = () => ende(() => schlecht(new RaumFehler('zeit', '')));
  });
}

class Leitung {
  constructor() { this.zu = false; this.beiEnde = null; }
  _anschliessen({ s, frueh }) {
    this.s = s; s.onmessage = (e) => { this.gehoert = performance.now(); this._nachricht(JSON.parse(e.data)); }; s.onclose = () => this._schluss('verbindung', 'Die Verbindung zum Vermittler ist abgerissen.');
    for (const e of frueh) queueMicrotask(() => s.onmessage?.(e)); this.gehoert = performance.now();
  }
  get weg() { return this.s?.weg; }
  _schluss(art, text) { if (this.zu) return; this.zu = true; clearInterval(this.uhr); if (this.s) { this.s.onmessage = this.s.onclose = null; this.s.close(); } if (art) this.beiEnde?.(art, text); }
  /** Sauber gehen, ohne Meldung an das eigene Spiel. */
  destroy() { this._schluss(null); }
}

export class Gastgeber extends Leitung {
  /** Öffnet einen Raum. Ist der Code vergeben, wird ein neuer probiert. */
  static async oeffnen(wunsch = null) {
    const bis = performance.now() + FRIST;
    for (let i = 0; i < VERSUCHE && performance.now() < bis; i++) {
      const code = i === 0 && wunsch ? wunsch : neuerCode();
      try { const v = await anklopfen(code, 'host', bis - performance.now()), g = new Gastgeber(); g.code = code; g.gaeste = new Map(); g._anschliessen(v); g.uhr = setInterval(() => g.#stilleSuchen(), 5000); return g; }
      catch (e) { if (e.art === 'taken') continue; throw e.text === '' || e.art === 'zeit' ? await verbindungsFehler() : e; }
    }
    if (performance.now() >= bis) throw await verbindungsFehler(); throw new RaumFehler('taken', TEXT.taken());
  }
  _nachricht(n) {
    if (n.ev === 'open') { if (this.gaeste.has(n.id)) this.#weg(n.id); this.gaeste.set(n.id, { z: new Zusammensetzer(), zuletzt: performance.now() }); this.beiKommt?.(n.id); }
    else if (n.ev === 'close') this.#weg(n.id);
    else if (n.from !== undefined) { const g = this.gaeste.get(n.from); if (!g || typeof n.d !== 'string') return; g.zuletzt = performance.now(); const t = g.z.nimm(n.d); if (t !== null) this.beiNachricht?.(n.from, JSON.parse(t)); }
  }
  #weg(id) { if (this.gaeste.delete(id)) this.beiGeht?.(id); }
  /** Wer lange nichts schickt, ist weg, auch wenn der Vermittler es nicht bemerkt hat. */
  #stilleSuchen() { for (const [id, g] of [...this.gaeste]) if (performance.now() - g.zuletzt > STILLE) { this.s.send(JSON.stringify({ kick: id })); this.#weg(id); } }
  an(id, o) { this.#text(id, JSON.stringify(o)); }
  anAlle(o, ausser = null) { const t = JSON.stringify(o); for (const id of this.gaeste.keys()) if (id !== ausser) this.#text(id, t); }
  #text(id, t) { for (const d of zerlegen(t)) this.s.send(JSON.stringify({ to: id, d })); }
  rauswerfen(id) { this.s.send(JSON.stringify({ kick: id })); }
}

export class Gast extends Leitung {
  static async beitreten(code) {
    try { const v = await anklopfen(code, 'client', FRIST), g = new Gast(); g.code = code; g.id = v.id; g.z = new Zusammensetzer(); g._anschliessen(v); g.uhr = setInterval(() => { if (performance.now() - g.gehoert > STILLE) g._schluss('stille', 'Der Gastgeber antwortet nicht mehr.'); }, 5000); return g; }
    catch (e) { throw e.art === 'zeit' ? await verbindungsFehler() : e; }
  }
  _nachricht(n) {
    if (n.ev === 'hostleft') { this._schluss('gastgeber', 'Der Gastgeber hat den Raum verlassen.'); return; }
    if (typeof n.d === 'string') { const t = this.z.nimm(n.d); if (t !== null) this.beiNachricht?.(JSON.parse(t)); }
  }
  senden(o) { for (const d of zerlegen(JSON.stringify(o))) this.s.send(JSON.stringify({ d })); }
}
