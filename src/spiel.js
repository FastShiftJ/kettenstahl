// Ein Gefecht: Teams, Tickets, Einnahmepunkt, Granaten, Wiedereinstieg. Kennt weder Tastatur noch HTML.
import * as THREE from '../lib/three.module.min.js';
import { PANZER_LISTE, REGELN, KONVOI, WETTER, KI_NAMEN, typVon, SCHWERKRAFT, LUFTWIDERSTAND } from './daten.js';
import { Panzer } from './fahrzeuge/panzer.js';
import { PanzerModell } from './fahrzeuge/modell.js';
import { beruehrungen, trefferAuswerten } from './schaden.js';
import { Navigation } from './navigation.js';
import { KI } from './ki.js';
import { Konvoi } from './konvoi.js';
import { Fernlenkung } from './netz/fern.js';
import { waehle, zufall, klemme } from './hilfen.js';

const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
const leereStatistik = () => ({ abschuesse: 0, verluste: 0, schuesse: 0, treffer: 0, durchschlaege: 0, abpraller: 0, schaden: 0, einnahme: 0 });

export class Gefecht {
  /** melden: { treffer, eigenerTreffer, abschuss, zerstoert, punkt, geladen, … } – alles optional */
  /**
   * Mehrspieler: netz bekommt alles gemeldet, was andere Rechner wissen müssen. Beim Gastgeber nennt gaeste die Plätze 1–3 mit
   * echten Spielern (Map Platz → Panzer). Beim Gast enthält welt den Snapshot des Gastgebers; gerechnet wird dort nur der eigene Panzer.
   */
  constructor({ karte, szene, effekte, ton, stufe = 'mittel', panzer = 'mittel', melden = {}, modus = 'gefecht', wetter = 'abend', tarn = 'werk', netz = null, gaeste = null, welt = null, wartet = false }) {
    Object.assign(this, { karte, szene, effekte, ton, stufe, modus, rueck: melden, netz, wartet }); this.gast = !!welt; if (welt) { modus = welt.modus; wetter = welt.wetter; }
    this.modus = modus; this.schlacht = modus !== 'platz'; this.wetter = WETTER[wetter] || WETTER.abend; this.tarn = tarn;
    this.zeit = 0; this.restzeit = REGELN.dauer; this.tickets = [REGELN.tickets, REGELN.tickets]; this.ticketRest = 0; this.vorbei = null;
    this.punkt = { wert: 0, besitzer: null, anzahl: [0, 0], umkaempft: false };
    this.fahrzeuge = []; this.granaten = []; this.teilnehmer = []; this.meldungen = [new Map(), new Map()]; this.probleme = []; this.wegBudget = 1; this.naviAlt = true; this.ohr = _p.clone();
    if (modus === 'konvoi') { this.konvoi = new Konvoi(this, welt?.konvoi.weg); this.tickets = [KONVOI.laster, KONVOI.reserve]; }
    if (welt) this.#ausSnapshot(welt);
    else if (this.schlacht) {
      this.navi = karte.navi ||= new Navigation(karte); this.navi.dynamisch([]);
      const auf = [['mittel', 'schwer', 'leicht', 'jaeger', 'mittel'], ['mittel', 'schwer', 'leicht', 'jaeger', 'schwer']]; auf[1][4] = waehle(['leicht', 'schwer', 'mittel']);
      for (const team of [0, 1]) for (let i = 0; i < REGELN.proTeam; i++) {
        const mensch = team === 0 && i === 0, t = { name: mensch ? 'Du' : KI_NAMEN[team][i], team, mensch, typ: mensch ? panzer : auf[team][i], fahrzeug: null, einstieg: 0, stat: leereStatistik() };
        const g = team === 0 ? gaeste?.get(i) : null; if (g) { t.vonFern = true; t.name = `Spieler ${i + 1}`; t.typ = g.typ; t.tarn = g.tarn; } if (mensch) t.tarn = tarn;
        if (!mensch && !g) t.ki = new KI(t, this, team === 1 ? stufe : 'mittel', i); this.teilnehmer.push(t); if (!this.konvoi) this.einsteigen(t, t.typ, i);
      }
      if (this.konvoi) { // Erst die Lastwagen auf die Straße, dann alle anderen drumherum
        const kaempfer = [...this.teilnehmer];
        for (let i = 0; i < KONVOI.laster; i++) { const t = { name: `Laster ${i + 1}`, team: 0, laster: true, platz: i, typ: 'laster', strecke: 34 - i * 8, fahrzeug: null, einstieg: 0, stat: leereStatistik() }; t.ki = new KI(t, this, 'mittel', 10 + i); this.teilnehmer.push(t); this.einsteigen(t, 'laster', 0, { ...this.konvoi.ort(t.strecke), nr: 1 }); }
        kaempfer.forEach((t, i) => this.einsteigen(t, t.typ, i));
        for (const [i, wann] of [[8, 38], [9, 70]]) { const t = this.teilnehmer[i], f = t.fahrzeug; this.entfernen(f); f.lebt = false; f.versunken = true; t.einstieg = wann; } // die Angreifer kommen in Wellen
      }
    } else { const t = { name: 'Du', team: 0, mensch: true, typ: panzer, tarn, stat: leereStatistik(), einstieg: 0 }; this.teilnehmer.push(t); this.einsteigen(t, panzer, 2); }
  }
  get spieler() { return this.teilnehmer.find((t) => t.mensch); }

