// Tastatur, Maus und Touch. Ergebnis ist immer dieselbe Eingabe: gas, lenkung, blick, Aktionen.
import { klemme } from './hilfen.js';

/** Tippt jemand gerade in ein Eingabefeld? Dann lösen Tasten nichts im Spiel aus. */
const imFeld = (e) => !!e.target.closest?.('input:not([type=checkbox]):not([type=range]),select,textarea,[contenteditable]');

export class Steuerung {
  constructor(leinwand, einst) {
    this.el = leinwand; this.einst = einst; this.tasten = new Set(); this.dx = 0; this.dy = 0; this.schuss = false; this.halten = false; this.aktiv = false; this.maus = { x: 0.5, y: 0.5 };
    // Tablets und Handys behalten ihre Touch-Knöpfe immer, auch mit angeschlossener Tastatur oder Maus. iPads geben sich als Mac aus.
    this.tablet = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && /Mac|iPad|iPhone/.test(navigator.platform)); this.touch = this.tablet; this.stick = { x: 0, y: 0 }; this.ruf = {}; this.gesperrt = false; this.handbremse = false;
    addEventListener('keydown', (e) => {
      if (imFeld(e)) return;
      if (this.aktiv && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat) return; this.tasten.add(e.code);
      if (e.code === 'Escape' || e.code === 'KeyP') this.ruf.pause?.();
      if (!this.aktiv) { this.ruf.menuTaste?.(e); return; }
      if (e.code === 'KeyR') this.ruf.reparieren?.(); if (e.code === 'ShiftLeft') this.ruf.zoom?.(); if (e.code === 'KeyF') this.schuss = true; if (e.code === 'KeyL') this.ruf.licht?.();
    });
    addEventListener('keyup', (e) => this.tasten.delete(e.code)); addEventListener('blur', () => { this.tasten.clear(); this.halten = false; });
    leinwand.addEventListener('contextmenu', (e) => e.preventDefault());
    leinwand.addEventListener('mousedown', (e) => {
      if (!this.aktiv || this.touch) return; this.ruf.wach?.();
      if (!this.gesperrt) this.sperren(); 
      if (e.button === 0) { this.schuss = true; this.halten = true; } if (e.button === 2) this.ruf.zoom?.();
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.halten = false; });
    addEventListener('mousemove', (e) => { if (!this.aktiv || this.touch) return; this.maus.x = e.clientX / innerWidth; this.maus.y = e.clientY / innerHeight; this.maus.drin = true; if (Math.abs(e.movementX) < 400) { this.dx += e.movementX; this.dy += e.movementY; } });
    document.addEventListener('mouseleave', () => (this.maus.drin = false));
    addEventListener('wheel', (e) => { if (this.aktiv) this.ruf.rad?.(Math.sign(e.deltaY)); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const an = document.pointerLockElement === leinwand; if (this.gesperrt && !an && this.aktiv) this.ruf.pause?.(true); this.gesperrt = an; });
    // Geräte mit beidem: Die zuletzt benutzte Eingabe bestimmt, ob Touch-Knöpfe zu sehen sind
    const modus = (touch) => { if (this.touch === touch || (!touch && this.tablet)) return; this.touch = touch; if (touch) this.loesen(); this.maus.drin = false; this.halten = false; this.stick.x = this.stick.y = 0; this.ruf.touchModus?.(touch); };
    addEventListener('touchstart', () => modus(true), { passive: true, capture: true });
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) modus(false); }, true);
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') modus(false); }, true);
    // Tasten schalten bewusst nichts um: Mit Tastatur am iPad fährt man mit WASD und dreht gleichzeitig mit dem Finger die Sicht
    this.#touchBauen();
  }
  /** Mauszeiger einfangen. Wo das nicht erlaubt ist, wird ohne gespielt: Zeiger am Bildrand dreht weiter. */
  sperren() { if (this.touch || this.gesperrt || !this.el.requestPointerLock) return; try { const p = this.el.requestPointerLock(); p?.catch?.(() => {}); } catch { /* ohne Zeigersperre weiter */ } }
  loesen() { this.gesperrt = false; if (document.pointerLockElement) document.exitPointerLock(); }
  schalten(an) { this.aktiv = an; this.tasten.clear(); this.dx = this.dy = 0; this.schuss = this.halten = false; this.stick.x = this.stick.y = 0; this.handbremse = false; this.maus.drin = false; }

  #touchBauen() {
    const zone = document.getElementById('stickZone'), stick = document.getElementById('stick'), knauf = document.getElementById('knauf'), wisch = document.getElementById('wischen'); let sid = null, wid = null, sx = 0, sy = 0, wx = 0, wy = 0;
    zone.addEventListener('pointerdown', (e) => { if (sid !== null) return; sid = e.pointerId; zone.setPointerCapture(sid); stick.style.transform = ''; const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2;
      // Außerhalb des Kreises aufgesetzt: Der Joystick springt unter den Daumen
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > r.width / 2) { stick.style.transform = `translate(${e.clientX - sx}px,${e.clientY - sy}px)`; sx = e.clientX; sy = e.clientY; }
      stick.classList.add('an'); bewege(e); });
    const bewege = (e) => { if (e.pointerId !== sid) return; const R = stick.clientWidth * 0.36; let x = (e.clientX - sx) / R, y = (e.clientY - sy) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick.x = Math.abs(x) < 0.14 ? 0 : x; this.stick.y = Math.abs(y) < 0.14 ? 0 : y; knauf.style.transform = `translate(${x * R}px,${y * R}px)`; };
    const los = (e) => { if (e.pointerId !== sid) return; sid = null; this.stick.x = this.stick.y = 0; knauf.style.transform = stick.style.transform = ''; stick.classList.remove('an'); };
    zone.addEventListener('pointermove', bewege); zone.addEventListener('pointerup', los); zone.addEventListener('pointercancel', los);
    const wStart = (e) => { if (wid !== null) return; wid = e.pointerId; e.currentTarget.setPointerCapture(wid); wx = e.clientX; wy = e.clientY; }, wZug = (e) => { if (e.pointerId !== wid) return; this.dx += (e.clientX - wx) * 2.3; this.dy += (e.clientY - wy) * 2.3; wx = e.clientX; wy = e.clientY; }, wEnde = (e) => { if (e.pointerId === wid) wid = null; };
    // Auch vom Feuerknopf aus kann weitergezielt werden
    // Die Spielfläche selbst nimmt Finger ebenfalls an, damit schon die erste Berührung nach der Maus zählt
    for (const el of [wisch, document.getElementById('tFeuer'), this.el]) { el.addEventListener('pointerdown', el === this.el ? (e) => { if (this.aktiv && e.pointerType === 'touch') wStart(e); } : wStart); el.addEventListener('pointermove', wZug); el.addEventListener('pointerup', wEnde); el.addEventListener('pointercancel', wEnde); }
    const knopf = (id, tun, ende) => { const k = document.getElementById(id); k.addEventListener('pointerdown', (e) => { e.preventDefault(); this.ruf.wach?.(); tun(); }); if (ende) for (const n of ['pointerup', 'pointercancel']) k.addEventListener(n, ende); };
    knopf('tFeuer', () => { this.schuss = this.halten = true; }, () => (this.halten = false)); knopf('tZoom', () => this.ruf.zoom?.()); knopf('tReparatur', () => this.ruf.reparieren?.()); knopf('tLicht', () => this.ruf.licht?.()); knopf('tBremse', () => (this.handbremse = true), () => (this.handbremse = false)); knopf('tPause', () => this.ruf.pause?.());
  }

  /** Fahrbefehle des aktuellen Bildes. */
  fahren() {
    const t = this.tasten, h = (...c) => c.some((x) => t.has(x));
    let gas = (h('KeyW', 'ArrowUp') ? 1 : 0) - (h('KeyS', 'ArrowDown') ? 1 : 0), lenkung = (h('KeyD', 'ArrowRight') ? 1 : 0) - (h('KeyA', 'ArrowLeft') ? 1 : 0);
    if (this.stick.x || this.stick.y) { gas = klemme(-this.stick.y * 1.15, -1, 1); lenkung = klemme(this.stick.x * 1.1, -1, 1); if (Math.abs(gas) < 0.2 && Math.abs(lenkung) > 0.5) gas = 0; }
    return { gas, lenkung, handbremse: h('Space') || this.handbremse };
  }
  /** Blickbewegung in Radiant seit dem letzten Bild. */
  blick(dt, zoomFaktor) {
    const s = 0.0021 * this.einst.maus * zoomFaktor; let x = this.dx * s, y = this.dy * s * (this.einst.invers ? -1 : 1); this.dx = this.dy = 0;
    if (!this.touch && !this.gesperrt && this.maus.drin) { const r = 0.12, k = (v) => (v < r ? (v - r) / r : v > 1 - r ? (v - 1 + r) / r : 0); x += k(this.maus.x) * 1.9 * dt * zoomFaktor; y += k(this.maus.y) * 0.9 * dt * zoomFaktor; }
    return { x, y };
  }
  feuerAbholen() { const s = this.schuss || this.halten; this.schuss = false; return s; }
}
