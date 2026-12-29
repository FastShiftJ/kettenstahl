// Höhenfeld, Straßen, Fluss und Bodenfarben. Die Karte ist punktsymmetrisch, damit beide Teams gleiche Wege haben.
import * as THREE from '../../lib/three.module.min.js';
import { klemme, misch, weich, fbm, rauschen, rauschenKachel, malTextur, wuerfel } from '../hilfen.js';

export const GROESSE = 700, HALB = 350, ZELLE = 2.5, N = GROESSE / ZELLE + 1;
const MASKE = 1024;

export const flussX = (z) => 30 * Math.sin((z * Math.PI * 2) / 420) * weich(18, 110, Math.abs(z));
export const FURT_Z = 185;
export const BRUECKE = { halb: 23, breite: 4.7, hoehe: 3.78 };

const spiegeln = (p) => p.map(([x, z]) => [-x, -z]).reverse();
const nord = [[-285, 0], [-262, -55], [-222, -112], [-165, -150], [-105, -178], [-55, -188], [-11, -185], [40, -180], [95, -158], [150, -122], [205, -98], [255, -52], [285, 0]];
const mitteH = [[-285, 0], [-232, -12], [-172, 12], [-112, -5], [-62, 0], [0, 0]];
export const STRASSEN = {
  mitte: [...mitteH, ...spiegeln(mitteH).slice(1)],
  nord,
  sued: spiegeln(nord),
};
const NEBENWEGE = [[[-52, -46], [-50, -20], [-50, 24], [-56, 50]], [[-172, 12], [-184, 40], [-182, 62]], [[-112, -5], [-118, -60], [-105, -120], [-105, -178]]];
export const ALLE_WEGE = () => [STRASSEN.mitte, STRASSEN.nord, STRASSEN.sued, ...NEBENWEGE, ...NEBENWEGE.map(spiegeln)];

export const WAELDER = [[-168, -218, 118, 66, 0.12], [-236, -108, 34, 40, 0], [-96, -128, 34, 26, 0]];
export const FELDER = [[-128, -52, 52, 34, 0.15, 'stoppel'], [-150, 62, 40, 46, -0.1, 'acker'], [-222, 36, 34, 26, 0.2, 'stoppel'], [-96, 62, 26, 34, 0.05, 'gras']];

const HUEGEL = [[-168, 134, 13, 54], [-80, -92, 7, 30], [-236, -48, 6, 34], [-120, 150, 7, 34], [-262, 150, 12, 60]];
const sym = (x, z, m, o) => 0.5 * (fbm(x * m + 40, z * m + 40, o) + fbm(-x * m + 40, -z * m + 40, o));

function talHoehe(x, z) {
  const d = Math.abs(x - flussX(z));
  let h = 3.6 + 15 * weich(50, 290, d);
  h += (sym(x, z, 1 / 115, 4) - 0.5) * 34 * weich(26, 120, d);
  h += (sym(x, z, 1 / 30, 2) - 0.5) * 3.6 * weich(20, 60, d);
  for (const [hx, hz, hh, r] of HUEGEL) for (const s of [1, -1]) {
    const q = ((x - hx * s) ** 2 + (z - hz * s) ** 2) / (r * r);
    if (q < 9) h += hh * Math.exp(-q);
  }
  h = misch(3.6, h, weich(1, 1.55, Math.hypot(x / 86, z / 54)));
  for (const s of [1, -1]) {
    h = misch(17, h, weich(40, 84, Math.hypot(x - 288 * s, z)));
    h = misch(11, h, weich(26, 74, Math.hypot(x + 186 * s, z - 66 * s)));
  }
  h = Math.max(h, 2.6 * weich(14, 30, d));
  const rand = Math.max(Math.abs(x), Math.abs(z) - 6);
  const berg = weich(332, 470, rand) * weich(26, 90, d);
  h += berg * (34 + 60 * fbm(x / 160 + 9, z / 160 + 5, 4)) + weich(480, 1000, rand) * 70 * fbm(x / 300, z / 300, 3);
  // Flussbett, an den Furten flach
  const furt = 1 - weich(11, 26, Math.abs(Math.abs(z) - FURT_Z));
  const bett = misch(-3.2, -0.5, furt);
  return misch(Math.min(h, bett), h, weich(7, misch(21, 34, furt), d));
}

