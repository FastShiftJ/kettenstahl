// Kurzes Tutorial auf dem Schießplatz: fahren, zielen, Zielfernrohr, Panzerung, Reparatur.
import * as THREE from '../lib/three.module.min.js';
import { PANZER } from './daten.js';
import { Panzer } from './fahrzeuge/panzer.js';

export class Tutorial {
  constructor(spiel, anzeige, touch, fertig) {
    this.s = spiel; this.a = anzeige; this.touch = touch; this.fertig = fertig; this.i = -1; this.ziele = []; this.pause = 0; this.letzter = null;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.16, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a1a })), strahl = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 9, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    strahl.position.y = 4.5; this.ring = new THREE.Group(); this.ring.add(ring, strahl); this.ring.visible = false; spiel.szene.add(this.ring); this.schritte = this.#schritte(); this.#weiter();
  }
  #ziel(typ, x, z, kurs, name) { const f = new Panzer(this.s, PANZER[typ], 1, name); f.aufstellen(x, z, kurs); f.eingabe.ziel.set(x + Math.sin(kurs) * 200, f.pos.y + 2, z + Math.cos(kurs) * 200); this.s.hinzufuegen(f); this.ziele.push(f); this.#marke(x, f.pos.y + 1, z, 'Ziel'); return f; }
  #marke(x, y, z, text) { this.a.wegpunkt = { x, y, z, text }; }
  #ringBei(x, z) { this.ring.position.set(x, this.s.karte.boden(x, z) + 0.4, z); this.ring.visible = true; this.#marke(x, this.ring.position.y + 6, z, 'Ring'); this.rx = x; this.rz = z; }
  #imRing() { const p = this.s.spieler.fahrzeug.pos; return Math.hypot(p.x - this.rx, p.z - this.rz) < 5.5; }
  #schritte() {
    const T = this.touch, S = this.s, ich = () => S.spieler.fahrzeug;
    return [
      { t: 'Losfahren', text: T ? 'Schiebe den linken Joystick nach vorn und fahre in den leuchtenden Ring.' : 'Fahre mit W in den leuchtenden Ring.', k: 'Der Panzer ist schwer: Er braucht Zeit zum Beschleunigen und zum Bremsen.', los: () => this.#ringBei(0, -158), ok: () => this.#imRing() },
      { t: 'Drehen und halten', text: T ? 'Drehe mit dem Joystick, fahre durch den Zaun und bremse im zweiten Ring.' : 'Drehe mit A und D, fahre durch den Zaun und halte mit der Leertaste im zweiten Ring.', k: 'Im Stand dreht der Panzer auf der Stelle.', los: () => this.#ringBei(-8, -108), ok: () => this.#imRing() && Math.abs(ich().tempo) < 0.6 },
      { t: 'Zielen und schießen', text: T ? 'Wische rechts, bis das Fadenkreuz auf dem Ziel liegt. Warte auf den Kreis und drücke den Schussknopf.' : 'Lege das Fadenkreuz mit der Maus auf das Ziel. Warte, bis der Kreis dort ist, dann Linksklick.', k: 'Der Kreis zeigt, wohin die Kanone wirklich zeigt. Der Turm dreht langsamer, als du zielst.', los: () => this.#ziel('leicht', 12, -22, Math.PI / 2, 'Zielpanzer'), ok: () => this.getroffen },
      { t: 'Weit schießen', text: T ? 'Tippe auf die Lupe und triff das ferne Ziel. Die Marken 1 bis 6 stehen für 100 bis 600 Meter.' : 'Rechtsklick öffnet das Zielfernrohr. Lies die Entfernung ab und lege die passende Marke auf das Ziel.', k: 'Granaten fallen im Flug. Der orange Pfeil zeigt die Höhe für die gemessene Entfernung.', los: () => this.#ziel('mittel', -14, 165, -Math.PI / 2, 'Fernziel'), ok: () => this.getroffen },
      { t: 'Dicke Front', text: 'Schieße auf die Front des schweren Panzers. Das Fadenkreuz ist rot: Der Schuss wird nicht durchgehen.', k: 'Grün geht durch, Gelb ist unsicher, Rot prallt ab oder bleibt stecken.', los: () => { const p = ich().pos; this.schwer = this.#ziel('schwer', 4, 0, 0, 'Grollwart'); const w = Math.atan2(p.x - 4, p.z - 0); this.schwer.aufstellen(4, 0, w + 0.32); this.schwer.eingabe.ziel.set(p.x, p.y + 2, p.z); }, ok: () => this.getroffen },
      { t: 'In die Seite', text: 'Fahre um ihn herum und triff Seite oder Heck, bis ein Schuss durchgeht.', k: 'Seitlich ist die Platte halb so dick. Flache Winkel prallen trotzdem ab.', los: () => { this.#marke(this.schwer.pos.x, this.schwer.pos.y + 3, this.schwer.pos.z, 'Seite treffen'); if (!this.schwer.lebt) this.letzter = { art: 'durchschlag' }; }, ok: () => this.letzter?.art === 'durchschlag' },
      { t: 'Reparieren', text: T ? 'Deine Kette ist gerissen. Tippe auf den Schraubenschlüssel und warte kurz.' : 'Deine Kette ist gerissen. Drücke R und warte, bis sie wieder heil ist.', k: 'Motor, Kette, Turm und Kanone lassen sich reparieren. Dabei muss der Panzer stehen.', los: () => { this.a.wegpunkt = null; ich().module.kette = 0; }, ok: () => !ich().defekte.length },
    ];
  }
  #weiter() {
    this.i++; this.getroffen = false; this.letzter = null; this.ring.visible = false; this.a.wegpunkt = null; const q = this.schritte[this.i];
    if (!q) { this.ende(); this.fertig(); return; } q.los(); this.a.aufgabe(q.t, q.text, q.k);
  }
  treffer(e) { this.getroffen = true; this.letzter = e; if (e.zerstoert && this.i === 4) this.letzter = { art: 'durchschlag' }; }
  schritt(dt) {
    if (this.i >= this.schritte.length) return; this.ring.rotation.y += dt * 0.6;
    if (this.pause > 0) { if ((this.pause -= dt) <= 0) this.#weiter(); return; }
    if (this.schritte[this.i].ok()) { this.pause = this.i < 2 ? 0.7 : this.i > 5 ? 1.2 : 3; this.a.hinweis(['Gut gefahren', 'Sauber gehalten', 'Treffer', 'Auf den Punkt', 'Genau so', 'Durchschlag', 'Wieder einsatzbereit'][this.i], '#62d98f', 1.6); this.s.ton.signal(true); return; }
    // Falls ein Übungsziel im falschen Moment zerstört wurde, kommt ein neues
    const z = this.ziele.at(-1); if (z && !z.lebt && [2, 3, 5].includes(this.i) && this.s.zeit - z.todZeit > 3) { this.ziele.pop(); if (this.i === 5) this.schwer = this.#ziel('schwer', z.pos.x + 14, z.pos.z, z.kurs, 'Grollwart'); else this.schritte[this.i].los(); }
  }
  ende() { this.a.aufgabe(null); this.a.wegpunkt = null; this.s.szene.remove(this.ring); this.i = 99; }
}
