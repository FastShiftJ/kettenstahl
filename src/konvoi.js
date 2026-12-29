// Spielart Konvoi: Vier Lastwagen fahren von der Westseite durch das Tal nach Osten. Team 0 begleitet, Team 1 greift an.
import { KONVOI, REGELN } from './daten.js';
import { klemme, zufall, waehle } from './hilfen.js';

const WEGE = ['mitte', 'nord', 'sued'], WEG_NAMEN = { mitte: 'durch das Dorf', nord: 'über die Nordfurt', sued: 'über die Südfurt' };

export class Konvoi {
  constructor(spiel, weg = waehle(WEGE)) {
    this.s = spiel; this.weg = weg; this.name = WEG_NAMEN[weg]; this.punkte = spiel.karte.gelaende.wege[WEGE.indexOf(weg)]; this.laenge = this.punkte.length - 1;
    this.angekommen = 0; this.verloren = 0; this.zustand = 'vorlauf'; this.rest = KONVOI.vorlauf; this.fortschritt = 0; this.spitze = null;
  }
  get faehrt() { return this.zustand === 'faehrt'; }
  /** Punkt der Strecke mit seitlichem Abstand. i zählt Streckenpunkte von etwa 2 m. */
  ort(i, seite = 0) {
    i = klemme(Math.round(i), 0, this.laenge); const p = this.punkte[i], a = this.punkte[Math.max(0, i - 2)], b = this.punkte[Math.min(this.laenge, i + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: p.x + ((b.z - a.z) / l) * seite, z: p.z - ((b.x - a.x) / l) * seite, kurs: Math.atan2(b.x - a.x, b.z - a.z) };
  }
  get laster() { return this.s.teilnehmer.filter((t) => t.laster); }
  /** Lastwagen, die noch unterwegs sind, der vorderste zuerst. */
  get unterwegs() { return this.laster.filter((t) => t.fahrzeug.lebt && !t.angekommen).sort((a, b) => b.strecke - a.strecke); }

  schritt(dt) {
    const S = this.s, U = this.unterwegs; this.spitze = U[0]?.fahrzeug || null;
    for (const t of U) {
      const p = t.fahrzeug.pos; let best = t.strecke, bd = Math.hypot(this.punkte[best].x - p.x, this.punkte[best].z - p.z);
      for (let i = best + 1; i <= Math.min(this.laenge, t.strecke + 14); i++) { const d = Math.hypot(this.punkte[i].x - p.x, this.punkte[i].z - p.z); if (d < bd) { bd = d; best = i; } } t.strecke = best;
      if (best >= this.laenge - 8) { t.angekommen = true; t.fahrzeug.schutz = 1e9; this.angekommen++; S.netz?.konvoi?.(); S.rueck.konvoi?.('angekommen', t.fahrzeug); }
    }
    if (U.length) this.fortschritt = Math.max(this.fortschritt, U[0].strecke / this.laenge);
    if (this.zustand === 'vorlauf') { if ((this.rest -= dt) <= 0) { this.zustand = 'faehrt'; S.rueck.konvoi?.('los', this.spitze); } }
    else { // Ohne Begleitung in der Nähe hält der Konvoi an
      const nah = S.fahrzeuge.some((f) => f.lebt && f.team === 0 && !f.typ.unbewaffnet && U.some((t) => Math.hypot(t.fahrzeug.pos.x - f.pos.x, t.fahrzeug.pos.z - f.pos.z) < KONVOI.begleitung));
      this.zustand = nah ? 'faehrt' : 'wartet';
    }
    const offen = this.unterwegs.length;
    if (this.verloren > KONVOI.laster - KONVOI.noetig) return 1; if (!offen) return this.angekommen >= KONVOI.noetig ? 0 : 1; return null;
  }

  /** Einstiegsort: Begleiter kommen hinter dem letzten Lastwagen, Angreifer weit vor dem ersten und nie in Sichtnähe. */
  einstieg(team) {
    const S = this.s, U = this.unterwegs, vorn = U[0]?.strecke ?? 0, hinten = U.at(-1)?.strecke ?? 0, frei = (x, z, r) => S.navi.frei(x, z) && !S.fahrzeuge.some((f) => !f.versunken && Math.hypot(f.pos.x - x, f.pos.z - z) < r);
    let best = null, bw = -1e9;
    for (let i = 0; i < 60; i++) {
      const p = team === 0 ? this.ort(hinten - zufall(14, 34), zufall(-14, 14)) : this.ort(vorn + zufall(65, 125), (Math.random() < 0.5 ? 1 : -1) * zufall(12, 80)); if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 318 || !frei(p.x, p.z, 10)) continue;
      let nah = 1e3; for (const f of S.fahrzeuge) if (f.lebt && f.team !== team) nah = Math.min(nah, Math.hypot(f.pos.x - p.x, f.pos.z - p.z));
      const w = Math.min(nah, 140) + zufall(0, 25); if (w > bw) { bw = w; best = p; }
    }
    if (!best) return null; if (team === 1) best.kurs = this.spitze ? Math.atan2(this.spitze.pos.x - best.x, this.spitze.pos.z - best.z) : best.kurs + Math.PI; return best;
  }
  /** Stellung für die KI: Begleiter rund um den Konvoi, Angreifer in Deckung neben der Strecke. */
  stellung(ki) {
    const S = this.s, f = ki.f, U = this.unterwegs; if (!U.length) return { x: f.pos.x, z: f.pos.z }; const vorn = U[0].strecke; let best = null, bw = -1e9;
    for (let i = 0; i < 24; i++) {
      const s = Math.random() < 0.5 ? 1 : -1, p = f.team === 0 ? this.ort((ki.nummer % 5 === 4 ? U.at(-1).strecke - 6 : vorn) + zufall(2, 24), s * zufall(9, 26)) : this.ort(vorn + zufall(10, 55), s * zufall(16, 70)); if (!S.navi.frei(p.x, p.z)) continue;
      let w = zufall(0, 10) - Math.hypot(p.x - f.pos.x, p.z - f.pos.z) * 0.07;
      for (const h of S.karte.hindernisse) if (h.art !== 'dach' && Math.hypot(h.x - p.x, h.z - p.z) - h.r < 7) { w += f.team === 1 ? 14 : 3; break; }
      for (const o of S.fahrzeuge) if (o !== f && o.lebt && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 13) w -= 25; if (w > bw) { bw = w; best = p; }
    }
    return best || this.ort(vorn + 12, 14);
  }
  /** Nächster Wegpunkt für einen Lastwagen, null = stehen bleiben. */
  fahrziel(t) {
    if (t.angekommen) return { x: 292, z: [-27, -9, 9, 27][t.platz] }; if (!this.faehrt) return null;
    const f = t.fahrzeug, vs = Math.sin(f.kurs), vc = Math.cos(f.kurs); // Abstand zum Fahrzeug davor
    for (const o of this.laster) if (o !== t && o.fahrzeug.lebt && !o.angekommen && o.strecke > t.strecke) { const dx = o.fahrzeug.pos.x - f.pos.x, dz = o.fahrzeug.pos.z - f.pos.z; if (Math.hypot(dx, dz) < 14 && dx * vs + dz * vc > 0) return null; }
    return this.ort(t.strecke + 13);
  }
  /** Kurzer Stand für das Netz und zurück. */
  stand() { return { weg: this.weg, an: this.angekommen, ver: this.verloren, z: this.zustand, r: Math.round(this.rest * 10) / 10, f: Math.round(this.fortschritt * 1e3) / 1e3, da: this.laster.map((t) => (t.angekommen ? 1 : 0)) }; }
  setzen(o) { const vor = this.zustand, an = this.angekommen, ver = this.verloren; this.angekommen = o.an; this.verloren = o.ver; this.zustand = o.z; this.rest = o.r; this.fortschritt = o.f; this.laster.forEach((t, i) => { t.angekommen = !!o.da[i]; }); this.spitze = this.laster.find((t) => t.fahrzeug.lebt && !t.angekommen)?.fahrzeug || null; if (vor === 'vorlauf' && o.z !== 'vorlauf') this.s.rueck.konvoi?.('los', this.spitze); if (o.an > an) this.s.rueck.konvoi?.('angekommen'); if (o.ver > ver) this.s.rueck.konvoi?.('verloren'); }
}
