// Ballistik, Panzerung und Bauteilschaden. Alles hier rechnet im Koordinatensystem des getroffenen Fahrzeugs.
import * as THREE from '../lib/three.module.min.js';
import { koerperAusEbenen, grad, klemme, zufall } from './hilfen.js';
import { SCHWERKRAFT as G, LUFTWIDERSTAND as K, DEFEKT_AB, teilName } from './daten.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- Flugbahn

/** Fallhöhe einer Granate nach einer Strecke (mit Luftwiderstand). */
export function fallhoehe(strecke, v0) {
  const t = flugzeit(strecke, v0);
  return (G * t) / K - (G / (K * K)) * (1 - Math.exp(-K * t));
}
export function flugzeit(strecke, v0) {
  return -Math.log(Math.max(0.05, 1 - (strecke * K) / v0)) / K;
}
/** Rohrerhöhung über der Sichtlinie, damit die Granate in dieser Entfernung auf Höhe des Ziels ankommt. */
export const haltewinkel = (strecke, v0) => Math.atan2(fallhoehe(strecke, v0), strecke);

/** Richtung, in die das Rohr zeigen muss, um "ziel" zu treffen. */
export function schussrichtung(von, ziel, v0, aus = new THREE.Vector3()) {
  aus.subVectors(ziel, von);
  const d = aus.length();
  aus.y += fallhoehe(d, v0);
  return aus.normalize();
}

// ---------------------------------------------------------------- Panzerplatten

const ebene = (platte, dicke, n, p) => ({ platte, dicke, n: n.normalize(), d: n.dot(p) });

/** Baut aus den Werten die Körper, gegen die Granaten gerechnet werden. Dieselben Körper sieht man auch. */
export function panzerKoerper(t) {
  const w = t.wanne, p = t.panzer, f = t.turmForm;
  const s = Math.sin, c = Math.cos;
  const vo = grad(w.vornO), vu = grad(w.vornU), se = grad(w.seite), he = grad(w.heck);
  const oben = koerperAusEbenen([
    ebene('Bug oben', p['Bug oben'], V(0, s(vo), c(vo)), V(0, w.yM, w.zB)),
    ebene('Seite', p.Seite, V(c(se), s(se), 0), V(w.xO, w.yM, 0)),
    ebene('Seite', p.Seite, V(-c(se), s(se), 0), V(-w.xO, w.yM, 0)),
    ebene('Heck', p.Heck, V(0, s(he), -c(he)), V(0, w.yM, w.zH)),
    ebene('Dach', p.Dach, V(0, 1, 0), V(0, w.yD, 0)),
    ebene('Boden', p.Boden, V(0, -1, 0), V(0, w.yM, 0)),
  ]);
  const unten = koerperAusEbenen([
    ebene('Bug unten', p['Bug unten'], V(0, -s(vu), c(vu)), V(0, w.yM, w.zB)),
    ebene('Seite', p.Seite, V(1, 0, 0), V(w.xU, 0, 0)),
    ebene('Seite', p.Seite, V(-1, 0, 0), V(-w.xU, 0, 0)),
    ebene('Heck', p.Heck, V(0, -s(grad(12)), -c(grad(12))), V(0, w.yM, w.zH)),
    ebene('Dach', p.Dach, V(0, 1, 0), V(0, w.yM + 0.02, 0)),
    ebene('Boden', p.Boden, V(0, -1, 0), V(0, w.yB, 0)),
  ]);
  const nv = grad(f.neigVorn), wa = grad(f.wange), ns = grad(f.neigSeite), nh = grad(f.neigHeck);
  const turm = koerperAusEbenen([
    ebene('Turmfront', p.Turmfront, V(0, s(nv), c(nv)), V(0, 0, f.vorn)),
    ebene('Turmwange', p.Turmwange, V(s(wa) * c(ns), s(ns), c(wa) * c(ns)), V(f.x * 0.62, 0, f.vorn * 0.94)),
    ebene('Turmwange', p.Turmwange, V(-s(wa) * c(ns), s(ns), c(wa) * c(ns)), V(-f.x * 0.62, 0, f.vorn * 0.94)),
    ebene('Turmseite', p.Turmseite, V(c(ns), s(ns), 0), V(f.x, 0, 0)),
    ebene('Turmseite', p.Turmseite, V(-c(ns), s(ns), 0), V(-f.x, 0, 0)),
    ebene('Turmheck', p.Turmheck, V(0, s(nh), -c(nh)), V(0, 0, f.hinten)),
    ebene('Dach', p.Dach, V(0, 1, 0), V(0, f.h, 0)),
    ebene('Boden', p.Boden, V(0, -1, 0), V(0, 0, 0)),
  ]);
  const b = t.rohr.r * 4.2, bh = f.h * 0.36;
  const blende = koerperAusEbenen(['Blende'].flatMap((n) => [
    ebene(n, p.Blende, V(0, 0, 1), V(0, 0, 0.34)), ebene(n, p.Blende, V(0, 0, -1), V(0, 0, -0.4)),
    ebene(n, p.Blende, V(1, 0, 0.25), V(b, 0, 0.3)), ebene(n, p.Blende, V(-1, 0, 0.25), V(-b, 0, 0.3)),
    ebene(n, p.Blende, V(0, 1, 0.3), V(0, bh, 0.3)), ebene(n, p.Blende, V(0, -1, 0.3), V(0, -bh, 0.3)),
  ]));
  const L = t.laufwerk, zv = L.vorn[0] + L.vorn[2], zh = L.hinten[0] - L.hinten[2], ho = L.vorn[1] + L.vorn[2] + 0.06;
  const kette = [1, -1].map((s2) => ({ seite: s2 > 0 ? 'L' : 'R', min: V(s2 * L.x - L.breite / 2, 0, zh), max: V(s2 * L.x + L.breite / 2, ho, zv) }));
  const teile = Object.entries(t.teile).map(([name, k]) => ({ name, in: k.in, min: V(...k.min), max: V(...k.max) }));
  return { oben, unten, turm, blende, kette, teile, radius: Math.hypot(w.zB, w.xO) + 1.2 };
}

