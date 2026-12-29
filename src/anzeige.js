// Alles, was über dem 3D-Bild liegt: Fadenkreuz, Marken, Tickets, Trefferbild, Minikarte, Menüs.
import * as THREE from '../lib/three.module.min.js';
import { TEAMS, PANZER_LISTE, STUFEN, REGELN, KONVOI, TARNUNG, teilName, AKZENT } from './daten.js';
import { haltewinkel } from './schaden.js';
import { Trefferbild } from './trefferbild.js';
import { GROESSE } from './karte.js';
import { klemme } from './hilfen.js';
import { EINSAETZE, ERFOLGE } from './fortschritt.js';

const $ = (id) => document.getElementById(id), FARBE = { gruen: '#62d98f', gelb: '#ffd23f', rot: '#ff5440', freund: '#8fb8ff' }, WORT = { gruen: 'geht durch', gelb: 'unsicher', rot: 'prallt ab', freund: 'Verbündeter' };
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const zeitText = (s) => { s = Math.ceil(s); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
const el = (tag, klasse, text) => { const e = document.createElement(tag); if (klasse) e.className = klasse; if (text !== undefined) e.textContent = text; return e; };

export class Anzeige {
  constructor() { this.z = $('zeichen'); this.g = this.z.getContext('2d'); this.trefferbild = new Trefferbild(); this.richtungen = []; this.takt = 0; this.alt = {}; this.schema = $('schema').getContext('2d'); this.mini = $('minikarte').getContext('2d'); }
  #setze(id, v) { if (this.alt[id] !== v) { this.alt[id] = v; $(id).textContent = v; } }
  groesse(b, h) { const d = Math.min(2, devicePixelRatio || 1); this.z.width = b * d; this.z.height = h * d; this.d = d; this.b = b; this.h = h; }
  hud(an) { $('hud').hidden = !an; }
  zeigen(name) { for (const s of ['menue', 'wieder', 'pause', 'ende', 'mehr', 'raum', 'bereit']) $(s).hidden = s !== name; if (!name) for (const s of ['einstellungen', 'hilfe', 'auftraege']) $(s).hidden = true; }
  laden(text, p) { $('ladeText').textContent = text; $('ladeBalken').style.width = p * 100 + '%'; }
  geladen() { document.body.classList.remove('laden'); $('ladebild').classList.add('fertig'); setTimeout(() => ($('ladebild').hidden = true), 600); }

  // ------------------------------------------------------------ Panzerkarten
  kartenBauen(bilder, waehlen) {
    for (const k of document.querySelectorAll('.karten')) {
      k.replaceChildren(...PANZER_LISTE.map((p) => {
        const b = el('button', 'karte'); b.dataset.id = p.id; const c = el('canvas'); c.width = bilder[p.id].width; c.height = bilder[p.id].height; c.getContext('2d').drawImage(bilder[p.id], 0, 0); const dl = el('dl');
        for (const [n, w, a] of [['Tempo', `${Math.round(p.tempo * 3.6)} km/h`, p.tempo / 18], ['Wendig', `${p.wende}°/s`, p.wende / 72], [p.kasematte ? 'Richten' : 'Turm', p.kasematte ? `± ${p.turmWeite}°` : `${p.turm}°/s`, p.kasematte ? 0.08 : p.turm / 52], ['Laden', `${p.nachladen.toLocaleString('de-DE')} s`, 3.6 / p.nachladen], ['Durchschlag', `${p.durchschlag} mm`, p.durchschlag / 252], ['Front', `${p.panzer['Bug oben']} mm`, p.panzer['Bug oben'] / 158]]) { const d = el('div'), i = el('i'), u = el('u'); u.style.width = a * 100 + '%'; i.append(u); d.append(el('dt', '', n), i, el('dd', '', w)); dl.append(d); }
        b.append(c, el('b', '', p.name), el('span', '', p.klasse), dl); b.onclick = () => waehlen(p.id, k.dataset.karten); return b;
      }));
    }
  }
  kartenWahl(ort, id, gesperrt = null) { for (const b of document.querySelectorAll(`[data-karten=${ort}] .karte`)) { b.setAttribute('aria-pressed', b.dataset.id === id); b.disabled = b.dataset.id === gesperrt; b.querySelector('em')?.remove(); if (gesperrt === b.dataset.id) b.append(el('em', '', 'Gerade zerstört')); } }
  segmente(wo, liste, wert, tun) { wo.replaceChildren(...Object.values(liste).map((s) => { const b = el('button', '', s.name); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', s.id === wert); b.onclick = () => tun(s.id); return b; })); }

  // ------------------------------------------------------------ Meldungen
  meldung(wer, wen, erg) { const li = el('li'), n = (f) => { const s = el('span', f.team === 0 ? 'w' : 's', f.name); return s; }; if (wer) li.append(n(wer), el('em', '', erg?.explosion ? ' sprengt ' : ' zerstört ')); li.append(n(wen)); if (!wer) li.append(el('em', '', ' ausgefallen')); const m = $('meldungen'); m.prepend(li); while (m.children.length > 5) m.lastChild.remove(); setTimeout(() => li.remove(), 6000); }
  hinweis(text, farbe = '', dauer = 2.4) { const h = $('hinweis'); h.textContent = text; h.style.color = farbe; h.classList.add('an'); clearTimeout(this._h); this._h = setTimeout(() => h.classList.remove('an'), dauer * 1000); }
  treffer(e, zusatz = '') {
    const t = $('treffer'); t.hidden = false; t.className = e.zerstoert ? 'voll' : e.art === 'durchschlag' ? 'gut' : e.art === 'kette' || e.art === 'rohr' ? 'mittel' : 'schlecht'; $('trefferText').textContent = zusatz + e.text;
    const teile = e.teile.filter((x) => x.defekt).map((x) => teilName(e.ziel.typ, x.name)); $('trefferInfo').textContent = [e.platte && e.wirksam ? `${e.platte}, ${Math.round(e.winkel)}°, wirksam ${Math.min(999, Math.round(e.wirksam))} mm` : e.platte, teile.length && !e.zerstoert ? `Ausgefallen: ${teile.join(', ')}` : ''].filter(Boolean).join(' · ');
    this.trefferbild.zeigen(e, e.zerstoert ? 4.6 : 3.8);
  }
  trefferVon(schuetze) { this.richtungen.push({ p: schuetze.pos.clone(), t: 2.6 }); }

  // ------------------------------------------------------------ Jedes Bild
  bild(dt, spiel, f, kam, k3, einst) {
    const g = this.g, { b, h, d } = this, cx = b / 2, cy = h / 2; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, b, h); document.body.classList.toggle('zoom', !!kam.zoom && f.lebt);
    if (!this.trefferbild.an) $('treffer').hidden = true;
    const platz = !spiel.schlacht;
    this.#markierungen(spiel, f, k3, platz); if (f.lebt) this.#fadenkreuz(f, kam, k3, cx, cy, einst);
    // Aus welcher Richtung kam der Treffer?
    for (let i = this.richtungen.length - 1; i >= 0; i--) { const r = this.richtungen[i]; r.t -= dt; if (r.t <= 0) { this.richtungen.splice(i, 1); continue; } const w = -(Math.atan2(r.p.x - f.pos.x, r.p.z - f.pos.z) - kam.yaw) - Math.PI / 2, R = Math.min(b, h) * 0.3; g.strokeStyle = `rgba(255,84,64,${klemme(r.t, 0, 1) * 0.9})`; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, R, w - 0.2, w + 0.2); g.stroke(); }
    if ((this.takt -= dt) > 0) return; this.takt = 0.08;
    if (!platz) this.#stand(spiel); this.#panzerstand(spiel, f); if (!platz) this.#minikarte(spiel, f, kam);
  }
  #fadenkreuz(f, kam, k3, cx, cy, einst) {
    const g = this.g, zoom = kam.zoom, p = kam.prognose, farbe = p ? FARBE[p.farbe] : 'rgba(255,250,240,.92)', px = this.h / 2 / Math.tan(THREE.MathUtils.degToRad(k3.fov) / 2);
    g.lineCap = 'butt'; const linie = (x1, y1, x2, y2, w = 2) => { g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = w + 2; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.strokeStyle = farbe; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    const a = zoom ? 14 : 7, l = zoom ? Math.min(this.b, this.h) * 0.2 : 13; linie(cx - a - l, cy, cx - a, cy); linie(cx + a, cy, cx + a + l, cy); linie(cx, cy - a - (zoom ? 24 : l), cx, cy - a); if (!zoom) linie(cx, cy + a, cx, cy + a + 5); g.fillStyle = farbe; g.beginPath(); g.arc(cx, cy, 1.8, 0, 7); g.fill();
    g.font = '600 14px "Barlow Semi Condensed",sans-serif'; g.textBaseline = 'middle'; g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 4;
    // Entfernungsmarken: so weit fällt die Granate auf 100, 200 … Meter
    const v0 = f.typ.v0, weite = kam.himmel || kam.verdeckt ? null : kam.weite;
    if (!einst.ausgleich) { let vor = 0; for (const m of zoom ? [100, 200, 300, 400, 500, 600] : weite > 130 ? [200, 400] : []) { const y = cy + Math.tan(haltewinkel(m, v0)) * px; if (y - vor < 9 || y > this.h * 0.93) continue; vor = y; const br = (m / 100) % 2 ? 9 : 15; linie(cx - br, y, cx + br, y, 1.5); if (zoom) { g.fillStyle = farbe; g.textAlign = 'left'; g.fillText(m / 100, cx + br + 6, y); } }
      if (weite && weite > 60) { const y = cy + Math.tan(haltewinkel(weite, v0)) * px; g.fillStyle = AKZENT; g.beginPath(); g.moveTo(cx - 19, y); g.lineTo(cx - 28, y - 5); g.lineTo(cx - 28, y + 5); g.fill(); } }
    g.fillStyle = farbe; g.textAlign = 'right'; g.fillText(weite ? `${Math.round(weite)} m` : '— m', cx - a - l - 9, cy); if (p) { g.textAlign = 'left'; g.fillText(WORT[p.farbe] + (p.platte ? ` · ${p.platte}` : ''), cx + a + l + 9, cy); }
    // Kreis: dorthin zeigt das Rohr wirklich, Radius = Streuung
    const lager = f.lager(_v), r = f.rohrRichtung(_w), dist = Math.max(30, kam.himmel ? 900 : lager.distanceTo(kam.punkt)); if (einst.ausgleich && !kam.himmel) { const w = haltewinkel(dist, v0); r.y -= Math.tan(w); } lager.addScaledVector(r, dist).project(k3);
    if (lager.z < 1) {
      const x = klemme((lager.x * 0.5 + 0.5) * this.b, -200, this.b + 200), y = klemme((-lager.y * 0.5 + 0.5) * this.h, -200, this.h + 200), R = klemme(f.streuung * 2 * px, 7, this.h * 0.4), voll = f.bereit; g.shadowBlur = 0;
      g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke(); g.lineWidth = 2; g.strokeStyle = voll ? '#fff8ec' : 'rgba(255,248,236,.55)'; g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke();
      if (!voll) { const an = 1 - f.nachladen / (f.typ.nachladen * (f.ladeFaktor || 1)); g.lineWidth = 4; g.strokeStyle = AKZENT; g.beginPath(); g.arc(x, y, R + 5, -Math.PI / 2, -Math.PI / 2 + an * Math.PI * 2); g.stroke(); g.shadowBlur = 4; g.fillStyle = '#fff8ec'; g.textAlign = 'center'; g.fillText(f.nachladen.toFixed(1).replace('.', ','), x, y + R + 18); }
    } g.shadowBlur = 0;
  }
  #projiziert(x, y, z, k3) { _v.set(x, y, z).project(k3); return _v.z < 1 ? [(_v.x * 0.5 + 0.5) * this.b, (-_v.y * 0.5 + 0.5) * this.h] : null; }
  #markierungen(spiel, f, k3, platz) {
    const g = this.g; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 3;
    const belegt = [];
    for (const o of spiel.fahrzeuge) {
      if (o === f || !o.lebt || (o.team === 1 && !platz && !spiel.aufgeklaert(o))) continue; const p = this.#projiziert(o.pos.x, o.pos.y + o.typ.turmForm.y + o.typ.turmForm.h + 1.5, o.pos.z, k3); if (!p) continue; const [x, y] = p, w = 46; belegt.push(p); const d = f.pos.distanceTo(o.pos), fa = TEAMS[o.team].farbe;
      g.globalAlpha = o.team === f.team ? klemme(1.25 - d / 260, 0.35, 0.95) : 1; g.fillStyle = fa; g.beginPath(); g.moveTo(x - 6, y - 5); g.lineTo(x + 6, y - 5); g.lineTo(x, y + 2); g.fill(); g.font = '600 14px "Barlow Semi Condensed",sans-serif'; if (!o.typ.raeder) g.fillText(o.team === f.team ? o.name : `${o.name} · ${o.typ.name} · ${Math.round(d)} m`, x, y - 18); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x - w / 2, y - 13, w, 4); g.fillStyle = fa; g.fillRect(x - w / 2, y - 13, (w * o.leben) / o.typ.leben, 4); g.globalAlpha = 1;
    }
    if (spiel.konvoi) this.#konvoiMarke(spiel.konvoi, f, k3);
    else if (!platz && Math.hypot(f.pos.x, f.pos.z) > REGELN.punktRadius + 14) { const p = this.#projiziert(0, 17, 0, k3); if (p) { const [x, y] = [klemme(p[0], 40, this.b - 40), Math.max(150, p[1])], B = spiel.punkt.besitzer; g.fillStyle = B === null ? '#fff8ec' : TEAMS[B].farbe; g.font = '700 16px "Barlow Semi Condensed",sans-serif'; g.fillText('Brücke', x, y - 9); g.font = '600 14px "Barlow Semi Condensed",sans-serif'; g.fillText(`${Math.round(Math.hypot(f.pos.x, f.pos.z))} m`, x, y + 6); } }
    if (this.wegpunkt) { const q = this.wegpunkt, p = this.#projiziert(q.x, q.y + 6, q.z, k3); if (p) { for (const [x, y] of belegt) if (Math.abs(x - p[0]) < 170 && p[1] > y - 40 && p[1] < y + 14) p[1] = y - 40; g.fillStyle = AKZENT; g.font = '700 17px "Barlow Semi Condensed",sans-serif'; g.fillText(`${q.text} · ${Math.round(Math.hypot(f.pos.x - q.x, f.pos.z - q.z))} m`, p[0], p[1]); } } g.shadowBlur = 0;
  }
  #konvoiMarke(K, f, k3) {
    const o = K.spitze, g = this.g; if (!o) return; const d = Math.hypot(o.pos.x - f.pos.x, o.pos.z - f.pos.z), p = d > 70 && this.#projiziert(o.pos.x, o.pos.y + 11, o.pos.z, k3); if (!p) return;
    const x = klemme(p[0], 40, this.b - 40), y = Math.max(150, p[1]); g.fillStyle = AKZENT; g.font = '700 16px "Barlow Semi Condensed",sans-serif'; g.fillText('Konvoi', x, y - 9); g.font = '600 14px "Barlow Semi Condensed",sans-serif'; g.fillText(`${Math.round(d)} m`, x, y + 6);
  }
  #standKonvoi(s) {
    const K = s.konvoi, r = $('punktRing'); this.#setze('ticketWir', s.tickets[0]); this.#setze('ticketSie', s.tickets[1]); $('balkenWir').style.width = (s.tickets[0] / KONVOI.laster) * 100 + '%'; $('balkenSie').style.width = (s.tickets[1] / KONVOI.reserve) * 100 + '%'; this.#setze('uhr', zeitText(s.restzeit));
    r.style.strokeDasharray = `${K.fortschritt * 100} 100`; r.style.stroke = AKZENT; const an = K.angekommen ? ` · ${K.angekommen} im Ziel` : '';
    this.#setze('punktText', K.zustand === 'vorlauf' ? `Abfahrt in ${Math.ceil(K.rest)} s` : K.zustand === 'wartet' ? 'Konvoi wartet auf Begleitung' : `Konvoi rollt · ${Math.round(K.fortschritt * 100)} %${an}`);
  }
  #stand(s) {
    if (s.konvoi) { this.#standKonvoi(s); return; }
    this.#setze('ticketWir', s.tickets[0]); this.#setze('ticketSie', s.tickets[1]); $('balkenWir').style.width = (s.tickets[0] / REGELN.tickets) * 100 + '%'; $('balkenSie').style.width = (s.tickets[1] / REGELN.tickets) * 100 + '%'; this.#setze('uhr', zeitText(s.restzeit));
    const P = s.punkt, r = $('punktRing'); r.style.strokeDasharray = `${Math.abs(P.wert) * 100} 100`; r.style.stroke = TEAMS[P.wert >= 0 ? 0 : 1].farbe; const [a, b] = P.anzahl; this.#setze('punktText', P.umkaempft ? 'Brücke umkämpft' : P.besitzer === 0 ? (b ? 'Brücke wird angegriffen' : 'Brücke gehört uns') : P.besitzer === 1 ? (a ? 'Wir nehmen sie zurück' : 'Gegner hält die Brücke') : a ? 'Wir nehmen ein' : b ? 'Gegner nimmt ein' : 'Brücke neutral');
  }
  #panzerstand(s, f) {
    this.#setze('pName', f.typ.name); this.#setze('pTempo', `${Math.round(Math.abs(f.tempo) * 3.6)} km/h`); $('pLeben').style.width = (f.leben / f.typ.leben) * 100 + '%'; $('pLeben').style.background = f.leben < f.typ.leben * 0.35 ? '#ff5440' : ''; this.#setze('pLebenText', `Struktur ${Math.ceil(f.leben)} / ${f.typ.leben}`);
    const D = f.defekte; this.#setze('pTeile', D.map((t) => teilName(f.typ, t) + ' defekt').join(', ')); $('tReparatur').classList.toggle('noetig', D.length > 0 && !f.reparatur);
    const R = $('reparatur'); R.hidden = !f.lebt || !(f.reparatur || D.length); if (!R.hidden) { R.firstElementChild.textContent = f.reparatur ? 'Reparatur läuft' : document.body.classList.contains('touch') ? 'Schraubenschlüssel antippen' : 'R drücken zum Reparieren'; R.querySelector('u').style.width = f.reparatur ? (f.reparatur.zeit / f.reparatur.dauer) * 100 + '%' : 0; }
    // Draufsicht mit Zustandsfarben
    const g = this.schema, W = 150, H = 200, w = f.typ.wanne, k = 172 / (w.zB - w.zH + 1.2), fa = (t) => { const z = f.module[t]; return f.defekt(t) ? '#ff5440' : z < 0.75 ? '#ffd23f' : 'rgba(246,236,223,.8)'; }; g.clearRect(0, 0, W, H); g.save(); g.translate(W / 2, H / 2 + 6); g.lineWidth = 3;
    const L = f.typ.laufwerk; for (const q of [1, -1]) { g.fillStyle = f.defekt('kette') && (q > 0 ? 'L' : 'R') === f.ketteSeite ? '#ff5440' : fa('kette') === '#ff5440' ? 'rgba(246,236,223,.5)' : fa('kette'); g.fillRect(-q * L.x * k - (L.breite * k) / 2, -w.zB * k, L.breite * k, (w.zB - w.zH) * k); }
    g.fillStyle = 'rgba(40,30,22,.92)'; g.strokeStyle = 'rgba(246,236,223,.8)'; g.beginPath(); g.rect(-w.xU * k, -w.zB * k, w.xU * 2 * k, (w.zB - w.zH) * k); g.fill(); g.stroke(); const m = f.typ.teile.motor; g.fillStyle = fa('motor'); g.fillRect(m.min[0] * k * 0.8, -m.max[2] * k, (m.max[0] - m.min[0]) * k * 0.8, (m.max[2] - m.min[2]) * k * 0.85);
    const fest = f.typ.kasematte; g.translate(0, -f.typ.turmForm.z * k); if (!fest) g.rotate(-f.turmWinkel); const T = f.typ.turmForm; g.fillStyle = 'rgba(40,30,22,.96)'; g.strokeStyle = fa('turm'); g.beginPath(); g.moveTo(-T.x * k, -T.hinten * k); g.lineTo(T.x * k, -T.hinten * k); g.lineTo(T.x * k, -T.vorn * 0.3 * k); g.lineTo(T.x * 0.6 * k, -T.vorn * k); g.lineTo(-T.x * 0.6 * k, -T.vorn * k); g.lineTo(-T.x * k, -T.vorn * 0.3 * k); g.closePath(); g.fill(); g.stroke(); if (fest) { g.translate(0, -f.typ.rohr.z * k); g.rotate(-f.turmWinkel); g.translate(0, f.typ.rohr.z * k); } g.fillStyle = fa('kanone'); const rb = Math.max(3.5, f.typ.rohr.r * 2.4 * k); g.fillRect(-rb / 2, -(T.vorn + f.typ.rohr.l * 0.8) * k, rb, f.typ.rohr.l * 0.8 * k); g.restore();
  }
  kartenbild(karte) {
    const c = el('canvas'); c.width = c.height = 360; const g = c.getContext('2d'); g.drawImage(karte.gelaende.farbBild, 0, 0, 360, 360); g.globalCompositeOperation = 'overlay'; g.fillStyle = 'rgba(255,240,215,.3)'; g.fillRect(0, 0, 360, 360); g.globalCompositeOperation = 'source-over'; const k = 360 / GROESSE; g.translate(180, 180); g.scale(k, k);
    for (const t of karte.natur.dinge) if (t.baum) { g.fillStyle = 'rgba(28,40,20,.6)'; g.beginPath(); g.arc(t.x, t.z, 3.4, 0, 7); g.fill(); }
    if (karte.art === 'tal') { const D = g.getImageData(0, 0, 360, 360); for (let j = 0; j < 360; j++) for (let i = 0; i < 360; i++) if (karte.hoehe(i / k - 350, j / k - 350) < 0) { const q = (j * 360 + i) * 4; D.data[q] = 62; D.data[q + 1] = 92; D.data[q + 2] = 108; } g.putImageData(D, 0, 0); g.fillStyle = '#c9bba4'; g.fillRect(-24, -5, 48, 10); }
    for (const h of karte.hindernisse) if (h.art === 'haus' || h.art === 'fels') { g.save(); g.translate(h.x, h.z); g.rotate(-h.rot); g.fillStyle = h.art === 'haus' ? '#e8d3bb' : '#8c8378'; g.fillRect(-h.hx, -h.hz, h.hx * 2, h.hz * 2); g.restore(); } this.miniBild = c;
  }
  #minikarte(s, f, kam) {
    const g = this.mini, S = 360, k = S / GROESSE; if (!this.miniBild) return; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.miniBild, 0, 0); g.translate(S / 2, S / 2); const B = s.punkt.besitzer; g.lineWidth = 4;
    if (s.konvoi) { const P = s.konvoi.punkte; g.strokeStyle = 'rgba(255,122,26,.85)'; g.setLineDash([9, 7]); g.beginPath(); for (let i = 0; i < P.length; i += 4) g.lineTo(P[i].x * k, P[i].z * k); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(P.at(-1).x * k, P.at(-1).z * k, 12, 0, 7); g.stroke(); }
    else { g.strokeStyle = B === null ? '#fff8ec' : TEAMS[B].farbe; g.beginPath(); g.arc(0, 0, REGELN.punktRadius * k, 0, 7); g.stroke(); }
    g.fillStyle = 'rgba(255,248,236,.2)'; g.beginPath(); g.moveTo(f.pos.x * k, f.pos.z * k); g.arc(f.pos.x * k, f.pos.z * k, 74, Math.PI / 2 - kam.yaw - 0.45, Math.PI / 2 - kam.yaw + 0.45); g.fill();
    for (const o of s.fahrzeuge) { if (o.versunken || (o.team === 1 && o.lebt && !s.aufgeklaert(o))) continue; g.save(); g.translate(o.pos.x * k, o.pos.z * k); g.rotate(-o.kurs); g.fillStyle = !o.lebt ? 'rgba(20,14,10,.75)' : o === f ? '#fff8ec' : TEAMS[o.team].farbe; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 2; g.beginPath(); const r = o === f ? 11 : 9; if (!o.lebt) { g.rect(-4, -4, 8, 8); } else if (o.typ.raeder) { g.rect(-6, -9, 12, 18); } else { g.moveTo(0, r); g.lineTo(r * 0.72, -r * 0.8); g.lineTo(-r * 0.72, -r * 0.8); g.closePath(); } g.fill(); g.stroke(); g.restore(); }
  }

  // ------------------------------------------------------------ Bildschirme
  wieder(f, erg, wahl) { $('wiederText').textContent = erg?.von ? `${erg.von.name} (${erg.von.typ.name}) hat dich getroffen: ${erg.platte || 'Wanne'}${erg.explosion ? ', die Munition ist explodiert' : ''}. Wähle einen anderen Panzer.` : 'Wähle einen anderen Panzer.'; this.kartenWahl('wieder', wahl, f.typ.id); this.zeigen('wieder'); }
  wiederZeit(s) { const b = $('bEinsteigen'); b.disabled = s > 0; const t = s > 0 ? `Einsteigen in ${Math.ceil(s)} s` : 'Einsteigen'; if (b.textContent !== t) b.textContent = t; }
  ende(s) {
    const v = s.vorbei, ich = s.spieler, E = $('ende'); E.className = 'schirm' + (v.sieger === 0 ? ' sieg' : ''); $('endeTitel').textContent = v.sieger === 0 ? 'Sieg' : v.sieger === 1 ? 'Niederlage' : 'Unentschieden';
    $('endeText').textContent = s.konvoi ? `${v.an} von ${KONVOI.laster} Lastwagen angekommen ${v.grund === 'zeit' ? 'nach Ablauf der Zeit' : `nach ${zeitText(v.zeit)} Minuten`}. Wetter: ${s.wetter.name}. Schwierigkeit: ${STUFEN[s.stufe].name}.` : `${s.tickets[0]} zu ${s.tickets[1]} Tickets ${v.grund === 'zeit' ? 'nach Ablauf der Zeit' : `nach ${zeitText(v.zeit)} Minuten`}. Wetter: ${s.wetter.name}. Schwierigkeit: ${STUFEN[s.stufe].name}.`; const a = ich.stat, q = a.schuesse ? Math.round((a.treffer / a.schuesse) * 100) : 0;
    $('endeZahlen').replaceChildren(...[[a.abschuesse, 'Abschüsse'], [a.schuesse, 'Schüsse'], [q + ' %', 'Trefferquote'], [a.durchschlaege, 'Durchschläge'], [a.abpraller, 'Abgeprallt'], [Math.round(a.schaden), 'Schaden'], [Math.round(a.einnahme) + ' s', 'Einnahme']].map(([w, n]) => { const d = el('div'); d.append(el('b', '', w), el('span', '', n)); return d; }));
    const Z = []; for (const t of [0, 1]) { const k = el('tr', 'kopf'), c = el('td', '', TEAMS[t].name); c.colSpan = 6; c.style.color = TEAMS[t].farbe; k.append(c); Z.push(k); for (const x of s.teilnehmer.filter((y) => y.team === t && !y.laster).sort((p, r) => r.stat.abschuesse - p.stat.abschuesse || r.stat.schaden - p.stat.schaden)) { const r = el('tr', x.mensch ? 'ich' : ''); r.append(...[x.name, x.stat.abschuesse, x.stat.verluste, `${x.stat.treffer}/${x.stat.schuesse}`, Math.round(x.stat.schaden), Math.round(x.stat.einnahme) + ' s'].map((w) => el('td', '', w))); Z.push(r); } } $('endeTabelle').replaceChildren(...Z); this.zeigen('ende');
  }
  /** Was diese Runde geschafft wurde. */
  neues(liste) { const n = $('endeNeues'); n.hidden = !liste.length; n.replaceChildren(...liste.map((t) => el('li', '', t))); }
  auftraege(F, waehlen) {
    const balken = (ist, soll) => { const i = el('i'), u = el('u'); u.style.width = (ist / soll) * 100 + '%'; i.append(u); return i; };
    $('aTaeglich').replaceChildren(...F.einsaetze.map((e) => { const [text, , ziel] = EINSAETZE[e.id], li = el('li', e.fertig ? 'fertig' : ''); li.append(el('b', '', text), el('span', '', e.fertig ? 'Geschafft' : `${Math.floor(e.stand)} von ${ziel}`), balken(e.stand, ziel)); return li; }));
    $('aErfolge').replaceChildren(...Object.entries(ERFOLGE).map(([id, [name, text, , ziel]]) => { const da = F.erfolge.has(id), st = da ? ziel : F.stand(id), li = el('li', da ? 'fertig' : ''); li.append(el('b', '', name), el('span', '', da ? 'Geschafft' : `${st} von ${ziel}`), el('p', '', text), balken(st, ziel)); return li; }));
    $('aTarnung').replaceChildren(...Object.values(TARNUNG).map((t) => {
      const frei = F.frei(t.id), b = el('button', 'tarn'), c = el('canvas'); c.width = 96; c.height = 40; const g = c.getContext('2d'); t.farben.forEach((f, i) => { g.fillStyle = f; g.beginPath(); g.moveTo(i * 32 - (i ? 8 : 0), 0); g.lineTo(96, 0); g.lineTo(96, 40); g.lineTo(i * 32 + (i ? 8 : 0), 40); g.fill(); });
      b.append(c, el('b', '', t.name), el('span', '', frei ? (F.tarn === t.id ? 'Ausgewählt' : 'Freigeschaltet') : `Erfolg „${ERFOLGE[F.bedingung(t.id)][0]}“`)); b.disabled = !frei; b.setAttribute('aria-pressed', F.tarn === t.id); b.onclick = () => waehlen(t.id); return b;
    }));
  }
  aufgabe(t, text, klein) { const a = $('aufgabe'); a.hidden = !t; if (t) { a.children[0].textContent = t; a.children[1].textContent = text; a.children[2].textContent = klein; } }
}