  hinzufuegen(fz) { fz.modell = new PanzerModell(fz.typ, fz.team, fz.fahrer?.tarn); this.szene.add(fz.modell.gruppe); this.fahrzeuge.push(fz); fz.schritt(1e-3); fz.modell.folgen(fz, true); return fz; }
  /** Fährt diesen Teilnehmer ein anderer Rechner? */
  #fremd(t) { return this.gast ? !t.mensch : !!t.vonFern; }
  entfernen(f) { this.szene.remove(f.modell.gruppe); f.modell.entsorgen(); const i = this.fahrzeuge.indexOf(f); if (i >= 0) this.fahrzeuge.splice(i, 1); this.meldungen[1 - f.team].delete(f); }
  einsteigen(t, typ, platz = null, ort = null) {
    if (t.fahrzeug?.lebt) this.entfernen(t.fahrzeug);
    const b = this.karte.basen[t.team], plaetze = [0, -12, 12, -24, 24]; let best = plaetze[platz ?? 0];
    if (platz === null) { let bd = -1; for (const p of plaetze) { const d = Math.min(...this.fahrzeuge.filter((f) => !f.versunken).map((f) => Math.hypot(f.pos.x - b.x, f.pos.z - (b.z + p))), 60) + Math.random(); if (d > bd) { bd = d; best = p; } } }
    const fz = new Panzer(this, typVon(typ), t.team, t.name); fz.fahrer = t; t.fahrzeug = fz; t.typ = typ;
    fz.nr = t.nr = ort?.nr ?? (t.nr || 0) + 1; if (this.#fremd(t)) fz.fern = new Fernlenkung();
    if (!ort && this.konvoi && (t.team === 1 || platz === null)) { ort = this.konvoi.einstieg(t.team); }
    if (ort) fz.aufstellen(ort.x, ort.z, ort.kurs); else if (this.schlacht) fz.aufstellen(b.x, b.z + best, b.blick); else fz.aufstellen(b.x, b.z, b.blick);
    fz.turmWinkel = 0; fz.schutz = REGELN.schutzZeit; const blick = ort ? ort.kurs : b.blick; fz.eingabe.ziel.set(fz.pos.x + Math.sin(blick) * 300, fz.pos.y + 2, fz.pos.z + Math.cos(blick) * 300); fz.lampe = !!this.wetter.dunkel && !(this.konvoi && t.team === 1); this.hinzufuegen(fz); t.ki?.einsteigen(fz); if (!this.gast) this.netz?.eingestiegen(t); return fz;
  }

  // ------------------------------------------------------------ Mehrspieler
  /** Alles, was ein neuer Mitspieler braucht, um in dieselbe Welt einzusteigen. */
  snapshot(ich) {
    const r = (v) => Math.round(v * 1000) / 1000;
    return { stufe: this.stufe, modus: this.modus, wetter: this.wetter.id, konvoi: this.konvoi?.stand(), wartet: this.wartet, zeit: r(this.zeit), restzeit: r(this.restzeit), tickets: this.tickets, punkt: this.punkt, vorbei: this.vorbei, ich, baeume: this.karte.natur.liegende(),
      tn: this.teilnehmer.map((t, i) => ({ name: i === 0 ? 'Spieler 1' : t.name, team: t.team, typ: t.typ, tarn: t.tarn, laster: t.laster, platz: t.platz, nr: t.nr, einstieg: r(t.einstieg), stat: t.stat })),
      fz: this.fahrzeuge.filter((f) => !f.versunken).map((f) => ({ i: this.teilnehmer.indexOf(f.fahrer), nr: f.nr, typ: f.typ.id, x: r(f.pos.x), z: r(f.pos.z), kurs: r(f.kurs), turm: r(f.turmWinkel), rohr: r(f.rohrWinkel), leben: r(f.leben), module: f.module, lebt: f.lebt, alter: f.lebt ? 0 : r(this.zeit - f.todZeit), schutz: r(Math.min(f.schutz, 1e6)), lampe: !!f.lampe })) };
  }
  #ausSnapshot(w) {
    this.zeit = w.zeit; this.restzeit = w.restzeit; this.tickets = w.tickets; this.punkt = w.punkt; this.vorbei = w.vorbei; this.wartet = w.wartet; this.karte.natur.herstellen(w.baeume);
    this.teilnehmer = w.tn.map((t, i) => ({ ...t, mensch: i === w.ich, name: i === w.ich ? 'Du' : t.name, fahrzeug: null }));
    for (const o of w.fz) {
      const t = this.teilnehmer[o.i], f = new Panzer(this, typVon(o.typ), t.team, t.name); f.fahrer = t; f.nr = o.nr; if (!t.fahrzeug || o.nr >= t.fahrzeug.nr) t.fahrzeug = f; if (!t.mensch) f.fern = new Fernlenkung();
      f.aufstellen(o.x, o.z, o.kurs); f.turmWinkel = o.turm; f.rohrWinkel = o.rohr; f.leben = o.leben; Object.assign(f.module, o.module); f.schutz = o.schutz; f.lampe = o.lampe; f.eingabe.ziel.set(o.x + Math.sin(o.kurs + o.turm) * 300, f.pos.y + 2, o.z + Math.cos(o.kurs + o.turm) * 300);
      if (!o.lebt) { f.lebt = false; f.todZeit = this.zeit - o.alter; } this.hinzufuegen(f); if (!o.lebt) f.modell.ausbrennen();
    }
    this.konvoi?.setzen(w.konvoi);
  }
  /** Gastgeber: Ein Mitspieler übernimmt den Platz einer KI. */
  uebernehmen(i, typ, tarn) { const t = this.teilnehmer[i]; t.ki = null; t.vonFern = true; t.name = `Spieler ${i + 1}`; t.tarn = tarn; t.stat = leereStatistik(); if (!this.vorbei) this.einsteigen(t, typ); return t; }
  /** Gastgeber: Der Mitspieler ist weg, die KI fährt seinen Panzer weiter. */
  freigeben(i) { const t = this.teilnehmer[i]; if (!t?.vonFern) return; t.vonFern = false; t.tarn = null; t.name = KI_NAMEN[t.team][i]; t.ki = new KI(t, this, 'mittel', i); const f = t.fahrzeug; f.fern = null; f.name = t.name; f.tempo = 0; f.eingabe.gas = f.eingabe.lenkung = 0; t.ki.einsteigen(f); }
  /** Schuss von einem anderen Rechner: hier nur zu sehen und zu hören. Über Treffer entscheidet der Schütze, über Schaden der Gastgeber. */
  fremderSchuss(f, lager, muendung, richtung) { f.rohrRueck = 0.42; f.schutz = 0; f.schuesse++; f.antrieb.rueckstoss(f, f.turmWinkel, f.typ.kaliber); this.schuss(f, lager, muendung, richtung, true); }
  /** Gastgeber: Ein Mitspieler meldet einen Treffer. Panzerung, Bauteile und Schaden werden hier ausgewertet. */
  fremderTreffer(von, f, start, richtung, tempo, turm, rohr) {
    const alt = [f.turmWinkel, f.rohrWinkel]; f.turmWinkel = turm; f.rohrWinkel = rohr; f.lageRechnen(); // so, wie der Schütze das Ziel gesehen hat
    const d = richtung.clone().transformDirection(f.mWanne), p = start.clone().applyMatrix4(f.mWanne), g = { p, v: d.clone().multiplyScalar(tempo), typ: von.typ, schuetze: von, tempo, start: p.clone(), t: 0 };
    this.#treffer(g, f, d, 16); [f.turmWinkel, f.rohrWinkel] = alt; f.lageRechnen();
  }
  /** Gast: fertig ausgewerteter Treffer vom Gastgeber. */
  trefferZeigen(e, eigenerSchuss) {
    const f = e.ziel, n = e.normale || e.richtung.clone().negate(), eigen = !!f.fahrer?.mensch, wk = Math.atan2(e.richtung.x, e.richtung.z) - f.kurs, w = ((e.von?.typ.kaliber || 1) * 7) / f.typ.masse; f.antrieb.stoss(-Math.cos(wk) * w, -Math.sin(wk) * w, 0);
    if (e.art === 'abprall') { this.effekte.abpraller(e.punkt, e.richtung.clone().reflect(n).normalize()); this.ton.querschlaeger(e.punkt); } else { this.effekte.einschlagPanzer(e.punkt, n, e.art === 'durchschlag'); if (!eigenerSchuss) this.ton.metall(e.punkt, e.art === 'durchschlag', eigen); }
    if (eigen) { this.#wackeln(e.punkt, 0.8, 60); f.letzterTreffer = this.zeit; if (e.teile.some((t) => t.neu)) f.reparatur = null; }
    this.#narbe(e); if (e.zerstoert && f.lebt) { f.leben = 0; f.zerstoeren(e); }
    if (eigen) this.rueck.eigenerTreffer?.(e); if (eigenerSchuss) this.rueck.treffer?.(e);
  }
  /** Einschussloch oder Schramme auf der getroffenen Platte. */
  #narbe(e) { if (e.normale && ['durchschlag', 'abprall', 'gestoppt'].includes(e.art) && e.platte !== 'Blende') e.ziel.modell.einschuss(e.ziel, e.punkt, e.normale, e.platte.startsWith('Turm'), e.art === 'durchschlag'); }
  beenden(v) { if (this.vorbei) return; this.vorbei = v; this.rueck.ende?.(v); }
  /** Gastgeber: Auch echte Spieler klären Gegner auf, sonst sähe ein Team aus vier Menschen fast nichts auf der Karte. */
  #aufklaeren(dt) {
    if ((this.aufTakt = (this.aufTakt || 0) - dt) > 0) return; this.aufTakt = 0.3; const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const t of this.teilnehmer) if ((t.mensch || t.vonFern) && t.fahrzeug.lebt) { t.fahrzeug.augpunkt(a); for (const o of this.fahrzeuge) if (o.team !== t.team && o.lebt && o.pos.distanceTo(t.fahrzeug.pos) < 260 && this.karte.sichtfrei(a, o.augpunkt(b))) this.melden(t.team, o); }
  }

  // ------------------------------------------------------------ Ablauf
  schritt(dt) {
    this.zeit += dt; this.wegBudget = 1;
    if (this.wartet) for (const f of this.fahrzeuge) f.schutz = REGELN.schutzZeit; // vor dem Start kann niemand Schaden nehmen
    for (const t of this.teilnehmer) { if (this.gast && !t.mensch) continue; if (t.ki) { if (this.wartet) continue; if (t.fahrzeug.lebt) { if (!this.vorbei) t.ki.schritt(dt); } else if (!this.vorbei && !t.laster && !(this.konvoi && t.team === 1 && this.tickets[1] <= 0) && (t.einstieg -= dt) <= 0) this.einsteigen(t, waehle(PANZER_LISTE.filter((p) => p.id !== t.typ)).id); } else if (!t.fahrzeug.lebt) t.einstieg = Math.max(0, t.einstieg - dt); }
    for (const f of this.fahrzeuge) if (!f.versunken) f.schritt(dt);
    this.#granaten(dt); this.karte.schritt(dt);
    // Wracks brennen aus und versinken
    for (let i = this.fahrzeuge.length - 1; i >= 0; i--) { const f = this.fahrzeuge[i]; if (f.lebt) continue; const alt = this.zeit - f.todZeit; if (alt > 32 && !f.versunken) { f.versunken = true; this.naviAlt = true; } if (alt > 36) { this.szene.remove(f.modell.gruppe); f.modell.entsorgen(); this.fahrzeuge.splice(i, 1); } }
    if (!this.schlacht || this.gast) return; if (this.netz) this.#aufklaeren(dt);
    for (let i = this.probleme.length - 1; i >= 0; i--) if (this.zeit > this.probleme[i].bis) { this.probleme.splice(i, 1); this.naviAlt = true; }
    if (this.naviAlt) { this.naviAlt = false; this.navi.dynamisch([...this.fahrzeuge.filter((f) => !f.lebt && !f.versunken).map((f) => f.pos), ...this.probleme]); }
    if (!this.vorbei && !this.wartet) { if (this.konvoi) this.#konvoi(dt); else this.#punktUndTickets(dt); }
  }
  #konvoi(dt) {
    const K = this.konvoi, sieger = K.schritt(dt); this.tickets[0] = KONVOI.laster - K.verloren; this.restzeit = Math.max(0, this.restzeit - dt);
    if (sieger !== null) this.#beenden('konvoi', sieger); else if (this.restzeit <= 0) this.#beenden('zeit', 1);
    else if (this.tickets[1] <= 0 && !this.fahrzeuge.some((f) => f.team === 1 && f.lebt)) { K.angekommen += K.unterwegs.length; this.#beenden('abgewehrt', 0); }
  }
  imPunkt(f) { if (this.konvoi) return false; return Math.hypot(f.pos.x, f.pos.z) < REGELN.punktRadius; }
  #punktUndTickets(dt) {
    const P = this.punkt; P.anzahl = [0, 0]; for (const f of this.fahrzeuge) if (f.lebt && this.imPunkt(f)) P.anzahl[f.team]++;
    const diff = P.anzahl[0] - P.anzahl[1]; P.umkaempft = P.anzahl[0] > 0 && P.anzahl[1] > 0;
    if (!P.umkaempft && diff) {
      const s = Math.sign(diff), vor = P.wert; P.wert = klemme(P.wert + (s * (0.6 + 0.4 * Math.min(3, Math.abs(diff))) * dt) / REGELN.einnahmeZeit, -1, 1);
      if (vor !== P.wert) for (const t of this.teilnehmer) if (t.fahrzeug.lebt && t.team === (s > 0 ? 0 : 1) && this.imPunkt(t.fahrzeug)) t.stat.einnahme += dt;
      if (P.besitzer !== null && P.wert * (P.besitzer === 0 ? 1 : -1) <= 0) { this.rueck.punkt?.('neutral', P.besitzer); P.besitzer = null; }
      if (Math.abs(P.wert) === 1 && P.besitzer === null) { P.besitzer = P.wert > 0 ? 0 : 1; this.rueck.punkt?.('erobert', P.besitzer); }
    }
    if (P.besitzer !== null) { this.ticketRest += dt; if (this.ticketRest >= REGELN.ticketTakt) { this.ticketRest -= REGELN.ticketTakt; this.#ticket(1 - P.besitzer, 1); } }
    this.restzeit = Math.max(0, this.restzeit - dt); if (this.restzeit <= 0) this.#beenden('zeit');
  }
  #ticket(team, n) { this.tickets[team] = Math.max(0, this.tickets[team] - n); if (this.tickets[team] <= 0) this.#beenden('tickets'); }
  #beenden(grund, sieger) { if (this.vorbei) return; const [a, b] = this.tickets; this.vorbei = { sieger: sieger !== undefined ? sieger : a === b ? null : a > b ? 0 : 1, grund, an: this.konvoi?.angekommen, zeit: this.zeit }; this.netz?.ende(this); this.rueck.ende?.(this.vorbei); }

  melden(team, o) { this.meldungen[team].set(o, { pos: o.pos.clone(), zeit: this.zeit }); }
  meldung(team) { let best = null, z = this.zeit - 6; for (const [o, m] of this.meldungen[team]) if (o.lebt && m.zeit > z) { z = m.zeit; best = m.pos; } return best; }
  /** Vom Team gesehene Gegner (für Minikarte und Markierungen). */
  aufgeklaert(o) { const m = this.meldungen[0].get(o); return m && this.zeit - m.zeit < 2.5; }
  problemstelle(x, z) { this.probleme.push({ x, z, bis: this.zeit + 14 }); if (this.probleme.length > 12) this.probleme.shift(); this.naviAlt = true; }
  ereignis(name, f) { if (name === 'repariert') this.netz?.repariert(f); if (f.fahrer?.mensch) this.rueck[name]?.(f); }

  // ------------------------------------------------------------ Schießen
  schuss(f, lager, muendung, richtung, geist = false) {
    const k = f.typ.kaliber, eigen = !!f.fahrer?.mensch; f.letzterSchuss = this.zeit; if (f.fahrer && !this.gast) f.fahrer.stat.schuesse++;
    this.granaten.push({ p: lager.clone(), v: richtung.clone().multiplyScalar(f.typ.v0), typ: f.typ, schuetze: f, t: 0, spur: this.effekte.leuchtspur(f.team), start: muendung.clone(), geist }); if (!geist) this.netz?.schuss(f, lager, muendung, richtung);
    this.effekte.muendungsfeuer(muendung, richtung, k, eigen && this.imVisier); this.effekte.bodenstaub(f.pos.x + richtung.x * 4, f.pos.y, f.pos.z + richtung.z * 4, k * 0.8); this.ton.schuss(muendung, k, eigen); this.#wackeln(muendung, k * (eigen ? 0.5 : 0.8), eigen ? 200 : 40);
    this.rueck.schuss?.(f);
  }
  #wackeln(p, st, weite) { const d = p.distanceTo(this.ohr); this.effekte.wackeln = Math.min(1.4, this.effekte.wackeln + st * Math.max(0, 1 - d / weite)); }
  #granaten(dt) {
    for (let i = this.granaten.length - 1; i >= 0; i--) {
      const g = this.granaten[i]; g.t += dt; g.v.multiplyScalar(Math.exp(-LUFTWIDERSTAND * dt)); g.v.y -= SCHWERKRAFT * dt;
      const tempo = g.v.length(), l = tempo * dt; _d.copy(g.v).divideScalar(tempo); g.tempo = tempo;
      let weg = false; const stat = this.karte.strahl(g.p, _d, l); let tv = stat ? stat.t : l, ziel = null;
      if (!g.abgeprallt) for (const f of this.fahrzeuge) { if (f === g.schuetze || f.versunken) continue; const b = beruehrungen(f, g.p, _d, tv); if (b.length && b[0].t <= tv) { tv = b[0].t; ziel = f; } }
      if (ziel && ziel.lebt && ziel.team !== g.schuetze.team && (g.geist || this.gast)) { weg = true; if (!g.geist) { _p.copy(g.p).addScaledVector(_d, tv); this.ton.metall(_p, false); this.netz.getroffen(g, ziel, _p, _d); } }
      else if (ziel) weg = this.#treffer(g, ziel, _d.clone(), l);
      else if (stat) { const art = stat.art; if (g.abgeprallt) this.effekte.einschlagBoden(stat.punkt, stat.normale, 0.35, art); else { this.effekte.einschlagBoden(stat.punkt, stat.normale, g.typ.kaliber, art); this.ton.einschlag(stat.punkt, g.typ.kaliber, !['boden', 'wasser'].includes(art)); this.#wackeln(stat.punkt, 0.35 * g.typ.kaliber, 30); if (g.schuetze.fahrer?.mensch) this.rueck.daneben?.(stat); } weg = true; }
      if (!weg) { if (!g.neu) g.p.addScaledVector(_d, l); g.neu = false; if (g.t > (g.abgeprallt ? 0.9 : 5) || Math.abs(g.p.x) > 700 || Math.abs(g.p.z) > 700) weg = true; }
      // Leuchtspur erst ab der Mündung zeigen
      const s = g.spur, len = Math.min(g.abgeprallt ? 5 : 11, g.p.distanceTo(g.start)); s.position.copy(g.p).addScaledVector(_d, -len / 2); s.quaternion.setFromUnitVectors(_z, _d); const dicke = 1 + this.ohr.distanceTo(g.p) / 75; s.scale.set(dicke, dicke, Math.max(0.1, len));
      if (weg) { s.visible = false; this.granaten.splice(i, 1); }
    }
  }
  #treffer(g, f, d, l) {
    const S = g.schuetze.fahrer, freund = f.team === g.schuetze.team;
    if (!f.lebt || freund) { // Wracks und Verbündete halten die Granate nur auf
      const b = beruehrungen(f, g.p, d, l)[0]; _p.copy(g.p).addScaledVector(d, b.t); _v.copy(d).negate(); this.effekte.einschlagPanzer(_p, _v, false); this.ton.metall(_p, false); if (freund && f.lebt && S?.mensch) this.rueck.freund?.(f); return true;
    }
    const e = trefferAuswerten(f, g, g.p, d, l); if (!e) return false; this.netz?.treffer(e); this.#narbe(e);
    const n = e.normale || d.clone().negate(), eigen = !!f.fahrer?.mensch, st = S?.stat;
    if (st) { st.treffer++; if (e.art === 'durchschlag') st.durchschlaege++; if (e.art === 'abprall') st.abpraller++; st.schaden += Math.min(e.schaden, 400); }
    // Wanne schüttelt sich beim Treffer
    const wk = Math.atan2(d.x, d.z) - f.kurs, w = (g.typ.kaliber * 7) / f.typ.masse; f.antrieb.stoss(-Math.cos(wk) * w, -Math.sin(wk) * w, 0);
    if (e.art === 'abprall') {
      const r = d.clone().reflect(n).normalize(); this.effekte.abpraller(e.punkt, r); this.ton.querschlaeger(e.punkt); g.p.copy(e.punkt).addScaledVector(n, 0.05); g.v.copy(r).multiplyScalar(g.v.length() * 0.42); g.start.copy(g.p); g.abgeprallt = true; g.t = 0; g.neu = true;
    } else { this.effekte.einschlagPanzer(e.punkt, n, e.art === 'durchschlag'); this.ton.metall(e.punkt, e.art === 'durchschlag', eigen); }
    if (eigen) { this.#wackeln(e.punkt, 0.8, 60); this.rueck.eigenerTreffer?.(e); }
    if (S?.mensch) this.rueck.treffer?.(e);
    return !g.abgeprallt;
  }
  fahrzeugZerstoert(f, erg) {
    _p.copy(f.pos).y += 1; const gross = !!erg?.explosion; this.effekte.explosion(_p, gross); this.ton.explosion(_p, gross); this.#wackeln(_p, gross ? 1.3 : 0.9, 90); f.modell.ausbrennen(); f.eingabe.gas = 0; f.eingabe.lenkung = 0;
    if (gross) f.turmFlug = { y: 0, vy: zufall(8, 12), x: 0, z: 0, vx: zufall(-2, 2), vz: zufall(-2, 2), a: 0, w: zufall(-2.6, 2.6) };
    const t = f.fahrer, s = erg?.von?.fahrer; if (t) { if (!this.gast) t.stat.verluste++; t.einstieg = t.mensch || t.vonFern ? REGELN.wiedereinstieg : REGELN.kiWiedereinstieg + zufall(0, 3) + (this.konvoi && f.team === 1 ? 5 : 0); } if (s && !this.gast && f.team !== s.team) s.stat.abschuesse++;
    this.naviAlt = true; if (this.schlacht && !this.gast) { if (!this.konvoi) this.#ticket(f.team, REGELN.ticketProPanzer); else if (t?.laster) { this.konvoi.verloren++; this.rueck.konvoi?.('verloren', f); } else if (f.team === 1) this.tickets[1] = Math.max(0, this.tickets[1] - 1); }
    this.rueck.abschuss?.(f, erg); if (t?.mensch) this.rueck.zerstoert?.(f, erg);
  }
  /** Flugbahn vorausrechnen: was würde ein Schuss jetzt als Erstes treffen? */
  bahnTesten(start, richtung, v0, ausser, zeit = 2.8) {
    const p = (this._bp ||= new THREE.Vector3()).copy(start), v = (this._bv ||= new THREE.Vector3()).copy(richtung).multiplyScalar(v0), dt = 0.04, d = new THREE.Vector3(); let strecke = 0;
    for (let t = 0; t < zeit; t += dt) {
      v.multiplyScalar(Math.exp(-LUFTWIDERSTAND * dt)); v.y -= SCHWERKRAFT * dt; const tempo = v.length(), l = tempo * dt; d.copy(v).divideScalar(tempo);
      const s = this.karte.strahl(p, d, l); let m = s ? s.t : l, fz = null; for (const f of this.fahrzeuge) { if (f === ausser || f.versunken) continue; const b = beruehrungen(f, p, d, m); if (b.length && b[0].t <= m) { m = b[0].t; fz = f; } }
      if (fz) return { fz, start: p.clone(), richtung: d, laenge: l, tempo, strecke: strecke + m }; if (s) return { fz: null, strecke: strecke + s.t, punkt: s.punkt, art: s.art }; p.addScaledVector(d, l); strecke += l;
    }
    return null;
  }
  umgefahren(f, d) { _p.set(d.x, d.y + 1, d.z); this.ton.holz(_p, d.baum); for (let i = 0; i < (d.baum ? 5 : 3); i++) this.effekte.puff(d.x + zufall(-1, 1), d.y + zufall(0.3, d.baum ? 3 : 1), d.z + zufall(-1, 1), { g0: 0.3, g1: 1.4, dauer: 1.2, f: d.art === 'ballen' ? [0.75, 0.6, 0.32] : [0.4, 0.36, 0.22], a: 0.35 }); if (d.art === 'zaun') for (let i = 0; i < 2; i++) this.effekte.brocken(_p, _v.set(f.geschw.x * 0.6 + zufall(-2, 2), zufall(1, 4), f.geschw.z * 0.6 + zufall(-2, 2)), 0.8); }
  anprall(f, k) { if (this.zeit - (f.letzterStoss || -9) < 0.4) return; f.letzterStoss = this.zeit; this.ton.stoss(f.pos, k); if (f.fahrer?.mensch) this.effekte.wackeln = Math.min(1, this.effekte.wackeln + k * 0.06); }
  aufsetzen(f, k) { this.anprall(f, k * 1.2); this.effekte.bodenstaub(f.pos.x, f.pos.y, f.pos.z, 0.6); }

  // ------------------------------------------------------------ Bild
  bild(dt, kamera) {
    const k = kamera.position;
    for (const f of this.fahrzeuge) {
      const d = f.pos.distanceTo(k), nah = d < 160, m = f.modell; m.folgen(f, nah || !f._einmal); f._einmal = true;
      if (!f.lebt) { const alt = this.zeit - f.todZeit; if (f.versunken) m.gruppe.position.y -= (alt - 32) * 0.7; else if (alt < 27) this.effekte.brand(_p.set(f.pos.x, f.pos.y + f.typ.turmForm.y, f.pos.z), alt < 14 ? 1 : 0.5, dt);
        const t = f.turmFlug; if (t) { t.vy -= 9.8 * dt; t.y += t.vy * dt; t.x += t.vx * dt; t.z += t.vz * dt; t.a += t.w * dt; const grund = -0.55; if (t.y < grund) { t.y = grund; t.vx *= 0.5; t.vz *= 0.5; t.w *= 0.3; t.vy = 0; } m.turm.position.set(t.x, f.typ.turmForm.y + t.y + 0.1, f.typ.turmForm.z + t.z); m.turm.rotation.set(t.a * 0.16, f.turmWinkel + t.a * 0.4, klemme(t.a * 0.5, -0.5, 0.5)); }
        continue; }
      if (f.defekt('motor') || f.leben < f.typ.leben * 0.3) { _p.set(0, f.typ.wanne.yD, f.typ.wanne.zH * 0.65).applyMatrix4(f.mWanne); this.effekte.brand(_p, 0.35, dt); }
      if (d > 260) continue; this.#fahrspuren(f, dt, d);
    }
    this.effekte.schritt(dt, this.karte);
  }
  #fahrspuren(f, dt, d) {
    const L = f.typ.laufwerk, s = Math.sin(f.kurs), c = Math.cos(f.kurs), K = this.karte, sp = (f.spur ||= [null, null]), v = Math.abs(f.tempo) + Math.abs(f.antrieb.dreh) * 1.5;
    [1, -1].forEach((q, i) => {
      if (f.antrieb.inLuft) { sp[i] = null; return; } const x = f.pos.x + q * L.x * c + L.bis * 0.8 * s, z = f.pos.z - q * L.x * s + L.bis * 0.8 * c, a = sp[i]; if (!a) { sp[i] = [x, z]; return; }
      const w = Math.hypot(x - a[0], z - a[1]); if (w < 0.55) return; const g = K.untergrund(x, z); if (w < 4 && g !== 'wasser') this.effekte.spur(a[0], K.boden(a[0], a[1]) + 0.045, a[1], x, K.boden(x, z) + 0.045, z, L.breite, g === 'weg' ? 0.7 : 0.95); sp[i] = [x, z];
    });
    const b = K.bodenwerte(f.pos.x, f.pos.z), nass = K.untergrund(f.pos.x, f.pos.z) === 'wasser';
    f.staub = (f.staub || 0) + dt * klemme(v - 0.8, 0, 14) * 2.3 * this.effekte.menge * (nass ? 1.3 : b.staub + 0.12); while (f.staub > 1) { f.staub--; const q = Math.random() < 0.5 ? 1 : -1, zz = f.tempo >= 0 ? f.typ.wanne.zH : f.typ.wanne.zB, x = f.pos.x + q * L.x * c + zz * s, z = f.pos.z - q * L.x * s + zz * c; this.effekte.fahrstaub(x, K.boden(x, z), z, f.geschw.x, f.geschw.z, klemme(0.35 + b.staub * 0.75, 0, 1), nass); }
    if (d < 120) { f.abgas = (f.abgas || 0) + dt * (3 + f.antrieb.drehzahl * 9) * this.effekte.menge; if (f.abgas > 1) { f.abgas = 0; const W = f.typ.wanne, hoch = f.typ.id === 'schwer'; _p.set((Math.random() < 0.5 ? 1 : -1) * (hoch ? 1.3 : 0.6), hoch ? 3 : W.yM + 0.2, hoch ? -3.2 : W.zH - 0.2).applyMatrix4(f.mWanne); _v.set(-s, 0.3, -c); this.effekte.auspuff(_p, _v, klemme(Math.abs(f.eingabe.gas) - Math.abs(f.tempo) / f.typ.tempo, 0, 1)); } }
  }
  aufraeumen() { for (const f of this.fahrzeuge) { this.szene.remove(f.modell.gruppe); f.modell.entsorgen(); } this.fahrzeuge.length = 0; for (const g of this.granaten) g.spur.visible = false; this.granaten.length = 0; this.effekte.leeren(); this.ton.motorenAus(); }
}