/** Strahl gegen konvexen Körper. Liefert Eintrittspunkt und die getroffene Platte. */
export function strahlKoerper(o, d, k, max = Infinity) {
  let ein = -Infinity, aus = Infinity, platte = null;
  for (const e of k.ebenen) {
    const nd = e.n.dot(d), ab = e.d - e.n.dot(o);
    if (Math.abs(nd) < 1e-9) { if (ab < 0) return null; continue; }
    const t = ab / nd;
    if (nd < 0) { if (t > ein) { ein = t; platte = e; } } else if (t < aus) aus = t;
    if (ein > aus) return null;
  }
  return ein >= 0 && ein <= max && platte ? { t: ein, platte } : null;
}
export function strahlKasten(o, d, min, max, rand = 0) {
  let a = 0, b = Infinity;
  for (const x of ['x', 'y', 'z']) {
    const lo = min[x] - rand, hi = max[x] + rand;
    if (Math.abs(d[x]) < 1e-9) { if (o[x] < lo || o[x] > hi) return null; continue; }
    let t1 = (lo - o[x]) / d[x], t2 = (hi - o[x]) / d[x];
    if (t1 > t2) [t1, t2] = [t2, t1];
    a = Math.max(a, t1); b = Math.min(b, t2);
    if (a > b) return null;
  }
  return { t: a, bis: b };
}

const _inv = new THREE.Matrix4(), _o = V(), _d = V(), _o2 = V(), _d2 = V(), _c = V();

