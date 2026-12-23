// Fahrphysik auf Ketten: Masse, Motorleistung, Drehen auf der Stelle, Hangneigung, Federung.
import * as THREE from '../../lib/three.module.min.js';
import { klemme, naehere, misch, winkel } from '../hilfen.js';
import { trennung, GRENZE } from '../karte.js';
import { SCHWERKRAFT as G } from '../daten.js';

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const RASTER = [-1, -0.5, 0, 0.5, 1];

export class Kettenantrieb {
  constructor() {
    this.gas = 0; this.dreh = 0; this.vx = 0; this.vz = 0; this.vy = 0; this.inLuft = false;
    this.neigL = 0; this.neigS = 0;                         // Hang längs / quer
    this.nick = 0; this.nickV = 0; this.wank = 0; this.wankV = 0; this.hub = 0; this.hubV = 0; // Federung der Wanne
    this.wegL = 0; this.wegR = 0; this.drehzahl = 0; this.fahrgestell = new THREE.Quaternion();
  }
  zuruecksetzen(f) {
    this.vx = this.vz = this.vy = 0; this.gas = this.dreh = 0;
    const a = this.#auflage(f, f.pos.x, f.pos.z); this.neigL = a.l; this.neigS = a.q; f.pos.y = this.#auflage(f, f.pos.x, f.pos.z).y; this.#lage(f);
  }
  /** Rückstoß eines Schusses: Wanne federt, der Panzer rollt ein Stück zurück. */
  rueckstoss(f, turmwinkel, staerke) {
    const s = staerke * f.typ.feder.rueckstoss * 2.4;
    this.nickV += Math.cos(turmwinkel) * s; this.wankV += Math.sin(turmwinkel) * s * 0.8; this.hubV -= staerke * 0.12;
    const k = f.kurs + turmwinkel, v = (staerke * 9) / f.typ.masse;
    this.vx -= Math.sin(k) * v; this.vz -= Math.cos(k) * v;
  }
  stoss(nick, wank, hub = 0) { this.nickV += nick; this.wankV += wank; this.hubV += hub; }

