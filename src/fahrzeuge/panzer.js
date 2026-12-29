// Panzer = Fahrzeug + Kettenantrieb + drehbarer Turm mit Kanone.
import * as THREE from '../../lib/three.module.min.js';
import { Fahrzeug } from './fahrzeug.js';
import { Kettenantrieb } from './kettenantrieb.js';
import { panzerKoerper } from '../schaden.js';
import { klemme, naehere, winkel, grad, gauss } from '../hilfen.js';

const _i = new THREE.Matrix4(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), EINS = new THREE.Vector3(1, 1, 1), HOCH = new THREE.Vector3(0, 1, 0), QUER = new THREE.Vector3(1, 0, 0);
const koerperSpeicher = {};

export class Panzer extends Fahrzeug {
  constructor(spiel, typ, team, name) {
    super(spiel, typ, team, name, new Kettenantrieb());
    this.koerper = koerperSpeicher[typ.id] ||= panzerKoerper(typ);
    this.module = { motor: 1, kette: 1, turm: 1, kanone: 1, munition: 1 };
    this.turmWinkel = 0; this.rohrWinkel = 0; this.turmTempo = 0; this.nachladen = 0; this.rohrRueck = 0; this.unruhe = 1; this.ketteSeite = 'L';
    this.mWanne = new THREE.Matrix4(); this.mTurm = new THREE.Matrix4(); this.mRohr = new THREE.Matrix4(); this.schuesse = 0;
  }
  get bereit() { return this.nachladen <= 0; }
  /** Aktuelle Streuung in Radiant (eine Standardabweichung). */
  get streuung() { return (this.typ.streuung / 1000) * (0.55 + this.unruhe * 1.5) * (this.defekt('kanone') ? 6 : 1); }

  lageRechnen() {
    const t = this.typ, a = this.antrieb;
    _v.set(this.pos.x, this.pos.y + a.hub, this.pos.z);
    this.mWanne.compose(_v, this.quat, EINS);
    this.mTurm.multiplyMatrices(this.mWanne, _m.compose(_v.set(0, t.turmForm.y, t.turmForm.z), _q.setFromAxisAngle(HOCH, t.kasematte ? 0 : this.turmWinkel), EINS));
    _q.setFromAxisAngle(QUER, -this.rohrWinkel); if (t.kasematte) _q.premultiply(_q2.setFromAxisAngle(HOCH, this.turmWinkel)); // ohne Drehturm schwenkt nur das Rohr
    this.mRohr.multiplyMatrices(this.mTurm, _m.compose(_v.set(0, t.rohr.y, t.rohr.z), _q, EINS));
  }
  /** Drehpunkt der Kanone, Mündung und Rohrrichtung in Weltkoordinaten. */
  lager(aus = new THREE.Vector3()) { return aus.setFromMatrixPosition(this.mRohr); }
  muendung(aus = new THREE.Vector3()) { return aus.set(0, 0, this.typ.rohr.l).applyMatrix4(this.mRohr); }
  rohrRichtung(aus = new THREE.Vector3()) { return aus.set(0, 0, 1).transformDirection(this.mRohr); }
  augpunkt(aus = new THREE.Vector3()) { return aus.set(0, this.typ.turmForm.h + 0.35, 0.2).applyMatrix4(this.mTurm); }

  waffenSchritt(dt) {
    const t = this.typ, e = this.eingabe; if (t.unbewaffnet) { e.feuern = false; return; }
    // Gewünschte Richtung ins Turmkoordinatensystem der Wanne umrechnen
    _v.set(0, t.turmForm.y + t.rohr.y, t.turmForm.z + (t.kasematte ? t.rohr.z : 0)).applyMatrix4(this.mWanne); _w.copy(e.ziel).sub(_v);
    if (_w.lengthSq() > 1) {
      _w.normalize().transformDirection(_i.copy(this.mWanne).invert());
      const ziel = Math.atan2(_w.x, _w.z), soll = t.kasematte ? klemme(ziel, -grad(t.turmWeite), grad(t.turmWeite)) : ziel, hoch = klemme(Math.asin(klemme(_w.y, -1, 1)), grad(t.rohrMin), grad(t.rohrMax));
      const lahm = this.defekt('turm') ? 0.18 : 1, max = grad(t.turm) * lahm, diff = winkel(soll - this.turmWinkel);
      // Turm läuft an und bremst vor dem Ziel ab
      const vSoll = Math.sign(diff) * Math.min(max, Math.sqrt(2 * max * 3.2 * Math.abs(diff)), Math.abs(diff) / Math.max(dt, 1e-3));
      this.turmTempo = naehere(this.turmTempo, vSoll, max * 5 * dt);
      if (Math.abs(diff) < 0.0006) { this.turmWinkel = winkel(soll); this.turmTempo = 0; } else this.turmWinkel = winkel(this.turmWinkel + klemme(this.turmTempo * dt, -Math.abs(diff), Math.abs(diff)));
      this.rohrWinkel = naehere(this.rohrWinkel, hoch, grad(t.rohrTempo) * lahm * dt);
      this.zielFehler = Math.hypot(winkel(ziel - this.turmWinkel), hoch - this.rohrWinkel);
    }
    // Streuung wächst beim Fahren und Drehen und beruhigt sich im Stand
    const stoer = klemme(Math.abs(this.tempo) / t.tempo * 2.2 + Math.abs(this.antrieb.dreh) * 0.9 + Math.abs(this.turmTempo) * 0.55, 0, 3.2);
    this.unruhe = this.unruhe < stoer ? Math.min(stoer, this.unruhe + dt * 5) : Math.max(stoer, this.unruhe - (this.unruhe - stoer + 0.12) * (dt * 1.9) / t.einzielen);
    this.rohrRueck = Math.max(0, this.rohrRueck - dt * (0.5 / Math.sqrt(t.kaliber)));
    const vorher = this.nachladen; this.nachladen = Math.max(0, this.nachladen - dt);
    if (vorher > 0 && this.nachladen === 0) this.spiel.ereignis?.('geladen', this);
    this.lageRechnen();
    if (e.feuern && this.bereit) this.feuern();
    e.feuern = false;
  }

  /** Ohne Drehturm: Lenkung, mit der die Wanne dem Ziel folgt. Null, solange das Rohr allein hinkommt. */
  nachdrehen(genau = 0.75) {
    const z = this.eingabe.ziel, a = winkel(Math.atan2(z.x - this.pos.x, z.z - this.pos.z) - this.kurs), grenze = grad(this.typ.turmWeite);
    this.dreht = Math.abs(a) > grenze * (this.dreht ? 0.15 : genau); return this.dreht ? klemme(-a * 3.2, -1, 1) : 0;
  }

  feuern() {
    const t = this.typ, r = this.rohrRichtung(), s = this.streuung;
    // Streukreis quer zum Rohr
    _v.set(1, 0, 0).transformDirection(this.mRohr); _w.set(0, 1, 0).transformDirection(this.mRohr);
    r.addScaledVector(_v, klemme(gauss(), -2.2, 2.2) * s).addScaledVector(_w, klemme(gauss(), -2.2, 2.2) * s).normalize();
    this.nachladen = t.nachladen * (this.ladeFaktor || 1); this.rohrRueck = 0.42; this.unruhe = Math.min(3.4, this.unruhe + 1.9); this.schuesse++; this.schutz = 0;
    this.antrieb.rueckstoss(this, this.turmWinkel, t.kaliber);
    this.spiel.schuss(this, this.lager(), this.muendung(), r);
  }
}