/** Alles, was eine Strecke start→start+richtung*laenge am Fahrzeug berührt, nach Entfernung sortiert. */
export function beruehrungen(fz, start, richtung, laenge) {
  const k = fz.koerper;
  // Grobe Prüfung mit einer Kugel
  _c.copy(fz.pos); _c.y += 1.2; _c.sub(start);
  const s = klemme(_c.dot(richtung), 0, laenge);
  if (_c.addScaledVector(richtung, -s).lengthSq() > k.radius * k.radius * 1.35 + fz.typ.rohr.l * 3) return [];
  const liste = [];
  const pruefe = (matrix, tun) => { _inv.copy(matrix).invert(); _o.copy(start).applyMatrix4(_inv); _d.copy(richtung).transformDirection(_inv); tun(); };
  const platte = (koerper, raum) => { const h = strahlKoerper(_o, _d, koerper, laenge); if (h) liste.push({ art: 'platte', t: h.t, platte: h.platte, raum, cos: -h.platte.n.dot(_d) }); };
  pruefe(fz.mWanne, () => {
    platte(k.oben, 'wanne'); platte(k.unten, 'wanne');
    for (const b of k.kette) { const h = strahlKasten(_o, _d, b.min, b.max); if (h && h.t <= laenge && h.t > 0) liste.push({ art: 'kette', t: h.t, seite: b.seite }); }
  });
  pruefe(fz.mTurm, () => platte(k.turm, 'turm'));
  pruefe(fz.mRohr, () => {
    platte(k.blende, 'rohr');
    const R = fz.typ.rohr, h = strahlKasten(_o, _d, _o2.set(-R.r, -R.r, 0.3), _d2.set(R.r, R.r, R.l));
    if (h && h.t <= laenge && h.t > 0) liste.push({ art: 'rohr', t: h.t });
  });
  return liste.sort((a, b) => a.t - b.t);
}

/** Panzerungsprüfung einer Platte: Auftreffwinkel, wirksame Dicke, Abprallen. */
export function plattenPruefung(dicke, cos, durchschlag) {
  const winkel = (Math.acos(klemme(cos, 0, 1)) * 180) / Math.PI;
  const wirksam = dicke / Math.max(0.12, Math.cos(grad(Math.max(0, winkel - 4)))); // 4° Aufrichtung der Granate
  const abprall = winkel > 70 && durchschlag < dicke * 3.2;
  return { winkel, wirksam, abprall, verhaeltnis: durchschlag / wirksam };
}

export const durchschlagBei = (typ, v) => typ.durchschlag * Math.pow(klemme(v / typ.v0, 0, 1), 1.15);

/** Vorhersage für das Fadenkreuz: 'gruen' | 'gelb' | 'rot' | null */
export function vorhersage(fz, start, richtung, laenge, durchschlag) {
  let pen = durchschlag, nurKette = false;
  for (const b of beruehrungen(fz, start, richtung, laenge)) {
    if (b.art === 'rohr') return { farbe: 'gelb', platte: 'Rohr', wirksam: 0 };
    if (b.art === 'kette') { pen -= fz.typ.panzer.Kette; nurKette = true; continue; }
    const p = plattenPruefung(b.platte.dicke, b.cos, pen);
    const farbe = p.abprall || p.verhaeltnis < 0.9 ? 'rot' : p.verhaeltnis > 1.1 ? 'gruen' : 'gelb';
    return { farbe, platte: b.platte.platte, wirksam: p.wirksam, winkel: p.winkel };
  }
  return nurKette ? { farbe: 'gelb', platte: teilName(fz.typ, 'kette'), wirksam: 0 } : null;
}

// ---------------------------------------------------------------- Echter Treffer

/**
 * Wertet einen Treffer aus. Rückgabe enthält alles für Anzeige, Ton und Trefferbild.
 * art: 'abprall' | 'gestoppt' | 'durchschlag' | 'kette' | 'rohr'
 */
