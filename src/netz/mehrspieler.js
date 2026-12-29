// Verbindet ein Gefecht mit dem Netz. Der Gastgeber rechnet KI, Schaden, Punkt und Tickets und schickt den Stand etwa zehnmal
// pro Sekunde. Ein Gast rechnet nur seinen eigenen Panzer und meldet Lage, Schüsse, Treffer und umgefahrene Bäume.
import * as THREE from '../../lib/three.module.min.js';
import { PANZER, TARNUNG, typVon } from '../daten.js';
import { GRENZE } from '../karte.js';
import { klemme } from '../hilfen.js';

export const FASSUNG = 2, SAAT = 'emberaue-11'; // gleiche Saat = gleiche Karte auf jedem Gerät
const TAKT = 100, TEILE = ['motor', 'kette', 'turm', 'kanone', 'munition'];
const r2 = (v) => Math.round(v * 100) / 100, r4 = (v) => Math.round(v * 1e4) / 1e4, uhr = () => r2(performance.now()) / 1000;
const liste = (v) => [r4(v.x), r4(v.y), r4(v.z)], zahl = (v, g = 1e4) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= g;
const vektor = (a, g = 1e4) => (Array.isArray(a) && a.length === 3 && a.every((v) => zahl(v, g)) ? new THREE.Vector3(...a) : null);
const lage = (f) => [r2(f.pos.x), r2(f.pos.z), r4(f.kurs), r4(f.turmWinkel), r4(f.rohrWinkel), r2(f.tempo), f.lampe ? 1 : 0];
const meldung = (t, [x, z, kurs, turm, rohr, v]) => ({ t, x, z, kurs, turm, rohr, v });
const tarnId = (t) => (Object.hasOwn(TARNUNG, t) ? t : 'werk'), panzerId = (p) => (Object.hasOwn(PANZER, p) ? p : 'mittel');

class Mehrspieler {
  /** haken: { starten(optionen), spieler(ids), hinweis(text), getrennt(art, text), eingestiegen(f) } */
  constructor(raum, haken) { this.raum = raum; this.haken = haken; this.spiel = null; raum.beiEnde = (art, text) => { this.destroy(); haken.getrennt(art, text); }; this.takt = setInterval(() => this._takt(), TAKT); }
  get code() { return this.raum.code; }
  get weg() { return this.raum.weg; }
  destroy() { clearInterval(this.takt); this.zu = true; this.raum.destroy(); }
  _baumFaellt(n) { if (![n.x, n.z, n.fx, n.fz].every((v) => zahl(v, 1e3)) || !this.spiel) return false; const N = this.spiel.karte.natur, d = N.finden(n.x, n.z); if (!d?.steht) return false; N.umwerfen(d, n.fx, n.fz); this.spiel.umgefahren({ geschw: { x: n.fx * 3, z: n.fz * 3 } }, d); return true; }
  // Leere Meldestellen: jede Seite füllt nur, was sie braucht
  eingestiegen() {} konvoi() {} ende() {} repariert() {} treffer() {} getroffen() {}
}
const baumText = (d) => ({ z: 'b', x: r2(d.x), zz: r2(d.z), fx: r4(d.fx), fz: r4(d.fz) });

export class AlsGastgeber extends Mehrspieler {
  gastgeber = true;
  constructor(raum, haken) {
    super(raum, haken); this.panzer = new Map(); this.letzterTreffer = new Map();
    raum.beiGeht = (id) => { if (!this.panzer.delete(id)) return; this.spiel?.freigeben(id); const t = this.spiel?.teilnehmer[id]; if (t) this.anAlle({ z: 'n', i: id, name: t.name, weg: true }); haken.hinweis(`Spieler ${id + 1} hat den Raum verlassen`); haken.spieler(this.ids); };
    raum.beiNachricht = (id, n) => this.#nachricht(id, n);
  }
  get ids() { return [0, ...[...this.panzer.keys()].sort()]; }
  anAlle(o, ausser = null) { for (const id of this.panzer.keys()) if (id !== ausser) this.raum.an(id, o); }
  /** Neue Runde. Mit wartet=true steht die Uhr, alle können sich schon umsehen. */
  runde(wartet) {
    if (this.spiel) for (const id of this.panzer.keys()) this.panzer.set(id, { typ: this.spiel.teilnehmer[id].typ, tarn: this.spiel.teilnehmer[id].tarn });
    this.spiel = null; this.spiel = this.haken.starten({ netz: this, gaeste: new Map(this.panzer), wartet }); for (const id of this.panzer.keys()) this.#welt(id);
  }
  #welt(id) { this.raum.an(id, { z: 'w', fassung: FASSUNG, saat: SAAT, spieler: this.ids, ...this.spiel.snapshot(id) }); }

