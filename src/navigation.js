// Wegenetz der KI: Raster mit Kosten, A*-Suche und geglättete Wege.
import { klemme } from './hilfen.js';
import { GROESSE, HALB, flussX, FURT_Z } from './karte/gelaende.js';

const Z = 3.5, M = GROESSE / Z, W2 = Math.SQRT2;

export class Navigation {
  constructor(karte) {
    this.karte = karte; this.k = new Float32Array(M * M); this.extra = new Uint8Array(M * M);
    this.g = new Float32Array(M * M); this.von = new Int32Array(M * M); this.marke = new Int32Array(M * M); this.fertig = new Int32Array(M * M); this.lauf = 0; this.heap = new Int32Array(M * M * 2); this.f = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x = this.mx(i), z = this.mx(j), e = 1.5; let k = { weg: 1, gras: 1.35, feld: 1.45, wald: 1.8, wasser: 2 }[karte.untergrund(x, z)];
      if (Math.max(Math.abs(x), Math.abs(z)) > 326) k = 0;
      const n = karte.gelaende.normale(x, z), st = Math.hypot(n.x, n.z) / n.y, bruecke = Math.abs(x) < 25 && Math.abs(z) < 4.5;
      if (!bruecke) { if (st > 0.52) k = 0; else k += st * st * 16; if (Math.abs(x - flussX(z)) < 19.5 && Math.abs(Math.abs(z) - FURT_Z) > 17) k = 0; }
      for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (karte.tiefesWasser(x + a * (bruecke ? 0.5 : 1), z + b * (bruecke ? 0.5 : 1))) k = 0;
      this.k[j * M + i] = k;
    }
    for (const h of karte.hindernisse) if (h.art !== 'dach') this.#umkreis(h.x, h.z, h.r + 5, (q, x, z) => {
      const dx = x - h.x, dz = z - h.z, ax = Math.max(0, Math.abs(dx * h.cos - dz * h.sin) - h.hx), az = Math.max(0, Math.abs(dx * h.sin + dz * h.cos) - h.hz), d = Math.hypot(ax, az);
      if (d < 2.6) this.k[q] = 0; else if (d < 4.6 && this.k[q]) this.k[q] += (4.6 - d) * 1.6;
    });
    for (const b of karte.natur.dinge) if (b.baum) { const q = this.zelle(b.x, b.z); if (this.k[q]) this.k[q] += 0.8; }
    // Nur Zellen zulassen, die mit der ersten Basis verbunden sind: so gibt es keine Sackgassen als Ziel
    const s = this.freieZelle(karte.basen[0].x, karte.basen[0].z), ok = new Uint8Array(M * M), st = [s]; ok[s] = 1;
    while (st.length) { const q = st.pop(), i = q % M, j = (q / M) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b, p = y * M + x; if (x >= 0 && y >= 0 && x < M && y < M && !ok[p] && this.k[p]) { ok[p] = 1; st.push(p); } } }
    for (let q = 0; q < M * M; q++) if (!ok[q]) this.k[q] = 0;
  }
  mx(i) { return (i + 0.5) * Z - HALB; }
  zelle(x, z) { return klemme(Math.floor((z + HALB) / Z), 0, M - 1) * M + klemme(Math.floor((x + HALB) / Z), 0, M - 1); }
  frei(x, z) { const q = this.zelle(x, z); return this.k[q] > 0 && !this.extra[q]; }
  #umkreis(x, z, r, tun) { const i0 = Math.max(0, Math.floor((x - r + HALB) / Z)), i1 = Math.min(M - 1, Math.floor((x + r + HALB) / Z)), j0 = Math.max(0, Math.floor((z - r + HALB) / Z)), j1 = Math.min(M - 1, Math.floor((z + r + HALB) / Z)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) tun(j * M + i, this.mx(i), this.mx(j)); }
  /** Wracks und Problemstellen kosten extra. */
  dynamisch(stellen) { this.extra.fill(0); for (const s of stellen) this.#umkreis(s.x, s.z, 6, (q, x, z) => { const d = Math.hypot(x - s.x, z - s.z); if (d < 5.2) this.extra[q] = Math.max(this.extra[q], d < 3.6 ? 40 : 10); }); }
  freieZelle(x, z) {
    const q = this.zelle(x, z); if (this.k[q]) return q;
    for (let r = 1; r < 14; r++) { let best = -1, bd = 1e9; this.#umkreis(x, z, r * Z, (p, px, pz) => { if (this.k[p]) { const d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = p; } } }); if (best >= 0) return best; }
    return q;
  }
  suche(ax, az, bx, bz) {
    const s = this.freieZelle(ax, az), e = this.freieZelle(bx, bz), l = ++this.lauf, { g, f, von, marke, fertig, k, extra, heap } = this, ex = e % M, ey = (e / M) | 0; let n = 0;
    const h = (q) => { const dx = Math.abs((q % M) - ex), dy = Math.abs(((q / M) | 0) - ey); return (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) * 1.2; };
    const auf = (q) => { let i = n++; while (i) { const p = (i - 1) >> 1; if (f[heap[p]] <= f[q]) break; heap[i] = heap[p]; i = p; } heap[i] = q; };
    const ab = () => { const r = heap[0], q = heap[--n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && f[heap[c + 1]] < f[heap[c]]) c++; if (f[heap[c]] >= f[q]) break; heap[i] = heap[c]; i = c; } heap[i] = q; return r; };
    g[s] = 0; f[s] = h(s); marke[s] = l; von[s] = -1; auf(s);
    while (n) {
      const q = ab(); if (fertig[q] === l) continue; fertig[q] = l; if (q === e) break;
      const i = q % M, j = (q / M) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue; const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= M || y >= M) continue; const p = y * M + x; if (!k[p] || fertig[p] === l) continue;
        if (a && b && (!k[j * M + x] || !k[y * M + i])) continue;
        const c = g[q] + (a && b ? W2 : 1) * (k[p] + extra[p]); if (marke[p] === l && c >= g[p]) continue; marke[p] = l; g[p] = c; f[p] = c + h(p); von[p] = q; if (n < heap.length - 1) auf(p);
      }
    }
    if (fertig[e] !== l) return null;
    const roh = []; for (let q = e; q >= 0; q = von[q]) roh.push({ x: this.mx(q % M), z: this.mx((q / M) | 0) }); roh.reverse();
    // Glätten: so weit wie möglich geradeaus, solange der direkte Weg nicht teurer wird
    const aus = [roh[0]]; let i = 0;
    while (i < roh.length - 1) { let j = Math.min(roh.length - 1, i + 14); while (j > i + 1 && !this.gerade(roh[i], roh[j])) j--; aus.push(roh[j]); i = j; }
    return aus;
  }
  gerade(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 1.7), nx = (-(b.z - a.z) / d) * 1.2, nz = ((b.x - a.x) / d) * 1.2, ref = Math.max(this.k[this.zelle(a.x, a.z)], this.k[this.zelle(b.x, b.z)]) + 0.9;
    for (let i = 1; i < n; i++) { const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n; for (const s of [1, -1]) { const q = this.zelle(x + nx * s, z + nz * s); if (!this.k[q] || this.k[q] > ref || this.extra[q]) return false; } }
    return true;
  }
}
