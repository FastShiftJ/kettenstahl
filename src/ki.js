// KI-Fahrer: sehen, entscheiden, fahren, zielen. Benutzt dieselbe Eingabe wie der Spieler.
import * as THREE from '../lib/three.module.min.js';
import { STUFEN, REGELN, SCHWERKRAFT } from './daten.js';
import { klemme, zufall, waehle, winkel, gauss, grad } from './hilfen.js';
import { schussrichtung, flugzeit, vorhersage, durchschlagBei } from './schaden.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), HOCH = new THREE.Vector3(0, 1, 0);

export class KI {
  constructor(teilnehmer, spiel, stufe, nummer) { this.t = teilnehmer; this.spiel = spiel; this.stufe = STUFEN[stufe]; this.nummer = nummer; this.takt = Math.random() * 0.25; this.letzteBahn = null; }

  einsteigen(fz) {
    this.f = fz; fz.ladeFaktor = this.stufe.ladeZuschlag; if (this.spiel.konvoi) { this.#grund(fz); this.zustand = 'punkt'; this.marsch = []; return; } this.#grund(fz);
    // Jeder Panzer bekommt eine Route; nach einer Zerstörung lieber eine andere
    const wege = ['mitte', 'nord', 'sued'], start = ['mitte', 'nord', 'sued', 'mitte', waehle(wege)][this.nummer % 5];
    this.bahn = this.letzteBahn ? waehle(wege.filter((w) => w !== this.letzteBahn)) : start; this.letzteBahn = this.bahn;
    let p = this.spiel.karte.strassen[this.bahn]; if (fz.team === 1) p = [...p].reverse();
    // Zwischenziele der Route bis kurz vor den Fluss bzw. über die Furt
    this.marsch = this.bahn === 'mitte' ? [p[2]] : [p[2], p[4], fz.typ.id === 'leicht' || Math.random() < 0.4 ? p[7] : p[5]];
    this.marsch = this.marsch.map(([x, z]) => ({ x: x + zufall(-5, 5), z: z + zufall(-5, 5) }));
  }

  #grund(fz) {
    this.gesehen = new Map(); this.ziel = null; this.weg = null; this.wegZiel = null; this.zustand = 'marsch'; this.stau = 0; this.befreien = 0; this.befreitN = 0; this.pruefPos = fz.pos.clone(); this.pruefZeit = 0; this.haltZeit = 0; this.deckungAb = 0; this.nx = gauss(); this.ny = gauss(); this.zielZeit = 0; this.warte = zufall(0, 1.6); this.problem = []; this.wegSperre = 0; this.stellungBis = 0;
  }

