// Sichtbare Panzermodelle. Die Grundform entsteht aus denselben Platten, gegen die Granaten gerechnet werden.
import * as THREE from '../../lib/three.module.min.js';
import { Baukasten, malTextur, rauschenKachel, wuerfel, grad } from '../hilfen.js';
import { TEAMS, PANZER } from '../daten.js';
import { panzerKoerper } from '../schaden.js';

const STAHL = 0x4a4742, GUMMI = 0x1f1d1b, DUNKEL = 0x35322d, HOLZ = 0x8a6a48, PLANE = 0x8c8264;
const speicher = {};

function lackTextur(team) {
  const [a, b, c] = TEAMS[team].lack.map((f) => [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16) / 255)), r = wuerfel(team * 7 + 3), mach = (relief) => malTextur(512, 512, (g, w, h) => {
    const d = g.createImageData(w, h), o = team * 31;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const p = (j * w + i) * 4, f1 = rauschenKachel(i / 64 + o, j / 64, 8) * 0.7 + rauschenKachel(i / 22, j / 22 + o, 512 / 22 | 0) * 0.3, f2 = rauschenKachel(i / 85.33 + 3, j / 85.33 + o, 6) * 0.75 + rauschenKachel(i / 16, j / 16, 32) * 0.25;
      const fein = rauschenKachel(i / 4, j / 4, 128), korn = r();
      if (relief) { const v = 128 + (fein - 0.5) * 70 + (korn - 0.5) * 30; d.data[p] = d.data[p + 1] = d.data[p + 2] = v; } else {
        const k = f1 > 0.56 ? b : f2 > 0.6 ? c : a, schmutz = Math.max(0, rauschenKachel(i / 32, j / 32, 16) * 0.6 + fein * 0.5 - 0.55) * 1.5, t = 0.93 + korn * 0.12;
        d.data[p] = (k[0] * (1 - schmutz) + 0.36 * schmutz) * 255 * t; d.data[p + 1] = (k[1] * (1 - schmutz) + 0.29 * schmutz) * 255 * t; d.data[p + 2] = (k[2] * (1 - schmutz) + 0.21 * schmutz) * 255 * t;
      }
      d.data[p + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    for (let i = 0; i < 70; i++) { g.strokeStyle = relief ? 'rgba(50,50,50,.7)' : r() > 0.5 ? 'rgba(30,24,18,.35)' : 'rgba(225,215,195,.25)'; g.lineWidth = 0.6 + r(); const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 34, y + (r() - 0.5) * 9); g.stroke(); }
  }, { farbe: !relief });
  return { map: mach(false), bump: mach(true) };
}

function kettenTextur() {
  return malTextur(64, 64, (g, b, h) => {
    g.fillStyle = '#24211e'; g.fillRect(0, 0, b, h); g.fillStyle = '#6a635a'; g.fillRect(3, 8, 58, 40); g.fillStyle = '#8f867a'; g.fillRect(3, 24, 58, 9); g.fillStyle = '#3b3731'; g.fillRect(3, 44, 58, 5); g.fillRect(28, 8, 8, 40);
  });
}

