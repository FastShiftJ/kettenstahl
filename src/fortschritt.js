// Tägliche Einsätze, Erfolge und Tarnmuster. Liegt getrennt von den Einstellungen im Browser, alte Spielstände bleiben gültig.
// Gezählt wird nur im Einzelspieler.
import { TARNUNG, KONVOI } from './daten.js';
import { wuerfel } from './hilfen.js';

const PLATZ = 'kettenstahl-fortschritt';

/** Einsatz: Text, Zähler, Ziel. Drei davon gelten jeweils einen Tag. */
export const EINSAETZE = {
  jagd: ['Zerstöre 4 Gegner', 'abschuss', 4], durchschlag: ['Durchschlage 8 Panzerungen', 'durchschlag', 8], heck: ['Triff 2 Gegner durch das Heck', 'heck', 2], schale: ['Lass 4 Treffer an dir abprallen', 'abprall', 4],
  bruecke: ['Halte dich 40 s an der Brücke auf', 'einnahme', 40], sieg: ['Gewinne ein Gefecht an der Brücke', 'siegBruecke', 1], geleit: ['Bringe 3 Lastwagen ins Ziel', 'laster', 3], nebel: ['Zerstöre 2 Gegner im Nebel', 'abNebel', 2],
  nacht: ['Zerstöre 2 Gegner bei Nacht', 'abNacht', 2], regen: ['Zerstöre 2 Gegner im Regen', 'abRegen', 2], leicht: ['Zerstöre 2 Gegner mit dem Flinkdorn', 'abLeicht', 2], schwer: ['Zerstöre 3 Gegner mit dem Grollwart', 'abSchwer', 3],
  jaeger: ['Zerstöre 3 Gegner mit dem Lauerbock', 'abJaeger', 3], runden: ['Spiele 2 Runden zu Ende', 'runden', 2], weit: ['Durchschlage 2 Gegner ab 200 m', 'weit', 2],
};
/** Erfolg: Name, Text, Zähler, Ziel und das Tarnmuster, das er freischaltet. */
export const ERFOLGE = {
  erster: ['Feuertaufe', 'Zerstöre deinen ersten Gegner', 'abschuss', 1], zuverlaessig: ['Zuverlässig', 'Schließe 3 tägliche Einsätze ab', 'einsaetze', 3, 'herbst'],
  knacker: ['Panzerknacker', 'Durchschlage 40 Panzerungen', 'durchschlag', 40, 'splitter'], geleit: ['Sicheres Geleit', 'Bringe alle 4 Lastwagen in einer Runde ins Ziel', 'besterKonvoi', KONVOI.laster, 'moor'],
  regen: ['Wolkenbruch', 'Zerstöre 6 Gegner im Regen', 'abRegen', 6, 'regenguss'], nacht: ['Nachtschicht', 'Zerstöre 6 Gegner bei Nacht', 'abNacht', 6, 'mitternacht'], lauer: ['Auf der Lauer', 'Zerstöre 10 Gegner mit dem Lauerbock', 'abJaeger', 10, 'raster'],
  unermuedlich: ['Unermüdlich', 'Schließe 12 tägliche Einsätze ab', 'einsaetze', 12, 'glut'], schale: ['Harte Schale', 'Lass 25 Treffer an dir abprallen', 'abprall', 25], weit: ['Weitblick', 'Durchschlage 5 Gegner ab 200 m', 'weit', 5],
  serie: ['Meisterstück', 'Zerstöre 5 Gegner in einer Runde', 'serie', 5], stamm: ['Stammbesatzung', 'Gewinne 10 Runden', 'siege', 10],
};
const heute = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }, zahl = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

