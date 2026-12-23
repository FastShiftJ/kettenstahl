// Dorf, Brücke, Mauern und Felsen: feste Deckung mit Kollision.
import * as THREE from '../../lib/three.module.min.js';
import { Baukasten, malTextur, wuerfel, rauschen, klemme } from '../hilfen.js';
import { BRUECKE, flussX } from './gelaende.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function texturen() {
  const r = wuerfel(99);
  const koernig = (g, b, h, st) => { const d = g.getImageData(0, 0, b, h); for (let i = 0; i < d.data.length; i += 4) { const v = (r() - 0.5) * st; d.data[i] += v; d.data[i + 1] += v; d.data[i + 2] += v; } g.putImageData(d, 0, 0); };
  const putz = malTextur(256, 256, (g, b, h) => {
    g.fillStyle = '#dcd6ca'; g.fillRect(0, 0, b, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '90,80,66' : '245,240,230'},${0.04 + r() * 0.06})`; g.beginPath(); g.ellipse(r() * b, r() * h, 8 + r() * 42, 5 + r() * 22, r() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 9; i++) { const x = r() * b, y = r() * h; g.fillStyle = 'rgba(140,100,76,.35)'; g.fillRect(x, y, 10 + r() * 22, 5 + r() * 9); }
    koernig(g, b, h, 20);
  });
  const ziegel = malTextur(256, 256, (g, b, h) => {
    g.fillStyle = '#6d6260'; g.fillRect(0, 0, b, h);
    for (let j = 0; j < 16; j++) for (let i = -1; i < 16; i++) { const v = 150 + r() * 80; g.fillStyle = `rgb(${v},${v * 0.93},${v * 0.9})`; g.beginPath(); g.roundRect(i * 16 + (j % 2) * 8 + 1, j * 16 + 1, 14, 17, 5); g.fill(); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(i * 16 + (j % 2) * 8, j * 16, 16, 3); }
    koernig(g, b, h, 22);
  });
  const stein = malTextur(256, 256, (g, b, h) => {
    g.fillStyle = '#6b665e'; g.fillRect(0, 0, b, h);
    for (let j = 0; j < 8; j++) for (let x = -20; x < b;) { const w = 22 + r() * 30, v = 135 + r() * 70; g.fillStyle = `rgb(${v},${v * 0.96},${v * 0.88})`; g.beginPath(); g.roundRect(x + (j % 2) * 12, j * 32 + 1.5, w - 3, 29, 6); g.fill(); x += w; }
    koernig(g, b, h, 34);
  });
  const holz = malTextur(256, 256, (g, b, h) => {
    for (let i = 0; i < 12; i++) { const v = 130 + r() * 70; g.fillStyle = `rgb(${v},${v * 0.92},${v * 0.82})`; g.fillRect(i * 21.33, 0, 21.4, h); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(i * 21.33, 0, 1.6, h); }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(40,30,20,${r() * 0.2})`; g.fillRect(r() * b, r() * h, 1, 14 + r() * 60); }
    koernig(g, b, h, 16);
  });
  return { putz, ziegel, stein, holz };
}

export class Bauten {
  constructor(karte) {
    this.k = karte; this.r = wuerfel(2024);
    this.bk = { putz: new Baukasten(0.25), dach: new Baukasten(0.4), stein: new Baukasten(0.3), holz: new Baukasten(0.35), glas: new Baukasten(), licht: new Baukasten(), fels: new Baukasten(0.2) };
  }
  hindernis(x, z, hx, hz, rot, y0, y1, art) {
    this.k.hindernisse.push({ x, z, hx, hz, rot, cos: Math.cos(rot), sin: Math.sin(rot), y0, y1, r: Math.hypot(hx, hz), art });
  }
  bodenUnter(x, z, hx, hz, rot) {
    let lo = 1e9, hi = -1e9; const c = Math.cos(rot), s = Math.sin(rot);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const h = this.k.hoehe(x + a * hx * c + b * hz * s, z - a * hx * s + b * hz * c); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return [lo, hi];
  }