/** Umlauf der Kette: konvexe Hülle um alle Räder. */
function kettenGeometrie(L, x) {
  const P = [], rund = (z, y, r) => { for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; P.push([z + Math.cos(a) * r, y + Math.sin(a) * r]); } };
  rund(L.vorn[0], L.vorn[1], L.vorn[2] + 0.06); rund(L.hinten[0], L.hinten[1], L.hinten[2] + 0.06); rund(L.von, L.r + 0.06, L.r + 0.055); rund(L.bis, L.r + 0.06, L.r + 0.055);
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), halb = (l) => { const h = []; for (const p of l) { while (h.length > 1 && kr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const huelle = [...halb(P), ...halb([...P].reverse())], pos = [], uv = [], n = huelle.length, d = 0.09, b = L.breite / 2, V = (z, y, s) => new THREE.Vector3(x + s * b, y, z);
  const nr = huelle.map((p, i) => { const a = huelle[(i + n - 1) % n], c = huelle[(i + 1) % n], tz = c[0] - a[0], ty = c[1] - a[1], l = Math.hypot(tz, ty); return [ty / l, -tz / l]; });
  let u = 0; const quad = (a, c, e, f, uvs) => { for (const [p, q] of [[a, 0], [c, 1], [e, 2], [a, 0], [e, 2], [f, 3]]) { pos.push(p.x, p.y, p.z); uv.push(...uvs[q]); } };
  for (let i = 0; i < n; i++) {
    const p = huelle[i], q = huelle[(i + 1) % n], np = nr[i], nq = nr[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u2 = u + l / 0.17;
    const pi = [p[0] - np[0] * d, p[1] - np[1] * d], qi = [q[0] - nq[0] * d, q[1] - nq[1] * d];
    quad(V(p[0], p[1], -1), V(q[0], q[1], -1), V(q[0], q[1], 1), V(p[0], p[1], 1), [[0, u], [0, u2], [1, u2], [1, u]]);
    quad(V(pi[0], pi[1], 1), V(qi[0], qi[1], 1), V(qi[0], qi[1], -1), V(pi[0], pi[1], -1), [[0, u], [0, u2], [1, u2], [1, u]]);
    for (const s of [1, -1]) { const e = [V(p[0], p[1], s), V(q[0], q[1], s), V(qi[0], qi[1], s), V(pi[0], pi[1], s)], w = [[0, u], [0, u2], [0.15, u2], [0.15, u]]; if (s > 0) quad(e[0], e[1], e[2], e[3], w); else quad(e[3], e[2], e[1], e[0], [w[3], w[2], w[1], w[0]]); }
    u = u2;
  }
  // Länge auf ganze Glieder runden, sonst springt die Textur an der Naht
  const k = Math.round(u) / u; for (let i = 1; i < uv.length; i += 2) uv[i] *= k;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}

function radGeometrie(L) {
  const k = new Baukasten(), b = L.breite * 0.82;
  k.rohr(1, 1, b, 0, 0, 0, GUMMI, { achse: 'x', seiten: 18 }); k.rohr(0.8, 0.8, b + 0.03, 0, 0, 0, 0xd6d0c4, { achse: 'x', seiten: 18 }); k.rohr(0.56, 0.56, b + 0.045, 0, 0, 0, 0x8d877b, { achse: 'x', seiten: 14 }); k.rohr(0.24, 0.3, b + 0.14, 0, 0, 0, 0xc8c1b3, { achse: 'x', seiten: 10 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.rohr(0.07, 0.07, b + 0.075, 0, Math.cos(a) * 0.42, Math.sin(a) * 0.42, DUNKEL, { achse: 'x', seiten: 6 }); }
  return k.bauen();
}

const WEISS = 0xffffff, HELL = 0xe9e4da;
const bauplaene = {
  /** Flinkdorn: flacher Keil, kleiner Turm weit hinten, langes dünnes Rohr, Sensormast. */
  leicht(w, t, r, T, K) {
    w.koerper(K.unten, 0xb9b4aa, 0.02); w.koerper(K.oben, WEISS, 0.035);
    for (const s of [1, -1]) {
      w.kasten(0.46, 0.05, 4.2, s * 1.07, 0.93, -0.35, HELL); w.kasten(0.44, 0.05, 0.6, s * 1.07, 0.86, 2.2, HELL, { rx: 0.35 });
      w.kasten(0.16, 0.13, 0.12, s * 0.86, 1.0, 2.28, 0xfff1cf, { rx: -0.5 }); w.kasten(0.24, 0.2, 0.2, s * 0.86, 1.02, 2.18, DUNKEL);
      w.kasten(0.3, 0.24, 1.1, s * 1.08, 1.12, -1.4, 0xd8d2c4, { fase: 0.03 }); w.rohr(0.035, 0.035, 2, s * 1.24, 1.08, 0.5, STAHL, { achse: 'z', seiten: 6 });
      w.rohr(0.09, 0.11, 0.7, s * 0.55, 1.18, -2.45, STAHL, { achse: 'z', seiten: 10 }); w.rohr(0.06, 0.06, 0.04, s * 0.55, 1.18, -2.81, 0x080706, { achse: 'z', seiten: 10 });
    }
    for (let i = 0; i < 6; i++) w.kasten(1.1, 0.04, 0.09, 0, 1.32, -1.35 - i * 0.16, DUNKEL);
    w.kasten(0.5, 0.06, 0.4, 0.32, 1.3, 1.05, HELL, { fase: 0.02 }); w.kasten(0.3, 0.1, 0.08, 0.32, 1.37, 1.22, 0x20262b); w.kasten(1.5, 0.1, 0.06, 0, 1.12, 1.95, STAHL, { rx: -0.4 });
    w.kasten(0.6, 0.18, 0.35, -0.4, 1.0, -2.45, PLANE, { fase: 0.05 });
    t.koerper(K.turm, WEISS, 0.03); t.kasten(0.95, 0.24, 0.5, 0, 0.2, -1.25, HELL, { fase: 0.04 });
    t.rohr(0.24, 0.26, 0.1, -0.3, 0.54, -0.45, HELL, { seiten: 14 }); t.rohr(0.05, 0.06, 0.7, 0.42, 0.85, -0.7, STAHL, { seiten: 8 }); t.kasten(0.28, 0.2, 0.22, 0.42, 1.25, -0.7, DUNKEL, { fase: 0.03 }); t.kasten(0.2, 0.12, 0.02, 0.42, 1.25, -0.58, 0x7fb4c9);
    t.rohr(0.008, 0.012, 1.8, -0.62, 1.2, -0.95, DUNKEL, { seiten: 4 }); for (const s of [1, -1]) for (let i = 0; i < 3; i++) t.rohr(0.045, 0.045, 0.24, s * (0.8 + i * 0.05), 0.24, 0.3 - i * 0.13, STAHL, { achse: 'z', seiten: 7, rx: -0.5, ry: s * 0.4 });
    r.rohr(0.05, 0.055, T.rohr.l - 0.3, 0, 0, T.rohr.l / 2 + 0.1, HELL, { achse: 'z', seiten: 10 }); r.rohr(0.075, 0.075, 0.55, 0, 0, 1.6, HELL, { achse: 'z', seiten: 10 }); r.rohr(0.075, 0.065, 0.26, 0, 0, T.rohr.l - 0.13, STAHL, { achse: 'z', seiten: 10 });
  },
  /** Harrstein: klassischer Keilbug, achteckiger Turm mit seitlicher Kuppel und Staukorb. */
  mittel(w, t, r, T, K) {
    w.koerper(K.unten, 0xb5b0a6, 0.025); w.koerper(K.oben, WEISS, 0.045);
    for (const s of [1, -1]) {
      w.kasten(0.6, 0.06, 5.6, s * 1.32, 1.07, -0.1, HELL); w.kasten(0.6, 0.05, 0.62, s * 1.32, 0.95, 2.98, HELL, { rx: 0.42 }); w.kasten(0.58, 0.05, 0.5, s * 1.32, 0.98, -3.1, HELL, { rx: -0.35 });
      for (let i = 0; i < 4; i++) w.kasten(0.045, 0.5, 1.18, s * 1.62, 0.88, 1.75 - i * 1.24, i === 2 && s > 0 ? 0xbdb29b : HELL, { fase: 0.015 });
      w.kasten(0.42, 0.28, 1.5, s * 1.3, 1.24, -1.9, 0xded7c8, { fase: 0.03 }); w.kasten(0.44, 0.03, 0.05, s * 1.3, 1.4, -1.6, STAHL); w.kasten(0.44, 0.03, 0.05, s * 1.3, 1.4, -2.2, STAHL);
      w.rohr(0.1, 0.1, 0.12, s * 1.05, 1.42, 2.35, 0xfff1cf, { achse: 'z', seiten: 12 }); w.rohr(0.13, 0.12, 0.16, s * 1.05, 1.42, 2.26, DUNKEL, { achse: 'z', seiten: 12 });
      w.rohr(0.13, 0.13, 0.9, s * 0.72, 1.2, -3.15, STAHL, { achse: 'x', seiten: 10 }); w.kasten(0.06, 0.18, 0.2, s * 0.5, 0.82, 3.0, STAHL);
    }
    for (let i = 0; i < 9; i++) w.kasten(1.7, 0.05, 0.08, 0, 1.63, -1.55 - i * 0.14, DUNKEL);
    for (let i = 0; i < 5; i++) w.kasten(0.24, 0.1, 0.28, -0.6 + i * 0.3, 1.2 + 0.05, 2.86, STAHL, { rx: -0.65, fase: 0.02 });
    w.rohr(0.3, 0.32, 0.08, 0.55, 1.64, 1.4, HELL, { seiten: 16 }); w.kasten(0.34, 0.12, 0.1, 0.55, 1.7, 1.66, 0x20262b); w.rohr(0.04, 0.04, 2.3, -1.12, 1.66, 0.3, HOLZ, { achse: 'z', seiten: 6 }); w.rohr(0.05, 0.05, 2.6, 1.05, 1.65, -0.9, 0x5f5a52, { achse: 'z', seiten: 6 });
    t.koerper(K.turm, WEISS, 0.045); t.rohr(1.02, 1.1, 0.14, 0, 0.02, 0, DUNKEL, { seiten: 24 });
    t.rohr(0.36, 0.4, 0.34, 0.5, 0.92, -0.35, HELL, { seiten: 16 }); t.rohr(0.3, 0.34, 0.08, 0.5, 1.12, -0.35, WEISS, { seiten: 16 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; t.kasten(0.16, 0.09, 0.05, 0.5 + Math.sin(a) * 0.38, 0.96, -0.35 + Math.cos(a) * 0.38, 0x232c33, { ry: a }); }
    t.kasten(0.5, 0.07, 0.6, -0.45, 0.8, -0.3, HELL, { fase: 0.02 }); t.kasten(0.24, 0.2, 0.3, -0.45, 0.88, 0.55, HELL, { fase: 0.03 }); t.kasten(0.16, 0.1, 0.02, -0.45, 0.9, 0.71, 0x7fb4c9);
    t.kasten(1.7, 0.42, 0.55, 0, 0.36, -1.72, 0xd2cab8, { fase: 0.05 }); t.kasten(1.5, 0.16, 0.45, 0, 0.62, -1.72, PLANE, { fase: 0.06 });
    t.rohr(0.01, 0.016, 2.4, -0.85, 1.9, -1.2, DUNKEL, { seiten: 4 }); for (const s of [1, -1]) for (let i = 0; i < 3; i++) t.rohr(0.06, 0.06, 0.26, s * (1.12 + i * 0.05), 0.42, 0.45 - i * 0.16, STAHL, { achse: 'z', seiten: 8, rx: -0.5, ry: s * 0.5 });
    const l = T.rohr.l; r.rohr(0.075, 0.095, l - 0.5, 0, 0, l / 2, HELL, { achse: 'z', seiten: 12 }); r.rohr(0.13, 0.13, 0.75, 0, 0, l * 0.56, WEISS, { achse: 'z', seiten: 12 }); r.rohr(0.12, 0.13, 0.42, 0, 0, l - 0.21, STAHL, { achse: 'z', seiten: 12 }); r.kasten(0.3, 0.1, 0.14, 0, 0, l - 0.2, STAHL);
  },
  /** Grollwart: kantiger Klotz mit Schürzen, Stufenbug, Schulterplatten und zwei Schornsteinen. */
  schwer(w, t, r, T, K) {
    w.koerper(K.unten, 0xaca79d, 0.03); w.koerper(K.oben, WEISS, 0.06);
    for (const s of [1, -1]) {
      w.kasten(0.76, 0.08, 7.3, s * 1.6, 1.15, 0, HELL); for (let i = 0; i < 6; i++) w.kasten(0.09, 0.78, 1.13, s * 2.0, 0.86, 2.95 - i * 1.18, i % 2 ? HELL : 0xdcd5c7, { fase: 0.025 });
      w.kasten(0.74, 0.1, 0.7, s * 1.6, 1.02, 3.72, HELL, { rx: 0.5 }); w.kasten(0.3, 0.45, 2.0, s * 1.72, 1.62, 1.35, HELL, { fase: 0.06 });
      w.rohr(0.17, 0.19, 1.15, s * 1.3, 2.35, -3.2, STAHL, { seiten: 12 }); w.rohr(0.21, 0.21, 0.12, s * 1.3, 2.9, -3.2, DUNKEL, { seiten: 12 }); w.rohr(0.13, 0.13, 0.02, s * 1.3, 2.97, -3.2, 0x050505, { seiten: 12 });
      w.kasten(0.5, 0.32, 1.7, s * 1.5, 2.1, -1.65, 0xd6cfc0, { fase: 0.04 }); w.kasten(0.28, 0.24, 0.24, s * 1.45, 1.62, 3.25, DUNKEL, { fase: 0.03 }); w.kasten(0.2, 0.16, 0.04, s * 1.45, 1.62, 3.38, 0xfff1cf);
      w.kasten(0.12, 0.3, 0.3, s * 0.75, 0.86, 3.5, STAHL, { fase: 0.03 });
    }
    w.kasten(2.3, 0.3, 0.16, 0, 1.34, 3.66, HELL, { rx: -grad(34), fase: 0.04 }); for (let i = 0; i < 7; i++) w.kasten(0.3, 0.12, 0.34, -1.05 + i * 0.35, 1.68, 3.36, STAHL, { rx: -grad(36), fase: 0.025 });
    for (let i = 0; i < 10; i++) w.kasten(1.9, 0.07, 0.1, 0, 1.98, -1.95 - i * 0.16, DUNKEL); w.rohr(0.36, 0.38, 0.1, -0.7, 2.0, 2.35, HELL, { seiten: 16 }); w.kasten(0.4, 0.16, 0.14, -0.7, 2.08, 2.66, 0x20262b);
    w.kasten(1.6, 0.5, 0.35, 0, 1.4, -3.85, PLANE, { fase: 0.08 });
    t.koerper(K.turm, WEISS, 0.07); t.rohr(1.35, 1.42, 0.16, 0, 0.02, 0, DUNKEL, { seiten: 28 });
    for (const s of [1, -1]) { t.kasten(0.16, 0.62, 1.7, s * 1.66, 0.48, -0.2, HELL, { fase: 0.04 }); t.kasten(0.16, 0.5, 0.95, s * 1.62, 0.42, -1.55, 0xd8d1c2, { fase: 0.04 }); for (let i = 0; i < 4; i++) t.rohr(0.075, 0.075, 0.3, s * (1.3 + i * 0.06), 0.98, 0.75 - i * 0.2, STAHL, { achse: 'z', seiten: 8, rx: -0.6, ry: s * 0.5 }); }
    t.rohr(0.46, 0.52, 0.36, 0.62, 1.18, -0.55, HELL, { seiten: 18 }); t.rohr(0.38, 0.42, 0.1, 0.62, 1.4, -0.55, WEISS, { seiten: 18 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; t.kasten(0.18, 0.1, 0.06, 0.62 + Math.sin(a) * 0.5, 1.22, -0.55 + Math.cos(a) * 0.5, 0x232c33, { ry: a }); }
    t.kasten(0.75, 0.1, 0.75, -0.6, 1.06, -0.6, HELL, { fase: 0.03 }); t.kasten(0.42, 0.34, 0.5, -0.75, 1.18, 0.75, HELL, { fase: 0.05 }); t.kasten(0.28, 0.18, 0.02, -0.75, 1.2, 1.01, 0x7fb4c9);
    t.kasten(2.4, 0.5, 0.4, 0, 0.45, -2.3, 0xcfc7b6, { fase: 0.06 }); t.rohr(0.012, 0.02, 2.8, 1.1, 2.3, -1.8, DUNKEL, { seiten: 4 }); t.rohr(0.012, 0.02, 2.2, -1.1, 2.0, -1.8, DUNKEL, { seiten: 4 });
    const l = T.rohr.l; r.rohr(0.125, 0.16, l - 0.7, 0, 0, l / 2 - 0.1, HELL, { achse: 'z', seiten: 14 }); r.rohr(0.2, 0.23, 1.0, 0, 0, 0.8, WEISS, { achse: 'z', seiten: 14 }); r.kasten(0.52, 0.34, 0.24, 0, 0, l - 0.55, STAHL, { fase: 0.04 }); r.kasten(0.46, 0.3, 0.2, 0, 0, l - 0.18, STAHL, { fase: 0.04 }); r.rohr(0.13, 0.13, 0.8, 0, 0, l - 0.4, STAHL, { achse: 'z', seiten: 12 });
  },
};

function teile(typ) {
  if (speicher[typ.id]) return speicher[typ.id];
  const w = new Baukasten(0.28), t = new Baukasten(0.28), r = new Baukasten(0.28), K = panzerKoerper(typ);
  bauplaene[typ.id](w, t, r, typ, K); r.koerper(K.blende, WEISS, 0.03); r.rohr(typ.rohr.r * 0.72, typ.rohr.r * 0.72, 0.03, 0, 0, typ.rohr.l + 0.01, 0x050505, { achse: 'z', seiten: 10 });
  const L = typ.laufwerk;
  return (speicher[typ.id] = { wanne: w.bauen(), turm: t.bauen(), rohr: r.bauen(), rad: radGeometrie(L), ketteL: kettenGeometrie(L, L.x), ketteR: kettenGeometrie(L, -L.x), K });
}
export const modellTeile = teile;

let mats = null;
function materialien() {
  if (mats) return mats;
  mats = { team: TEAMS.map((_, i) => { const t = lackTextur(i); return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 0.6, vertexColors: true, color: new THREE.Color(1.35, 1.32, 1.26), roughness: 0.68, metalness: 0.28, envMapIntensity: 1.0 }); }),
    rad: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.2, color: 0x9a8f78 }), wrack: new THREE.MeshStandardMaterial({ color: 0x1d1916, vertexColors: true, roughness: 1, metalness: 0.1, envMapIntensity: 0.3 }), kette: kettenTextur() };
  mats.radTeam = TEAMS.map((t) => { const m = mats.rad.clone(); m.color.set(t.lack[0]).multiplyScalar(1.15); return m; });
  return mats;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);

export class PanzerModell {
  constructor(typ, team) {
    const T = (this.T = teile(typ)), M = materialien(); this.typ = typ; this.team = team;
    this.gruppe = new THREE.Group(); this.fahrwerk = new THREE.Group(); this.wanne = new THREE.Group(); this.turm = new THREE.Group(); this.rohr = new THREE.Group(); this.rohrNetz = new THREE.Group();
    const netz = (g, m, e) => { const n = new THREE.Mesh(g, m); n.castShadow = n.receiveShadow = true; e.add(n); return n; };
    this.lack = [netz(T.wanne, M.team[team], this.wanne), netz(T.turm, M.team[team], this.turm), netz(T.rohr, M.team[team], this.rohrNetz)];
    // Teamstreifen am Turm
    const f = typ.turmForm, st = new Baukasten(); for (const s of [1, -1]) st.kasten(0.03, f.h * 0.2, Math.abs(f.hinten) * 0.55, s * (f.x - Math.tan(grad(f.neigSeite)) * f.h * 0.62 + (typ.id === 'schwer' ? 0.24 : 0.02)), f.h * 0.62, f.hinten * 0.42, WEISS, { rz: s * grad(f.neigSeite) });
    this.streifen = netz(st.bauen(), new THREE.MeshStandardMaterial({ color: TEAMS[team].streifen, roughness: 0.6, emissive: TEAMS[team].streifen, emissiveIntensity: 0.12 }), this.turm);
    this.turm.position.set(0, f.y, f.z); this.rohr.position.set(0, typ.rohr.y, typ.rohr.z); this.rohr.add(this.rohrNetz); this.turm.add(this.rohr); this.wanne.add(this.turm);
    this.ketten = [T.ketteL, T.ketteR].map((g) => { const t = M.kette.clone(); t.needsUpdate = true; return netz(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, metalness: 0.45 }), this.fahrwerk); });
    const L = typ.laufwerk; this.radPlan = [];
    for (const s of [1, -1]) { for (let i = 0; i < L.n; i++) this.radPlan.push([s * L.x, L.r + 0.06, L.von + ((L.bis - L.von) * i) / (L.n - 1), L.r]); for (const e of [L.vorn, L.hinten]) this.radPlan.push([s * L.x, e[1], e[0], e[2]]); }
    this.raeder = new THREE.InstancedMesh(T.rad, M.radTeam[team], this.radPlan.length); this.raeder.castShadow = true; this.raeder.frustumCulled = false; this.fahrwerk.add(this.raeder);
    this.gruppe.add(this.fahrwerk, this.wanne); this.radStellen(0, 0);
  }
  radStellen(l, r) {
    this.radPlan.forEach(([x, y, z, R], i) => { _q.setFromAxisAngle(X, (x > 0 ? l : r) / R); this.raeder.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q, _s.set(1, R, R))); }); this.raeder.instanceMatrix.needsUpdate = true;
  }
  folgen(f, nah) {
    const a = f.antrieb;
    this.gruppe.position.copy(f.pos); this.fahrwerk.quaternion.copy(a.fahrgestell); this.wanne.quaternion.copy(f.quat); this.wanne.position.y = a.hub;
    this.turm.rotation.y = f.turmWinkel; this.rohr.rotation.x = -f.rohrWinkel; const k = f.rohrRueck / 0.42; this.rohrNetz.position.z = -Math.sin(Math.min(1, k * 1.0) * Math.PI * 0.5) * 0.42 * k * Math.sqrt(f.typ.kaliber);
    if (nah && (this._l !== a.wegL || this._r !== a.wegR)) { this.radStellen(a.wegL, a.wegR); this.ketten[0].material.map.offset.y = (a.wegL / 0.17) % 1; this.ketten[1].material.map.offset.y = (a.wegR / 0.17) % 1; this._l = a.wegL; this._r = a.wegR; }
    const kaputt = f.lebt && f.defekt('kette'); this.ketten[0].visible = !(kaputt && f.ketteSeite === 'L'); this.ketten[1].visible = !(kaputt && f.ketteSeite === 'R');
  }
  ausbrennen() { const M = materialien(); this.lack.forEach((n) => (n.material = M.wrack)); this.raeder.material = M.wrack; this.streifen.visible = false; for (const k of this.ketten) k.material.color.set(0x4a4540); }
  sichtbar(v) { this.gruppe.visible = v; }
  entsorgen() { for (const k of this.ketten) { k.material.map.dispose(); k.material.dispose(); } this.streifen.geometry.dispose(); this.streifen.material.dispose(); this.raeder.dispose(); }
}
