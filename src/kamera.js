// Verfolgerkamera und Zielfernrohr. Bestimmt außerdem den Punkt, auf den der Spieler zielt.
import * as THREE from '../lib/three.module.min.js';
import { klemme, grad, winkel } from './hilfen.js';
import { beruehrungen, schussrichtung, vorhersage, durchschlagBei } from './schaden.js';

export const ZOOM = [58, 21, 10.5, 5.6];
const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();

export class SpielerKamera {
  constructor(einst) { this.k = new THREE.PerspectiveCamera(58, 1, 0.3, 2600); this.k.rotation.order = 'YXZ'; this.einst = einst; this.zuruecksetzen(0); }
  zuruecksetzen(kurs) { this.yaw = kurs; this.pitch = -0.12; this.abstand = 11; this.zoom = 0; this.letzterZoom = 1; this.fov = 58; this.punkt = new THREE.Vector3(); this.weite = 300; this.nahAbst = 11; this.hoeheY = null; this.prognose = null; this.takt = 0; }
  blickrichtung(aus = new THREE.Vector3()) { const c = Math.cos(this.pitch); return aus.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c); }
  #drehpunkt(f, aus) { return aus.set(f.pos.x, (this.hoeheY ?? f.pos.y) + f.typ.turmForm.y + f.typ.turmForm.h + 1.35, f.pos.z); }
  #visier(f, aus) { return aus.set(0, f.typ.rohr.y + 0.28, f.typ.rohr.z + 0.3).applyMatrix4(f.mTurm); }
  #ausrichten(von) { _d.subVectors(this.punkt, von).normalize(); this.yaw = Math.atan2(_d.x, _d.z); this.pitch = Math.asin(klemme(_d.y, -1, 1)); }
  zoomen(f, stufe = this.zoom ? 0 : this.letzterZoom) { stufe = klemme(stufe, 0, ZOOM.length - 1); if (stufe === this.zoom) return; const wechsel = !stufe !== !this.zoom; if (stufe) this.letzterZoom = stufe; this.zoom = stufe; if (wechsel) this.#ausrichten(stufe ? this.#visier(f, _p) : this.#drehpunkt(f, _p)); this.fov = ZOOM[stufe]; }
  rad(f, r) { if (r < 0) { if (this.zoom) this.zoomen(f, this.zoom + 1); else if (this.abstand <= 7.5) this.zoomen(f, 1); else this.abstand -= 1.5; } else if (this.zoom) this.zoomen(f, this.zoom - 1); else this.abstand = Math.min(17, this.abstand + 1.5); }

  bild(dt, f, blick, spiel, wackeln) {
    this.yaw = winkel(this.yaw - blick.x); this.pitch = klemme(this.pitch - blick.y, grad(-38), grad(32));
    this.hoeheY = this.hoeheY === null ? f.pos.y : this.hoeheY + (f.pos.y - this.hoeheY) * (1 - Math.exp(-dt * 9));
    const d = this.blickrichtung(_d), k = this.k; let start = 0;
    if (this.zoom) this.#visier(f, k.position);
    else {
      this.#drehpunkt(f, _p); _q.copy(d).negate(); const h = spiel.karte.strahl(_p, _q, this.abstand + 0.6), frei = h ? Math.max(1.6, h.t - 0.6) : this.abstand;
      this.nahAbst = frei < this.nahAbst ? frei : this.nahAbst + (frei - this.nahAbst) * (1 - Math.exp(-dt * 4)); k.position.copy(_p).addScaledVector(d, -this.nahAbst); const b = spiel.karte.boden(k.position.x, k.position.z) + 0.6; if (k.position.y < b) k.position.y = b; start = this.nahAbst;
    }
    const w = wackeln * (this.zoom ? 0.35 : 1), t = performance.now() / 1000;
    k.rotation.set(this.pitch + Math.sin(t * 53) * w * 0.012, this.yaw + Math.PI + Math.sin(t * 47 + 1) * w * 0.012, Math.sin(t * 41 + 2) * w * 0.01);
    if (Math.abs(k.fov - this.fov) > 0.01) { k.fov += (this.fov - k.fov) * (1 - Math.exp(-dt * 16)); k.updateProjectionMatrix(); }
    k.updateMatrixWorld(); if (spiel.karte.natur) spiel.karte.natur.nah.value = this.zoom ? 5 : Math.max(5, this.nahAbst + 0.5);
    f.modell.sichtbar(!this.zoom);
    // Zielpunkt: erster Kontakt entlang der Bildmitte
    this.blickrichtung(d); _p.copy(k.position).addScaledVector(d, start); let t0 = 900; const s = spiel.karte.strahl(_p, d, 900); if (s) t0 = s.t; let ueber = null;
    for (const o of spiel.fahrzeuge) { if (o === f || o.versunken) continue; const b = beruehrungen(o, _p, d, t0); if (b.length && b[0].t <= t0) { t0 = b[0].t; ueber = o; } }
    this.punkt.copy(_p).addScaledVector(d, t0); this.ueber = ueber; this.weite = f.pos.distanceTo(this.punkt); this.verdeckt = this.weite > (spiel.wetter?.sichtweite ?? 900); this.himmel = t0 >= 899;
    const lager = f.lager(_q);
    if (this.einst.ausgleich && !this.himmel) { const r = schussrichtung(lager, this.punkt, f.typ.v0, new THREE.Vector3()); f.eingabe.ziel.copy(lager).addScaledVector(r, 500); } else f.eingabe.ziel.copy(this.punkt);
    // Vorhersage für die Farbe des Fadenkreuzes: echte Flugbahn aus der jetzigen Rohrlage
    if ((this.takt -= dt) <= 0) {
      this.takt = 0.05; const b = spiel.bahnTesten(lager, f.rohrRichtung(), f.typ.v0, f); this.prognose = null; this.bahn = b;
      if (b?.fz?.lebt && b.strecke < (spiel.wetter?.sichtweite ?? 900)) this.prognose = b.fz.team === f.team ? { farbe: 'freund' } : vorhersage(b.fz, b.start, b.richtung, b.laenge, durchschlagBei(f.typ, b.tempo));
    }
  }
}
