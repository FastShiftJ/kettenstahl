// Startet den Worker lokal (wrangler dev --local) und liefert Browser-Seiten für die Tests.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
export const PORT = +(process.env.PORT || 8799), BASIS = `http://localhost:${PORT}`;
export const warte = (ms) => new Promise((r) => setTimeout(r, ms));
export async function workerStarten() {
  const p = spawn('npx', ['wrangler', 'dev', '--local', '--port', PORT, '--inspector-port', '0', '--persist-to', `.wrangler/test-${PORT}`], { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } }); let log = ''; p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 120; i++) { try { if ((await (await fetch(`${BASIS}/api/room/PING`)).text()) === 'Not found') return { log: () => log, zu: () => { try { process.kill(-p.pid); } catch { /* schon weg */ } } }; } catch { /* startet noch */ } await warte(250); }
  try { process.kill(-p.pid); } catch { /* egal */ } throw new Error('wrangler dev startet nicht:\n' + log);
}
let fehler = 0; export const fehlerZahl = () => fehler;
export const pruefe = (name, ok, info = '') => { if (!ok) fehler++; console.log(ok ? 'ok  ' : 'FEHL', name, info); };
export async function browserStarten() { return chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); }
/** Neue Seite in eigenem Kontext. ohneWs: WebSocket ist blockiert. Gezeichnet wird nur auf Wunsch, das spart Rechenzeit. */
export async function seite(b, { pfad = '/', ohneWs = false, touch = true, basis = BASIS, zeichnen = false, breit = touch ? 844 : 960, hoch = touch ? 390 : 540 } = {}) {
  const c = await b.newContext({ viewport: { width: breit, height: hoch }, hasTouch: touch, isMobile: touch }), s = await c.newPage(); s.fehler = [];
  s.on('pageerror', (e) => { s.fehler.push(e.message); console.log('SEITENFEHLER', e.stack.slice(0, 700)); }); s.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { s.fehler.push(m.text()); console.log('KONSOLE', m.text().slice(0, 500)); } });
  await s.addInitScript(() => localStorage.setItem('kettenstahl', JSON.stringify({ grafik: 'niedrig', auto: false, dyn: false })));
  // Blockiertes Netz: Der Aufbau hängt erst und bricht dann ab, wie bei einer Firewall
  if (ohneWs) await s.addInitScript((art) => { window.WebSocket = class { constructor() { if (art === 'wirft') throw new Error('blockiert'); if (art === 'fehler') setTimeout(() => { this.onerror?.({}); this.onclose?.({ code: 1006 }); }, 50); } close() {} send() {} }; }, ohneWs);
  await s.goto(basis + pfad); await s.waitForFunction(() => window.kettenstahl && kettenstahl.zustand !== 'laden', null, { timeout: 90000 });
  if (!zeichnen) await s.evaluate(() => { kettenstahl.renderer.render = () => {}; }); s.weg = async () => { await c.close(); }; return s;
}
export const bis = (s, f, arg = null, ms = 30000) => s.waitForFunction(f, arg, { timeout: ms, polling: 50 }).then(() => true, () => false);