  schritt(dt) {
    const f = this.f; if (!f || !f.lebt) return; if (this.t.laster) { this.#lastwagen(dt); return; }
    this.takt -= dt; if (this.takt <= 0) { this.takt = 0.22 + Math.random() * 0.06; this.#sehen(0.25); this.#entscheiden(); }
    this.#zielen(dt); this.#fahren(dt); if (this.spiel.wetter.dunkel) f.lampe = !this.ziel && !(this.spiel.konvoi && f.team === 1); // mit Ziel vor Augen wird abgeblendet
    if (f.defekte.length && !f.reparatur) { const eilig = f.defekt('motor') || f.defekt('kette'); if (eilig || !this.ziel || this.zustand === 'deckung') f.eingabe.reparieren = true; }
  }

  // ------------------------------------------------------------ Wahrnehmung
  #sehen(dt) {
    const f = this.f, S = this.spiel, auge = f.augpunkt(_a), jetzt = S.zeit;
    for (const o of S.fahrzeuge) {
      if (o.team === f.team || !o.lebt || o.fahrer?.angekommen) { this.gesehen.delete(o); continue; }
      let g = this.gesehen.get(o); if (!g) this.gesehen.set(o, (g = { wert: 0, sicht: false, pos: null, zeit: -99 }));
      const d = f.pos.distanceTo(o.pos), schoss = jetzt - (o.letzterSchuss ?? -99) < 2.5, hell = S.wetter.dunkel && (o.lampe || schoss) ? 1.7 : 1, reich = this.stufe.sicht * S.wetter.sicht * hell * (schoss ? 1.45 : 1) * (Math.abs(o.tempo) < 0.5 && !schoss ? 0.82 : 1);
      g.sicht = d < reich && (S.karte.sichtfrei(auge, o.augpunkt(_b)) || S.karte.sichtfrei(auge, o.mitte(_b)));
      if (g.sicht) {
        const w = Math.abs(winkel(Math.atan2(o.pos.x - f.pos.x, o.pos.z - f.pos.z) - f.kurs - f.turmWinkel)), tempo = (d < 70 ? 3.4 : 1.7 - d / 340) * (w < 0.7 ? 1.2 : 0.55) * (schoss ? 1.9 : 1);
        g.wert = Math.min(1.6, g.wert + dt * tempo / Math.max(0.4, this.stufe.reaktion * 0.6)); if (g.wert >= 1) { g.pos = o.pos.clone(); g.zeit = jetzt; S.melden(f.team, o); }
      } else g.wert = Math.max(0, g.wert - dt * 0.5);
    }
    // Wer getroffen wird, weiß ungefähr woher
    if (f.letzterSchuetze?.lebt && f.letzterSchuetze.team !== f.team && jetzt - f.letzterTreffer < 1) { const g = this.gesehen.get(f.letzterSchuetze); if (g && g.sicht) g.wert = Math.max(g.wert, 1); }
  }

  #entscheiden() {
    const f = this.f, S = this.spiel, st = this.stufe, jetzt = S.zeit;
    // Ziel wählen: nah, durchschlagbar, angeschlagen und nicht schon von allen beschossen
    let best = null, bw = 1e9;
    for (const [o, g] of this.gesehen) {
      if (!o.lebt || g.wert < 1 || !g.sicht) continue;
      const d = f.pos.distanceTo(o.pos), andere = S.teilnehmer.filter((t) => t.ki && t.ki !== this && t.team === f.team && t.ki.ziel === o).length;
      const w = d - (o === this.ziel ? 45 : 0) + andere * 40 - (1 - o.leben / o.typ.leben) * 45 - (S.imPunkt(o) ? 30 : 0) - (o.reparatur ? 20 : 0) + (o.fahrer?.laster ? 22 : 0);
      if (w < bw) { bw = w; best = o; }
    }
    if (best !== this.ziel) { this.ziel = best; this.zielZeit = 0; this.nx = gauss(); this.ny = gauss(); this.schwach = Math.random() < st.schwachstelle; this.sperrZeit = 0; }

    const dz = this.ziel ? f.pos.distanceTo(this.ziel.pos) : 0, schwach = f.leben < f.typ.leben * 0.35;
    // Deckung aufsuchen, während nachgeladen oder repariert wird
    if (this.ziel && this.zustand !== 'deckung' && jetzt > this.deckungAb && f.nachladen > f.typ.nachladen * 0.45 && f.nachladen < f.typ.nachladen * 0.95) {
      this.deckungAb = jetzt + zufall(3, 6);
      if (Math.random() < st.deckung * (schwach ? 1.4 : 1)) { const p = this.#deckungFinden(this.ziel); if (p) { this.feuerPos = f.pos.clone(); this.zustand = 'deckung'; this.deckungBis = jetzt + 11; this.zielSetzen(p); } }
    }
    if (this.zustand === 'deckung') {
      const fertig = f.nachladen < 0.8 && !f.defekte.length && !f.reparatur;
      if ((fertig && (!schwach || Math.random() < 0.08)) || jetzt > this.deckungBis) { this.zustand = 'vor'; this.vorBis = jetzt + 7; this.zielSetzen(this.feuerPos); }
      return;
    }
    if (this.zustand === 'vor') { if (jetzt > this.vorBis || (!this.weg && !this.ziel)) this.zustand = 'marsch', this.wegZiel = null; else return; }
    // Leichte Panzer umgehen einen Gegner, den sie von vorn nicht durchschlagen
    if (this.zustand === 'flanke') { if (jetzt > this.flankeBis || !this.weg) { this.zustand = 'marsch'; this.wegZiel = null; } else return; }
    if (this.ziel && this.sperrZeit > 2.2 && f.typ.id !== 'schwer' && !f.typ.kasematte && dz < 200) {
      const o = this.ziel, s = Math.random() < 0.5 ? 1 : -1, w = o.kurs + s * zufall(1.7, 2.3), r = zufall(28, 55), p = { x: o.pos.x + Math.sin(w) * r, z: o.pos.z + Math.cos(w) * r };
      this.sperrZeit = -4; if (S.navi.frei(p.x, p.z)) { this.zustand = 'flanke'; this.flankeBis = jetzt + 14; this.zielSetzen(p); return; }
    }
    // Marschieren: Zwischenziele, dann der Einnahmepunkt, dann wechselnde Stellungen
    if (this.zustand === 'marsch') {
      const m = this.marsch[0], eilig = S.punkt.besitzer === 1 - f.team && S.restzeit < 90;
      if (m && !eilig) { if (Math.hypot(m.x - f.pos.x, m.z - f.pos.z) < 16) { this.marsch.shift(); this.wegZiel = null; } else if (!this.wegZiel) this.zielSetzen(m); }
      else { this.zustand = 'punkt'; this.wegZiel = null; }
    }
    if (this.zustand === 'punkt' && (!this.wegZiel || jetzt > this.stellungBis)) {
      if (S.konvoi) { this.stellungBis = jetzt + (f.team === 0 ? zufall(5, 9) : zufall(8, 16)); this.zielSetzen(S.konvoi.stellung(this)); return; }
      const sicher = S.punkt.besitzer === f.team && Math.abs(S.punkt.wert) > 0.95 && S.punkt.anzahl[1 - f.team] === 0, drin = S.teilnehmer.filter((t) => t.team === f.team && t.fahrzeug?.lebt && t.fahrzeug !== f && S.imPunkt(t.fahrzeug)).length;
      this.stellungBis = jetzt + zufall(14, 30); this.zielSetzen(this.#stellung(sicher && drin >= 1));
    }
  }
  /** Stellung im Kreis oder davor, möglichst mit Haus oder Mauer daneben. */
  #stellung(davor) {
    const f = this.f, S = this.spiel, N = S.navi, feind = f.team === 0 ? 1 : -1; let best = null, bw = -1e9;
    for (let i = 0; i < 22; i++) {
      const a = zufall(0, 6.28), r = davor ? zufall(20, 75) : zufall(5, REGELN.punktRadius - 5), x = Math.cos(a) * r + (davor ? feind * 25 : 0), z = Math.sin(a) * r * (davor ? 1.2 : 1); if (!N.frei(x, z)) continue;
      let w = zufall(0, 12); if (Math.abs(x) < 26 && Math.abs(z) < 7) w -= 30; // Brücke frei halten
      for (const h of S.karte.hindernisse) { const d = Math.hypot(h.x - x, h.z - z) - h.r; if (d < 7 && (h.x - x) * feind > 0) { w += 14; break; } }
      for (const o of S.fahrzeuge) if (o !== f && o.lebt && Math.hypot(o.pos.x - x, o.pos.z - z) < 14) w -= 25;
      if (Math.sign(x) === feind && !davor) w -= 8; w -= Math.hypot(x - f.pos.x, z - f.pos.z) * 0.06; if (w > bw) { bw = w; best = { x, z }; }
    }
    return best || { x: -feind * 30, z: zufall(-20, 20) };
  }
  #deckungFinden(feind) {
    const f = this.f, S = this.spiel, auge = feind.augpunkt(new THREE.Vector3()); let best = null, bw = 1e9;
    for (let i = 0; i < 16; i++) {
      const a = zufall(0, 6.28), r = zufall(7, 34), x = f.pos.x + Math.cos(a) * r, z = f.pos.z + Math.sin(a) * r; if (!S.navi.frei(x, z)) continue;
      _b.set(x, S.karte.boden(x, z) + 1.9, z); if (S.karte.sichtfrei(auge, _b, false)) continue;
      const w = r + (Math.hypot(x - feind.pos.x, z - feind.pos.z) < 35 ? 30 : 0) + (S.fahrzeuge.some((o) => o !== f && Math.hypot(o.pos.x - x, o.pos.z - z) < 9) ? 40 : 0); if (w < bw) { bw = w; best = { x, z }; }
    }
    return best;
  }

