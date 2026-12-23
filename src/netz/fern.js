// Ein Panzer, den ein anderer Rechner lenkt. Meldungen kommen etwa zehnmal pro Sekunde und unregelmäßig;
// gezeigt wird eine kurz verzögerte, gleichmäßige Bewegung zwischen den letzten beiden Meldungen.
import { klemme, misch, winkel } from '../hilfen.js';

const GRUND = 0.11, HOECHST = 0.55, VORAUS = 0.3;
const drehen = (a, b, t) => winkel(a + winkel(b - a) * t);

export class Fernlenkung {
  constructor() { this.reihe = []; this.versatz = null; this.verzug = GRUND; }
  /** m: { t (Uhr des Absenders in s), x, z, kurs, turm, rohr, v } */
  meldung(m, jetzt = performance.now() / 1000) {
    const l = this.reihe.at(-1); if (l && m.t <= l.t) return;
    // Kleinster gemessener Unterschied der Uhren = schnellster Weg. Verspätung darüber ist Schwankung und bestimmt den Verzug.
    const u = jetzt - m.t; this.versatz = this.versatz === null || u < this.versatz ? u : this.versatz + (u - this.versatz) * 0.004;
    const spaet = u - this.versatz + 0.1; this.verzug = klemme(spaet > this.verzug ? spaet : misch(this.verzug, spaet, 0.03), GRUND, HOECHST);
    this.reihe.push(m); if (this.reihe.length > 24) this.reihe.shift();
  }
  schritt(f, dt) {
    const R = this.reihe; if (!R.length) { f.antrieb.ziehen(f, dt, f.pos.x, f.pos.z, f.kurs, 0); return; }
    // Eigene Abspieluhr: läuft gleichmäßig und gleicht Verzugsänderungen sanft aus
    const soll = performance.now() / 1000 - this.versatz - this.verzug; if (this.uhr === undefined || Math.abs(soll - this.uhr) > 1) this.uhr = soll; else this.uhr += dt + klemme(soll - this.uhr - dt, -dt * 0.25, dt * 0.25);
    const t = this.uhr; while (R.length > 2 && R[1].t <= t) R.shift();
    const a = R[0], b = R[1]; let x, z, kurs, turm, rohr, v;
    if (b && t >= a.t) {
      const l = b.t - a.t, k = (t - a.t) / l, q = Math.min(k, 1), vor = klemme(t - b.t, 0, VORAUS); x = misch(a.x, b.x, q); z = misch(a.z, b.z, q); kurs = drehen(a.kurs, b.kurs, q); turm = drehen(a.turm, b.turm, q); rohr = misch(a.rohr, b.rohr, q); v = misch(a.v, b.v, q);
      if (vor > 0) { x += Math.sin(kurs) * v * vor; z += Math.cos(kurs) * v * vor; } // Meldung fehlt noch: kurz weiterrollen lassen
      if (t - b.t > VORAUS) v = 0;
    } else ({ x, z, kurs, turm, rohr, v } = a);
    f.turmTempo = winkel(turm - f.turmWinkel) / Math.max(dt, 1e-3); f.turmWinkel = turm; f.rohrWinkel = rohr; f.rohrRueck = Math.max(0, f.rohrRueck - dt * (0.5 / Math.sqrt(f.typ.kaliber)));
    if (Math.hypot(x - f.pos.x, z - f.pos.z) > 9) { f.pos.x = x; f.pos.z = z; f.kurs = kurs; f.antrieb.zuruecksetzen(f); }
    f.antrieb.ziehen(f, dt, x, z, kurs, v);
  }
}