  haus(x, z, rot, { b = 8, t = 10, h = 4.6, dach = 3.4, putz = 0xffffff, ziegel = 0xa8553a, holzbau = false, fachwerk = false, tor = false } = {}) {
    const { bk, r } = this, [lo, hi] = this.bodenUnter(x, z, b / 2, t / 2, rot), y = hi + 0.25;
    const basis = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z);
    for (const n in bk) bk[n].basis = basis;
    const wand = holzbau ? bk.holz : bk.putz, X = b / 2, Z = t / 2;
    bk.stein.kasten(b + 0.24, y - lo + 1.1, t + 0.24, 0, -(y - lo + 1.1) / 2 + 0.5, 0, 0xa39c90);
    wand.kasten(b, h, t, 0, h / 2, 0, putz);
    const m = (p) => p.applyMatrix4(basis);
    for (const s of [1, -1]) { const a = m(V(-X * s, h, Z * s)), c = m(V(X * s, h, Z * s)), d = m(V(0, h + dach, Z * s)); wand.dreieck(a, c, d, putz); }
    // Dachflächen mit Überstand und Dicke
    const lang = Math.hypot(X, dach), nei = Math.atan2(dach, X), ue = 0.55;
    for (const s of [1, -1]) bk.dach.kasten(lang + ue, 0.2, t + 1.1, s * (X / 2 + (ue / 2) * Math.cos(nei)), h + dach / 2 - (ue / 2) * Math.sin(nei) + 0.12, 0, ziegel, { rz: -s * nei });
    bk.dach.kasten(0.42, 0.2, t + 1.14, 0, h + dach + 0.16, 0, ziegel);
    if (!holzbau) { const cz = (r() - 0.5) * t * 0.5; bk.stein.kasten(0.8, 2.2, 0.8, X * 0.4, h + dach * 0.75 + 0.6, cz, 0x9b8272); bk.stein.kasten(1, 0.22, 1, X * 0.4, h + dach * 0.75 + 1.75, cz, 0x8c867c); }
    if (fachwerk) {
      const f = 0x5a4231;
      for (const s of [1, -1]) {
        for (const yy of [0.2, h * 0.5, h - 0.12]) { bk.holz.kasten(0.12, 0.22, t + 0.1, s * (X + 0.02), yy, 0, f); bk.holz.kasten(b + 0.1, 0.22, 0.12, 0, yy, s * (Z + 0.02), f); }
        for (let zz = -Z + 0.1; zz <= Z; zz += (t - 0.2) / Math.round(t / 2.4)) bk.holz.kasten(0.12, h, 0.2, s * (X + 0.02), h / 2, zz, f);
        bk.holz.kasten(0.2, dach * 0.92, 0.12, 0, h + dach * 0.46, s * (Z + 0.02), f);
      }
    }
    const fenster = (fx, fy, fz, ry, gross = 1) => {
      const an = r() < 0.36, ziel = an ? bk.licht : bk.glas, w = 0.95 * gross, hh = 1.2 * gross, c = Math.cos(ry), s = Math.sin(ry);
      bk.holz.kasten(w + 0.24, hh + 0.24, 0.1, fx, fy, fz, 0xd8cfc0, { ry });
      ziel.kasten(w, hh, 0.1, fx + s * 0.03, fy, fz + c * 0.03, an ? 0xffb45c : 0x2b333c, { ry });
      bk.holz.kasten(0.07, hh, 0.12, fx + s * 0.035, fy, fz + c * 0.035, 0xcfc6b6, { ry }); bk.holz.kasten(w, 0.07, 0.12, fx + s * 0.035, fy, fz + c * 0.035, 0xcfc6b6, { ry });
      if (!holzbau) for (const q of [1, -1]) bk.holz.kasten(0.5, hh + 0.1, 0.07, fx + c * q * (w / 2 + 0.36) + s * 0.03, fy, fz - s * q * (w / 2 + 0.36) + c * 0.03, 0x54634d, { ry });
    };
    const stock = h > 5.4 ? [1.65, 4.3] : [1.7];
    for (const yy of stock) for (const s of [1, -1]) {
      const n = Math.max(1, Math.round(t / 3.4));
      if (!holzbau) for (let i = 0; i < n; i++) fenster(s * (X + 0.02), yy, -Z + (t * (i + 0.5)) / n, s > 0 ? Math.PI / 2 : -Math.PI / 2);
      const n2 = Math.max(1, Math.round(b / 3.6));
      for (let i = 0; i < n2; i++) if (!(s > 0 && yy < 2 && i === (n2 >> 1)) && !(holzbau && n2 > 1)) fenster(-X + (b * (i + 0.5)) / n2, yy, s * (Z + 0.02), s > 0 ? 0 : Math.PI);
    }
    if (dach > 2.6) for (const s of [1, -1]) fenster(0, h + dach * 0.38, s * (Z + 0.03), s > 0 ? 0 : Math.PI, 0.75);
    const tw = tor ? 3.4 : 1.15, th = tor ? 3.2 : 2.2, tx = tor ? 0 : -X + (b * ((Math.max(1, Math.round(b / 3.6)) >> 1) + 0.5)) / Math.max(1, Math.round(b / 3.6));
    bk.holz.kasten(tw + 0.3, th + 0.15, 0.12, tx, th / 2, Z + 0.03, 0xc9bfae); bk.holz.kasten(tw, th, 0.16, tx, th / 2, Z + 0.04, tor ? 0x7a4c33 : 0x5d4a3a);
    if (!tor) bk.stein.kasten(1.9, 0.5, 1, tx, -0.1, Z + 0.5, 0xb0a99c);
    for (const n in bk) bk[n].basis = null;
    this.hindernis(x, z, X + 0.1, Z + 0.1, rot, lo - 2, y + h + dach * 0.25, 'haus');
    this.hindernis(x, z, X * 0.55, Z, rot, y + h, y + h + dach * 0.75, 'dach');
  }

  turm(x, z) {
    const { bk } = this, [lo, hi] = this.bodenUnter(x, z, 3, 3, 0), y = hi;
    const B = new THREE.Matrix4().makeTranslation(x, y, z); for (const n in bk) bk[n].basis = B;
    bk.stein.kasten(6.4, 2 + (y - lo), 6.4, 0, 1 - (y - lo) / 2, 0, 0xa9a194, { fase: 0.2 });
    bk.putz.kasten(5.6, 12, 5.6, 0, 7.5, 0, 0xe9dcc4); bk.holz.kasten(6.1, 0.4, 6.1, 0, 13.4, 0, 0x6a4f3a);
    for (const s of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) bk.holz.kasten(0.35, 2.2, 0.35, s[0] * 2.6, 14.6, s[1] * 2.6, 0x6a4f3a);
    bk.stein.kasten(1.1, 1.1, 1.1, 0, 14.4, 0, 0x8d7440, { fase: 0.25 }); // Glocke
    bk.dach.geometrie(new THREE.ConeGeometry(4.7, 5.2, 4, 1).rotateY(Math.PI / 4).toNonIndexed(), bk.dach.lage(0, 18.2, 0), 0x6d4b41);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, s = Math.sin(a), c = Math.cos(a);
      bk.licht.rohr(1.05, 1.05, 0.12, s * 2.83, 11.4, c * 2.83, 0xffd9a0, { achse: 'z', seiten: 20, ry: a });
      bk.holz.kasten(0.12, 0.8, 0.1, s * 2.93, 11.7, c * 2.93, 0x2a2420, { ry: a }); bk.holz.kasten(0.12, 0.6, 0.1, s * 2.93 + c * 0.22, 11.4, c * 2.93 - s * 0.22, 0x2a2420, { ry: a, rz: 1.4 });
      bk.glas.kasten(0.8, 1.7, 0.1, s * 2.82, 6.4, c * 2.82, 0x2b333c, { ry: a });
    }
    for (const n in bk) bk[n].basis = null;
    this.hindernis(x, z, 3.2, 3.2, 0, lo - 2, y + 20, 'haus');
  }

  bruecke() {
    const { bk } = this, H = BRUECKE.hoehe, L = BRUECKE.halb, W = BRUECKE.breite, f = 0xb3a998;
    const s = new THREE.Shape([[-L, -4.5], [L, -4.5], [L, H], [-L, H]].map((p) => new THREE.Vector2(...p)));
    for (const x of [-7.4, 7.4]) { const p = new THREE.Path(); p.moveTo(x - 5.6, -4.4); p.lineTo(x - 5.6, -0.6); p.absellipse(x, -0.6, 5.6, 3.1, Math.PI, 0, true); p.lineTo(x + 5.6, -4.4); p.lineTo(x - 5.6, -4.4); s.holes.push(p); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 2 * W + 0.8, bevelEnabled: false, curveSegments: 14 });
    g.attributes.uv.array.forEach((v, i, a) => (a[i] = v * 0.3));
    bk.stein.geometrie(g, new THREE.Matrix4().makeTranslation(0, 0, -W - 0.4), f);
    for (const z of [1, -1]) {
      bk.stein.kasten(2 * L, 0.95, 0.5, 0, H + 0.45, z * (W + 0.15), f, { fase: 0.06 }); bk.stein.kasten(2 * L + 0.2, 0.18, 0.72, 0, H + 1, z * (W + 0.15), 0xc4bbaa);
      this.hindernis(0, z * (W + 0.25), L, 0.35, 0, -4, H + 1.05, 'stein');
      for (const x of [-L, L]) { bk.stein.kasten(1.1, 2.2, 1.1, x, H + 0.6, z * (W + 0.3), 0xa89e8d, { fase: 0.1 }); bk.licht.kasten(0.4, 0.45, 0.4, x, H + 2, z * (W + 0.3), 0xffc477); this.hindernis(x, z * (W + 0.3), 0.6, 0.6, 0, -4, H + 1.8, 'stein'); }
    }
  }

  mauer(x1, z1, x2, z2, h = 1.35) {
    const l = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(l / 3)), rot = Math.atan2(-(z2 - z1), x2 - x1), s = l / n;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, x = x1 + (x2 - x1) * u, z = z1 + (z2 - z1) * u, [lo, hi] = this.bodenUnter(x, z, s / 2, 0.3, rot), y = (lo + hi) / 2;
      const hh = h * (0.92 + this.r() * 0.14);
      this.bk.stein.kasten(s + 0.04, hh + hi - lo + 0.8, 0.6, x, y + hh / 2 - 0.3, z, 0xa69e90, { ry: rot }); this.bk.stein.kasten(s + 0.06, 0.16, 0.78, x, y + hh + (hi - lo) / 2 + 0.12, z, 0xb7afa0, { ry: rot });
      this.hindernis(x, z, s / 2, 0.38, rot, lo - 2, y + hh + 0.2, 'stein');
    }
  }

  fels(x, z, g) {
    const r = this.r, rot = r() * 6.28, sx = g * (0.85 + r() * 0.5), sz = g * (0.7 + r() * 0.4), sy = g * (0.62 + r() * 0.35), y = this.k.hoehe(x, z), o = r() * 90;
    const geo = new THREE.IcosahedronGeometry(1, 2), P = geo.attributes.position, v = V();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      const k = 0.78 + 0.42 * rauschen(v.x * 1.7 + o, v.y * 1.7 + v.z * 1.3 + o); v.multiplyScalar(k);
      v.y = Math.min(v.y, 0.72 + 0.1 * rauschen(v.x * 3 + o, v.z * 3)); v.x = klemme(v.x, -0.86, 0.86); P.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const L = this.k.gelaende.licht(x, z);
    this.bk.fels.geometrie(geo, new THREE.Matrix4().compose(V(x, y + sy * 0.12, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0)), V(sx, sy, sz)), 0xffffff, (f, p) => {
      const moos = klemme(p.y * 1.6 - 0.35 + rauschen(p.x * 4 + o, p.z * 4) * 0.5, 0, 1);
      f.setRGB(0.27, 0.245, 0.22).lerp(new THREE.Color(0.16, 0.18, 0.075), moos * 0.8).multiplyScalar((0.75 + 0.25 * L) * (p.y < -0.2 ? 0.6 : 1));
    });
    this.hindernis(x, z, sx * 0.8, sz * 0.8, rot, y - 3, y + sy * 0.8, 'fels');
  }

  fertig() {
    const T = texturen(), gruppe = new THREE.Group();
    const M = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.6, ...o });
    const mat = { putz: M({ map: T.putz }), dach: M({ map: T.ziegel, roughness: 0.8 }), stein: M({ map: T.stein }), holz: M({ map: T.holz }), glas: M({ roughness: 0.18, metalness: 0.3, envMapIntensity: 1.3 }), licht: new THREE.MeshBasicMaterial({ vertexColors: true }), fels: M({ map: T.putz, roughness: 0.95 }) };
    for (const n in this.bk) { if (!this.bk[n].p.length) continue; const m = new THREE.Mesh(this.bk[n].bauen(), mat[n]); m.castShadow = n !== 'glas' && n !== 'licht'; m.receiveShadow = true; m.matrixAutoUpdate = false; gruppe.add(m); }
    return gruppe;
  }
}

