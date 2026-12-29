// Die Karte: führt Gelände, Bauten, Natur und Himmel zusammen und beantwortet alle Fragen
// nach Höhe, Untergrund, Kollision und Sichtlinie.
import * as THREE from '../lib/three.module.min.js';
import { klemme } from './hilfen.js';
import { Gelaende, GROESSE, HALB, BRUECKE, STRASSEN, flussX } from './karte/gelaende.js';
import { Bauten, talBebauen, platzBebauen } from './karte/bauten.js';
import { Natur } from './karte/natur.js';
import { SONNE, wasserBauen } from './karte/himmel.js';

export const GRENZE = 334;
const UNTERGRUND = {
  weg: { tempo: 1, haftung: 1, staub: 1 }, gras: { tempo: 0.86, haftung: 0.92, staub: 0.45 },
  wald: { tempo: 0.72, haftung: 0.85, staub: 0.35 }, feld: { tempo: 0.8, haftung: 0.85, staub: 0.8 }, wasser: { tempo: 0.5, haftung: 0.7, staub: 0 },
};

export class Karte {
  constructor(art = 'tal') {
    this.art = art; this.name = art === 'tal' ? 'Emberaue' : 'Schießplatz Kaltgrund';
    this.werte = UNTERGRUND; this.hindernisse = []; this.gruppe = new THREE.Group(); this.strassen = STRASSEN;
    this.basen = art === 'tal' ? [{ x: -290, z: 0, blick: Math.PI / 2 }, { x: 290, z: 0, blick: -Math.PI / 2 }] : [{ x: 0, z: -205, blick: 0 }, { x: 0, z: 200, blick: Math.PI }];
  }
  async bauen(feinPx, meldung, atmen) {
    meldung('Gelände formen', 0.1); await atmen();
    this.gelaende = new Gelaende(this.art);
    meldung('Wege und Felder anlegen', 0.25); await atmen();
    await this.gelaende.farbenBacken(SONNE, feinPx, atmen);
    this.gruppe.add(this.gelaende.netz());
    meldung('Dorf und Brücke bauen', 0.55); await atmen();
    const b = new Bauten(this); (this.art === 'tal' ? talBebauen : platzBebauen)(b); this.gruppe.add(b.fertig());
    meldung('Wald pflanzen', 0.7); await atmen();
    this.natur = new Natur(this); this.natur.pflanzen(); this.gruppe.add(this.natur.gruppe);
    if (this.art === 'tal') { this.wasser = wasserBauen(flussX); this.gruppe.add(this.wasser); }
  }
  grafik(g) { this.gelaende.grafik(g.id === 'niedrig'); this.natur.gras(g.gras, g.grasWeite); this.natur.wind.value = g.baumWind ? 1 : 0; }
  schritt(dt) { this.natur.schritt(dt); }
  bild(dt, kamera) { this.natur.folgen(kamera); if (this.wasser) this.wasser.userData.zeit.value += dt; }
  entsorgen() { this.gruppe.traverse((o) => { o.geometry?.dispose(); if (o.material) { for (const m of [o.material].flat()) { for (const t of ['map', 'normalMap']) m[t]?.dispose(); m.dispose(); } } }); }

  hoehe(x, z) { return this.gelaende.hoehe(x, z); }
  /** Befahrbarer Boden, also auch die Brücke. */
  boden(x, z) {
    const h = this.gelaende.hoehe(x, z);
    return this.art === 'tal' && Math.abs(x) <= BRUECKE.halb && Math.abs(z) <= BRUECKE.breite ? Math.max(h, BRUECKE.hoehe) : h;
  }
  tiefesWasser(x, z) { return this.art === 'tal' && this.boden(x, z) < -1.25; }
  untergrund(x, z) { return this.gelaende.untergrund(x, z); }
  bodenwerte(x, z) { return this.werte[this.untergrund(x, z)]; }
  /** Regen macht den Boden glatt und bindet den Staub. */
  wetter(w) { this.werte = Object.fromEntries(Object.entries(UNTERGRUND).map(([n, u]) => [n, { tempo: u.tempo * w.tempo, haftung: u.haftung * w.haftung, staub: u.staub * w.staub }])); this.gelaende?.naesse(w.id === 'regen'); }