  #nachricht(id, n) {
    const S = this.spiel; if (!S || !n) return;
    if (n.z === 'hallo') {
      if (this.panzer.has(id)) return; if (n.fassung !== FASSUNG) { this.raum.an(id, { z: 'alt' }); return; }
      const p = { typ: panzerId(n.panzer), tarn: tarnId(n.tarn) }; this.panzer.set(id, p); S.uebernehmen(id, p.typ, p.tarn); this.#welt(id); this.haken.hinweis(`Spieler ${id + 1} ist dabei`); this.haken.spieler(this.ids); return;
    }
    if (!this.panzer.has(id)) return; const t = S.teilnehmer[id], f = t.fahrzeug;
    if (n.z === 'ein') { if (!f.lebt && t.einstieg <= 1 && !S.vorbei && Object.hasOwn(PANZER, n.typ) && n.typ !== f.typ.id) S.einsteigen(t, n.typ); return; }
    if (n.z === 'b') { if (this._baumFaellt({ ...n, z: n.zz })) this.anAlle(n, id); return; }
    if (n.nr !== f.nr || !f.lebt) return; // Meldung gehört noch zum vorigen Panzer
    if (n.z === 'p') { const [x, z, k, tu, ro, v, la] = Array.isArray(n.l) ? n.l : []; if ([n.t, x, z, k, tu, ro, v].every((w) => zahl(w, 1e8)) && Math.abs(x) <= GRENZE + 1 && Math.abs(z) <= GRENZE + 1) f.fern.meldung(meldung(n.t, [x, z, k, tu, ro, klemme(v, -25, 25)])); f.lampe = !!la; }
    else if (n.z === 'f') { const l = vektor(n.l), m = vektor(n.m), r = vektor(n.r, 1.01); if (l && m && r && r.lengthSq() > 0.9) { S.fremderSchuss(f, l, m, r.normalize()); this.anAlle({ ...n, i: id }, id); } }
    else if (n.z === 'h') {
      const ziel = S.teilnehmer[n.an]?.fahrzeug, p = vektor(n.p, 60), d = vektor(n.d, 1.01), jetzt = S.zeit;
      if (!ziel || ziel.nr !== n.znr || !ziel.lebt || ziel.team === f.team || !p || !d || !zahl(n.v, 500) || !zahl(n.tu, 7) || !zahl(n.ro, 2) || S.vorbei) return;
      if (jetzt - (this.letzterTreffer.get(id) ?? -99) < f.typ.nachladen * 0.4) return; this.letzterTreffer.set(id, jetzt); S.fremderTreffer(f, ziel, p, d.normalize(), n.v, n.tu, n.ro);
    } else if (n.z === 'rep') for (const k of TEILE.slice(0, 4)) if (f.defekt(k)) f.module[k] = 0.8;
  }

  _takt() {
    const S = this.spiel; if (!S || !this.panzer.size) return; const F = [];
    S.teilnehmer.forEach((t, i) => { const f = t.fahrzeug; if (f?.lebt) F.push([i, f.nr, ...lage(f), r2(f.leben), TEILE.reduce((b, k, j) => b | (f.defekt(k) ? 1 << j : 0), 0)]); });
    const P = S.punkt; this.anAlle({ z: 's', t: uhr(), T: S.tickets, r: r2(S.restzeit), p: [r4(P.wert), P.besitzer, ...P.anzahl, P.umkaempft ? 1 : 0], k: S.konvoi?.stand(), g: S.teilnehmer.flatMap((t, i) => (t.team === 1 && t.fahrzeug?.lebt && S.aufgeklaert(t.fahrzeug) ? [i] : [])), F });
  }
  // ------------------------------------------------------------ Meldungen aus dem Gefecht
  eingestiegen(t) { if (this.spiel) this.anAlle({ z: 'e', i: this.spiel.teilnehmer.indexOf(t), nr: t.nr, typ: t.typ, tarn: t.tarn, name: t.mensch ? 'Spieler 1' : t.name, x: r2(t.fahrzeug.pos.x), zz: r2(t.fahrzeug.pos.z), k: r4(t.fahrzeug.kurs) }); }
  schuss(f, l, m, r) { if (this.spiel) this.anAlle({ z: 'f', i: this.spiel.teilnehmer.indexOf(f.fahrer), nr: f.nr, l: liste(l), m: liste(m), r: liste(r) }); }
  baum(d) { this.anAlle(baumText(d)); }
  treffer(e) {
    const T = this.spiel.teilnehmer, f = e.ziel, m = (x) => x.elements.map(r4);
    this.anAlle({ z: 't', an: T.indexOf(f.fahrer), nr: f.nr, von: T.indexOf(e.von.fahrer), leben: r2(f.leben), mod: Object.fromEntries(e.teile.map((x) => [x.name, r4(f.module[x.name])])), seite: f.ketteSeite, art: e.art, platte: e.platte, teile: e.teile, schaden: r2(e.schaden), zerstoert: e.zerstoert, explosion: e.explosion, geschuetzt: !!e.geschuetzt, wirksam: r2(Math.min(e.wirksam, 9999)), winkel: r2(e.winkel), text: e.text,
      punkt: liste(e.punkt), normale: e.normale && liste(e.normale), weg: e.weg && [liste(e.weg.a), liste(e.weg.b)], richtung: liste(e.richtung), lage: [m(e.lage.wanne), m(e.lage.turm), m(e.lage.rohr)] });
  }
  ende(S) { this.anAlle({ z: 'x', v: S.vorbei, T: S.tickets, stat: S.teilnehmer.map((t) => t.stat) }); }
}

