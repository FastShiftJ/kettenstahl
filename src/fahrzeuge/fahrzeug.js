// Gemeinsame Grundlage aller Fahrzeuge. Ein Panzer ergänzt nur Kettenantrieb und Turm;
// ein Flugzeug oder Schiff bräuchte später einen eigenen Antrieb, eigene Körper und ein Modell.
import * as THREE from '../../lib/three.module.min.js';
import { DEFEKT_AB, REPARIERBAR } from '../daten.js';

let laufnummer = 0;

export class Fahrzeug {
  /**
   * @param spiel  Gefecht (liefert karte, effekte, ton, fahrzeuge)
   * @param typ    Werte aus daten.js
   * @param antrieb Objekt mit schritt(fahrzeug, dt), bewegt pos/quat
   */
  constructor(spiel, typ, team, name, antrieb) {
    this.id = ++laufnummer; this.spiel = spiel; this.typ = typ; this.team = team; this.name = name; this.antrieb = antrieb;
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.kurs = 0;
    this.tempo = 0; this.geschw = new THREE.Vector3();
    this.leben = typ.leben; this.lebt = true; this.module = {};
    this.schutz = 0; this.reparatur = null; this.koerper = null;
    this.fern = null;   // gesetzt, wenn ein anderer Rechner dieses Fahrzeug lenkt (siehe netz/fern.js)
    this.fahrer = null; // Mensch oder KI, bekommt Statistik gutgeschrieben
    /** Einheitliche Eingabe: Spieler, KI und Tutorial füllen dieselben Felder. */
    this.eingabe = { gas: 0, lenkung: 0, handbremse: false, feuern: false, reparieren: false, ziel: new THREE.Vector3(0, 0, 1e3) };
  }
  defekt(teil) { return this.module[teil] !== undefined && this.module[teil] <= DEFEKT_AB; }
  get defekte() { return REPARIERBAR.filter((t) => this.defekt(t)); }
  vorn(aus = new THREE.Vector3()) { return aus.set(Math.sin(this.kurs), 0, Math.cos(this.kurs)); }
  /** Mittelpunkt für Zielen und Sicht. */
  mitte(aus = new THREE.Vector3()) { return aus.set(this.pos.x, this.pos.y + 1.1, this.pos.z); }

  aufstellen(x, z, kurs) { this.pos.set(x, this.spiel.karte.boden(x, z), z); this.kurs = kurs; this.antrieb.zuruecksetzen(this); }

  schritt(dt) {
    if (!this.lebt) { this.antrieb.schritt(this, dt); this.lageRechnen(); return; }
    this.schutz = Math.max(0, this.schutz - dt);
    if (this.fern) { this.fern.schritt(this, dt); this.lageRechnen(); return; }
    this.antrieb.schritt(this, dt);
    this.lageRechnen();
    this.waffenSchritt(dt);
    this.reparaturSchritt(dt);
  }
  lageRechnen() {}
  waffenSchritt() {}

  /** Taste drücken startet die Reparatur aller ausgefallenen Teile; Anfahren bricht sie ab. */
  reparaturSchritt(dt) {
    const e = this.eingabe;
    if (e.reparieren && !this.reparatur && this.defekte.length) {
      this.reparatur = { teile: this.defekte, zeit: 0, dauer: 2.6 + 1.5 * this.defekte.length }; this.spiel.ereignis?.('reparaturStart', this);
    }
    e.reparieren = false;
    const r = this.reparatur; if (!r) return;
    if (Math.abs(e.gas) > 0.1 && !this.defekt('motor') && !this.defekt('kette')) { this.reparatur = null; return; }
    r.zeit += dt; r.takt = (r.takt || 0) - dt;
    if (r.takt <= 0) { r.takt = 0.55; this.spiel.ton?.werkzeug(this.pos); }
    if (r.zeit >= r.dauer) {
      for (const t of this.defekte) this.module[t] = Math.max(this.module[t], 0.8);
      this.reparatur = null; this.spiel.ereignis?.('repariert', this);
    }
  }

  schadenNehmen(erg) {
    if (!this.lebt) return;
    this.leben -= erg.schaden; this.letzterTreffer = this.spiel.zeit; this.letzterSchuetze = erg.von;
    if (erg.teile.some((t) => t.neu)) this.reparatur = null;
    if (this.leben <= 0) { this.leben = 0; erg.zerstoert = true; this.zerstoeren(erg); }
  }
  zerstoeren(erg) { this.lebt = false; this.todZeit = this.spiel.zeit; this.spiel.fahrzeugZerstoert(this, erg); }
  entfernen() {}
}
