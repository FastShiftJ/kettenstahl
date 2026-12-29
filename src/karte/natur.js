// Bäume, Zäune, Heuballen und Gras. Bäume und Zäune fallen um, wenn ein Panzer darüberfährt.
import * as THREE from '../../lib/three.module.min.js';
import { Baukasten, wuerfel, rauschen, klemme, weich } from '../hilfen.js';
import { LUFT } from './himmel.js';
import { GROESSE, HALB, N, WAELDER, FELDER, BRUECKE, flussX } from './gelaende.js';

function nadelbaum(saat) {
  const r = wuerfel(saat), k = new Baukasten(), I = new THREE.Matrix4();
  k.geometrie(new THREE.CylinderGeometry(0.09, 0.24, 3.4, 6, 1, true), new THREE.Matrix4().makeTranslation(0, 1.6, 0), 0x4c3524);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = 1.5 + t * 7, R = (2.15 - t * 1.75) * (0.92 + r() * 0.16), h = 2.3 - t * 0.7, g = new THREE.ConeGeometry(R, h, 11, 1, true), P = g.attributes.position;
    const dreh = r() * 6;
    for (let j = 0; j < P.count; j++) if (P.getY(j) < 0) { const m = j % 12 % 11, f = m % 2 ? 1.12 : 0.74; P.setXYZ(j, P.getX(j) * f, P.getY(j) - (m % 2 ? 0.28 : 0) + Math.sin(m * 2.1 + saat) * 0.1, P.getZ(j) * f); }
    g.rotateY(dreh); g.computeVertexNormals();
    // Normalen nach oben kippen: weicher Lichtverlauf statt harter Kegel
    const NO = g.attributes.normal; for (let j = 0; j < NO.count; j++) { const v = new THREE.Vector3().fromBufferAttribute(NO, j); v.y += 0.35; v.normalize(); NO.setXYZ(j, v.x, v.y, v.z); }
    k.geometrie(g, I.makeTranslation(0, y + h / 2 - 0.3, 0), 0xffffff, (f, p) => { const a = klemme((h / 2 - p.y) / h, 0, 1); f.setRGB(0.028 + a * 0.05 + t * 0.012, 0.05 + a * 0.062 + t * 0.02, 0.03 + a * 0.012); });
  }
  return k.bauen();
}
function laubbaum(saat, birke) {
  const r = wuerfel(saat), k = new Baukasten(), hoch = birke ? 1.25 : 1;
  k.geometrie(new THREE.CylinderGeometry(0.1, 0.27, 3.8 * hoch, 6, 1, true), new THREE.Matrix4().makeTranslation(0, 1.8 * hoch, 0), birke ? 0xb9b2a4 : 0x554030);
  // Birke: schmale, hohe Krone aus vier überlappenden Ballen im Kern und sechs kleineren rundherum. Laubbaum: breite Kuppel.
  const n = birke ? 10 : 11;
  for (let i = 0; i < n; i++) {
    let a = (i / n) * 6.28 + r(), m, y, R;
    if (birke) { const kern = i < 4, t = kern ? i / 3 : (i - 4) / 5; a = i * 2.4 + r() * 0.5; m = kern ? 0.12 : 0.98 - t * 0.42; y = kern ? 3.5 + t * 3.5 : 3.15 + t * 2.9; R = kern ? [1.12, 1.24, 1.02, 0.68][i] : 0.84 - t * 0.2 + r() * 0.12; }
    else { m = i === 0 ? 0 : (i < 6 ? 1.75 : 1.0) * (0.75 + r() * 0.4); y = i === 0 ? 5.7 : i < 6 ? 3.7 + r() * 0.7 : 4.9 + r() * 0.6; R = 1.15 + r() * 0.4; }
    const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, v = new THREE.Vector3(), o = r() * 50;
    for (let j = 0; j < P.count; j++) { v.fromBufferAttribute(P, j); v.multiplyScalar(0.7 + 0.55 * rauschen(v.x * 2.6 + o, v.y * 2.6 + v.z * 2.2 + o)); P.setXYZ(j, v.x, v.y * 0.82, v.z); }
    g.computeVertexNormals();
    const NO = g.attributes.normal; for (let j = 0; j < NO.count; j++) { v.fromBufferAttribute(NO, j).multiplyScalar(0.45).add(new THREE.Vector3().fromBufferAttribute(P, j).normalize()).normalize(); NO.setXYZ(j, v.x, v.y, v.z); }
    k.geometrie(g, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * m, y, Math.sin(a) * m), new THREE.Quaternion(), new THREE.Vector3(R, birke ? R * 1.22 : R, R)), 0xffffff, (f, p) => {
      const s = klemme(p.y * 0.6 + 0.5, 0, 1) * (0.7 + 0.5 * rauschen(p.x * 7 + o, p.z * 7 + p.y * 5));
      if (birke) f.setRGB(0.12 + s * 0.26, 0.085 + s * 0.14, 0.016 + s * 0.02); else f.setRGB(0.045 + s * 0.095, 0.058 + s * 0.1, 0.02 + s * 0.02);
    });
  }
  return k.bauen();
}
function busch() {
  const k = new Baukasten(), v = new THREE.Vector3();
  for (let i = 0; i < 4; i++) {
    const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position; for (let j = 0; j < P.count; j++) { v.fromBufferAttribute(P, j).multiplyScalar(0.7 + 0.5 * rauschen(v.x * 3 + i * 9, v.y * 3 + v.z * 3)); const unten = v.y < 0 ? 1.25 : 1; P.setXYZ(j, v.x * unten, v.y, v.z * unten); } g.computeVertexNormals(); // unten breiter, damit der Busch auf dem Boden sitzt
    const d = i ? 0.75 : 1, w = i * 2.1; k.geometrie(g, new THREE.Matrix4().compose(new THREE.Vector3(i ? Math.cos(w) * 0.75 : 0, i ? 0.12 : 0.3, i ? Math.sin(w) * 0.75 : 0), new THREE.Quaternion(), new THREE.Vector3(0.9 * d, 0.85 * d, 0.9 * d)), 0xffffff, (f, p) => { const s = klemme(p.y * 0.5 + 0.5, 0, 1); f.setRGB(0.05 + s * 0.1, 0.06 + s * 0.08, 0.02 + s * 0.012); });
  }
  return k.bauen();
}
function zaun() {
  const k = new Baukasten(0.5);
  for (const x of [-1.25, 1.25]) k.kasten(0.13, 1.25, 0.13, x, 0.5, 0, 0x7d6349);
  for (const y of [0.45, 0.9]) k.kasten(2.6, 0.13, 0.06, 0, y, 0.08, 0x927556, { rz: 0.015 });
  return k.bauen();
}
function ballen() { const k = new Baukasten(0.6); k.rohr(0.8, 0.8, 1.4, 0, 0.78, 0, 0xb08d48, { achse: 'x', seiten: 16 }); k.rohr(0.5, 0.5, 1.42, 0, 0.78, 0, 0x8d6d34, { achse: 'x', seiten: 12 }); return k.bauen(); }

