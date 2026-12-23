// Durchsichtiges Bild des getroffenen Panzers mit Flugbahn und beschädigten Teilen.
import * as THREE from '../lib/three.module.min.js';
import { modellTeile } from './fahrzeuge/modell.js';

const kanten = {};
export class Trefferbild {
  constructor() {
    this.szene = new THREE.Scene(); this.szene.background = new THREE.Color(0x120c08); this.kamera = new THREE.PerspectiveCamera(32, 1, 0.1, 100); this.wurzel = new THREE.Group(); this.szene.add(this.wurzel, new THREE.HemisphereLight(0xffffff, 0x66605a, 3)); this.zeit = 0;
    const g = (f, a) => new THREE.MeshBasicMaterial({ color: f, transparent: true, opacity: a, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.m = { huelle: g(0xd9c9b2, 0.09), linie: new THREE.LineBasicMaterial({ color: 0xf0e2cc, transparent: true, opacity: 0.55, toneMapped: false }), kette: g(0xa89a86, 0.13), ok: g(0xcabba4, 0.26), getroffen: g(0xffb547, 0.75), defekt: g(0xff3b22, 0.88), bahn: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, depthTest: false, transparent: true }), innen: new THREE.MeshBasicMaterial({ color: 0xff7a1a, toneMapped: false, depthTest: false, transparent: true }) };
  }
  zeigen(e, dauer = 4) {
    this.leeren(); this.zeit = dauer; const typ = e.ziel.typ, T = modellTeile(typ), M = this.m, inv = e.lage.wanne.clone().invert(), wz = this.wurzel;
    const K = (kanten[typ.id] ||= { wanne: new THREE.EdgesGeometry(T.wanne, 38), turm: new THREE.EdgesGeometry(T.turm, 38), rohr: new THREE.EdgesGeometry(T.rohr, 38) });
    const status = Object.fromEntries(e.teile.map((t) => [t.name, t.defekt ? 'defekt' : 'getroffen'])); if (e.explosion) status.munition = 'defekt';
    const raum = (m) => { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.multiplyMatrices(inv, m); wz.add(g); return g; }, R = { wanne: raum(e.lage.wanne), turm: raum(e.lage.turm), rohr: raum(e.lage.rohr) };
    for (const n of ['wanne', 'turm', 'rohr']) { R[n].add(new THREE.Mesh(T[n], n === 'rohr' && status.kanone ? M[status.kanone] : M.huelle), new THREE.LineSegments(K[n], M.linie)); }
    for (const [g, s] of [[T.ketteL, 'L'], [T.ketteR, 'R']]) R.wanne.add(new THREE.Mesh(g, status.kette && e.ziel.ketteSeite === s ? M[status.kette] : M.kette));
    for (const t of T.K.teile) { const g = new THREE.Vector3().subVectors(t.max, t.min), b = new THREE.Mesh(new THREE.BoxGeometry(g.x, g.y, g.z), M[status[t.name] || 'ok']); b.position.addVectors(t.min, t.max).multiplyScalar(0.5); b.renderOrder = status[t.name] ? 2 : 1; b.userData.eigen = true; R[t.in].add(b); }
    const d = e.richtung.clone().transformDirection(inv), p = e.punkt.clone().applyMatrix4(inv);
    const strecke = (a, b, r, m) => { const l = a.distanceTo(b); if (l < 0.02) return; const n = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 8), m); n.position.copy(a).add(b).multiplyScalar(0.5); n.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); n.renderOrder = 5; n.userData.eigen = true; wz.add(n); };
    strecke(p.clone().addScaledVector(d, -7), p, 0.045, M.bahn); const spitze = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 10), M.bahn); spitze.position.copy(p).addScaledVector(d, -0.21); spitze.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); spitze.renderOrder = 6; spitze.userData.eigen = true; wz.add(spitze);
    if (e.weg) strecke(p, e.weg.b.clone().applyMatrix4(inv), 0.075, M.innen);
    if (e.art === 'abprall' && e.normale) strecke(p, p.clone().addScaledVector(d.clone().reflect(e.normale.clone().transformDirection(inv)).normalize(), 3.4), 0.045, M.bahn);
    // Blick quer zur Flugbahn, auf der Seite des Einschlags
    const s = new THREE.Vector3(d.z, 0, -d.x).normalize(), mitte = new THREE.Vector3(0, typ.turmForm.y * 0.72, typ.rohr.l * 0.12); if (s.dot(p) < 0) s.negate(); const r = typ.wanne.zB * 4.15;
    this.basis = s.multiplyScalar(0.85).addScaledVector(d, -0.55).setY(0.5).normalize().multiplyScalar(r); this.mitte = mitte;
  }
  leeren() { this.wurzel.traverse((o) => { if (o.userData.eigen) o.geometry.dispose(); }); this.wurzel.clear(); }
  get an() { return this.zeit > 0; }
  zeichnen(renderer, rahmen, dt) {
    this.zeit -= dt; if (this.zeit <= 0) { this.leeren(); return; }
    const r = rahmen.getBoundingClientRect(); if (r.width < 10) return; const h = renderer.domElement.clientHeight, a = (this.zeit - 2) * 0.09;
    this.kamera.position.copy(this.basis).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(this.mitte); this.kamera.lookAt(this.mitte); this.kamera.aspect = r.width / r.height; this.kamera.updateProjectionMatrix();
    const schatten = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false; renderer.setScissorTest(true); renderer.setScissor(0, h - r.height, r.width, r.height); renderer.setViewport(0, h - r.height, r.width, r.height); renderer.clearDepth(); renderer.render(this.szene, this.kamera);
    // In eine eigene Leinwand kopieren: so bleibt das Bild auch über der Blende des Zielfernrohrs sichtbar
    const p = renderer.getPixelRatio(), b = Math.round(r.width * p), hh = Math.round(r.height * p); if (rahmen.width !== b || rahmen.height !== hh) { rahmen.width = b; rahmen.height = hh; } rahmen.getContext('2d').drawImage(renderer.domElement, 0, 0, b, hh, 0, 0, b, hh);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, renderer.domElement.clientWidth, h); renderer.autoClear = true; renderer.shadowMap.autoUpdate = schatten;
  }
}