export function talBebauen(b) {
  const w = [0xf0e2c8, 0xe6d9d0, 0xdfe0d4, 0xf2d9b4, 0xd9cdbf], z = [0xa8553a, 0x8f4a38, 0x7d5148, 0xb0643f];
  // [x, z, Drehung, Optionen] – jede Uferseite hat dieselbe Deckung, aber ein eigenes Gesicht
  const haeuser = [
    [-37, -15, 0.05, { b: 8, t: 9, h: 4.6, fachwerk: 1 }], [-38, 16, -0.06, { b: 9, t: 8, h: 6.6, dach: 3 }], [-64, -14, 0.1, { b: 8.5, t: 11, h: 4.4 }],
    [-66, 15, 1.52, { b: 8, t: 10, h: 6.4, fachwerk: 1 }], [-38, -36, 1.4, { b: 7.5, t: 9, h: 4.4 }], [-66, -38, 0.2, { b: 8, t: 8.5, h: 4.5, fachwerk: 1 }],
    [-38, 38, 0.3, { b: 8, t: 10, h: 4.6 }], [-70, 38, -0.2, { b: 7.5, t: 9, h: 4.3 }], [-86, 12, 0.02, { b: 7, t: 8, h: 4.2, fachwerk: 1 }],
    [-196, 74, 0.35, { b: 10, t: 17, h: 5, dach: 4.4, holzbau: true, tor: true, putz: 0x9c6b4c }], [-176, 82, -0.6, { b: 8, t: 9, h: 4.5 }], [-205, 50, 1.2, { b: 6, t: 8, h: 3.4, dach: 2.4, holzbau: true, tor: true, putz: 0x8f7a5e }],
  ];
  haeuser.forEach(([x, zz, r, o], i) => { b.haus(x, zz, r, { putz: w[i % 5], ziegel: z[i % 4], ...o }); b.haus(-x, -zz, r + Math.PI, { putz: w[(i + 2) % 5], ziegel: z[(i + 1) % 4], ...o }); });
  b.turm(-24, -27); b.haus(24, 27, 0.02, { b: 7, t: 7, h: 9, dach: 3.6, fachwerk: true, putz: 0xf0d9b8, ziegel: 0x7a4438 });
  b.bruecke();
  for (const s of [1, -1]) {
    const m = (a, c, d, e, h) => b.mauer(a * s, c * s, d * s, e * s, h);
    m(-26, 9, -26, 20); m(-49, -27, -34, -27); m(-80, -8, -80, -26); m(-92, 22, -78, 22); m(-94, -20, -94, -8); m(-60, 28, -60, 48); m(-28, 28, -20, 28);
    m(-170, 60, -170, 74); m(-212, 62, -212, 84); m(-126, 8, -114, 8); m(-150, -20, -138, -23); m(-54, -172, -44, -172); m(-52, 170, -42, 172); m(-246, 18, -246, 32); m(-248, -34, -246, -20);
    // Felsen entlang der drei Wege
    for (const [x, zz, g] of [[-122, -192, 3], [-88, -164, 2.8], [-60, -206, 3.2], [-38, -168, 2.4], [-150, -128, 2.6], [-206, -84, 2.9], [-226, -132, 2.6], [-120, 98, 3], [-152, 128, 3.4], [-192, 118, 2.6], [-84, 138, 3], [-62, 158, 2.6], [-100, 186, 3.3], [-40, 198, 2.8], [-56, 104, 3], [-34, 82, 2.6], [-104, -84, 3.2], [-72, -86, 2.6], [-40, -92, 2.8], [-138, 30, 2.4], [-162, -58, 2.7], [-205, 4, 2.8], [-196, -34, 2.6], [-236, 90, 3], [-28, 128, 2.4], [-30, -128, 2.6], [-178, 178, 3.4], [-232, 190, 3], [-84, 224, 3.2], [-140, 236, 3.4], [-250, -150, 3]]) if (Math.abs(x * s - flussX(zz * s)) > 21) b.fels(x * s, zz * s, g);
  }
}

export function platzBebauen(b) {
  b.haus(-52, -205, 0.1, { b: 9, t: 14, h: 4.6, holzbau: true, tor: true, putz: 0x8f7a5e, ziegel: 0x6d5a50 });
  b.haus(50, -196, -0.2, { b: 8, t: 10, h: 4.6, fachwerk: true });
  b.mauer(26, -90, 26, -72); b.mauer(-22, -40, -8, -40);
  for (const [x, z, g] of [[60, -120, 3], [-70, -60, 3], [66, 40, 3.2], [-64, 130, 3], [44, 160, 2.6]]) b.fels(x, z, g);
}
