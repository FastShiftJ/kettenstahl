// Prüft nur den Vermittler: Protokoll, beide Wege, Grenzen.
import { workerStarten, warte, pruefe, fehlerZahl, BASIS } from './hilfe.mjs';
const w = await workerStarten(), code = () => Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X');
const http = async (c, a, q = '', body) => (await fetch(`${BASIS}/api/room/${c}/h/${a}?${q}`, { method: a === 'poll' ? 'GET' : 'POST', body: body && JSON.stringify(body) })).json();
const holen = async (c, sid, n) => { const e = []; const bis = Date.now() + 3000; let a = 0; while (e.length < n && Date.now() < bis) { const r = await http(c, 'poll', `sid=${sid}&a=${a}`); if (r.err) return r; a = r.n; e.push(...r.m.map((t) => JSON.parse(t))); } return e; };
const ws = (c, rolle) => new Promise((gut) => { const s = new WebSocket(`${BASIS.replace('http', 'ws')}/api/room/${c}?role=${rolle}`), post = []; s.post = post; s.onmessage = (e) => { post.push(JSON.parse(e.data)); gut(s); }; s.onclose = (e) => { s.zu = e.code; }; });
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
try {
  pruefe('unbekannter Pfad gibt 404', (await fetch(`${BASIS}/api/anders`)).status === 404); pruefe('Startseite kommt aus dist', (await (await fetch(BASIS)).text()).includes('Kettenstahl')); pruefe('falscher Code gibt 404', (await fetch(`${BASIS}/api/room/ABCDE`)).status === 404);
  // WebSocket
  let c = code(); pruefe('Gast ohne Gastgeber: nohost', gleich((await ws(c, 'client')).post[0], { err: 'nohost' }));
  const h = await ws(c, 'host'); pruefe('Gastgeber: hello 0', gleich(h.post[0], { ev: 'hello', id: 0 })); pruefe('zweiter Gastgeber: taken', gleich((await ws(c, 'host')).post[0], { err: 'taken' }));
  const g = await ws(c, 'client'); await warte(150); pruefe('Gast: hello 1, Gastgeber: open 1', gleich(g.post[0], { ev: 'hello', id: 1 }) && gleich(h.post[1], { ev: 'open', id: 1 }));
  // gemischt: Gast 2 per HTTP
  const j = await http(c, 'join', 'role=client'); pruefe('HTTP-Gast bekommt id 2', j.id === 2 && !!j.sid); await http(c, 'send', `sid=${j.sid}&q=1`, { m: [JSON.stringify({ d: 'eins' }), JSON.stringify({ d: 'zwei' })] }); await http(c, 'send', `sid=${j.sid}&q=1`, { m: [JSON.stringify({ d: 'doppelt' })] }); await warte(150);
  pruefe('HTTP → WebSocket in Reihenfolge, Wiederholung nur einmal', gleich(h.post.slice(2), [{ ev: 'open', id: 2 }, { from: 2, d: 'eins' }, { from: 2, d: 'zwei' }]));
  const t0 = Date.now(), p = http(c, 'poll', `sid=${j.sid}&a=0`); await warte(300); h.send(JSON.stringify({ to: 2, d: 'hallo' })); const r = await p; pruefe('Abholung wird sofort geweckt', gleich(r.m.map(JSON.parse), [{ d: 'hallo' }]) && Date.now() - t0 < 1500); pruefe('verlorene Antwort kommt noch einmal', gleich((await http(c, 'poll', `sid=${j.sid}&a=0`)).m, r.m));
  const t1 = Date.now(), leer = await http(c, 'poll', `sid=${j.sid}&a=${r.n}`), d1 = Date.now() - t1; pruefe('leere Abholung nach etwa 8 s', leer.m.length === 0 && d1 > 7000 && d1 < 10000, d1 + ' ms');
  const g3 = await ws(c, 'client'); pruefe('dritter Gast hat id 3', g3.post[0].id === 3); pruefe('fünfter Spieler: full per WebSocket und HTTP', gleich((await ws(c, 'client')).post[0], { err: 'full' }) && gleich(await http(c, 'join', 'role=client'), { err: 'full' }));
  h.send(JSON.stringify({ kick: 3 })); await warte(300); // readyState 2: Das Schließen ist angekommen. Die Leitung selbst lässt wrangler dev noch offen, darauf wartet Node.
  pruefe('kick schließt und meldet close', g3.readyState >= 2 && g.readyState === 1 && gleich(h.post.at(-1), { ev: 'close', id: 3 }));
  await http(c, 'leave', `sid=${j.sid}`); await warte(100); pruefe('leave meldet close', gleich(h.post.at(-1), { ev: 'close', id: 2 })); pruefe('danach: gone', (await http(c, 'poll', `sid=${j.sid}`)).err === 'gone');
  h.close(); await warte(300); pruefe('Gastgeber weg: hostleft', gleich(g.post.at(-1), { ev: 'hostleft' })); g.close();
  // Gastgeber per HTTP, Gast per WebSocket
  c = code(); const hh = await http(c, 'join', 'role=host'), gg = await ws(c, 'client'); gg.send(JSON.stringify({ d: 'x' })); pruefe('HTTP-Gastgeber empfängt', gleich((await holen(c, hh.sid, 2)), [{ ev: 'open', id: 1 }, { from: 1, d: 'x' }]));
  // Wechsel des Weges: gleicher Browser (k) gibt seinen alten Platz frei
  c = code(); await http(c, 'join', 'role=host&k=abc'); pruefe('Wechsel auf HTTP blockiert sich nicht selbst', (await http(c, 'join', 'role=host&k=abc')).id === 0);
} catch (e) { pruefe('Ablauf', false, e.stack); } finally { w.zu(); }
console.log(fehlerZahl() ? `${fehlerZahl()} Fehler` : 'Vermittler: alles in Ordnung'); process.exit(fehlerZahl() ? 1 : 0);