export class Fortschritt {
  constructor() {
    let o = {}; try { o = JSON.parse(localStorage.getItem(PLATZ) || '{}') || {}; } catch { /* beschädigt oder gesperrt: neu anfangen */ }
    this.z = Object.fromEntries(Object.entries(o.z || {}).map(([k, v]) => [k, zahl(v)])); this.erfolge = new Set((Array.isArray(o.erfolge) ? o.erfolge : []).filter((e) => Object.hasOwn(ERFOLGE, e)));
    this.tag = o.tag; this.einsaetze = (Array.isArray(o.einsaetze) ? o.einsaetze : []).filter((e) => e && Object.hasOwn(EINSAETZE, e.id)).map((e) => ({ id: e.id, stand: zahl(e.stand), fertig: !!e.fertig }));
    this.tarn = this.frei(o.tarn) ? o.tarn : 'werk'; this.neues = []; this.serie = 0; this.tagPruefen();
  }
  tagPruefen(tag = heute()) {
    if (this.tag === tag && this.einsaetze.length === 3) return; this.tag = tag; let s = 7; for (const c of tag) s = (s * 31 + c.charCodeAt(0)) >>> 0;
    const r = wuerfel(s), alle = Object.keys(EINSAETZE); this.einsaetze = Array.from({ length: 3 }, () => ({ id: alle.splice((r() * alle.length) | 0, 1)[0], stand: 0, fertig: false })); this.sichern();
  }
  sichern() { try { localStorage.setItem(PLATZ, JSON.stringify({ tag: this.tag, einsaetze: this.einsaetze, erfolge: [...this.erfolge], z: this.z, tarn: this.tarn })); } catch { /* ohne Speicher weiter */ } }
  /** Welcher Erfolg schaltet dieses Muster frei? */
  bedingung(tarn) { return Object.keys(ERFOLGE).find((e) => ERFOLGE[e][4] === tarn); }
  frei(tarn) { return Object.hasOwn(TARNUNG, tarn || '') && (tarn === 'werk' || this.erfolge.has(this.bedingung(tarn))); }
  stand(e) { return Math.min(ERFOLGE[e][3], Math.floor(this.z[ERFOLGE[e][2]] || 0)); }

  /** Zähler erhöhen (oder mit hoechst auf den Bestwert setzen) und prüfen, was dadurch geschafft ist. */
  plus(name, n = 1, hoechst = false) {
    if (!(n > 0)) return; this.z[name] = hoechst ? Math.max(this.z[name] || 0, n) : (this.z[name] || 0) + n;
    if (!hoechst) for (const e of this.einsaetze) { const [text, zaehler, ziel] = EINSAETZE[e.id]; if (e.fertig || zaehler !== name) continue; e.stand = Math.min(ziel, e.stand + n); if (e.stand >= ziel) { e.fertig = true; this.#neu(`Einsatz geschafft: ${text}`); this.plus('einsaetze'); } }
    for (const id in ERFOLGE) { const [titel, , zaehler, ziel, tarn] = ERFOLGE[id]; if (this.erfolge.has(id) || zaehler !== name || this.z[name] < ziel) continue; this.erfolge.add(id); this.#neu(`Erfolg „${titel}“${tarn ? `, neues Tarnmuster ${TARNUNG[tarn].name}` : ''}`); }
  }
  #neu(text) { this.neues.push(text); this.beiNeu?.(text); }

  // ------------------------------------------------------------ Meldungen aus dem Gefecht
  rundeBeginnt() { this.tagPruefen(); this.neues = []; this.serie = 0; }
  treffer(e, spiel) {
    if (e.art === 'durchschlag' && !e.geschuetzt) { this.plus('durchschlag'); if (/heck/i.test(e.platte)) this.plus('heck'); if (e.von.pos.distanceTo(e.ziel.pos) >= 200) this.plus('weit'); }
    if (e.zerstoert) { this.plus('abschuss'); this.plus('serie', ++this.serie, true); const w = { nebel: 'abNebel', nacht: 'abNacht', regen: 'abRegen' }[spiel.wetter.id], p = { leicht: 'abLeicht', schwer: 'abSchwer', jaeger: 'abJaeger' }[e.von.typ.id]; if (w) this.plus(w); if (p) this.plus(p); }
  }
  eigenerTreffer(e) { if ((e.art === 'abprall' || e.art === 'gestoppt') && !e.geschuetzt) this.plus('abprall'); }
  rundeEndet(spiel) {
    const sieg = spiel.vorbei.sieger === 0; this.plus('runden'); if (sieg) this.plus('siege'); this.plus('einnahme', spiel.spieler.stat.einnahme);
    if (spiel.konvoi) { this.plus('laster', spiel.konvoi.angekommen); this.plus('besterKonvoi', spiel.konvoi.angekommen, true); } else if (sieg) this.plus('siegBruecke'); this.sichern();
  }
}