export class AlsGast extends Mehrspieler {
  gastgeber = false;
  constructor(raum, haken, panzer, tarn) { super(raum, haken); raum.beiNachricht = (n) => this.#nachricht(n); raum.senden({ z: 'hallo', fassung: FASSUNG, panzer, tarn }); }
  get ids() { return this.spieler || []; }
  get ich() { return this.spiel.spieler; }

  #nachricht(n) {
    if (n.z === 'alt' || (n.z === 'w' && (n.fassung !== FASSUNG || n.saat !== SAAT))) { this.destroy(); this.haken.getrennt('fassung', 'Der Gastgeber spielt eine andere Version. Ladet beide die Seite neu.'); return; }
    if (n.z === 'w') { this.spieler = n.spieler; this.spiel = null; this.spiel = this.haken.starten({ netz: this, welt: n, stufe: n.stufe }); this.haken.spieler(this.ids); return; }
    const S = this.spiel; if (!S) return; const t = S.teilnehmer[n.i];
    switch (n.z) {
      case 's': this.#stand(n); break;
      case 'e': { // Einstieg, auch der eigene
        const neu = n.i < 4 && n.name.startsWith('Spieler') && !this.spieler.includes(n.i); if (neu) { this.spieler.push(n.i); this.haken.hinweis(`${n.name} ist dabei`); this.haken.spieler(this.ids); }
        if (!t.mensch) t.name = n.name; t.tarn = n.tarn && tarnId(n.tarn); const f = S.einsteigen(t, typVon(n.typ).id, null, { x: n.x, z: n.zz, kurs: n.k, nr: n.nr }); if (t.mensch) this.haken.eingestiegen(f); break;
      }
      case 'n': t.name = t.fahrzeug.name = n.name; if (n.weg) { this.spieler = this.spieler.filter((x) => x !== n.i); this.haken.hinweis(`Spieler ${n.i + 1} hat den Raum verlassen`); this.haken.spieler(this.ids); } break;
      case 'f': if (t.fahrzeug.nr === n.nr && !t.mensch) S.fremderSchuss(t.fahrzeug, vektor(n.l), vektor(n.m), vektor(n.r)); break;
      case 'b': this._baumFaellt({ ...n, z: n.zz }); break;
      case 't': this.#treffer(n); break;
      case 'x': S.tickets = n.T; n.stat.forEach((s, i) => (S.teilnehmer[i].stat = s)); S.beenden(n.v); break;
    }
  }
  #stand(n) {
    const S = this.spiel; S.tickets = n.T; S.restzeit = n.r; if (n.k) S.konvoi?.setzen(n.k); const P = S.punkt, vor = P.besitzer; [P.wert, P.besitzer] = n.p; P.anzahl = [n.p[2], n.p[3]]; P.umkaempft = !!n.p[4];
    if (vor !== P.besitzer) S.rueck.punkt?.(P.besitzer === null ? 'neutral' : 'erobert', P.besitzer ?? vor);
    for (const i of n.g) { const f = S.teilnehmer[i].fahrzeug; if (f?.lebt) S.melden(0, f); }
    for (const [i, nr, ...w] of n.F) {
      const t = S.teilnehmer[i], f = t.fahrzeug; if (!f || f.nr !== nr || !f.lebt) continue; f.leben = w[7]; if (t.mensch) continue;
      f.fern.meldung(meldung(n.t, w)); f.lampe = !!w[6]; TEILE.forEach((k, j) => { const aus = !!(w[8] & (1 << j)); if (aus !== f.defekt(k)) f.module[k] = aus ? 0.2 : 0.8; });
    }
  }
  #treffer(n) {
    const S = this.spiel, f = S.teilnehmer[n.an].fahrzeug, von = S.teilnehmer[n.von]?.fahrzeug; if (!f || f.nr !== n.nr || !f.lebt) return; const m = (a) => new THREE.Matrix4().fromArray(a);
    f.leben = n.leben; Object.assign(f.module, n.mod); f.ketteSeite = n.seite;
    S.trefferZeigen({ ...n, ziel: f, von, punkt: vektor(n.punkt), normale: n.normale && vektor(n.normale), richtung: vektor(n.richtung), weg: n.weg && { a: vektor(n.weg[0]), b: vektor(n.weg[1]) }, lage: { wanne: m(n.lage[0]), turm: m(n.lage[1]), rohr: m(n.lage[2]) } }, !!von?.fahrer.mensch);
  }

  _takt() { const f = this.spiel && this.ich.fahrzeug; if (f?.lebt) this.raum.senden({ z: 'p', nr: f.nr, t: uhr(), l: lage(f) }); else this.raum.senden({ z: 'da' }); }
  // ------------------------------------------------------------ Meldungen aus dem Gefecht
  einsteigenBitte(typ) { this.raum.senden({ z: 'ein', typ }); }
  schuss(f, l, m, r) { this.raum.senden({ z: 'f', nr: f.nr, l: liste(l), m: liste(m), r: liste(r) }); }
  baum(d) { this.raum.senden(baumText(d)); }
  repariert(f) { this.raum.senden({ z: 'rep', nr: f.nr }); }
  /** Eigene Granate hat einen Gegner berührt. Ort und Richtung im Koordinatensystem des Ziels, damit die Netzverzögerung keine Rolle spielt. */
  getroffen(g, ziel, punkt, d) {
    const inv = ziel.mWanne.clone().invert(), start = punkt.clone().addScaledVector(d, -4).applyMatrix4(inv), r = d.clone().transformDirection(inv);
    this.raum.senden({ z: 'h', nr: g.schuetze.nr, an: this.spiel.teilnehmer.indexOf(ziel.fahrer), znr: ziel.nr, p: liste(start), d: liste(r), v: r2(g.tempo), tu: r4(ziel.turmWinkel), ro: r4(ziel.rohrWinkel) });
  }
}
