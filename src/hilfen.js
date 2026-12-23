// Kleine Mathe-Helfer und der "Baukasten", mit dem alle Modelle aus Code entstehen.
import * as THREE from '../lib/three.module.min.js';

export const klemme = (v, a, b) => (v < a ? a : v > b ? b : v);
export const misch = (a, b, t) => a + (b - a) * t;
export const weich = (a, b, v) => { const t = klemme((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const grad = (g) => (g * Math.PI) / 180;
export const zufall = (a = 0, b = 1) => a + Math.random() * (b - a);
export const waehle = (liste) => liste[(Math.random() * liste.length) | 0];
export const winkel = (w) => { w = (w + Math.PI) % (Math.PI * 2); if (w < 0) w += Math.PI * 2; return w - Math.PI; };
export const naehere = (ist, soll, schritt) => (Math.abs(soll - ist) <= schritt ? soll : ist + Math.sign(soll - ist) * schritt);
export const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += Math.random(); return (s - 3) / 0.7071; };

/** Reproduzierbarer Zufall, damit die Karte immer gleich aussieht. */
export function wuerfel(saat) {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RAUSCH = (() => { const r = wuerfel(7341); const f = new Float32Array(65536); for (let i = 0; i < 65536; i++) f[i] = r(); return f; })();
/** Weiches Wertrauschen 0..1, wiederholt sich alle 256 Einheiten. */
export function rauschen(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
  const a = RAUSCH[y0 + x0], b = RAUSCH[y0 + x1], c = RAUSCH[y1 + x0], d = RAUSCH[y1 + x1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
/** Wie rauschen(), aber nahtlos mit Periode p (für Kachel-Texturen). */
export function rauschenKachel(x, y, p) {
  const xi = Math.floor(x), yi = Math.floor(y), m = (v) => ((v % p) + p) % p;
  let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const R = (i, j) => RAUSCH[(m(j) << 8) + m(i)];
  return misch(misch(R(xi, yi), R(xi + 1, yi), fx), misch(R(xi, yi + 1), R(xi + 1, yi + 1), fx), fy);
}
export function fbm(x, y, oktaven = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oktaven; i++) { s += rauschen(x, y) * a; n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; }
  return s / n;
}

/** Leinwand-Textur erzeugen. */
export function malTextur(b, h, malen, { wiederholen = true, farbe = true } = {}) {
  const c = document.createElement('canvas'); c.width = b; c.height = h;
  malen(c.getContext('2d', { willReadFrequently: true }), b, h);
  const t = new THREE.CanvasTexture(c);
  if (wiederholen) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (farbe) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _f = new THREE.Color();

/** Sammelt Flächen und macht daraus genau eine Geometrie (= ein Zeichenaufruf). */
export class Baukasten {
  constructor(uvMass = 0.4) { this.p = []; this.n = []; this.u = []; this.c = []; this.uvMass = uvMass; this.basis = null; }

  dreieck(a, b, c, farbe = 0xffffff, uv = null) {
    _a.subVectors(b, a); _b.subVectors(c, a); _n.crossVectors(_a, _b);
    if (_n.lengthSq() < 1e-12) return;
    _n.normalize(); _f.set(farbe);
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z), s = this.uvMass;
    [a, b, c].forEach((v, i) => {
      this.p.push(v.x, v.y, v.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(_f.r, _f.g, _f.b);
      if (uv) this.u.push(uv[i][0], uv[i][1]);
      else if (ay >= ax && ay >= az) this.u.push(v.x * s, v.z * s);
      else if (ax >= az) this.u.push(v.z * s, v.y * s);
      else this.u.push(v.x * s, v.y * s);
    });
  }
  viereck(a, b, c, d, farbe, uv = null) {
    this.dreieck(a, b, c, farbe, uv && [uv[0], uv[1], uv[2]]);
    this.dreieck(a, c, d, farbe, uv && [uv[0], uv[2], uv[3]]);
  }
  /** Beliebige Three-Geometrie einfügen (glatte Normalen bleiben erhalten). */
  geometrie(geo, matrix, farbe = 0xffffff, farbFn = null) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    _f.set(farbe);
    for (let i = 0; i < P.count; i++) {
      _a.fromBufferAttribute(P, i);
      if (farbFn) farbFn(_f, _a, i);
      _a.applyMatrix4(matrix); _n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.p.push(_a.x, _a.y, _a.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(_f.r, _f.g, _f.b);
      this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
  }
  lage(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _m.compose(_a.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _b.set(sx, sy, sz));
    return this.basis ? new THREE.Matrix4().multiplyMatrices(this.basis, _m) : _m.clone();
  }
  /** Kasten mit gebrochenen Kanten, Mittelpunkt bei x/y/z. */
  kasten(b, h, t, x, y, z, farbe = 0xffffff, { rx = 0, ry = 0, rz = 0, fase = 0 } = {}) {
    const m = this.lage(x, y, z, rx, ry, rz), X = b / 2, Y = h / 2, Z = t / 2;
    const ebenen = [[1, 0, 0, X], [-1, 0, 0, X], [0, 1, 0, Y], [0, -1, 0, Y], [0, 0, 1, Z], [0, 0, -1, Z]]
      .map(([nx, ny, nz, d]) => ({ n: new THREE.Vector3(nx, ny, nz), d }));
    this.koerper(koerperAusEbenen(ebenen), farbe, fase, m);
  }
  /** Konvexer Körper mit Fase: jede Fläche wird eingerückt, Kanten und Ecken werden gefüllt. */
  koerper(k, farbe, fase = 0, matrix = null) {
    const P = (v) => (matrix ? v.clone().applyMatrix4(matrix) : v);
    if (fase <= 0) {
      for (const f of k.flaechen) { const e = f.ecken.map((i) => P(k.punkte[i])); for (let i = 1; i < e.length - 1; i++) this.dreieck(e[0], e[i], e[i + 1], farbe); }
      return;
    }
    const innen = k.flaechen.map((f) => {
      const n = f.ecken.length, m = new Map();
      f.ecken.forEach((v, i) => {
        const o = k.punkte[v], vor = k.punkte[f.ecken[(i + n - 1) % n]], nach = k.punkte[f.ecken[(i + 1) % n]];
        const a = vor.clone().sub(o), b = nach.clone().sub(o), la = a.length(), lb = b.length();
        a.normalize(); b.normalize();
        const s = Math.max(0.35, a.clone().cross(b).length()), w = Math.min(fase / s, la * 0.45, lb * 0.45);
        m.set(v, o.clone().addScaledVector(a, w).addScaledVector(b, w));
      });
      return m;
    });
    const mitte = k.punkte.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / k.punkte.length);
    const flach = (pts, hell) => {
      const c = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
      for (let i = 1; i < pts.length - 1; i++) {
        const [a, b, d] = [pts[0], pts[i], pts[i + 1]];
        _n.crossVectors(_a.subVectors(b, a), _b.subVectors(d, a));
        const aussen = _n.dot(_a.copy(c).sub(mitte)) >= 0;
        if (aussen) this.dreieck(P(a), P(b), P(d), hell); else this.dreieck(P(a), P(d), P(b), hell);
      }
    };
    k.flaechen.forEach((f, i) => flach(f.ecken.map((v) => innen[i].get(v)), farbe));
    const kante = new THREE.Color(farbe).lerp(new THREE.Color(0xffffff), 0.18).getHex();
    const kanten = new Map();
    k.flaechen.forEach((f, i) => f.ecken.forEach((v, j) => {
      const w = f.ecken[(j + 1) % f.ecken.length], key = v < w ? v + '_' + w : w + '_' + v;
      if (kanten.has(key)) { const g = kanten.get(key); flach([innen[i].get(v), innen[i].get(w), innen[g].get(w), innen[g].get(v)], kante); } else kanten.set(key, i);
    }));
    k.punkte.forEach((o, v) => {
      const pts = innen.filter((m) => m.has(v)).map((m) => m.get(v));
      if (pts.length < 3) return;
      const r = o.clone().sub(mitte).normalize(), c = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
      const u = pts[0].clone().sub(c).normalize(), w = r.clone().cross(u);
      pts.sort((p, q) => Math.atan2(_a.copy(p).sub(c).dot(w), _b.copy(p).sub(c).dot(u)) - Math.atan2(_a.copy(q).sub(c).dot(w), _b.copy(q).sub(c).dot(u)));
      flach(pts, kante);
    });
  }
  /** Zylinder, Achse entlang der gewählten Richtung. */
  rohr(rOben, rUnten, laenge, x, y, z, farbe = 0xffffff, { achse = 'y', seiten = 12, offen = false, rx = 0, ry = 0, rz = 0 } = {}) {
    if (achse === 'z') rx += Math.PI / 2; if (achse === 'x') rz += Math.PI / 2;
    this.geometrie(new THREE.CylinderGeometry(rOben, rUnten, laenge, seiten, 1, offen), this.lage(x, y, z, rx, ry, rz), farbe);
  }
  bauen() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** Konvexer Körper aus Ebenen (n·p = d). Liefert Eckpunkte und geordnete Flächen. */
export function koerperAusEbenen(ebenen) {
  const punkte = [], flaechen = ebenen.map((e) => ({ ebene: e, ecken: [] }));
  const N = ebenen.length, c = new THREE.Vector3();
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) for (let k = j + 1; k < N; k++) {
    const A = ebenen[i], B = ebenen[j], C = ebenen[k];
    const det = A.n.dot(c.crossVectors(B.n, C.n));
    if (Math.abs(det) < 1e-6) continue;
    const p = new THREE.Vector3().crossVectors(B.n, C.n).multiplyScalar(A.d)
      .add(new THREE.Vector3().crossVectors(C.n, A.n).multiplyScalar(B.d))
      .add(new THREE.Vector3().crossVectors(A.n, B.n).multiplyScalar(C.d)).multiplyScalar(1 / det);
    if (ebenen.some((e) => e.n.dot(p) > e.d + 1e-5)) continue;
    let id = punkte.findIndex((q) => q.distanceToSquared(p) < 1e-7);
    if (id < 0) { id = punkte.length; punkte.push(p); }
    for (const f of [i, j, k]) if (!flaechen[f].ecken.includes(id)) flaechen[f].ecken.push(id);
  }
  for (const f of flaechen) {
    if (f.ecken.length < 3) continue;
    const m = f.ecken.reduce((s, i) => s.add(punkte[i]), new THREE.Vector3()).multiplyScalar(1 / f.ecken.length);
    const u = punkte[f.ecken[0]].clone().sub(m).normalize(), w = f.ebene.n.clone().cross(u);
    const wk = (i) => { const d = punkte[i].clone().sub(m); return Math.atan2(d.dot(w), d.dot(u)); };
    f.ecken.sort((a, b) => wk(a) - wk(b));
  }
  return { ebenen, punkte, flaechen: flaechen.filter((f) => f.ecken.length >= 3) };
}