  /**
   * Strahl gegen Boden und feste Hindernisse.
   * Liefert { t, art, normale } für den ersten Kontakt oder null.
   */
  strahl(o, d, laenge, mitDach = true) {
    let best = null, tMax = laenge;
    // Hindernisse
    const dl = Math.hypot(d.x, d.z) || 1e-6;
    for (const h of this.hindernisse) {
      const rx = h.x - o.x, rz = h.z - o.z, s = klemme((rx * d.x + rz * d.z) / (dl * dl), 0, tMax), ax = rx - d.x * s, az = rz - d.z * s;
      if (ax * ax + az * az > h.r * h.r) continue;
      if (!mitDach && h.art === 'dach') continue;
      const lx = -rx * h.cos + rz * h.sin, lz = -rx * h.sin - rz * h.cos, dx = d.x * h.cos - d.z * h.sin, dz = d.x * h.sin + d.z * h.cos;
      let a = -1e9, b = 1e9, ax2 = 0;
      const spalt = (p, v, lo, hi, k) => { if (Math.abs(v) < 1e-9) return p >= lo && p <= hi; let t1 = (lo - p) / v, t2 = (hi - p) / v; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } if (t1 > a) { a = t1; ax2 = k; } if (t2 < b) b = t2; return a <= b; };
      if (!spalt(lx, dx, -h.hx, h.hx, 1) || !spalt(lz, dz, -h.hz, h.hz, 3) || !spalt(o.y, d.y, h.y0, h.y1, 2)) continue;
      if (b < 0 || a > tMax) continue;
      if (a < 0) a = 0;
      tMax = a; best = { t: a, art: h.art, hindernis: h, achse: ax2, s: ax2 === 1 ? -Math.sign(dx) : -Math.sign(dz) };
    }
    // Boden: Schrittweite wächst mit dem Abstand zum Boden
    let t = 0, vor = 0;
    for (let i = 0; i < 700 && t < tMax; i++) {
      const x = o.x + d.x * t, z = o.z + d.z * t, y = o.y + d.y * t, u = y - this.boden(x, z);
      if (u < 0) {
        let lo = vor, hi = t;
        for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (o.y + d.y * m < this.boden(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m; }
        best = { t: hi, art: this.untergrund(o.x + d.x * hi, o.z + d.z * hi) === 'wasser' ? 'wasser' : 'boden' }; break;
      }
      vor = t; if (d.y >= 0 && y > 110) break;
      t += Math.max(0.9, u * 0.6); if (t >= tMax && vor < tMax - 0.01) t = Math.min(t, tMax - 1e-4);
      if (t <= vor) break;
    }
    if (!best) return null;
    best.punkt = new THREE.Vector3(o.x + d.x * best.t, o.y + d.y * best.t, o.z + d.z * best.t);
    if (best.hindernis) {
      const h = best.hindernis; best.normale = best.achse === 2 ? new THREE.Vector3(0, 1, 0) : best.achse === 1 ? new THREE.Vector3(h.cos * best.s, 0, -h.sin * best.s) : new THREE.Vector3(h.sin * best.s, 0, h.cos * best.s);
    } else best.normale = this.gelaende.normale(best.punkt.x, best.punkt.z);
    return best;
  }

  /** Freie Sicht? Wände, Hügel und dichter Wald versperren sie. */
  sichtfrei(a, b, mitBaeumen = true) {
    const d = (this._sd ||= new THREE.Vector3()).subVectors(b, a), l = d.length(); if (l < 0.5) return true;
    d.multiplyScalar(1 / l);
    const h = this.strahl(a, d, l - 0.6); if (h) return false;
    if (!mitBaeumen) return true;
    let dicht = 0; const gesehen = new Set();
    for (let s = 6; s < l - 5; s += 7) for (const t of this.natur.nahe(a.x + d.x * s, a.z + d.z * s, 3.5)) {
      if (!t.steht || !t.baum || gesehen.has(t)) continue;
      gesehen.add(t); const rx = t.x - a.x, rz = t.z - a.z, q = Math.abs(rx * d.z - rz * d.x), y = a.y + d.y * s - t.y;
      if (q < 1.5 * t.mass && y > 0.8 && y < 8) { dicht += t.art.startsWith('nadel') ? 1 : 0.6; if (dicht > 2.6) return false; }
    }
    return true;
  }
}

/** Trennvektor zweier gedrehter Rechtecke (Draufsicht), null wenn sie sich nicht berühren. */
export function trennung(A, B) {
  const dx = B.x - A.x, dz = B.z - A.z;
  let best = 1e9, nx = 0, nz = 0;
  const achsen = [[A.cos, -A.sin], [A.sin, A.cos], [B.cos, -B.sin], [B.sin, B.cos]];
  for (const [x, z] of achsen) {
    const ra = A.hx * Math.abs(x * A.cos - z * A.sin) + A.hz * Math.abs(x * A.sin + z * A.cos), rb = B.hx * Math.abs(x * B.cos - z * B.sin) + B.hz * Math.abs(x * B.sin + z * B.cos);
    const p = dx * x + dz * z, u = ra + rb - Math.abs(p);
    if (u <= 0) return null;
    if (u < best) { best = u; const s = p > 0 ? -1 : 1; nx = x * s; nz = z * s; }
  }
  return { x: nx, z: nz, tiefe: best };
}
export { GROESSE, HALB, flussX };
