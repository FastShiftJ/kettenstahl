// Alle Geräusche werden im Browser erzeugt. Entfernung macht sie leiser, dumpfer und verzögert.
import { klemme, zufall } from './hilfen.js';

const SCHALL = 343;

export class Ton {
  constructor() { this.laut = 0.8; this.ohr = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }; this.motoren = new Map(); }
  /** Erst nach einer Berührung oder einem Klick erlaubt. */
  wecken() {
    if (this.c) { if (this.c.state === 'suspended') this.c.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = (this.c = new AC());
    this.aus = c.createDynamicsCompressor(); this.aus.threshold.value = -14; this.aus.ratio.value = 7; this.aus.attack.value = 0.002; this.aus.release.value = 0.22;
    this.haupt = c.createGain(); this.haupt.gain.value = this.laut; this.haupt.connect(this.aus); this.aus.connect(c.destination);
    this.welt = c.createGain(); this.welt.connect(this.haupt);
    const n = c.sampleRate * 2, b = (this.rausch = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const br = (this.braun = c.createBuffer(1, n, c.sampleRate)), e = br.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; e[i] = l * 3.5; } for (let i = 0; i < 2000; i++) e[n - 1 - i] = e[n - 1 - i] * (i / 2000) + e[i] * (1 - i / 2000);
    // Hall des Tals
    const hl = c.sampleRate * 2.4, h = c.createBuffer(2, hl, c.sampleRate); for (let k = 0; k < 2; k++) { const q = h.getChannelData(k); let t = 0; for (let i = 0; i < hl; i++) { const x = i / hl; t += ((Math.random() * 2 - 1) - t) * (0.5 - 0.42 * x); q[i] = t * Math.pow(1 - x, 2.6) * (i < c.sampleRate * 0.03 ? 0 : 1); } }
    this.hall = c.createConvolver(); this.hall.buffer = h; const hg = c.createGain(); hg.gain.value = 0.55; this.hall.connect(hg); hg.connect(this.welt);
    this.#umgebung();
  }
  lautstaerke(v) { this.laut = v; if (this.haupt) this.haupt.gain.setTargetAtTime(v, this.c.currentTime, 0.05); }
  stumm(ja) { if (this.welt) this.welt.gain.setTargetAtTime(ja ? 0 : 1, this.c.currentTime, 0.08); }
  hoeren(p, rx, rz) { this.ohr.x = p.x; this.ohr.y = p.y; this.ohr.z = p.z; this.ohr.rx = rx; this.ohr.rz = rz; }

  /** Kette aus Pegel, Tiefpass und Links/Rechts für einen Ort. */
  #ort(p, ref, hallAnteil = 0.3) {
    const c = this.c, o = this.ohr, dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, d = Math.hypot(dx, dy, dz);
    const g = c.createGain(), f = c.createBiquadFilter(), pan = c.createStereoPanner(); g.gain.value = ref / (ref + d * 0.9); f.type = 'lowpass'; f.frequency.value = klemme(17000 * Math.exp(-d / 105), 240, 17000);
    pan.pan.value = d > 1 ? klemme(((dx * o.rx + dz * o.rz) / d) * klemme(d / 12, 0, 0.8), -0.8, 0.8) : 0; g.connect(f); f.connect(pan); pan.connect(this.welt);
    const h = c.createGain(); h.gain.value = hallAnteil * klemme(0.4 + d / 220, 0.4, 1.4); f.connect(h); h.connect(this.hall);
    return { ein: g, t: c.currentTime + d / SCHALL, d };
  }
  #rausch(ziel, t, dauer, f0, f1, laut, typ = 'lowpass', q = 0.8, quelle = this.rausch) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = quelle; s.loop = true; f.type = typ; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dauer);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(laut, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + dauer); s.connect(f); f.connect(g); g.connect(ziel); s.start(t, Math.random() * 1.5); s.stop(t + dauer + 0.05);
  }
  #klang(ziel, t, dauer, f0, f1, laut, form = 'sine') {
    const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = form; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + dauer); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(laut, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + dauer); o.connect(g); g.connect(ziel); o.start(t); o.stop(t + dauer + 0.05);
  }
  get an() { return this.c && this.c.state === 'running' && (this.stimmen || 0) < 40; }
  #zaehle(s) { this.stimmen = (this.stimmen || 0) + 1; setTimeout(() => this.stimmen--, s * 1000); }

  schuss(p, k, eigener) {
    if (!this.an) return; this.#zaehle(1.6); const { ein, t, d } = this.#ort(p, 62 * k, 0.55), tief = 1 / Math.sqrt(k);
    this.#rausch(ein, t, 0.09, 9000, 1800, 1.5); this.#rausch(ein, t, 0.55 * k, 1500 * tief, 90, 1.9); this.#klang(ein, t, 0.42 * k, 150 * tief, 32, 1.8); this.#rausch(ein, t + 0.03, 1.5 * k, 420, 60, 0.75, 'lowpass', 0.5, this.braun);
    if (eigener) { this.#klang(ein, t, 0.5, 74 * tief, 26, 1.3); this.#rausch(this.haupt, t + 0.28, 0.12, 2600, 900, 0.12, 'bandpass', 5); }
    if (d > 120) this.#rausch(ein, t + zufall(0.25, 0.5), 1.6, 260, 60, 0.6, 'lowpass', 0.5, this.braun);
  }
  einschlag(p, k = 1, stein = false) { if (!this.an) return; this.#zaehle(1); const { ein, t } = this.#ort(p, 34 * k, 0.4); this.#rausch(ein, t, 0.5, stein ? 3800 : 1300, 90, 1.3); this.#klang(ein, t, 0.3, 105, 34, 1.2); if (stein) for (let i = 0; i < 5; i++) this.#rausch(ein, t + 0.1 + i * zufall(0.05, 0.1), 0.06, 3500, 1200, 0.3, 'bandpass', 2); }
  metall(p, durch, eigen) {
    if (!this.an) return; this.#zaehle(1.2); const { ein, t } = this.#ort(p, eigen ? 60 : 44, 0.35), b = durch ? 190 : 330;
    for (const [m, a] of [[1, 0.6], [1.51, 0.45], [2.27, 0.34], [3.73, 0.24], [5.4, 0.16]]) this.#klang(ein, t, durch ? 0.5 : 0.95, b * m * zufall(0.96, 1.04), b * m * 0.97, a, 'triangle'); this.#rausch(ein, t, 0.12, 7000, 1600, 1.3);
    if (durch) { this.#rausch(ein, t + 0.02, 0.5, 900, 80, 1.5); this.#klang(ein, t, 0.35, 120, 30, 1.4); }
  }
  querschlaeger(p) { if (!this.an) return; this.#zaehle(1); this.metall(p, false); const { ein, t } = this.#ort(p, 46, 0.5); this.#klang(ein, t + 0.03, 0.75, zufall(2300, 3300), zufall(500, 900), 0.3, 'sawtooth'); this.#rausch(ein, t + 0.03, 0.6, 5200, 1500, 0.35, 'bandpass', 9); }
  explosion(p, gross) { if (!this.an) return; this.#zaehle(3); const { ein, t } = this.#ort(p, gross ? 105 : 78, 0.8); this.#rausch(ein, t, 0.16, 9000, 1500, 1.6); this.#rausch(ein, t, 1.5, 1200, 45, 2.4); this.#klang(ein, t, 1.1, 96, 22, 2.2); this.#rausch(ein, t + 0.1, 3, 320, 50, 1.4, 'lowpass', 0.6, this.braun); for (let i = 0; i < 7; i++) this.#rausch(ein, t + 0.35 + i * zufall(0.08, 0.2), 0.09, 2800, 900, 0.25, 'bandpass', 4); }
  holz(p, stark) { if (!this.an) return; this.#zaehle(0.5); const { ein, t } = this.#ort(p, 15, 0.15); for (let i = 0; i < (stark ? 5 : 2); i++) this.#rausch(ein, t + i * zufall(0.02, 0.07), 0.07, zufall(1300, 2800), 500, 0.8, 'bandpass', 3); if (stark) this.#rausch(ein, t + 0.55, 0.6, 1700, 200, 0.5); }
  stoss(p, k) { if (!this.an) return; this.#zaehle(0.4); const { ein, t } = this.#ort(p, 18, 0.15); this.#rausch(ein, t, 0.28, 700, 80, klemme(k * 0.16, 0.2, 1)); this.#klang(ein, t, 0.22, 90, 36, klemme(k * 0.16, 0.2, 1)); }
  werkzeug(p) { if (!this.an) return; this.#zaehle(0.3); const { ein, t } = this.#ort(p, 9, 0.12); for (let i = 0; i < 3; i++) this.#klang(ein, t + i * 0.09, 0.09, 1500 + i * 130, 1200, 0.22, 'square'); }
  geladen(k) { if (!this.an) return; const t = this.c.currentTime; this.#rausch(this.haupt, t, 0.07, 1900, 700, 0.35, 'bandpass', 3); this.#klang(this.haupt, t, 0.12, 210 / k, 110, 0.3, 'triangle'); this.#rausch(this.haupt, t + 0.13, 0.1, 2600, 900, 0.45, 'bandpass', 4); this.#klang(this.haupt, t + 0.13, 0.14, 330 / k, 160, 0.26, 'triangle'); }
  klick(h = 1) { if (!this.an) return; const t = this.c.currentTime; this.#klang(this.haupt, t, 0.06, 620 * h, 420 * h, 0.14, 'triangle'); this.#rausch(this.haupt, t, 0.03, 4000, 2000, 0.08, 'bandpass', 3); }
  signal(gut) { if (!this.an) return; const t = this.c.currentTime; for (const [i, f] of (gut ? [392, 494, 587] : [392, 349, 262]).entries()) { this.#klang(this.haupt, t + i * 0.13, 0.42, f, f, 0.16, 'triangle'); this.#klang(this.haupt, t + i * 0.13, 0.42, f / 2, f / 2, 0.1, 'sine'); } }

  /** Dauerklang: Motor und Ketten der nächsten Fahrzeuge. */
  #motorBauen(typ) {
    const c = this.c, m = { aus: c.createGain(), tp: c.createBiquadFilter(), pan: c.createStereoPanner() }, tief = { leicht: 1.45, mittel: 1, schwer: 0.68, jaeger: 0.86, laster: 1.25 }[typ.id] || 1; m.tief = tief; m.aus.gain.value = 0; m.tp.type = 'lowpass'; m.aus.connect(m.tp); m.tp.connect(m.pan); m.pan.connect(this.welt);
    m.o = [['sawtooth', 1, 0.3], ['square', 0.5, 0.22], ['sawtooth', 1.507, 0.13]].map(([f, r, g]) => { const o = c.createOscillator(), q = c.createGain(); o.type = f; q.gain.value = g; o.connect(q); q.connect(m.aus); o.start(); return { o, r }; });
    // Zündtakt: Rauschen wird im Rhythmus der Drehzahl gehackt
    m.n = c.createBufferSource(); m.n.buffer = this.braun; m.n.loop = true; m.takt = c.createGain(); m.takt.gain.value = 0.5; m.lfo = c.createOscillator(); m.lfo.type = 'sawtooth'; const lg = c.createGain(); lg.gain.value = 0.5; m.lfo.connect(lg); lg.connect(m.takt.gain); m.n.connect(m.takt); m.takt.connect(m.aus); m.n.start(); m.lfo.start();
    m.k = c.createBufferSource(); m.k.buffer = this.rausch; m.k.loop = true; m.kf = c.createBiquadFilter(); m.kf.type = 'bandpass'; m.kf.Q.value = 2.6; m.kg = c.createGain(); m.kg.gain.value = 0; m.kt = c.createGain(); m.kt.gain.value = 0.5; m.kl = c.createOscillator(); m.kl.type = 'square'; const kg2 = c.createGain(); kg2.gain.value = 0.5; m.kl.connect(kg2); kg2.connect(m.kt.gain); m.k.connect(m.kf); m.kf.connect(m.kt); m.kt.connect(m.kg); m.kg.connect(m.tp); m.k.start(); m.kl.start();
    m.t = c.createOscillator(); m.t.type = 'sawtooth'; m.t.frequency.value = 190; m.tg = c.createGain(); m.tg.gain.value = 0; m.t.connect(m.tg); m.tg.connect(m.tp); m.t.start();
    return m;
  }
  #motorStopp(m) { const t = this.c.currentTime; m.aus.gain.setTargetAtTime(0, t, 0.1); m.kg.gain.setTargetAtTime(0, t, 0.1); m.tg.gain.setTargetAtTime(0, t, 0.05); for (const o of [...m.o.map((x) => x.o), m.n, m.lfo, m.k, m.kl, m.t]) o.stop(t + 0.7); setTimeout(() => m.pan.disconnect(), 900); }
  fahrzeuge(liste, eigenes) {
    if (!this.c || this.c.state !== 'running') return;
    const o = this.ohr, nah = liste.filter((f) => f.lebt).map((f) => ({ f, d: Math.hypot(f.pos.x - o.x, f.pos.z - o.z) })).filter((x) => x.d < 190).sort((a, b) => a.d - b.d).slice(0, 4), t = this.c.currentTime;
    for (const [f, m] of this.motoren) if (!nah.some((x) => x.f === f)) { this.#motorStopp(m); this.motoren.delete(f); }
    for (const { f, d } of nah) {
      let m = this.motoren.get(f); if (!m) this.motoren.set(f, (m = this.#motorBauen(f.typ)));
      const r = f.antrieb.drehzahl, hz = (24 + r * 62) * m.tief, l = (0.1 + r * 0.2) * (f === eigenes ? 0.8 : 1) * (14 / (14 + d)), w = klemme(Math.abs(f.tempo) / f.typ.tempo + Math.abs(f.antrieb.dreh) * 0.25, 0, 1.2);
      for (const x of m.o) x.o.frequency.setTargetAtTime(hz * x.r, t, 0.06); m.lfo.frequency.setTargetAtTime(hz * 0.5, t, 0.06); m.aus.gain.setTargetAtTime(f.antrieb.drehzahl < 0.03 ? 0 : l * 1.6, t, 0.08); m.tp.frequency.setTargetAtTime(klemme((500 + r * 2300) * Math.exp(-d / 95) + 130, 130, 4000), t, 0.1);
      m.kf.frequency.setTargetAtTime(700 + w * 1500, t, 0.1); m.kl.frequency.setTargetAtTime(2 + Math.abs(f.tempo) * 1.9, t, 0.1); m.kg.gain.setTargetAtTime(w * 0.2 * (12 / (12 + d)), t, 0.1); m.tg.gain.setTargetAtTime(f === eigenes ? klemme(Math.abs(f.turmTempo || 0) * 0.045, 0, 0.022) : 0, t, 0.05); m.t.frequency.setTargetAtTime(150 + Math.abs(f.turmTempo || 0) * 130, t, 0.05);
      m.pan.pan.setTargetAtTime(d > 2 ? klemme((((f.pos.x - o.x) * o.rx + (f.pos.z - o.z) * o.rz) / d) * klemme(d / 14, 0, 0.75), -0.75, 0.75) : 0, t, 0.06);
    }
  }
  motorenAus() { for (const [, m] of this.motoren) this.#motorStopp(m); this.motoren.clear(); }
  #umgebung() { const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.buffer = this.braun; s.loop = true; f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = 0.5; g.gain.value = 0.05; l.frequency.value = 0.09; lg.gain.value = 0.025; l.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(this.welt); s.start(); l.start();
    // Regen: helles Rauschen und dumpfes Trommeln. Nacht: leises Zirpen
    const quelle = (b, typ, hz, q) => { const n = c.createBufferSource(), k = c.createBiquadFilter(), v = c.createGain(); n.buffer = b; n.loop = true; k.type = typ; k.frequency.value = hz; k.Q.value = q; v.gain.value = 0; n.connect(k); k.connect(v); v.connect(this.welt); n.start(); return v; };
    this.regenHell = quelle(this.rausch, 'highpass', 3200, 0.4); this.regenTief = quelle(this.rausch, 'bandpass', 620, 0.5);
    const z = c.createOscillator(), za = c.createGain(), zg = c.createOscillator(), zt = c.createOscillator(); z.frequency.value = 4350; za.gain.value = 0; zg.type = 'square'; zg.frequency.value = 17; zt.type = 'square'; zt.frequency.value = 0.7; const a1 = c.createGain(), a2 = c.createGain(); a1.gain.value = a2.gain.value = 0.5; const g1 = c.createGain(), g2 = c.createGain(); g1.gain.value = g2.gain.value = 0.5; zg.connect(a1); a1.connect(g1.gain); zt.connect(a2); a2.connect(g2.gain); z.connect(g1); g1.connect(g2); g2.connect(za); za.connect(this.welt); for (const o of [z, zg, zt]) o.start(); this.zirpen = za;
    this.wetter(this.lage || 'abend');
  }
  /** Klang der Umgebung je Wetter. */
  wetter(id) { this.lage = id; if (!this.zirpen) return; const t = this.c.currentTime, setze = (g, v) => g.gain.setTargetAtTime(v, t, 0.6); setze(this.regenHell, id === 'regen' ? 0.055 : 0); setze(this.regenTief, id === 'regen' ? 0.07 : 0); setze(this.zirpen, id === 'nacht' ? 0.006 : 0); }
  donner() { if (!this.an || this.lage !== 'regen') return; this.#zaehle(5); const t = this.c.currentTime; for (let i = 0; i < 4; i++) this.#rausch(this.welt, t + i * zufall(0.3, 0.7), zufall(1.8, 3.4), 190, 45, zufall(0.25, 0.6), 'lowpass', 0.5, this.braun); }
  hupe(p) { if (!this.an) return; this.#zaehle(1); const { ein, t } = this.#ort(p, 40, 0.4); for (const f of [233, 294]) { this.#klang(ein, t, 0.35, f, f * 0.98, 0.35, 'sawtooth'); this.#klang(ein, t + 0.45, 0.7, f, f * 0.98, 0.35, 'sawtooth'); } }
}