const KACHELN = 5, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _ax = new THREE.Vector3(), HOCH = new THREE.Vector3(0, 1, 0);

export class Natur {
  constructor(karte) {
    this.k = karte; this.dinge = []; this.fallende = []; this.zeit = { value: 0 }; this.wind = { value: 1 }; this.nah = { value: 9 };
    this.raster = new Map(); this.gruppe = new THREE.Group(); this.r = wuerfel(karte.art === 'tal' ? 11 : 12);
  }
  #setze(art, x, z, mass, dreh = this.r() * 6.28) {
    const D = { nadel: [0.5, 1], nadel2: [0.5, 1], laub: [0.55, 1.2], birke: [0.4, 0.7], busch: [0.7, 0.12], zaun: [1.2, 0.15], ballen: [0.9, 0.5] }[art];
    this.dinge.push({ art, x, z, y: this.k.hoehe(x, z) - 0.08, mass, dreh, r: D[0] * (art === 'busch' ? mass : 1), wucht: D[1] * mass, steht: true, baum: !['busch', 'zaun', 'ballen'].includes(art), winkel: 0 });
  }
  #frei(x, z, abstand) {
    const k = this.k; if (Math.max(Math.abs(x), Math.abs(z)) > 335) return false;
    if (k.untergrund(x, z) === 'weg' || k.untergrund(x + 3, z) === 'weg' || k.untergrund(x - 3, z) === 'weg' || k.untergrund(x, z + 3) === 'weg' || k.untergrund(x, z - 3) === 'weg') return false;
    if (k.art === 'tal' && (Math.abs(x - flussX(z)) < 17 || Math.hypot(Math.abs(x) - 288, z) < 34)) return false;
    for (const h of k.hindernisse) if (Math.hypot(h.x - x, h.z - z) < h.r + abstand) return false;
    return true;
  }
  pflanzen() {
    const r = this.r, tal = this.k.art === 'tal';
    const baumart = (x, z) => { const v = rauschen(x / 26 + 30, z / 26 + 30); return v > 0.62 ? 'birke' : v < 0.34 ? 'laub' : r() < 0.5 ? 'nadel' : 'nadel2'; };
    if (tal) {
      for (const [x, z, rx, rz, w] of WAELDER) {
        const n = Math.round((rx * rz) / 27);
        for (let i = 0, v = 0; i < n && v < n * 8; v++) {
          const a = r() * 6.28, m = Math.sqrt(r()), lx = Math.cos(a) * m * rx, lz = Math.sin(a) * m * rz, px = x + lx * Math.cos(w) - lz * Math.sin(w), pz = z + lx * Math.sin(w) + lz * Math.cos(w);
          if (this.dinge.some((d) => Math.hypot(d.x - px, d.z - pz) < 3.1)) continue;
          const g = 0.8 + r() * 0.55, art = baumart(px, pz); i++;
          for (const s of [1, -1]) if (this.#frei(px * s, pz * s, 2.2)) this.#setze(art, px * s, pz * s, g);
        }
      }
      for (let i = 0; i < 150; i++) {
        const x = -330 + r() * 318, z = -330 + r() * 660, art = r() < 0.3 ? 'busch' : baumart(x, z), g = 0.75 + r() * 0.6;
        if (FELDER.some(([fx, fz, b, t]) => Math.abs(x - fx) < b / 2 + 3 && Math.abs(z - fz) < t / 2 + 3) || Math.hypot(x / 95, z / 54) < 1) continue;
        for (const s of [1, -1]) if (this.#frei(x * s, z * s, 3)) this.#setze(art, x * s, z * s, g);
      }
      for (let z = -325; z < 325; z += 13 + r() * 12) if (Math.abs(z) > 26 && Math.abs(Math.abs(z) - 185) > 24) { const x = flussX(z) + (r() < 0.5 ? 1 : -1) * (19 + r() * 6); if (this.#frei(x, z, 2)) this.#setze(r() < 0.55 ? 'busch' : r() < 0.5 ? 'birke' : 'laub', x, z, 0.8 + r() * 0.5); }
      for (const s of [1, -1]) {
        for (const [fx, fz, b, t, w, art] of FELDER) {
          const c = Math.cos(-w), si = Math.sin(-w), ecke = (a, d) => [(fx + a * c + d * si) * s, (fz - a * si + d * c) * s];
          const seiten = art === 'acker' ? [[-1, -1, 1, -1], [1, -1, 1, 1]] : [[-1, -1, 1, -1], [1, 1, -1, 1], [-1, 1, -1, -1]];
          for (const [a, d, e, f] of seiten) {
            const [x1, z1] = ecke((a * b) / 2, (d * t) / 2), [x2, z2] = ecke((e * b) / 2, (f * t) / 2), l = Math.hypot(x2 - x1, z2 - z1), n = Math.floor(l / 2.6), rot = Math.atan2(-(z2 - z1), x2 - x1);
            for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, x = x1 + (x2 - x1) * u, z = z1 + (z2 - z1) * u; if (this.#frei(x, z, 0.4) && r() > 0.06) this.#setze('zaun', x, z, 1, rot); }
          }
          if (art === 'stoppel') for (let i = 0; i < 7; i++) { const [x, z] = ecke((r() - 0.5) * b * 0.85, (r() - 0.5) * t * 0.85); this.#setze('ballen', x, z, 1); }
        }
      }
    } else {
      for (let i = 0; i < 420; i++) { const x = (r() - 0.5) * 620, z = (r() - 0.5) * 620; if (Math.abs(x) > 74 - r() * 10 && this.#frei(x, z, 3)) this.#setze(r() < 0.15 ? 'busch' : baumart(x, z), x, z, 0.8 + r() * 0.5); }
      for (let i = 0; i < 12; i++) this.#setze('zaun', -15.6 + i * 2.6, -128, 1, 0);
      for (const [x, z] of [[-20, -10], [22, 6], [-26, 38], [18, 60]]) this.#setze('ballen', x, z, 1);
    }
    this.#netze();
  }
  #netze() {
    const geo = { nadel: nadelbaum(3), nadel2: nadelbaum(8), laub: laubbaum(5, false), birke: laubbaum(14, true), busch: busch(), zaun: zaun(), ballen: ballen() };
    const wehen = (mat, st) => {
      mat.onBeforeCompile = (s) => {
        s.uniforms.zeit = this.zeit; s.uniforms.wind = this.wind; s.uniforms.nah = this.nah;
        // Bäume direkt vor der Kamera lösen sich auf, damit der eigene Panzer sichtbar bleibt
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float nah;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (smoothstep(nah*.6, nah, length(vViewPosition)) < fract(52.98*fract(dot(floor(gl_FragCoord.xy), vec2(.0671,.00584))))) discard;`);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float zeit, wind;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float ph = instanceMatrix[3][0]*.13 + instanceMatrix[3][2]*.17, bh = max(position.y-1.,0.);
            transformed.x += wind*bh*${st}*(sin(zeit*1.1+ph)+.5*sin(zeit*2.7+ph*2.+position.z)); transformed.z += wind*bh*${st}*cos(zeit*.9+ph+position.x*.5);`);
      }; return mat;
    };
    const laub = wehen(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.5 }), '.012');
    const holz = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 });
    const töpfe = new Map(), f = new THREE.Color();
    // Ferner Wald auf den Bergen außerhalb der Karte: sehr einfache Bäume
    const fk = new Baukasten(); for (const [y, R, h] of [[1.2, 2.1, 4.2], [3.6, 1.5, 4.2]]) fk.geometrie(new THREE.ConeGeometry(R, h, 5, 1, true), new THREE.Matrix4().makeTranslation(0, y + h / 2, 0), 0xffffff);
    const fern = [], G = this.k.gelaende; for (let v = 0; v < 9000 && fern.length < 1500; v++) { const a = this.r() * 6.283, m = 352 + this.r() ** 1.5 * 330, x = Math.cos(a) * m * 1.15, z = Math.sin(a) * m * 1.15; if (Math.max(Math.abs(x), Math.abs(z)) < 358 || rauschen(x / 60 + 7, z / 60 + 7) < 0.45 || (this.k.art === 'tal' && Math.abs(x - flussX(z)) < 45)) continue; fern.push([x, G.formel(x, z) - 1.6, z]); }
    const fn = new THREE.InstancedMesh(fk.bauen(), new THREE.MeshLambertMaterial({ vertexColors: true }), fern.length); fern.forEach(([x, y, z], i) => { const s = 1.1 + this.r() * 0.9; fn.setMatrixAt(i, _m.makeScale(s, s, s).setPosition(x, y, z)); const h = 0.75 + this.r() * 0.5; if (this.r() < 0.3) f.setRGB(0.2 * h, 0.12 * h, 0.035 * h); else f.setRGB(0.05 * h, 0.075 * h, 0.04 * h); fn.setColorAt(i, f); }); fn.frustumCulled = false; this.gruppe.add(fn);
    for (const d of this.dinge) {
      const i = klemme(Math.floor(((d.x + HALB) / GROESSE) * KACHELN), 0, KACHELN - 1), j = klemme(Math.floor(((d.z + HALB) / GROESSE) * KACHELN), 0, KACHELN - 1), s = `${d.art}|${i}|${j}`;
      (töpfe.get(s) || töpfe.set(s, []).get(s)).push(d);
      const rs = `${Math.floor(d.x / 10)},${Math.floor(d.z / 10)}`; (this.raster.get(rs) || this.raster.set(rs, []).get(rs)).push(d);
    }
    for (const [s, liste] of töpfe) {
      const art = s.split('|')[0], m = new THREE.InstancedMesh(geo[art], ['zaun', 'ballen'].includes(art) ? holz : laub, liste.length);
      m.castShadow = art !== 'busch'; m.receiveShadow = ['zaun', 'ballen'].includes(art);
      liste.forEach((d, i) => { d.netz = m; d.i = i; this.#lege(d); const L = this.k.gelaende.licht(d.x, d.z), t = 0.82 + this.r() * 0.36; f.setRGB(t * (0.55 + 0.45 * L), t * (0.6 + 0.4 * L), t * (0.8 + 0.2 * L)); m.setColorAt(i, f); });
      m.computeBoundingSphere(); m.boundingSphere.radius += 6; this.gruppe.add(m);
    }
  }
  #lege(d) {
    _q.setFromAxisAngle(HOCH, d.dreh);
    if (d.winkel) { _q2.setFromAxisAngle(_ax.set(d.fz || 0, 0, -(d.fx || 0)), d.winkel); _q.premultiply(_q2); }
    d.netz.setMatrixAt(d.i, _m.compose(_p.set(d.x, d.y - (d.platt || 0), d.z), _q, _s.set(d.mass, d.mass * (d.stauch ?? 1), d.mass))); d.netz.instanceMatrix.needsUpdate = true;
  }
  *nahe(x, z, r) {
    const a = Math.floor((x - r) / 10), b = Math.floor((x + r) / 10), c = Math.floor((z - r) / 10), e = Math.floor((z + r) / 10);
    for (let i = a; i <= b; i++) for (let j = c; j <= e; j++) { const l = this.raster.get(`${i},${j}`); if (l) for (const d of l) yield d; }
  }
  umwerfen(d, rx, rz) {
    d.steht = false; const l = Math.hypot(rx, rz) || 1;
    // Achse steht senkrecht zur Fahrtrichtung, das Objekt kippt vom Panzer weg
    d.fx = rx / l; d.fz = rz / l; d.wv = d.baum ? 0.35 : 2; d.ziel = d.art === 'zaun' ? 1.5 : 1.42; this.fallende.push(d);
  }
  /** Alle umgefahrenen Bäume, Zäune und Büsche. Orte statt Nummern, damit es auf jedem Gerät passt. */
  liegende() { const r = (v) => Math.round(v * 100) / 100; return this.dinge.filter((d) => !d.steht).map((d) => [r(d.x), r(d.z), r(d.fx), r(d.fz)]); }
  finden(x, z) { let best = null, bd = 0.25; for (const d of this.nahe(x, z, 1)) { const q = (d.x - x) ** 2 + (d.z - z) ** 2; if (q < bd) { bd = q; best = d; } } return best; }
  /** Alles wieder aufstellen und dann genau die übergebenen Dinge flach hinlegen. */
  herstellen(liste = []) {
    this.fallende.length = 0; for (const d of this.dinge) if (!d.steht) { d.steht = true; d.winkel = 0; d.stauch = 1; this.#lege(d); }
    for (const [x, z, fx, fz] of liste) { const d = this.finden(x, z); if (!d || !d.steht) continue; this.umwerfen(d, fx, fz); this.fallende.pop(); if (d.art === 'busch' || d.art === 'ballen') d.stauch = 0.22; else d.winkel = d.ziel; this.#lege(d); }
  }
  schritt(dt) {
    this.zeit.value += dt;
    for (let i = this.fallende.length - 1; i >= 0; i--) {
      const d = this.fallende[i];
      if (d.art === 'busch' || d.art === 'ballen') { d.stauch = Math.max(0.22, (d.stauch ?? 1) - dt * 3); if (d.stauch <= 0.22) this.fallende.splice(i, 1); this.#lege(d); continue; }
      d.wv += dt * (d.baum ? 2.6 : 7) * Math.sin(Math.max(0.2, d.winkel)); d.winkel += d.wv * dt;
      if (d.winkel >= d.ziel) { d.winkel = d.ziel; if (d.wv > 0.5 && d.baum) d.wv *= -0.16; else { this.fallende.splice(i, 1); } }
      this.#lege(d);
    }
  }

  /** Gras folgt der Kamera. Lage, Höhe und Farbe kommen im Vertex-Shader aus der Karte. */
  gras(anzahl, weite) {
    if (this.grasNetz) { this.gruppe.remove(this.grasNetz); this.grasNetz.geometry.dispose(); this.grasNetz.material.dispose(); this.grasNetz = null; }
    if (!anzahl) return;
    const G = this.k.gelaende;
    if (!this.hoehenTextur) {
      this.hoehenTextur = new THREE.DataTexture(G.H, N, N, THREE.RedFormat, THREE.FloatType); this.hoehenTextur.needsUpdate = true;
      const M = 512, d = new Uint8Array(M * M * 4);
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
        const x = ((i + 0.5) / M) * GROESSE - HALB, z = ((j + 0.5) / M) * GROESSE - HALB, q = G.maskeBei(x, z), m = G.maske, h = G.hoehe(x, z);
        let g = 1 - klemme(m[q] / 90, 0, 1); g *= 1 - (m[q + 1] / 255) * 0.75; if (m[q + 2] > 200) g *= 0.05; else if (m[q + 2] > 120) g *= 0.55;
        g *= this.k.art === 'tal' ? weich(0.7, 2.4, h) : 1; g *= 0.35 + 0.9 * rauschen(x / 11, z / 11);
        const p = (j * M + i) * 4; d[p] = klemme(g, 0, 1) * 255; d[p + 1] = m[q + 2] > 120 && m[q + 2] <= 200 ? 255 : 0; d[p + 3] = 255;
      }
      for (const h of this.k.hindernisse) if (h.art !== 'dach') { const n = Math.ceil((h.r + 0.5) * (M / GROESSE)), ci = ((h.x + HALB) / GROESSE) * M, cj = ((h.z + HALB) / GROESSE) * M; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const wx = (i * GROESSE) / M, wz = (j * GROESSE) / M, lx = wx * h.cos - wz * h.sin, lz = wx * h.sin + wz * h.cos; if (Math.abs(lx) < h.hx + 0.5 && Math.abs(lz) < h.hz + 0.5) { const p = (((cj + j) | 0) * M + ((ci + i) | 0)) * 4; if (p >= 0 && p < d.length) d[p] = 0; } } }
      this.grasMaske = new THREE.DataTexture(d, M, M); this.grasMaske.minFilter = this.grasMaske.magFilter = THREE.LinearFilter; this.grasMaske.needsUpdate = true;
    }
    const r = wuerfel(77), P = [], H = [], O = [], g = new THREE.InstancedBufferGeometry();
    for (let i = 0; i < 6; i++) { // ein Büschel aus sechs Halmen
      const a = (i / 6) * 6.28 + r(), m = 0.05 + r() * 0.24, x = Math.cos(a) * m, z = Math.sin(a) * m, b = 0.022 + r() * 0.018, h = 0.6 + r() * 0.5, n = 0.12 + r() * 0.3, w = r() * 3.14, dx = Math.cos(w) * b, dz = Math.sin(w) * b;
      P.push(x - dx, -0.05, z - dz, x + dx, -0.05, z + dz, x + Math.cos(a) * n, h, z + Math.sin(a) * n); H.push(0, 0, 1);
    }
    for (let i = 0; i < anzahl; i++) O.push(r() * weite * 2, r() * weite * 2, 0.55 + r() * 0.75, r());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('hoch', new THREE.Float32BufferAttribute(H, 1)); g.setAttribute('ort', new THREE.InstancedBufferAttribute(new Float32Array(O), 4)); g.instanceCount = anzahl;
    this.grasU = { mitte: { value: new THREE.Vector2() }, weite: { value: weite }, H: { value: this.hoehenTextur }, M: { value: this.grasMaske }, F: { value: G.farbe }, zeit: this.zeit, hell: LUFT.hell, lampeOrt: LUFT.lampeOrt, lampeRicht: LUFT.lampeRicht, lampeKraft: LUFT.lampeKraft };
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.grasU }, fog: true,
      vertexShader: `attribute float hoch; attribute vec4 ort; uniform vec2 mitte; uniform vec3 hell,lampeOrt,lampeRicht; uniform float weite,zeit,lampeKraft; uniform highp sampler2D H; uniform sampler2D M,F; varying vec3 f;
        #include <fog_pars_vertex>
        float hh(vec2 p){ vec2 u=clamp((p+${HALB}.)/2.5,0.,${N - 2}.); ivec2 i=ivec2(u); vec2 a=u-vec2(i); float q=texelFetch(H,i,0).r,r=texelFetch(H,i+ivec2(1,0),0).r,s=texelFetch(H,i+ivec2(0,1),0).r,t=texelFetch(H,i+ivec2(1,1),0).r;
          return a.x+a.y<=1.? q+(r-q)*a.x+(s-q)*a.y : t+(s-t)*(1.-a.x)+(r-t)*(1.-a.y); }
        void main(){ vec2 w=mod(ort.xy-mitte,2.*weite)-weite+mitte; float d=length(w-mitte); vec2 uv=(w+${HALB}.)/${GROESSE}.;
          vec4 m=texture2D(M,uv); float s=ort.z*step(ort.w,m.r)*(1.-smoothstep(weite*.72,weite,d))*step(abs(w.x),${HALB}.)*step(abs(w.y),${HALB}.);
          s*=mix(1.,.62,m.g); vec3 p=position*vec3(1.6,.72,1.6)*s; float wi=sin(zeit*1.7+w.x*.21+w.y*.16)+.5*sin(zeit*3.9+w.x*.7); p.xz+=hoch*hoch*wi*.055*s;
          vec3 pos=vec3(w.x+p.x,hh(w)+p.y,w.y+p.z);
          vec3 c=texture2D(F,uv).rgb; f=c*mix(vec3(.6),mix(vec3(1.75,1.6,1.15),vec3(1.9,1.65,1.1),ort.w),hoch)*vec3(1.35,1.1,.8);
          vec3 zl=pos-lampeOrt; float ll=length(zl); f*=hell+vec3(1.,.88,.68)*lampeKraft*smoothstep(.9,.985,dot(zl/ll,lampeRicht))*1.7/(1.+ll*ll*.0035);
          vec4 mvPosition=viewMatrix*vec4(pos,1.); gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `varying vec3 f;
        #include <fog_pars_fragment>
        void main(){ gl_FragColor=vec4(f,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.grasNetz = new THREE.Mesh(g, mat); this.grasNetz.frustumCulled = false; this.gruppe.add(this.grasNetz);
  }
  folgen(kamera) { if (this.grasU && this.grasNetz) this.grasU.mitte.value.set(kamera.position.x, kamera.position.z); }
}
