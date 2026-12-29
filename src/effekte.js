// Rauch, Staub, Feuer, Funken, Leuchtspuren und Kettenspuren.
import * as THREE from '../lib/three.module.min.js';
import { malTextur, wuerfel, zufall, klemme } from './hilfen.js';

import { LUFT } from './karte/himmel.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), OBEN = new THREE.Vector3(0, 1, 0);

function wolkenTextur() {
  const r = wuerfel(17);
  return malTextur(256, 256, (g) => {
    for (let q = 0; q < 4; q++) {
      const cx = (q % 2) * 128 + 64, cy = (q >> 1) * 128 + 64;
      for (let i = 0; i < 46; i++) { const a = r() * 6.28, m = Math.sqrt(r()) * 34, R = 9 + r() * 17, x = cx + Math.cos(a) * m, y = cy + Math.sin(a) * m, v = 200 + r() * 55, gr = g.createRadialGradient(x, y - R * 0.2, 0, x, y, R); gr.addColorStop(0, `rgba(${v},${v},${v},.34)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.fillRect(cx - 62, cy - 62, 124, 124); }
    }
  }, { wiederholen: false, farbe: false });
}

/** Vorrat an Partikeln als eine einzige instanzierte Fläche. */
class Vorrat {
  constructor(max, textur, additiv) {
    this.max = max; this.n = 0; const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.o = new Float32Array(max * 4); this.f = new Float32Array(max * 4); this.d = new Float32Array(max * 2);
    this.ao = new THREE.InstancedBufferAttribute(this.o, 4).setUsage(THREE.DynamicDrawUsage); this.af = new THREE.InstancedBufferAttribute(this.f, 4).setUsage(THREE.DynamicDrawUsage); this.ad = new THREE.InstancedBufferAttribute(this.d, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('ort', this.ao); g.setAttribute('farbe', this.af); g.setAttribute('dreh', this.ad); g.instanceCount = 0;
    this.netz = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additiv ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), t: { value: textur }, hell: LUFT.hell }, fog: true,
      vertexShader: `attribute vec4 ort,farbe; attribute vec2 dreh; varying vec4 f; varying vec2 u; varying float hl;
        #include <fog_pars_vertex>
        void main(){ f=farbe; float c=cos(dreh.x),s=sin(dreh.x); vec2 p=mat2(c,s,-s,c)*position.xy; float q=dreh.y; u=(position.xy*.5+.5+vec2(mod(q,2.),floor(q/2.)))*.5; hl=.72+.4*(position.y*c+position.x*s)*.5+.14;
          vec4 mvPosition=viewMatrix*vec4(ort.xyz,1.); mvPosition.xy+=p*ort.w; mvPosition.z+=min(ort.w*.5,-mvPosition.z*.3); gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D t; uniform vec3 hell; varying vec4 f; varying vec2 u; varying float hl;
        #include <fog_pars_fragment>
        void main(){ vec4 c=texture2D(t,u); ${additiv ? 'gl_FragColor=vec4(f.rgb*c.a*f.a,1.);' : 'gl_FragColor=vec4(f.rgb*c.r*hl*hell,c.a*f.a);'}
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          ${additiv ? '' : '#include <fog_fragment>'}
        }`,
    }));
    this.netz.frustumCulled = false; this.netz.renderOrder = additiv ? 6 : 5; this.liste = []; this.frei = [];
  }
  neu() { if (this.liste.length >= this.max) return null; const p = this.frei.pop() || {}; this.liste.push(p); return p; }
  schritt(dt) {
    const L = this.liste; let n = 0;
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.t += dt; if (p.t >= p.dauer) { this.frei.push(p); L[i] = L[L.length - 1]; L.pop(); } }
    for (const p of L) {
      const k = p.t / p.dauer, z = Math.exp(-p.zug * dt); p.vx = p.vx * z + p.wind * dt; p.vz *= z; p.vy = p.vy * z + p.auf * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.dr += p.dv * dt;
      const a = p.a * (k < p.ein ? k / p.ein : 1 - (k - p.ein) / (1 - p.ein)), i4 = n * 4;
      this.o[i4] = p.x; this.o[i4 + 1] = p.y; this.o[i4 + 2] = p.z; this.o[i4 + 3] = p.g0 + (p.g1 - p.g0) * Math.sqrt(k); this.f[i4] = p.r; this.f[i4 + 1] = p.g; this.f[i4 + 2] = p.b; this.f[i4 + 3] = a; this.d[n * 2] = p.dr; this.d[n * 2 + 1] = p.bild; n++;
    }
    this.netz.geometry.instanceCount = n; this.ao.needsUpdate = this.af.needsUpdate = this.ad.needsUpdate = true;
  }
}

const SPURMAX = 3200;
export class Effekte {
  constructor(szene) {
    this.szene = szene; this.gruppe = new THREE.Group(); szene.add(this.gruppe);
    const t = wolkenTextur(); this.rauch = new Vorrat(1600, t, false); this.glut = new Vorrat(500, t, true); this.gruppe.add(this.rauch.netz, this.glut.netz);
    // Funken als kurze Striche
    this.funkenMax = 420; this.funken = []; const fg = new THREE.BufferGeometry(); this.fp = new Float32Array(this.funkenMax * 6); this.fc = new Float32Array(this.funkenMax * 6);
    fg.setAttribute('position', new THREE.BufferAttribute(this.fp, 3).setUsage(THREE.DynamicDrawUsage)); fg.setAttribute('color', new THREE.BufferAttribute(this.fc, 3).setUsage(THREE.DynamicDrawUsage));
    this.funkenNetz = new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); this.funkenNetz.frustumCulled = false; this.gruppe.add(this.funkenNetz);
    // Trümmer
    this.truemmer = []; this.truemmerNetz = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.16), new THREE.MeshStandardMaterial({ color: 0x3a322a, roughness: 1 }), 90); this.truemmerNetz.count = 0; this.truemmerNetz.frustumCulled = false; this.gruppe.add(this.truemmerNetz);
    // Leuchtspuren
    this.spurGeo = new THREE.CylinderGeometry(0.05, 0.02, 1, 6).rotateX(Math.PI / 2); this.leuchten = [new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.2, 0.7), fog: false }), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 3.2, 5), fog: false })]; this.granaten = [];
    // Blitzlichter: feste Anzahl, damit kein Shader neu gebaut wird
    this.lichter = []; 
    this.#kettenspuren(); this.#krater(); this.menge = 1; this.wackeln = 0;
  }
  grafik(g) {
    this.rauch.max = Math.min(1600, g.partikel); this.menge = g.partikel >= 1500 ? 1 : g.partikel >= 800 ? 0.65 : 0.4; this.spurMax = Math.min(SPURMAX, g.spuren);
    while (this.lichter.length < g.licht) { const l = new THREE.PointLight(0xffa050, 0, 40, 1.8); this.gruppe.add(l); this.lichter.push(l); }
    while (this.lichter.length > g.licht) { const l = this.lichter.pop(); this.gruppe.remove(l); l.dispose(); }
  }
  leeren() { for (const v of [this.rauch, this.glut]) v.liste.length = 0; this.funken.length = this.truemmer.length = 0; for (const g of this.granaten) this.gruppe.remove(g); this.granaten.length = 0; this.sp.fill(0); this.spA.fill(0); this.spGeo.attributes.position.needsUpdate = this.spGeo.attributes.alpha.needsUpdate = true; this.kn = 0; this.kraterNetz.count = 0; }

  puff(x, y, z, { v = [0, 0, 0], g0 = 0.4, g1 = 2, dauer = 1.5, f = [0.5, 0.45, 0.4], a = 0.5, ein = 0.1, zug = 1.5, auf = 0.3, glut = false, wind = 0.35 } = {}) {
    const p = (glut ? this.glut : this.rauch).neu(); if (!p) return;
    p.x = x; p.y = y; p.z = z; [p.vx, p.vy, p.vz] = v; p.g0 = g0; p.g1 = g1; p.dauer = dauer; p.t = 0; [p.r, p.g, p.b] = f; p.a = a; p.ein = ein; p.zug = zug; p.auf = auf; p.wind = wind; p.dr = zufall(0, 6.28); p.dv = zufall(-0.5, 0.5); p.bild = (Math.random() * 4) | 0;
  }
  funke(p, v, dauer = 0.5, farbe = [1, 0.62, 0.22]) { if (this.funken.length < this.funkenMax) this.funken.push({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, t: 0, dauer, f: farbe }); }
  blitz(p, staerke, farbe = 0xffa050) { const l = this.lichter.find((q) => q.intensity < 1) || this.lichter[0]; if (l) { l.position.copy(p); l.color.set(farbe); l.intensity = staerke; } }

  muendungsfeuer(p, r, k, nah = false) {
    const m = this.menge, n = Math.round(9 * m) + 3; k *= nah ? 0.5 : 1; // im Zielfernrohr kleiner, sonst blendet es
    for (let i = 0; i < 4; i++) this.puff(p.x + r.x * i * 0.5 * k, p.y + r.y * i * 0.5 * k, p.z + r.z * i * 0.5 * k, { v: [r.x * 7, r.y * 7, r.z * 7], g0: (0.55 - i * 0.09) * k, g1: (1.15 - i * 0.16) * k, dauer: 0.08 + i * 0.012, f: [2.1, 1.0, 0.3], a: 0.8, ein: 0.05, zug: 6, glut: true, wind: 0 });
    _n.crossVectors(r, OBEN).normalize();
    for (const s of [1, -1]) for (let i = 0; i < 2; i++) this.puff(p.x + _n.x * s * 0.3, p.y, p.z + _n.z * s * 0.3, { v: [(_n.x * s * 9 - r.x * 3) * k, 0.4, (_n.z * s * 9 - r.z * 3) * k], g0: 0.35 * k, g1: 1.0 * k, dauer: 0.09, f: [1.8, 0.75, 0.2], a: 0.7, zug: 7, glut: true, wind: 0 });
    for (let i = 0; i < n; i++) { const v = zufall(3, 15) * k; this.puff(p.x, p.y, p.z, { v: [r.x * v + zufall(-1.4, 1.4), r.y * v + zufall(-0.4, 1), r.z * v + zufall(-1.4, 1.4)], g0: 0.35 * k, g1: zufall(1.4, 2.8) * k, dauer: zufall(1, 2.6), f: [0.62, 0.52, 0.45], a: 0.34, ein: 0.04, zug: 3.4, auf: 0.35 }); }
    for (let i = 0; i < 8 * m; i++) this.funke(p, _v.copy(r).multiplyScalar(zufall(14, 38)).add(_w.set(zufall(-4, 4), zufall(-3, 4), zufall(-4, 4))), zufall(0.15, 0.4));
    this.blitz(p, 170 * k);
  }
  /** Druckwelle wirbelt Staub am Boden auf. */
  bodenstaub(x, y, z, k) { const n = 12 * this.menge; for (let i = 0; i < n; i++) { const a = zufall(0, 6.28), v = zufall(3, 8) * k; this.puff(x + Math.cos(a), y + 0.2, z + Math.sin(a), { v: [Math.cos(a) * v, 0.5, Math.sin(a) * v], g0: 0.5, g1: zufall(1.6, 3) * k, dauer: zufall(1, 2), f: [0.55, 0.42, 0.3], a: 0.24, zug: 3 }); } }
  einschlagBoden(p, n, k, art) {
    const nass = art === 'wasser', stein = art === 'haus' || art === 'stein' || art === 'fels' || art === 'dach', f = nass ? [0.75, 0.75, 0.78] : stein ? [0.6, 0.55, 0.5] : [0.4, 0.3, 0.21], m = this.menge;
    for (let i = 0; i < 16 * m; i++) { const v = zufall(2, 9) * k; this.puff(p.x, p.y, p.z, { v: [n.x * v + zufall(-2.4, 2.4), n.y * v + zufall(0, 2.5), n.z * v + zufall(-2.4, 2.4)], g0: 0.3, g1: zufall(1.2, 3) * k, dauer: zufall(0.8, nass ? 1.2 : 2.8), f, a: 0.55, ein: 0.05, zug: 2.4, auf: nass ? -5 : -0.2 }); }
    for (let i = 0; i < 9 * m; i++) this.brocken(p, _v.copy(n).multiplyScalar(zufall(3, 11)).add(_w.set(zufall(-4, 4), zufall(1, 5), zufall(-4, 4))), zufall(0.4, 1.3) * k);
    if (stein) for (let i = 0; i < 10; i++) this.funke(p, _v.copy(n).multiplyScalar(zufall(3, 12)).add(_w.set(zufall(-6, 6), zufall(-2, 6), zufall(-6, 6))), 0.3);
    if (art === 'boden') this.krater(p, n, zufall(0.8, 1.2) * k); else if (stein && art !== 'dach') this.krater(p, n, zufall(0.45, 0.62) * k); // Einschussloch in der Wand
  }
  abpraller(p, r) { for (let i = 0; i < 46 * Math.max(0.5, this.menge); i++) this.funke(p, _v.copy(r).multiplyScalar(zufall(8, 34)).add(_w.set(zufall(-7, 7), zufall(-3, 9), zufall(-7, 7))), zufall(0.2, 0.75), [1.6, 1, 0.45]); this.puff(p.x, p.y, p.z, { g0: 0.3, g1: 1.1, dauer: 0.1, f: [2.4, 1.7, 0.8], a: 0.9, glut: true }); for (let i = 0; i < 3; i++) this.puff(p.x, p.y, p.z, { v: [r.x * 3, 1, r.z * 3], g0: 0.2, g1: 1, dauer: 0.8, f: [0.55, 0.5, 0.46], a: 0.3 }); this.blitz(p, 90); }
  einschlagPanzer(p, n, durch) {
    const m = Math.max(0.5, this.menge);
    for (let i = 0; i < (durch ? 34 : 24) * m; i++) this.funke(p, _v.copy(n).multiplyScalar(zufall(3, 17)).add(_w.set(zufall(-8, 8), zufall(-3, 9), zufall(-8, 8))), zufall(0.15, 0.6));
    this.puff(p.x, p.y, p.z, { g0: 0.5, g1: durch ? 2.4 : 1.4, dauer: 0.13, f: [2.4, 1.15, 0.36], a: 0.9, glut: true });
    for (let i = 0; i < (durch ? 10 : 5) * m; i++) this.puff(p.x, p.y, p.z, { v: [n.x * 3 + zufall(-1.5, 1.5), zufall(0.5, 2.6), n.z * 3 + zufall(-1.5, 1.5)], g0: 0.3, g1: zufall(1, 2.3), dauer: zufall(0.8, 2.2), f: durch ? [0.2, 0.17, 0.15] : [0.5, 0.45, 0.4], a: 0.5 });
    this.blitz(p, 110);
  }
  explosion(p, gross) {
    const m = this.menge, k = gross ? 1.5 : 1;
    for (let i = 0; i < 18 * m + 5; i++) this.puff(p.x + zufall(-1, 1), p.y + zufall(0, 1.5), p.z + zufall(-1, 1), { v: [zufall(-7, 7) * k, zufall(1, 11) * k, zufall(-7, 7) * k], g0: 0.8 * k, g1: zufall(2.4, 4.6) * k, dauer: zufall(0.3, 0.85), f: [1.15, zufall(0.36, 0.56), 0.08], a: 0.6, ein: 0.06, zug: 3.2, auf: 2, glut: true });
    for (let i = 0; i < 34 * m; i++) this.puff(p.x + zufall(-1, 1), p.y + 1, p.z + zufall(-1, 1), { v: [zufall(-6, 6) * k, zufall(1, 10) * k, zufall(-6, 6) * k], g0: 1, g1: zufall(3, 6.5) * k, dauer: zufall(2, 5.5), f: [0.13, 0.11, 0.1], a: 0.62, ein: 0.08, zug: 1.9, auf: 1 });
    for (let i = 0; i < 70 * Math.max(0.5, m); i++) this.funke(p, _v.set(zufall(-17, 17), zufall(3, 24), zufall(-17, 17)), zufall(0.5, 1.7));
    for (let i = 0; i < 16 * m; i++) this.brocken(p, _v.set(zufall(-10, 10), zufall(6, 17), zufall(-10, 10)), zufall(1, 2.6));
    this.bodenstaub(p.x, p.y, p.z, 1.7 * k); this.blitz(p, 420 * k, 0xff8a3a);
  }
  brand(p, heftig, dt) {
    const m = this.menge;
    if (Math.random() < dt * 13 * m * heftig) this.puff(p.x + zufall(-0.5, 0.5), p.y, p.z + zufall(-0.5, 0.5), { v: [zufall(-0.4, 0.4), zufall(1.6, 3), zufall(-0.4, 0.4)], g0: 0.6, g1: zufall(2.6, 4.6), dauer: zufall(3, 6), f: [0.1, 0.09, 0.085], a: 0.55, zug: 0.35, auf: 0.35, wind: 0.6 });
    if (heftig > 0.6 && Math.random() < dt * 24 * m) this.puff(p.x + zufall(-0.7, 0.7), p.y - 0.2, p.z + zufall(-0.7, 0.7), { v: [0, zufall(1.4, 3), 0], g0: 0.7, g1: 0.25, dauer: zufall(0.3, 0.75), f: [1.7, 0.62, 0.12], a: 0.6, glut: true, zug: 0.5 });
  }
  fahrstaub(x, y, z, vx, vz, menge, nass) { this.puff(x + zufall(-0.3, 0.3), y + 0.15, z + zufall(-0.3, 0.3), nass ? { v: [vx * 0.3 + zufall(-1, 1), zufall(1, 3), vz * 0.3 + zufall(-1, 1)], g0: 0.2, g1: 0.9, dauer: 0.6, f: [0.72, 0.7, 0.7], a: 0.4, auf: -6 } : { v: [vx * 0.22 + zufall(-0.5, 0.5), zufall(0.3, 1.1), vz * 0.22 + zufall(-0.5, 0.5)], g0: 0.4, g1: zufall(1.6, 3.4), dauer: zufall(1.2, 3), f: [0.62, 0.47, 0.33], a: 0.26 * menge, ein: 0.12, zug: 1.1, auf: 0.12 }); }
  auspuff(p, r, stark) { this.puff(p.x, p.y, p.z, { v: [r.x * 1.6, 0.9, r.z * 1.6], g0: 0.12, g1: 0.9 + stark * 0.5, dauer: 0.9 + stark, f: [0.22, 0.2, 0.19], a: 0.12 + stark * 0.22 }); }
  brocken(p, v, g = 1) { if (this.truemmer.length < 90) this.truemmer.push({ p: p.clone(), v: v.clone(), t: 0, g, a: zufall(0, 6), w: zufall(-12, 12) }); }

  leuchtspur(team) { let g = this.granaten.find((q) => !q.visible); if (!g) { g = new THREE.Mesh(this.spurGeo, this.leuchten[team]); this.granaten.push(g); this.gruppe.add(g); } g.material = this.leuchten[team]; g.visible = true; return g; }

  #kettenspuren() {
    const g = new THREE.BufferGeometry(), I = []; this.sp = new Float32Array(SPURMAX * 12); this.spA = new Float32Array(SPURMAX * 4); this.spN = 0; this.spurMax = SPURMAX;
    const U = new Float32Array(SPURMAX * 8);
    for (let i = 0; i < SPURMAX; i++) { const q = i * 4; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); U.set([0, 0, 1, 0, 0, 2, 1, 2], i * 8); }
    g.setAttribute('position', new THREE.BufferAttribute(this.sp, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('alpha', new THREE.BufferAttribute(this.spA, 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I); this.spGeo = g;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, fog: true, uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      vertexShader: `attribute float alpha; varying float a; varying vec2 u;
        #include <fog_pars_vertex>
        void main(){ a=alpha; u=uv; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `varying float a; varying vec2 u;
        #include <fog_pars_fragment>
        void main(){ float r=smoothstep(0.,.16,u.x)*smoothstep(1.,.84,u.x), s=.55+.45*step(.42,fract(u.y)); gl_FragColor=vec4(.09,.066,.045,a*r*s*.62);
        #include <colorspace_fragment>
        #include <fog_fragment>
        }` });
    const n = new THREE.Mesh(g, m); n.frustumCulled = false; n.renderOrder = 2; this.gruppe.add(n);
  }
  /** Ein Stück Kettenabdruck von a nach b. */
  spur(ax, ay, az, bx, by, bz, breite, staerke) {
    const i = this.spN; this.spN = (i + 1) % this.spurMax; const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = (dz / l) * breite * 0.5, nz = (-dx / l) * breite * 0.5;
    this.sp.set([ax - nx, ay, az - nz, ax + nx, ay, az + nz, bx - nx, by, bz - nz, bx + nx, by, bz + nz], i * 12); this.spA.fill(staerke, i * 4, i * 4 + 4); this.spNeu = true;
    // Älteste Spuren verblassen
    for (let k = 1; k <= 60; k++) { const q = ((i + k) % this.spurMax) * 4; const f = k / 60; for (let c = 0; c < 4; c++) this.spA[q + c] = Math.min(this.spA[q + c], f); }
  }
  #krater() {
    const t = malTextur(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(18,12,8,.95)'); r.addColorStop(0.45, 'rgba(34,24,16,.75)'); r.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, { wiederholen: false });
    this.kraterNetz = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), 80); this.kraterNetz.count = 0; this.kn = 0; this.kraterNetz.frustumCulled = false; this.kraterNetz.renderOrder = 2; this.gruppe.add(this.kraterNetz);
  }
  krater(p, n, g) { const q = new THREE.Quaternion().setFromUnitVectors(OBEN, n), i = this.kn++ % 80; this.kraterNetz.setMatrixAt(i, new THREE.Matrix4().compose(_v.copy(p).addScaledVector(n, 0.07), q, _w.set(g, g, g))); this.kraterNetz.count = Math.min(80, this.kn); this.kraterNetz.instanceMatrix.needsUpdate = true; }

  schritt(dt, karte) {
    this.rauch.schritt(dt); this.glut.schritt(dt);
    const F = this.funken; let n = 0;
    for (let i = F.length - 1; i >= 0; i--) { F[i].t += dt; if (F[i].t > F[i].dauer) { F[i] = F[F.length - 1]; F.pop(); } }
    for (const f of F) { f.vy -= 14 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; const k = 1 - f.t / f.dauer, s = 0.022, i = n * 6; this.fp[i] = f.x; this.fp[i + 1] = f.y; this.fp[i + 2] = f.z; this.fp[i + 3] = f.x - f.vx * s; this.fp[i + 4] = f.y - f.vy * s; this.fp[i + 5] = f.z - f.vz * s; for (let c = 0; c < 3; c++) { this.fc[i + c] = f.f[c] * k * 2; this.fc[i + 3 + c] = f.f[c] * k * 0.4; } n++; }
    this.funkenNetz.geometry.setDrawRange(0, n * 2); this.funkenNetz.geometry.attributes.position.needsUpdate = this.funkenNetz.geometry.attributes.color.needsUpdate = true;
    const T = this.truemmer, m = new THREE.Matrix4(), q = new THREE.Quaternion(); n = 0;
    for (let i = T.length - 1; i >= 0; i--) { const t = T[i]; t.t += dt; if (t.t > 4) { T.splice(i, 1); continue; } t.v.y -= 9.8 * dt; t.p.addScaledVector(t.v, dt); const h = karte.boden(t.p.x, t.p.z) + 0.05; if (t.p.y < h) { t.p.y = h; t.v.multiplyScalar(0.35); t.v.y = Math.abs(t.v.y); t.w *= 0.4; } t.a += t.w * dt; }
    for (const t of T) { const s = t.g * klemme((4 - t.t) * 2, 0, 1); this.truemmerNetz.setMatrixAt(n++, m.compose(t.p, q.setFromAxisAngle(_v.set(0.6, 0.6, 0.52), t.a), _w.set(s, s, s))); }
    this.truemmerNetz.count = n; if (n) this.truemmerNetz.instanceMatrix.needsUpdate = true;
    for (const l of this.lichter) l.intensity *= Math.exp(-dt * 17);
    if (this.spNeu) { this.spGeo.attributes.position.needsUpdate = this.spGeo.attributes.alpha.needsUpdate = true; this.spNeu = false; }
  }
}