  /** Zehn Auflagepunkte unter den Ketten bestimmen Hangneigung und Standhöhe. */
  #auflage(f, x, z) {
    const k = f.spiel.karte, L = f.typ.laufwerk, hz = L.von + 0.45, hx = L.x, s = Math.sin(f.kurs), c = Math.cos(f.kurs);
    let l = 0, q = 0, ll = 0, qq = 0; const H = (this._h ||= new Float32Array(10));
    let n = 0;
    for (const sx of [1, -1]) for (const r of RASTER) {
      const lx = sx * hx, lz = r * hz, h = k.boden(x + lx * c + lz * s, z - lx * s + lz * c);
      H[n++] = h; l += lz * h; q += lx * h; ll += lz * lz; qq += lx * lx;
    }
    l /= ll; q /= qq;
    let y = -1e9; n = 0;
    for (const sx of [1, -1]) for (const r of RASTER) y = Math.max(y, H[n++] - (this.neigL * r * hz + this.neigS * sx * hx));
    return { l: klemme(l, -0.9, 0.9), q: klemme(q, -0.9, 0.9), y: y - 0.05 };
  }

  schritt(f, dt) {
    const t = f.typ, e = f.eingabe, karte = f.spiel.karte, boden = karte.bodenwerte(f.pos.x, f.pos.z);
    const s = Math.sin(f.kurs), c = Math.cos(f.kurs);
    const kannFahren = f.lebt && !f.defekt('motor') && !f.defekt('kette');
    let v = this.vx * s + this.vz * c, u = this.vx * c - this.vz * s;  // vorwärts, seitwärts
    const vAlt = v;

    // Gas baut sich träge auf: das spürbare Gewicht
    const gasSoll = kannFahren ? klemme(e.gas, -1, 1) : 0;
    this.gas = naehere(this.gas, gasSoll, dt / t.gasZeit);
    const vMax = t.tempo * boden.tempo * (this.gas < 0 ? t.rueckwaerts : 1);
    const steig = this.neigL / Math.hypot(1, this.neigL);
    if (!this.inLuft) {
      const gegen = this.gas * v < -0.05 && Math.abs(v) > 0.4;
      let a = 0;
      if (gegen) a = Math.sign(this.gas) * t.bremse * Math.abs(this.gas) * boden.haftung;
      else {
        a = this.gas * Math.min(t.schub * (1.45 - 0.45 * klemme(Math.abs(v) / 2.5, 0, 1)), t.leistung / Math.max(1.5, Math.abs(v))) * boden.haftung; // kleiner Gang zieht am Hang
        const r = klemme(Math.abs(v) / vMax, 0, 1.6); a -= Math.sign(v) * Math.abs(a) * r * r;
      }
      a -= G * steig * (Math.abs(steig) > 0.08 ? 0.58 : 0);
      v += a * dt;
      let bremse = 0;
      if (e.handbremse || !f.lebt) bremse = t.bremse * 1.15 * boden.haftung;
      else if (Math.abs(this.gas) < 0.05) bremse = 1.1 + t.bremse * 0.24;
      if (!kannFahren) bremse = Math.max(bremse, t.bremse * 0.55);
      if (bremse) { bremse += Math.abs(G * steig * 0.58); v = naehere(v, 0, bremse * dt); }
    }

    // Lenken: Ketten drehen gegenläufig, im Stand dreht der Panzer auf der Stelle
    const lenk = kannFahren ? klemme(e.lenkung, -1, 1) : 0, schnell = klemme(Math.abs(v) / t.tempo, 0, 1);
    let w = -lenk * (t.wende * Math.PI / 180) * (1 - 0.42 * schnell) * (0.75 + 0.25 * boden.haftung);
    if (e.handbremse) w *= 1 + 0.35 * schnell;
    if (!this.inLuft) this.dreh = naehere(this.dreh, w, (t.wendeBeschl * Math.PI / 180) * dt * (lenk ? 1 : 1.5));
    v -= v * Math.abs(this.dreh) * 0.16 * dt;
    // Seitliches Rutschen wird von den Ketten abgebremst, mit Handbremse weniger
    if (!this.inLuft) {
      u = naehere(u, 0, t.haftung * boden.haftung * (e.handbremse ? 0.45 : 1) * dt);
      const quer = this.neigS / Math.hypot(1, this.neigS); if (Math.abs(quer) > 0.5) u -= G * quer * 0.35 * dt;
    }
    this.vx = v * s + u * c; this.vz = v * c - u * s;
    f.kurs += this.dreh * dt;

    const xAlt = f.pos.x, zAlt = f.pos.z, flach = 1 / Math.hypot(1, this.neigL * 0.8);
    f.pos.x += this.vx * dt * flach; f.pos.z += this.vz * dt * flach;
    this.#anstossen(f, xAlt, zAlt);
    const s2 = Math.sin(f.kurs), c2 = Math.cos(f.kurs);
    this.#fahrwerk(f, dt, this.vx * s2 + this.vz * c2, vAlt, kannFahren, lenk);
  }
  /** Ferngelenkt (Mehrspieler): Lage und Tempo kommen aus dem Netz, nur Aufliegen und Federung werden hier gerechnet. */
  ziehen(f, dt, x, z, kurs, v) {
    const w = f.typ.wanne, vAlt = f.tempo; f.grundriss ||= { x, z, hx: w.xO, hz: (w.zB - w.zH) / 2, cos: 1, sin: 0 };
    this.dreh = misch(this.dreh, klemme(winkel(kurs - f.kurs) / Math.max(dt, 1e-3), -2, 2), 1 - Math.exp(-dt * 12));
    f.pos.x = x; f.pos.z = z; f.kurs = kurs; this.vx = v * Math.sin(kurs); this.vz = v * Math.cos(kurs); this.gas = klemme(v / f.typ.tempo, -1, 1);
    this.#fahrwerk(f, dt, v, vAlt, !f.defekt('motor') && !f.defekt('kette'), klemme(-this.dreh / (f.typ.wende * Math.PI / 180), -1, 1));
  }
  /** Höhe, Hangneigung, Federung und Kettenlauf aus der neuen Position. */
  #fahrwerk(f, dt, v, vAlt, kannFahren, lenk) {
    const t = f.typ; f.tempo = v; f.geschw.set(this.vx, this.vy, this.vz);

    // Höhe: aufliegen, über Kuppen abheben, wieder landen
    const a = this.#auflage(f, f.pos.x, f.pos.z), folge = 1 - Math.exp(-dt * 13);
    if (!this.inLuft) { this.neigL += (a.l - this.neigL) * folge; this.neigS += (a.q - this.neigS) * folge; }
    const y = this.#auflage(f, f.pos.x, f.pos.z).y, frei = f.pos.y + (this.vy - G * dt) * dt;
    if (frei > y + (this.inLuft ? 0 : 0.09)) { this.vy -= G * dt; f.pos.y += this.vy * dt; this.inLuft = true; }
    else {
      const vyBoden = klemme((y - f.pos.y) / Math.max(dt, 1e-3), -7, 7);
      if (this.inLuft) { const auf = klemme(-this.vy, 0, 8); this.hubV -= auf * 0.5; this.nickV -= auf * 0.05; if (auf > 2.2) f.spiel.aufsetzen?.(f, auf); this.inLuft = false; this.vy = 0; }
      this.hubV -= klemme(vyBoden - this.vy, -1.5, 1.5) * 0.35;
      this.vy = vyBoden; f.pos.y = y;
    }

    // Federung: Bremsen nickt nach vorn, Kurven legen den Panzer nach außen
    const F = t.feder, om = F.hz * 6.283, k = om * om, d = 2 * F.daempfung * om;
    const laengs = klemme((v - vAlt) / dt, -14, 14), querB = klemme(v * this.dreh, -9, 9);
    this.nickV += (laengs * F.nicken * 0.62 * k * 0.16 - k * this.nick - d * this.nickV) * dt;
    this.wankV += (-querB * F.nicken * k * 0.09 - k * this.wank - d * this.wankV) * dt;
    this.hubV += (-k * 1.3 * this.hub - d * 1.2 * this.hubV) * dt;
    this.nick = klemme(this.nick + this.nickV * dt, -0.12, 0.12); this.wank = klemme(this.wank + this.wankV * dt, -0.09, 0.09); this.hub = klemme(this.hub + this.hubV * dt, -0.16, 0.14);

    const wl = v + -this.dreh * t.laufwerk.x, wr = v + this.dreh * t.laufwerk.x;
    this.ketteL = wl; this.ketteR = wr; this.wegL += wl * dt; this.wegR += wr * dt;
    const last = kannFahren ? Math.max(Math.abs(v) / t.tempo, Math.abs(lenk) * 0.45) * 0.65 + Math.abs(this.gas) * 0.35 : 0;
    this.drehzahl = misch(this.drehzahl, f.lebt && !f.defekt('motor') ? 0.22 + last * 0.78 : 0, 1 - Math.exp(-dt * 3.2));
    this.#lage(f);
  }

  /** Feste Hindernisse: für jede Überlappung wird weg(nx, nz, tiefe) aufgerufen. */
  #feste(f, A, radius, weg) {
    let kontakt = false;
    for (const h of f.spiel.karte.hindernisse) {
      const dx = h.x - f.pos.x, dz = h.z - f.pos.z, r = h.r + radius; if (dx * dx + dz * dz > r * r) continue;
      if (f.pos.y + 1.7 < h.y0 || f.pos.y + 0.35 > h.y1) continue;
      const m = trennung(A, h); if (m) { weg(m.x, m.z, m.tiefe + 0.002); kontakt = true; }
    }
    return kontakt;
  }
  /** Häuser, Mauern, Felsen, Brückengeländer, andere Panzer, tiefes Wasser, Kartenrand. */
  #anstossen(f, xAlt, zAlt) {
    const w = f.typ.wanne, karte = f.spiel.karte, r0 = Math.hypot(w.xO, w.zB);
    const A = (f.grundriss ||= { x: 0, z: 0, hx: w.xO, hz: (w.zB - w.zH) / 2, cos: 1, sin: 0 });
    let stoss = 0;
    const weg = (nx, nz, tiefe, anteil = 1) => {
      f.pos.x += nx * tiefe * anteil; f.pos.z += nz * tiefe * anteil; A.x = f.pos.x; A.z = f.pos.z;
      const vn = this.vx * nx + this.vz * nz; if (vn < 0) { stoss = Math.max(stoss, -vn); this.vx -= nx * vn * 1.05; this.vz -= nz * vn * 1.05; this.vx *= 0.985; this.vz *= 0.985; }
    };
    A.cos = Math.cos(f.kurs); A.sin = Math.sin(f.kurs);
    for (let runde = 0; runde < 4; runde++) {
      let kontakt = false; A.x = f.pos.x; A.z = f.pos.z;
      if (this.#feste(f, A, r0, weg)) kontakt = true;
      for (const o of f.spiel.fahrzeuge) {
        if (o === f || !o.grundriss || o.versunken) continue;
        const B = o.grundriss, dx = o.pos.x - f.pos.x, dz = o.pos.z - f.pos.z, r = r0 + o.koerper.radius; if (dx * dx + dz * dz > r * r) continue;
        B.x = o.pos.x; B.z = o.pos.z; B.cos = Math.cos(o.kurs); B.sin = Math.sin(o.kurs);
        const m = trennung(A, B); if (!m) continue;
        // Schwere Panzer schieben leichte weg
        const mf = f.typ.masse, mo = o.typ.masse * (o.lebt ? 1 : 1.6), an = o.fern ? 1 : runde < 2 ? mo / (mf + mo) : 1, /* ferngelenkte weichen nicht, sie gehören einem anderen Rechner */ vn = this.vx * m.x + this.vz * m.z;
        if (vn < 0 && !o.fern) { o.antrieb.vx += m.x * vn * (mf / (mf + mo)); o.antrieb.vz += m.z * vn * (mf / (mf + mo)); }
        weg(m.x, m.z, m.tiefe + 0.002, an); if (an < 1) { o.pos.x -= m.x * m.tiefe * (1 - an); o.pos.z -= m.z * m.tiefe * (1 - an); B.x = o.pos.x; B.z = o.pos.z; for (let i = 0; i < 4 && o.antrieb.#feste(o, B, r, (nx, nz, tiefe) => { o.pos.x += nx * tiefe; o.pos.z += nz * tiefe; B.x = o.pos.x; B.z = o.pos.z; }); i++); }
        kontakt = true;
      }
      if (!kontakt) break;
    }
    // Zu tiefes Wasser: am Ufer entlanggleiten statt hineinfahren
    if (karte.art === 'tal') {
      const nass = (x, z) => { for (const [a, b] of [[0, 0], [w.xO * 0.8, w.zB * 0.8], [-w.xO * 0.8, w.zB * 0.8], [w.xO * 0.8, w.zH * 0.8], [-w.xO * 0.8, w.zH * 0.8]]) if (karte.tiefesWasser(x + a * A.cos + b * A.sin, z - a * A.sin + b * A.cos)) return true; return false; };
      if (nass(f.pos.x, f.pos.z)) {
        const g = 1.5, gx = karte.hoehe(f.pos.x + g, f.pos.z) - karte.hoehe(f.pos.x - g, f.pos.z), gz = karte.hoehe(f.pos.x, f.pos.z + g) - karte.hoehe(f.pos.x, f.pos.z - g), l = Math.hypot(gx, gz);
        if (!nass(xAlt, zAlt)) { f.pos.x = xAlt; f.pos.z = zAlt; }
        if (l > 0.02) weg(gx / l, gz / l, 0.05); else { this.vx *= 0.2; this.vz *= 0.2; }
      }
    }
    const R = GRENZE;
    if (Math.abs(f.pos.x) > R) weg(-Math.sign(f.pos.x), 0, Math.abs(f.pos.x) - R); if (Math.abs(f.pos.z) > R) weg(0, -Math.sign(f.pos.z), Math.abs(f.pos.z) - R);
    // Zum Schluss haben Häuser und Mauern immer das letzte Wort, auch wenn andere Panzer drücken
    A.x = f.pos.x; A.z = f.pos.z; let eng = true; for (let i = 0; i < 6 && eng; i++) eng = this.#feste(f, A, r0, weg);
    // Zwischen zwei Wänden eingeklemmt: zurück auf den letzten freien Stand samt Drehung
    const F = (this.frei ||= { x: NaN, z: 0, kurs: 0 });
    if (!eng) { F.x = f.pos.x; F.z = f.pos.z; F.kurs = f.kurs; }
    else if (Math.hypot(F.x - f.pos.x, F.z - f.pos.z) < 1.5) { f.pos.x = A.x = F.x; f.pos.z = A.z = F.z; f.kurs = F.kurs; A.cos = Math.cos(f.kurs); A.sin = Math.sin(f.kurs); this.vx *= 0.3; this.vz *= 0.3; this.dreh = 0; }
    if (stoss > 1.3) { this.nickV -= Math.min(stoss, 8) * 0.09 * Math.sign(f.tempo || 1); f.spiel.anprall?.(f, stoss); }

    // Bäume und Zäune umfahren
    const v = Math.hypot(this.vx, this.vz);
    if (v > 0.25 || Math.abs(this.dreh) > 0.15) for (const d of karte.natur.nahe(f.pos.x, f.pos.z, r0 + 1.5)) {
      if (!d.steht) continue;
      const dx = d.x - f.pos.x, dz = d.z - f.pos.z, lx = dx * A.cos - dz * A.sin, lz = dx * A.sin + dz * A.cos;
      if (Math.abs(lx) > w.xO + d.r * 0.5 || lz > w.zB + d.r * 0.5 || lz < w.zH - d.r * 0.5) continue;
      const vor = v > 0.4 ? [this.vx, this.vz] : [dx, dz];
      karte.natur.umwerfen(d, vor[0], vor[1]); f.spiel.netz?.baum(d);
      const verlust = klemme((d.wucht * 5.5) / f.typ.masse, 0, 0.45); this.vx *= 1 - verlust; this.vz *= 1 - verlust; this.nickV -= verlust * 0.5;
      f.spiel.umgefahren?.(f, d);
    }
  }

  #lage(f) {
    // Fahrgestell liegt am Hang an, die Wanne federt darüber
    _y.set(-this.neigS, 1, -this.neigL).normalize(); _x.set(1, this.neigS, 0).normalize(); _z.crossVectors(_x, _y).normalize(); _x.crossVectors(_y, _z);
    _m.makeBasis(_x, _y, _z); this.fahrgestell.setFromRotationMatrix(_m); this.fahrgestell.premultiply(_q.setFromAxisAngle(_y.set(0, 1, 0), f.kurs));
    f.quat.copy(this.fahrgestell).multiply(_q.setFromEuler(_e.set(-this.nick, 0, this.wank)));
  }
}