export function trefferAuswerten(fz, granate, start, richtung, laenge) {
  const liste = beruehrungen(fz, start, richtung, laenge);
  if (!liste.length) return null;
  const typ = granate.typ;
  let pen = durchschlagBei(typ, granate.tempo) * zufall(0.92, 1.08);
  const erg = { ziel: fz, von: granate.schuetze, art: null, platte: null, teile: [], schaden: 0, zerstoert: false, explosion: false, punkt: null, normale: null, weg: null, wirksam: 0, winkel: 0, durchschlag: pen };
  const welt = (t) => start.clone().addScaledVector(richtung, t);
  const teilSchaden = (name, menge) => {
    if (fz.module[name] === undefined) return;
    const vorher = fz.module[name] <= DEFEKT_AB;
    fz.module[name] = Math.max(0, fz.module[name] - menge);
    if (!erg.teile.some((x) => x.name === name)) erg.teile.push({ name, defekt: fz.module[name] <= DEFEKT_AB, neu: false });
    const e = erg.teile.find((x) => x.name === name); e.defekt = fz.module[name] <= DEFEKT_AB; e.neu = e.defekt && !vorher;
  };
  const geschuetzt = fz.schutz > 0;

  for (const b of liste) {
    if (!erg.punkt) erg.punkt = welt(b.t);
    if (b.art === 'rohr') {
      erg.art = 'rohr'; erg.platte = 'Rohr'; if (!geschuetzt) teilSchaden('kanone', zufall(0.45, 0.95)); erg.punkt = welt(b.t); break;
    }
    if (b.art === 'kette') {
      if (erg.teile.some((x) => x.name === 'kette')) continue;
      if (!geschuetzt) teilSchaden('kette', zufall(0.4, 0.85) * Math.sqrt(typ.kaliber)); else erg.teile.push({ name: 'kette', defekt: false });
      fz.ketteSeite = b.seite; pen -= fz.typ.panzer.Kette;
      erg.art = 'kette'; erg.platte = teilName(fz.typ, 'kette');
      if (pen <= 5) break;
      continue;
    }
    const p = plattenPruefung(b.platte.dicke, b.cos, pen);
    erg.platte = b.platte.platte; erg.wirksam = p.wirksam; erg.winkel = p.winkel; erg.punkt = welt(b.t);
    const m = b.raum === 'wanne' ? fz.mWanne : b.raum === 'turm' ? fz.mTurm : fz.mRohr;
    erg.normale = b.platte.n.clone().transformDirection(m);
    if (p.abprall) { erg.art = 'abprall'; break; }
    if (p.verhaeltnis < 1) { erg.art = erg.art === 'kette' ? 'kette' : 'gestoppt'; break; }
    // Durchschlag: Weg durch den Innenraum
    erg.art = 'durchschlag';
    const innen = richtung.clone().addScaledVector(erg.normale, -0.12 * Math.random());
    innen.x += zufall(-0.05, 0.05); innen.y += zufall(-0.04, 0.04); innen.z += zufall(-0.05, 0.05); innen.normalize();
    const rest = klemme(1.5 + (p.verhaeltnis - 1) * 2.4, 1.5, 4.2);
    erg.weg = { a: erg.punkt.clone(), b: erg.punkt.clone().addScaledVector(innen, rest) };
    if (geschuetzt) break;
    erg.schaden = typ.schaden * zufall(0.88, 1.14);
    for (const t of fz.koerper.teile) {
      _inv.copy(t.in === 'turm' ? fz.mTurm : fz.mWanne).invert();
      _o2.copy(erg.punkt).applyMatrix4(_inv); _d2.copy(innen).transformDirection(_inv);
      const h = strahlKasten(_o2, _d2, t.min, t.max, 0.12);
      if (!h || h.t > rest) continue;
      if (t.name === 'munition') {
        teilSchaden('munition', zufall(0.35, 0.8));
        if (Math.random() < 0.55 || fz.module.munition <= 0.25) erg.explosion = true;
      } else teilSchaden(t.name, zufall(0.5, 1.05));
    }
    break;
  }
  if (geschuetzt) { erg.schaden = 0; erg.geschuetzt = true; }
  if (erg.explosion) erg.schaden = Math.max(erg.schaden, fz.leben);
  // Lage des Fahrzeugs beim Treffer merken, damit das Trefferbild genau stimmt
  erg.lage = { wanne: fz.mWanne.clone(), turm: fz.mTurm.clone(), rohr: fz.mRohr.clone() };
  erg.richtung = richtung.clone();
  fz.schadenNehmen(erg);
  erg.text = trefferText(erg);
  return erg;
}

export function trefferText(e) {
  if (e.explosion) return 'Munition getroffen – Zerstört';
  if (e.zerstoert) return 'Zerstört';
  if (e.geschuetzt) return 'Geschützt (gerade eingestiegen)';
  const teil = (n) => teilName(e.ziel.typ, n) + ' getroffen';
  const defekt = e.teile.filter((t) => t.neu), beste = defekt[0] || e.teile[0];
  if (e.art === 'abprall') return 'Abgeprallt';
  if (e.art === 'gestoppt') return 'Nicht durchschlagen';
  if (e.art === 'rohr') return 'Kanone getroffen';
  if (e.art === 'kette') return teil('kette');
  return beste ? teil(beste.name) : 'Durchschlag';
}