function platzHoehe(x, z) {
  const rand = Math.max(Math.abs(x), Math.abs(z));
  let h = 4 + (fbm(x / 90 + 3, z / 90 + 8, 3) - 0.5) * 26 * weich(75, 170, Math.abs(x));
  h += 9 * Math.exp(-(((z - 268) / 14) ** 2)) * (1 - weich(60, 130, Math.abs(x)));                 // Kugelfang
  h += 3.2 * Math.exp(-(((x + 46) / 11) ** 2 + ((z + 120) / 16) ** 2));                             // Übungshügel
  h += weich(240, 420, rand) * (30 + 60 * fbm(x / 150, z / 150, 4));
  return h;
}

export class Gelaende {
  constructor(art) {
    this.art = art;
    this.formel = art === 'tal' ? talHoehe : platzHoehe;
    this.H = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.H[j * N + i] = this.formel(i * ZELLE - HALB, j * ZELLE - HALB);
    this.wege = (art === 'tal' ? ALLE_WEGE() : [[[0, -300], [0, -200], [0, -60], [0, 60]], [[0, -190], [-46, -160], [-46, -80], [0, -50]]]).map((p) => this.#kurve(p));
    this.#strassenGlaetten();
  }
  #kurve(p) {
    const c = new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    return c.getSpacedPoints(Math.ceil(c.getLength() / 2));
  }
  #strassenGlaetten() {
    const nah = new Float32Array(N * N).fill(99), zu = new Float32Array(N * N), R = 24;
    for (const w of this.wege) {
      const roh = w.map((p) => this.hoehe(p.x, p.z));
      w.forEach((p, i) => {
        let s = 0, n = 0;
        for (let k = -6; k <= 6; k++) { const v = roh[klemme(i + k, 0, roh.length - 1)]; s += v; n++; }
        const h = s / n, i0 = Math.max(0, Math.floor((p.x - R + HALB) / ZELLE)), i1 = Math.min(N - 1, Math.ceil((p.x + R + HALB) / ZELLE));
        const j0 = Math.max(0, Math.floor((p.z - R + HALB) / ZELLE)), j1 = Math.min(N - 1, Math.ceil((p.z + R + HALB) / ZELLE));
        for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
          const d = Math.hypot(k * ZELLE - HALB - p.x, j * ZELLE - HALB - p.z), q = j * N + k;
          if (d < nah[q]) { nah[q] = d; zu[q] = h; }
        }
      });
    }
    for (let q = 0; q < N * N; q++) {
      if (nah[q] >= R) continue;
      if (this.art === 'tal') { // Flussbett bleibt erhalten
        const x = (q % N) * ZELLE - HALB, z = ((q / N) | 0) * ZELLE - HALB;
        if (Math.abs(x - flussX(z)) < 36) continue;
      }
      this.H[q] = misch(zu[q], this.H[q], weich(4, R, nah[q]));
    }
  }
  /** Höhe exakt auf den Dreiecken, die auch gezeichnet werden: nichts sinkt ein, nichts schwebt. */
  hoehe(x, z) {
    const u = klemme((x + HALB) / ZELLE, 0, N - 1.0001), v = klemme((z + HALB) / ZELLE, 0, N - 1.0001);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * N + i, H = this.H;
    return a + b <= 1 ? H[q] + (H[q + 1] - H[q]) * a + (H[q + N] - H[q]) * b
      : H[q + N + 1] + (H[q + N] - H[q + N + 1]) * (1 - a) + (H[q + 1] - H[q + N + 1]) * (1 - b);
  }
  normale(x, z, aus = new THREE.Vector3()) {
    const e = 1.4;
    return aus.set(this.hoehe(x - e, z) - this.hoehe(x + e, z), 2 * e, this.hoehe(x, z - e) - this.hoehe(x, z + e)).normalize();
  }

  /** Wege, Wald und Felder als Maske malen: R = Weg, G = Wald, B = Feld. */
  #maskeMalen() {
    const c = document.createElement('canvas'); c.width = c.height = MASKE;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, MASKE, MASKE);
    g.setTransform(MASKE / GROESSE, 0, 0, MASKE / GROESSE, MASKE / 2, MASKE / 2);
    g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
    const tal = this.art === 'tal';
    if (tal) {
      for (const s of [1, -1]) {
        for (const [x, z, rx, rz, w] of WAELDER) for (const [m, a] of [[1.12, 0.35], [1, 0.4], [0.85, 0.35]]) {
          g.fillStyle = `rgba(0,255,0,${a})`; g.beginPath(); g.ellipse(x * s, z * s, rx * m, rz * m, w, 0, 7); g.fill();
        }
        for (const [x, z, b, t, w, art] of FELDER) {
          g.save(); g.translate(x * s, z * s); g.rotate(w);
          g.fillStyle = art === 'acker' ? 'rgb(0,0,255)' : art === 'stoppel' ? 'rgb(0,0,160)' : 'rgb(0,0,80)'; g.fillRect(-b / 2, -t / 2, b, t); g.restore();
        }
      }
      for (const [r, a] of [[46, 0.18], [38, 0.25]]) { g.fillStyle = `rgba(255,0,0,${a})`; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
      for (const s of [1, -1]) { g.fillStyle = 'rgba(255,0,0,.5)'; g.beginPath(); g.arc(288 * s, 0, 26, 0, 7); g.fill(); }
    } else { g.fillStyle = 'rgba(255,0,0,.6)'; g.fillRect(-34, -224, 68, 40); g.fillStyle = 'rgba(0,0,255,.5)'; g.fillRect(-48, 60, 96, 190); }
    this.wege.forEach((w, i) => {
      for (const [b, a] of [[i < 3 ? 13 : 8, 0.22], [i < 3 ? 8.5 : 5.5, 0.4], [i < 3 ? 6.5 : 4, 0.55]]) {
        g.strokeStyle = `rgba(255,0,0,${a})`; g.lineWidth = b; g.beginPath(); w.forEach((p, k) => (k ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z))); g.stroke();
      }
    });
    this.maske = g.getImageData(0, 0, MASKE, MASKE).data;
  }
  maskeBei(x, z) {
    const i = klemme(((x + HALB) / GROESSE) * MASKE, 0, MASKE - 1) | 0, j = klemme(((z + HALB) / GROESSE) * MASKE, 0, MASKE - 1) | 0;
    return (j * MASKE + i) * 4;
  }
  untergrund(x, z) {
    const h = this.hoehe(x, z);
    if (this.art === 'tal' && h < 0.05 && !(Math.abs(x) < BRUECKE.halb && Math.abs(z) < BRUECKE.breite)) return 'wasser';
    const q = this.maskeBei(x, z), m = this.maske;
    return m[q] > 120 ? 'weg' : m[q + 1] > 120 ? 'wald' : m[q + 2] > 140 ? 'feld' : 'gras';
  }

  /** Schlagschatten der Hügel einmalig vorberechnen. */
  #hangschatten(sonne) {
    const S = (this.S = new Float32Array(N * N)), lx = sonne.x, lz = sonne.z, ly = sonne.y;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * ZELLE - HALB, z = j * ZELLE - HALB; let y = this.H[j * N + i] + 0.4, licht = 1;
      for (let s = 5; s < 170; s += s < 40 ? 5 : 10) {
        const px = x + lx * s, pz = z + lz * s;
        const h = Math.abs(px) < HALB && Math.abs(pz) < HALB ? this.hoehe(px, pz) : this.formel(px, pz) * 0.4;
        licht = Math.min(licht, klemme(1 + ((y + ly * s - h) / s) * 14, 0, 1));
        if (licht <= 0) break;
      }
      S[j * N + i] = licht;
    }
  }
  licht(x, z) {
    const u = klemme((x + HALB) / ZELLE, 0, N - 1.001), v = klemme((z + HALB) / ZELLE, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * N + i, S = this.S;
    return misch(misch(S[q], S[q + 1], a), misch(S[q + N], S[q + N + 1], a), b);
  }

  async farbenBacken(sonne, px, atmen) {
    this.#maskeMalen(); this.#hangschatten(sonne);
    await atmen();
    const c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d'), bild = g.createImageData(px, px), D = bild.data, tal = this.art === 'tal', m = this.maske;
    const n1 = new Float32Array(px), schritt = GROESSE / px;
    for (let j = 0; j < px; j++) {
      const z = (j + 0.5) * schritt - HALB, fx = flussX(z);
      if (j % 128 === 0) await atmen();
      for (let i = 0; i < px; i++) {
        const x = (i + 0.5) * schritt - HALB;
        const gross = rauschen(x / 34 + 50, z / 34 + 50), mittel = rauschen(x / 7 + 9, z / 7 + 9), fein = rauschen(x * 1.3, z * 1.3);
        const h = this.hoehe(x, z);
        const st = Math.abs(this.hoehe(x + 1.5, z) - h) + Math.abs(this.hoehe(x, z + 1.5) - h);
        const t = klemme(gross * 0.75 + mittel * 0.4 - 0.1, 0, 1);
        let r = misch(74, 128, t), G = misch(88, 118, t), b = misch(40, 58, t);
        const q = this.maskeBei(x, z);
        const weg = m[q] / 255, wald = m[q + 1] / 255, feld = m[q + 2];
        if (feld > 60) {
          if (feld > 200) { const f = 0.8 + 0.2 * Math.sin((x * 0.99 + z * 0.12) * 5.2); r = 96 * f; G = 72 * f; b = 48 * f; }
          else if (feld > 120) { const f = 0.88 + 0.12 * Math.sin((z * 0.99 - x * 0.15) * 4.1); r = 168 * f; G = 138 * f; b = 74 * f; }
          else { r = 98; G = 116; b = 52; }
        }
        if (wald > 0) { const w = klemme(wald * 1.1, 0, 0.92); r = misch(r, 66 + mittel * 28, w); G = misch(G, 58 + mittel * 16, w); b = misch(b, 34, w); }
        const erde = klemme((st - 0.72 + (mittel - 0.5) * 0.5) * 2.6, 0, 1);
        r = misch(r, 118, erde); G = misch(G, 98, erde); b = misch(b, 74, erde);
        if (weg > 0.1) {
          const w = klemme((weg - 0.18 + (mittel - 0.5) * 0.35) * 2.1, 0, 1), spur = 0.92 + fein * 0.16;
          r = misch(r, 150 * spur, w); G = misch(G, 124 * spur, w); b = misch(b, 90 * spur, w);
        }
        if (tal) {
          const ufer = 1 - weich(0.2, 2.2, h + (mittel - 0.5));
          if (ufer > 0 && Math.abs(x - fx) < 45) { r = misch(r, 112, ufer); G = misch(G, 98, ufer); b = misch(b, 72, ufer); }
        }
        const S = this.licht(x, z), k = 0.86 + fein * 0.28, p = (j * px + i) * 4;
        D[p] = r * k * misch(0.56, 1.06, S); D[p + 1] = G * k * misch(0.6, 1.02, S); D[p + 2] = b * k * misch(0.82, 0.95, S); D[p + 3] = 255;
      }
    }
    g.putImageData(bild, 0, 0);
    this.farbBild = c;
    const T = (this.farbe = new THREE.CanvasTexture(c)); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 8; T.flipY = false;
  }

  /** Netz in Kacheln, damit außerhalb des Bildes nichts gezeichnet wird. */
  netz() {
    const gruppe = new THREE.Group(), KACHEL = 35, r = wuerfel(5);
    const detail = malTextur(512, 512, (g, b, h) => {
      const d = g.createImageData(b, h);
      for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) {
        const v = 158 + (rauschenKachel(i / 8, j / 8, 64) - 0.5) * 46 + (rauschenKachel(i / 2, j / 2, 256) - 0.5) * 62 + (r() - 0.5) * 34, p = (j * b + i) * 4;
        d.data[p] = d.data[p + 1] = d.data[p + 2] = v; d.data[p + 3] = 255;
      }
      g.putImageData(d, 0, 0);
      for (let i = 0; i < 1500; i++) { g.strokeStyle = r() > 0.5 ? 'rgba(225,225,215,.22)' : 'rgba(50,50,45,.25)'; g.lineWidth = 1 + r(); const x = r() * b, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 9, y - 4 - r() * 12); g.stroke(); }
    }, { farbe: false });
    detail.anisotropy = 8;
    const relief = malTextur(256, 256, (g, b, h) => {
      const H = (i, j) => rauschenKachel(i / 8, j / 8, 32) * 1.6 + rauschenKachel(i / 2, j / 2, 128) * 0.7, d = g.createImageData(b, h);
      for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) {
        const dx = H(i - 1, j) - H(i + 1, j), dy = H(i, j - 1) - H(i, j + 1), l = 1 / Math.hypot(dx, dy, 1), p = (j * b + i) * 4;
        d.data[p] = (dx * l * 0.5 + 0.5) * 255; d.data[p + 1] = (dy * l * 0.5 + 0.5) * 255; d.data[p + 2] = (l * 0.5 + 0.5) * 255; d.data[p + 3] = 255;
      }
      g.putImageData(d, 0, 0);
    }, { farbe: false });
    relief.repeat.set(170, 170);
    const einbau = (mat) => {
      mat.onBeforeCompile = (s) => {
        s.uniforms.detail = { value: detail };
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D detail;')
          .replace('#include <map_fragment>', `#include <map_fragment>
            float d1 = texture2D(detail, vMapUv * 190.0).r, d2 = texture2D(detail, vMapUv.yx * 47.0).r, d3 = texture2D(detail, vMapUv * 11.0).r;
            diffuseColor.rgb *= 0.42 + d1 * 0.42 + d2 * 0.36 + d3 * 0.2;`);
      };
      return mat;
    };
    this.matFein = einbau(new THREE.MeshStandardMaterial({ map: this.farbe, normalMap: relief, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.97, envMapIntensity: 0.55 }));
    this.matEinfach = einbau(new THREE.MeshLambertMaterial({ map: this.farbe }));
    this.kacheln = [];
    const v = new THREE.Vector3();
    for (let kj = 0; kj < (N - 1) / KACHEL; kj++) for (let ki = 0; ki < (N - 1) / KACHEL; ki++) {
      const P = [], NO = [], U = [], I = [], K = KACHEL + 1;
      for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
        const gi = ki * KACHEL + i, gj = kj * KACHEL + j, x = gi * ZELLE - HALB, z = gj * ZELLE - HALB;
        P.push(x, this.H[gj * N + gi], z); this.normale(x, z, v); NO.push(v.x, v.y, v.z); U.push(gi / (N - 1), gj / (N - 1));
        if (i < KACHEL && j < KACHEL) { const q = j * K + i; I.push(q, q + K, q + 1, q + 1, q + K, q + K + 1); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(NO, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeBoundingSphere();
      const netz = new THREE.Mesh(geo, this.matFein); netz.receiveShadow = true; netz.matrixAutoUpdate = false; gruppe.add(netz); this.kacheln.push(netz);
    }
    gruppe.add(this.#umland());
    return gruppe;
  }
  #umland() {
    const S = 25, M = 72, P = [], C = [], I = [], f = new THREE.Color(), f2 = new THREE.Color();
    for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) {
      const x = (i - M / 2) * S, z = (j - M / 2) * S, innen = Math.max(Math.abs(x), Math.abs(z)) <= 325;
      const h = innen ? this.hoehe(x, z) - 6 : this.formel(x, z) - (Math.max(Math.abs(x), Math.abs(z)) <= 351 ? 0.5 : 0);
      P.push(x, h, z);
      f.setRGB(0.15, 0.165, 0.055).lerp(f2.setRGB(0.05, 0.065, 0.03), klemme(fbm(x / 80, z / 80, 3) * 2.4 - 0.7, 0, 1)).lerp(f2.setRGB(0.19, 0.15, 0.11), weich(70, 150, h));
      C.push(f.r, f.g, f.b);
      if (i < M && j < M) {
        const cx = x + S / 2, cz = z + S / 2; if (Math.max(Math.abs(cx), Math.abs(cz)) < 325) continue;
        const q = j * (M + 1) + i; I.push(q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  }
  naesse(ja) { this.matFein.roughness = ja ? 0.62 : 0.97; for (const m of [this.matFein, this.matEinfach]) m.color.setScalar(ja ? 0.72 : 1); }
  grafik(einfach) { for (const k of this.kacheln) k.material = einfach ? this.matEinfach : this.matFein; }
}