  // ------------------------------------------------------------ Fahren
  zielSetzen(p) { this.wegZiel = p; this.weg = null; this.wegSperre = 0; }
  #fahren(dt) {
    const f = this.f, e = f.eingabe, S = this.spiel; e.gas = 0; e.lenkung = 0; e.handbremse = false;
    if (this.warte > 0) { this.warte -= dt; return; }
    if (this.befreien > 0) { this.befreien -= dt; e.gas = this.bG; e.lenkung = this.bL; if (this.befreien <= 0) { this.weg = null; this.pruefPos.copy(f.pos); this.pruefZeit = 0; } return; }
    this.wegSperre -= dt;
    if (this.wegZiel && !this.weg && this.wegSperre <= 0 && S.wegBudget > 0) {
      S.wegBudget--; this.weg = S.navi.suche(f.pos.x, f.pos.z, this.wegZiel.x, this.wegZiel.z); this.wi = 1; if (!this.weg) { this.wegSperre = 1.5; this.wegZiel = null; }
    }
    const o = this.ziel, sicht = o && this.gesehen.get(o)?.sicht;
    // Schießhalt: kurz stehen bleiben, wenn die Kanone gleich bereit ist
    const schusshalt = sicht && f.nachladen < 0.9 && this.zielZeit > this.stufe.reaktion * 0.4 && this.zustand !== 'deckung' && this.haltZeit < 6 && !(f.typ.id === 'leicht' && f.pos.distanceTo(o.pos) < 60);
    if (schusshalt) { this.haltZeit += dt; this.#anwinkeln(o); this.pruefZeit = 0; this.pruefPos.copy(f.pos); return; }
    if (f.nachladen > 1.5 || !sicht) this.haltZeit = Math.max(0, this.haltZeit - dt * 2);
    if (!this.weg) { if (o) this.#anwinkeln(o); return; }
    let p = this.weg[this.wi]; while (p && Math.hypot(p.x - f.pos.x, p.z - f.pos.z) < (this.wi === this.weg.length - 1 ? 3.2 : 5)) p = this.weg[++this.wi];
    if (!p) { this.weg = null; if (this.zustand === 'deckung' || this.zustand === 'punkt') this.wegSperre = 1e9; else if (this.zustand !== 'marsch') this.wegZiel = null; return; }
    const dx = p.x - f.pos.x, dz = p.z - f.pos.z, d = Math.hypot(dx, dz); let err = winkel(Math.atan2(dx, dz) - f.kurs), rueck = false;
    // Kurze Strecken in Deckung rückwärts fahren: die dicke Front bleibt beim Gegner
    if (this.zustand === 'deckung' && Math.abs(err) > 1.9 && d < 40) { rueck = true; err = winkel(err + Math.PI); }
    let lenk = klemme(-err * 2.3, -1, 1), gas = Math.abs(err) > 0.95 ? (f.typ.id === 'leicht' ? 0.2 : 0) : klemme(1.12 - Math.abs(err) * 1.05, 0.25, 1);
    if (this.wi === this.weg.length - 1) gas *= klemme(d / (4 + Math.abs(f.tempo) * 1.3), 0.25, 1);
    const naechster = this.weg[this.wi + 1]; if (naechster && d < 6 + Math.abs(f.tempo) * 1.4) { const k = Math.abs(winkel(Math.atan2(naechster.x - p.x, naechster.z - p.z) - Math.atan2(dx, dz))); if (k > 0.5) gas *= Math.abs(f.tempo) > f.typ.tempo * 0.45 ? 0.1 : 0.7; }
    // Anderen Panzern ausweichen
    const rs = rueck ? -1 : 1, vx = Math.sin(f.kurs) * rs, vz = Math.cos(f.kurs) * rs;
    for (const q of S.fahrzeuge) {
      if (q === f || q.versunken) continue; const ax = q.pos.x - f.pos.x, az = q.pos.z - f.pos.z, ab = Math.hypot(ax, az); if (ab > 17) continue;
      const vor = (ax * vx + az * vz) / ab; if (vor < 0.45) continue; const seite = ax * vz - az * vx; // >0: liegt links (+X)
      lenk += (seite > 0 ? 1 : -1) * (1 - ab / 17) * 1.5 * rs; const nah = f.koerper.radius + q.koerper.radius - 1.5;
      if (ab < nah && vor > 0.75) gas *= q.lebt && q.id < f.id && q.team === f.team ? 0 : 0.35;
    }
    e.gas = gas * rs; e.lenkung = klemme(lenk, -1, 1);
    this.#festPruefen(dt, Math.abs(gas) > 0.15 || Math.abs(lenk) > 0.4);
  }
  /** Lastwagen: der Strecke folgen, Abstand halten, ohne Begleitung warten. Reifen flickt die Besatzung selbst. */
  #lastwagen(dt) {
    const f = this.f, K = this.spiel.konvoi, e = f.eingabe, z = K.fahrziel(this.t); if (f.defekte.length && !f.reparatur) e.reparieren = true;
    e.ziel.set(f.pos.x + Math.sin(f.kurs) * 200, f.pos.y + 1, f.pos.z + Math.cos(f.kurs) * 200);
    if (!z || (this.t.angekommen && Math.hypot(z.x - f.pos.x, z.z - f.pos.z) < 5)) { e.gas = e.lenkung = 0; e.handbremse = true; this.pruefZeit = 0; this.pruefPos.copy(f.pos); return; }
    if (!this.wegZiel || Math.hypot(this.wegZiel.x - z.x, this.wegZiel.z - z.z) > 12 || !this.weg) { if (this.wegSperre > 1e8) this.wegSperre = 0; if (this.wegSperre <= 0) this.zielSetzen({ x: z.x, z: z.z }); }
    this.zustand = 'konvoi'; this.#fahren(dt);
  }
  /** Hull-Winkel: Bug leicht schräg zum Gegner, das macht die Panzerung wirksam dicker. */
  #anwinkeln(o) { const f = this.f; if (f.typ.kasematte) { f.eingabe.lenkung = f.nachdrehen(); return; } const z = winkel(Math.atan2(o.pos.x - f.pos.x, o.pos.z - f.pos.z) - f.kurs), s = (f.id % 2 ? 1 : -1) * grad(f.typ.id === 'leicht' ? 0 : 20), err = winkel(z + s); if (Math.abs(err) > 0.22) f.eingabe.lenkung = klemme(-err * 1.6, -0.8, 0.8); }
  /** Bleibt der Panzer trotz Gas stehen, setzt er zurück, merkt sich die Stelle und plant neu. */
  #festPruefen(dt, will) {
    const f = this.f; if (!will || f.defekt('motor') || f.defekt('kette')) { this.pruefZeit = 0; this.pruefPos.copy(f.pos); return; }
    this.pruefZeit += Math.abs(f.antrieb.dreh) > 0.12 ? dt * 0.3 : dt; const weg = f.pos.distanceTo(this.pruefPos); if (weg > 2.2) { this.pruefPos.copy(f.pos); this.pruefZeit = 0; if (this.befreitN && Math.random() < 0.02) this.befreitN = 0; return; }
    if (this.pruefZeit < 3) return;
    this.befreitN++; this.pruefZeit = 0; this.befreien = zufall(1, 2.1); this.bG = this.befreitN % 3 === 0 ? 1 : -1; this.bL = zufall(-1, 1); this.spiel.problemstelle(f.pos.x + Math.sin(f.kurs) * 4.5 * -this.bG, f.pos.z + Math.cos(f.kurs) * 4.5 * -this.bG);
    if (this.befreitN % 4 === 0) { this.marsch = []; this.zustand = 'punkt'; this.wegZiel = null; }
  }

  // ------------------------------------------------------------ Zielen und Schießen
  #zielen(dt) {
    const f = this.f, S = this.spiel, st = this.stufe, e = f.eingabe, o = this.ziel;
    if (!o || !o.lebt) {
      this.ziel = null; let p = null, zeit = -99; for (const [q, g] of this.gesehen) if (q.lebt && g.pos && g.zeit > zeit && S.zeit - g.zeit < 9) { p = g.pos; zeit = g.zeit; }
      const m = S.meldung(f.team); if (!p && m) p = m;
      if (p) e.ziel.set(p.x, p.y + 1.5, p.z); else { const w = (f.team === 0 ? 1 : -1) * Math.PI / 2 + Math.sin(S.zeit * 0.35 + f.id) * 0.8; e.ziel.set(f.pos.x + Math.sin(w) * 200, f.pos.y + 3, f.pos.z + Math.cos(w) * 200); }
      return;
    }
    this.zielZeit += dt;
    // Zielfehler wandert langsam und wird mit der Zeit kleiner
    const k = Math.sqrt(dt) * 0.55; this.nx += -this.nx * dt * 0.5 + gauss() * k; this.ny += -this.ny * dt * 0.5 + gauss() * k;
    const lager = f.lager(_a), d = lager.distanceTo(o.pos), t = flugzeit(d, f.typ.v0);
    const hoehe = this.schwach ? (o.typ.id === 'schwer' ? 0.86 : 0.95) : 1.25;
    _b.set(0, hoehe, 0).applyQuaternion(o.quat).add(o.pos).addScaledVector(o.geschw, t * st.vorhalt);
    schussrichtung(lager, _b, f.typ.v0, _d);
    if (this.zielZeit < st.reaktion * 0.45) return; // noch nicht reagiert: Turm bleibt, wo er ist
    const gross = (st.fehler * Math.exp(-(this.zielZeit - st.reaktion * 0.45) / st.beruhigen) + st.restfehler) * (1 + Math.abs(f.tempo) / 9 + Math.hypot(o.geschw.x, o.geschw.z) / 16);
    _d.applyQuaternion(_q.setFromAxisAngle(HOCH, this.nx * gross)); _d.y += this.ny * gross * 0.6; _d.normalize(); e.ziel.copy(lager).addScaledVector(_d, 400);
    if (this.zielZeit < st.reaktion || !f.bereit || !this.gesehen.get(o)?.sicht) return;
    this.schussTakt = (this.schussTakt || 0) - dt; if (this.schussTakt > 0) return;
    if (f.zielFehler > 0.004 + 0.7 / d || (f.unruhe > 1.1 && this.zielZeit < 6)) return;
    this.schussTakt = 0.18; const r = f.rohrRichtung(_d), b = S.bahnTesten(lager, r, f.typ.v0, f);
    if (b?.fz && b.fz.team === f.team && b.fz.lebt) { this.sperrZeit = (this.sperrZeit || 0) + 0.18; return; }
    if (b && !b.fz && b.strecke < d - 9) { this.sperrZeit = (this.sperrZeit || 0) + 0.18; return; }
    if (b?.fz === o && st.id !== 'leicht') { const v = vorhersage(o, b.start, b.richtung, b.laenge, durchschlagBei(f.typ, b.tempo)); if (v?.farbe === 'rot') { this.sperrZeit = (this.sperrZeit || 0) + 0.18; this.schwach = !this.schwach || o.typ.id !== 'schwer'; if (this.zielZeit < st.reaktion + 3.5) return; } }
    e.feuern = true; this.nx += gauss() * 0.7; this.ny += gauss() * 0.7;
  }
}
