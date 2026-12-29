// Start, Hauptschleife und Wechsel zwischen Menü, Schießplatz, Gefecht und Auswertung.
import * as THREE from '../lib/three.module.min.js';
import { GRAFIK, STUFEN, MODI, WETTER, PANZER, PANZER_LISTE, TEAMS, REGELN } from './daten.js';
import { Karte } from './karte.js';
import { Himmel } from './karte/himmel.js';
import { Effekte } from './effekte.js';
import { Ton } from './ton.js';
import { Steuerung } from './steuerung.js';
import { SpielerKamera } from './kamera.js';
import { Anzeige } from './anzeige.js';
import { Gefecht } from './spiel.js';
import { Tutorial } from './tutorial.js';
import { Panzer } from './fahrzeuge/panzer.js';
import { PanzerModell, lackNass } from './fahrzeuge/modell.js';
import { klemme, zufall } from './hilfen.js';
import { Fortschritt } from './fortschritt.js';
import { Gastgeber, Gast, codeGueltig, codeSaeubern, HOECHSTENS } from './netz/raum.js';
import { AlsGastgeber, AlsGast } from './netz/mehrspieler.js';

const $ = (id) => document.getElementById(id), atmen = () => new Promise((r) => setTimeout(r, 0)), mobil = matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------- Einstellungen (bleiben im Browser)
const einst = { auto: true, grafik: mobil ? (Math.min(screen.width, screen.height) < 600 ? 'niedrig' : 'mittel') : 'hoch', laut: 0.8, maus: 1, invers: false, ausgleich: mobil, dyn: true, fps: false, stufe: 'mittel', panzer: 'mittel', modus: 'gefecht', wetter: 'abend' };
try { Object.assign(einst, JSON.parse(localStorage.getItem('kettenstahl') || '{}')); } catch { /* ohne Speicher weiter */ }
if (!GRAFIK[einst.grafik]) einst.grafik = 'mittel'; if (!STUFEN[einst.stufe]) einst.stufe = 'mittel'; if (!PANZER[einst.panzer]) einst.panzer = 'mittel'; if (!MODI[einst.modus]) einst.modus = 'gefecht'; if (!WETTER[einst.wetter]) einst.wetter = 'abend';
const sichern = () => { if (netz) return; /* im Mehrspieler wird nichts gespeichert */ try { localStorage.setItem('kettenstahl', JSON.stringify(einst)); } catch { /* egal */ } };

const erfolge = new Fortschritt(), anzeige = new Anzeige(), ton = new Ton(); ton.laut = einst.laut;
let renderer, szene, himmel, effekte, steuerung, kam, talKarte, karte, spiel = null, tutorial = null, schau = null, zustand = 'laden', endeIn = 0, wieder = null, skala = 1, zeitlupe = 1, menuZeit = 0, zuletztPause = 0;
erfolge.beiNeu = (t) => { neuText = t; setTimeout(() => { if (neuText === t) { anzeige.hinweis(t, '#FF7A1A', 3.4); ton.signal(true); } }, 1500); };
let neuText = '', netz = null, netzLauf = 0, raumOffen = false; // Mehrspieler: Verbindung, laufende Nummer des Versuchs, Gastgeber zeigt den Einladungsschirm
const menuKam = new THREE.PerspectiveCamera(40, 1, 0.3, 2600);

async function starten() {
  anzeige.laden('Motoren warmlaufen lassen', 0.04); await atmen();
  renderer = new THREE.WebGLRenderer({ canvas: $('welt'), antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  szene = new THREE.Scene(); himmel = new Himmel(renderer, szene); effekte = new Effekte(szene); kam = new SpielerKamera(einst); steuerung = new Steuerung($('welt'), einst);
  talKarte = karte = new Karte('tal'); await talKarte.bauen(mobil ? 1024 : 2048, (t, p) => anzeige.laden(t, p), atmen); szene.add(talKarte.gruppe);
  anzeige.laden('Panzer lackieren', 0.85); await atmen();
  const bilder = vorschaubilder(); anzeige.kartenBauen(bilder, panzerWaehlen); bedienung(); grafik(einst.grafik); addEventListener('resize', groesse); groesse();
  anzeige.laden('Licht setzen', 0.95); await atmen(); menue(); renderer.compile(szene, menuKam); schleife(performance.now()); anzeige.geladen();
  const einladung = new URLSearchParams(location.search).get('room'); if (einladung !== null) raumBeitreten(einladung);
}

/** Kleine Bilder der Panzer für die Auswahlkarten. */
function vorschaubilder() {
  const s = new THREE.Scene(), k = new THREE.PerspectiveCamera(13.4, 2.1, 1, 60), l = new THREE.DirectionalLight(0xffc48c, 4.2), aus = {}; l.position.set(-5, 6, 4); s.add(l, new THREE.HemisphereLight(0xaab6da, 0x6a4c34, 2)); s.environment = himmel.umgebung; s.environmentIntensity = 0.6;
  renderer.setPixelRatio(1); renderer.setSize(630, 300, false); renderer.setClearColor(0, 0); k.position.set(-14, 5.2, 15.5); k.lookAt(0, 1.45, 0.75);
  for (const p of PANZER_LISTE) { const m = new PanzerModell(p, 0); m.turm.rotation.y = 0.12; s.add(m.gruppe); renderer.render(s, k); const c = document.createElement('canvas'); c.width = 630; c.height = 300; c.getContext('2d').drawImage(renderer.domElement, 0, 0); aus[p.id] = c; s.remove(m.gruppe); m.entsorgen(); }
  return aus;
}

function groesse() {
  const b = innerWidth, h = innerHeight, g = GRAFIK[einst.grafik]; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, g.pixel) * skala); renderer.setSize(b, h, false); anzeige.groesse(b, h);
  for (const k of [kam.k, menuKam]) { k.aspect = b / h; k.updateProjectionMatrix(); }
}
function grafik(id) {
  einst.grafik = id; const g = GRAFIK[id]; skala = 1; himmel.grafik(g); effekte.grafik(g); talKarte.grafik(g); if (karte !== talKarte) karte.grafik(g); renderer.shadowMap.enabled = g.schatten > 0; for (const k of [kam.k, menuKam]) { k.far = g.sicht; k.updateProjectionMatrix(); }
  szene.traverse((o) => { if (o.material) for (const m of [o.material].flat()) m.needsUpdate = true; }); groesse(); anzeige.segmente($('grafikWahl'), { auto: { id: 'auto', name: 'Automatisch' }, ...GRAFIK }, einst.auto ? 'auto' : id, (x) => { ton.klick(); einst.auto = x === 'auto'; if (einst.auto) langsam = 0; grafik(einst.auto ? einst.grafik : x); sichern(); }); $('grafikText').textContent = einst.auto ? `Das Spiel wählt selbst. Gerade: ${g.name}.` : g.text;
}

// ---------------------------------------------------------------- Menü
/** Wetter für Himmel, Boden, Lack und Ton gemeinsam umstellen. */
function wetterSetzen(id) { if (himmel.art !== id) himmel.wetter(id); lackNass(id === 'regen'); karte.wetter(WETTER[id]); ton.wetter(id); document.body.classList.toggle('dunkel', !!WETTER[id].dunkel); }
function menue() {
  netzTrennen(); spielEnde(); karteWechseln(talKarte); zustand = 'menue'; document.body.classList.remove('platz'); anzeige.hud(false); anzeige.zeigen('menue'); steuerung.schalten(false); steuerung.loesen(); wetterSetzen(einst.wetter); schaupanzer(); anzeige.kartenWahl('menue', einst.panzer); stufenZeigen(); ton.stumm(false);
}
function schaupanzer() {
  if (schau) { szene.remove(schau.modell.gruppe); schau.modell.entsorgen(); } const welt = { karte: talKarte, fahrzeuge: [], zeit: 0 };
  schau = new Panzer(welt, PANZER[einst.panzer], 0, ''); schau.aufstellen(-101, -3.5, 2.05); for (let i = 0; i < 20; i++) { schau.eingabe.ziel.set(-60, schau.pos.y + 9, -34); schau.schritt(0.016); } schau.turmWinkel = -0.35; schau.lampe = !!WETTER[einst.wetter].dunkel; schau.modell = new PanzerModell(schau.typ, 0, erfolge.tarn); szene.add(schau.modell.gruppe); schau.modell.folgen(schau, true);
}
function stufenZeigen() { for (const wo of [$('stufenWahl'), $('raumStufen')]) anzeige.segmente(wo, STUFEN, einst.stufe, (s) => { einst.stufe = s; ton.klick(); sichern(); stufenZeigen(); }); 
  const wahl = (orte, liste, name, tun) => { for (const id of orte) anzeige.segmente($(id), liste, einst[name], (s) => { einst[name] = s; ton.klick(); sichern(); tun?.(); stufenZeigen(); }); };
  wahl(['modusWahl', 'raumModus'], MODI, 'modus'); wahl(['wetterWahl', 'raumWetter'], WETTER, 'wetter', () => { if (zustand === 'menue') { wetterSetzen(einst.wetter); schau.lampe = !!WETTER[einst.wetter].dunkel; schau.modell.folgen(schau, true); } });
  $('stufenText').textContent = `${MODI[einst.modus].text} ${WETTER[einst.wetter].text}`;
}
function auftraegeZeigen() { erfolge.tagPruefen(); anzeige.auftraege(erfolge, (id) => { erfolge.tarn = id; erfolge.sichern(); ton.klick(1.3); schaupanzer(); auftraegeZeigen(); }); $('auftraege').hidden = false; }
function panzerWaehlen(id, ort) { ton.wecken(); ton.klick(1.2); if (ort === 'menue') { einst.panzer = id; sichern(); anzeige.kartenWahl('menue', id); schaupanzer(); } else if (id !== spiel.spieler.fahrzeug.typ.id) { wieder = id; anzeige.kartenWahl('wieder', id, spiel.spieler.fahrzeug.typ.id); } }
function karteWechseln(k) { if (k === karte) return; szene.remove(karte.gruppe); if (karte !== talKarte) karte.entsorgen(); karte = k; szene.add(k.gruppe); }

function bedienung() {
  const klick = (id, tun) => ($(id).onclick = () => { ton.wecken(); ton.klick(); tun(); });
  klick('bGefecht', () => { vollbild(); gefecht(); }); klick('bPlatz', () => { vollbild(); platz(); }); klick('bWeiter', () => weiter()); klick('bAufgeben', () => menue()); klick('bMenue', () => menue()); klick('bNochmal', () => (netz ? netz.runde(false) : gefecht())); klick('bNeu', () => (tutorial ? platz() : netz ? netz.runde(false) : gefecht())); klick('bEinsteigen', () => einsteigen());
  klick('bAuftraege', auftraegeZeigen); klick('bMehr', () => mehrZeigen()); klick('bMehrZu', () => { netzLauf++; adresse(); anzeige.zeigen('menue'); }); klick('bErstellen', () => raumErstellen()); klick('bRaumZu', () => menue()); klick('bLos', () => { if (!netz) return; vollbild(); raumOffen = false; netz.runde(false); });
  klick('bMitspielen', () => { vollbild(); losspielen(); }); klick('bKopieren', () => linkKopieren()); klick('bTeilen', () => linkTeilen()); $('eLink').onfocus = (e) => e.target.select();
  $('beitritt').onsubmit = (e) => { e.preventDefault(); ton.wecken(); ton.klick(); raumBeitreten($('eCode').value); };
  for (const b of document.querySelectorAll('[data-auf]')) b.onclick = () => { ton.wecken(); ton.klick(); $(b.dataset.auf).hidden = false; }; for (const b of document.querySelectorAll('[data-zu]')) b.onclick = () => { ton.klick(); b.closest('.schirm').hidden = true; };
  const regler = (id, name, tun) => { const e = $(id), haken = e.type === 'checkbox'; if (haken) e.checked = einst[name]; else e.value = einst[name]; e.oninput = () => { einst[name] = haken ? e.checked : +e.value; sichern(); tun?.(); }; };
  regler('eLaut', 'laut', () => ton.lautstaerke(einst.laut)); regler('eMaus', 'maus'); regler('eInvers', 'invers'); regler('eAusgleich', 'ausgleich'); regler('eDyn', 'dyn', () => { skala = 1; groesse(); }); regler('eFps', 'fps', () => ($('fps').hidden = !einst.fps)); $('fps').hidden = !einst.fps;
  const f = () => spiel?.spieler.fahrzeug;
  steuerung.ruf = {
    wach: () => ton.wecken(), pause: (sicher) => { if (performance.now() - zuletztPause < 350) return; if (zustand === 'spiel') pause(); else if (zustand === 'pause' && !sicher) { if (!$('einstellungen').hidden || !$('hilfe').hidden) { $('einstellungen').hidden = $('hilfe').hidden = true; return; } weiter(); } else if (zustand === 'menue') $('einstellungen').hidden = $('hilfe').hidden = $('auftraege').hidden = true; },
    zoom: () => { if (zustand === 'spiel' && f().lebt) kam.zoomen(f()); }, rad: (r) => { if (zustand === 'spiel' && f().lebt) kam.rad(f(), r); }, reparieren: () => { if (f()) f().eingabe.reparieren = true; }, licht: () => { if (f()?.lebt && spiel.wetter.dunkel) { f().lampe = !f().lampe; ton.klick(0.8); } },
    menuTaste: (e) => { if (zustand === 'tod') { const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (i >= 0) panzerWaehlen(PANZER_LISTE[i].id, 'wieder'); if (e.code === 'Enter') { e.preventDefault(); einsteigen(); } } }, touchModus: (an) => { document.body.classList.toggle('touch', an); if (tutorial) tutorial.touch = an; },
  };
  document.body.classList.toggle('touch', steuerung.touch); document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { if (raumOffen && !netz) raumErstellen(raumOffen); return; }
    // Beim Einladen muss der Gastgeber die Seite verlassen dürfen, um den Link zu verschicken. Sonst endet die Verbindung sauber.
    if (netz && !raumOffen) getrennt('tab', netz.gastgeber ? 'Du hast das Spiel verlassen, deshalb wurde der Raum geschlossen.' : 'Du hast das Spiel verlassen, deshalb wurde die Verbindung getrennt.'); else if (!netz && zustand === 'spiel') pause();
  });
  addEventListener('pagehide', () => { raumOffen = false; netz?.destroy(); }); addEventListener('pageshow', (e) => { if (e.persisted && netz) getrennt('tab', 'Die Verbindung wurde getrennt.'); });
}

// ---------------------------------------------------------------- Spielablauf
function spielEnde() { tutorial?.ende(); tutorial = null; spiel?.aufraeumen(); spiel = null; wieder = null; zeitlupe = 1; endeIn = 0; if (schau) { szene.remove(schau.modell.gruppe); schau.modell.entsorgen(); schau = null; } anzeige.trefferbild.zeit = 0; anzeige.richtungen.length = 0; anzeige.aufgabe(null); $('meldungen').replaceChildren(); $('hinweis').classList.remove('an'); }
function losspielen() { const f = spiel.spieler.fahrzeug; kam.zuruecksetzen(f.kurs); zustand = 'spiel'; anzeige.zeigen(null); anzeige.hud(true); anzeige.kartenbild(karte); steuerung.schalten(true); steuerung.sperren(); ton.stumm(false); }

/** Auf dem Handy: Vollbild im Querformat, wo der Browser es erlaubt. Sonst geht es ohne weiter. */
function vollbild() {
  if (!steuerung.touch || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  try { document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch { /* nicht erlaubt */ }
}
function gefechtBauen(mehr = {}) {
  spielEnde(); karteWechseln(talKarte); document.body.classList.remove('platz');
  const wetter = mehr.welt?.wetter || einst.wetter; wetterSetzen(wetter); if (!netz) erfolge.rundeBeginnt();
  spiel = new Gefecht({ karte, szene, effekte, ton, stufe: einst.stufe, panzer: einst.panzer, modus: einst.modus, wetter, tarn: erfolge.tarn, ...mehr, melden: {
    treffer: (e) => { anzeige.treffer(e); if (!netz) erfolge.treffer(e, spiel); }, eigenerTreffer: (e) => { if (!netz) erfolge.eigenerTreffer(e); if (e.von) anzeige.trefferVon(e.von); if (!e.zerstoert) anzeige.hinweis(e.art === 'abprall' ? 'Treffer abgeprallt' : e.art === 'gestoppt' ? 'Panzerung hat gehalten' : e.text, e.schaden > 1 || e.teile.some((t) => t.neu) ? '#ff5440' : '#f6ecdf', 1.8); },
    freund: () => anzeige.hinweis('Achtung, Verbündeter!', '#8fb8ff', 1.4), geladen: (f) => ton.geladen(f.typ.kaliber), repariert: () => { anzeige.hinweis('Repariert', '#62d98f', 1.2); ton.klick(1.5); },
    abschuss: (f, e) => anzeige.meldung(e?.von, f, e), zerstoert: (f, e) => tod(f, e),
    punkt: (was, team) => { if (was === 'erobert') { anzeige.hinweis(team === 0 ? 'Brücke eingenommen' : `${TEAMS[1].name} hat die Brücke`, TEAMS[team].farbe); ton.signal(team === 0); } else anzeige.hinweis('Brücke wieder neutral'); },
    konvoi: (was, f) => { if (was === 'los') { anzeige.hinweis('Der Konvoi fährt los', '#FF7A1A', 2.8); if (f) ton.hupe(f.pos); } else if (was === 'angekommen') { anzeige.hinweis('Ein Lastwagen ist im Ziel', '#62d98f'); ton.signal(true); } else { anzeige.hinweis('Lastwagen verloren', '#ff5440'); ton.signal(false); } },
    ende: () => { if (!netz) erfolge.rundeEndet(spiel); endeIn = 3.2; zeitlupe = 0.35; if (zustand === 'tod') anzeige.zeigen(null); const s = spiel.vorbei.sieger; anzeige.hinweis(s === 0 ? 'Sieg' : s === 1 ? 'Niederlage' : 'Unentschieden', s === null ? '' : TEAMS[s].farbe, 3); ton.signal(s === 0); },
  } });
  document.body.classList.toggle('konvoi', !!spiel.konvoi); return spiel;
}
const auftrag = () => (spiel.konvoi ? `Begleitet den Konvoi ${spiel.konvoi.name}` : 'Nehmt die Brücke ein');
function gefecht() { gefechtBauen(); losspielen(); anzeige.hinweis(auftrag(), '', 3.6); }
async function platz() {
  spielEnde(); zustand = 'laden'; anzeige.zeigen(null); $('ladebild').hidden = false; $('ladebild').classList.remove('fertig'); anzeige.laden('Schießplatz vorbereiten', 0.1); await new Promise((r) => setTimeout(r, 40));
  const k = new Karte('platz'); await k.bauen(1024, (t, p) => anzeige.laden(t, p), atmen); k.grafik(GRAFIK[einst.grafik]); karteWechseln(k); wetterSetzen('abend'); document.body.classList.add('platz');
  spiel = new Gefecht({ karte, szene, effekte, ton, panzer: 'mittel', modus: 'platz', melden: { treffer: (e) => { anzeige.treffer(e); tutorial?.treffer(e); }, geladen: (f) => ton.geladen(f.typ.kaliber), repariert: () => anzeige.hinweis('Repariert', '#62d98f', 1.2), zerstoert: () => {} } });
  losspielen(); anzeige.geladen(); tutorial = new Tutorial(spiel, anzeige, steuerung.touch, () => { anzeige.hinweis('Bereit fürs Gefecht', '#FF7A1A', 3); setTimeout(() => { if (karte.art === 'platz' && zustand === 'spiel') menue(); }, 3400); });
}
function pause() { zustand = 'pause'; $('bNeu').hidden = !!netz && !netz.gastgeber; $('pauseRaum').hidden = !netz; if (netz) $('pauseRaum').textContent = `Raum ${netz.code} · Das Gefecht läuft weiter. ${netz.gastgeber ? 'Wechselst du den Tab, endet der Raum für alle.' : 'Wechselst du den Tab, trennt das die Verbindung.'}`; zuletztPause = performance.now(); steuerung.schalten(false); steuerung.loesen(); anzeige.zeigen('pause'); if (!netz) { ton.stumm(true); ton.motorenAus(); } }
function weiter() { zuletztPause = performance.now(); ton.stumm(false); $('einstellungen').hidden = $('hilfe').hidden = true; if (!spiel.spieler.fahrzeug.lebt) { zustand = 'tod'; anzeige.zeigen('wieder'); return; } zustand = 'spiel'; anzeige.zeigen(null); steuerung.schalten(true); steuerung.sperren(); }
function tod(f, e) { kam.zoom = 0; kam.fov = 58; f.modell.sichtbar(true); if (spiel.vorbei) return; zustand = 'tod'; wieder = PANZER_LISTE.find((p) => p.id !== f.typ.id && p.id === einst.panzer)?.id || PANZER_LISTE.find((p) => p.id !== f.typ.id).id; steuerung.schalten(false); steuerung.loesen(); setTimeout(() => { if (zustand === 'tod' && spiel && !spiel.vorbei) anzeige.wieder(f, e, wieder); }, 1300); }
function einsteigen() { const t = spiel?.spieler; if (zustand !== 'tod' || !t || t.einstieg > 0 || spiel.vorbei) return; if (netz && !netz.gastgeber) { netz.einsteigenBitte(wieder); steuerung.sperren(); return; } spiel.einsteigen(t, wieder); eingestiegen(t.fahrzeug); }
function eingestiegen(f) { kam.zuruecksetzen(f.kurs); zustand = 'spiel'; anzeige.zeigen(null); steuerung.schalten(true); steuerung.sperren(); }
function auswerten() { zustand = 'ende'; steuerung.schalten(false); steuerung.loesen(); anzeige.hud(false); $('bNochmal').hidden = !!netz && !netz.gastgeber; $('endeWarten').hidden = !netz || netz.gastgeber; anzeige.ende(spiel); anzeige.neues(netz ? [] : erfolge.neues); ton.motorenAus(); }

// ---------------------------------------------------------------- Mehrspieler
/** Raumcode in der Adresszeile zeigen oder entfernen, ohne neu zu laden. */
function adresse(code = null) { try { const u = new URL(location.href); if (code) u.searchParams.set('room', code); else u.searchParams.delete('room'); history.replaceState(null, '', u); } catch { /* eingebettet nicht erlaubt */ } }
const einladungsLink = (code) => `${location.origin}${location.pathname}?room=${code}`;
function netzTrennen() { netzLauf++; raumOffen = false; if (!netz) return; netz.destroy(); netz = null; adresse(); }
function mehrZeigen(text = '', fehler = false, code = null) { const s = $('mehrStatus'); s.hidden = !text; s.textContent = text; s.classList.toggle('fehler', fehler); if (code) $('eCode').value = code; $('bErstellen').disabled = $('bBeitreten').disabled = false; anzeige.zeigen('mehr'); }
function getrennt(art, text) {
  const n = netz, code = n?.code, gast = n && !n.gastgeber; if (!n) return; n.destroy(); netz = null;
  // Bricht die Verbindung ab, während der Gastgeber noch einlädt, denselben Raum wieder öffnen (notfalls erst beim Zurückkommen)
  if (raumOffen && art !== 'fassung') { raumOffen = code; if (!document.hidden) raumErstellen(code); return; }
  menue(); adresse(); mehrZeigen(text, true, gast && art !== 'gastgeber' ? code : null);
}
function spielerZeigen(ids) { if (!netz) return; $('raumSpieler').replaceChildren(...Array.from({ length: HOECHSTENS }, (_, i) => { const li = document.createElement('li'), da = ids.includes(i); li.textContent = da ? `Spieler ${i + 1}${i === 0 ? ' (du)' : ''}` : 'Platz frei'; li.classList.toggle('frei', !da); return li; })); }
const haken = () => ({ spieler: spielerZeigen, hinweis: (t) => anzeige.hinweis(t, '#8fb8ff', 2.6), getrennt, eingestiegen });

async function raumErstellen(wunsch = null) {
  const lauf = ++netzLauf; if (!raumOffen) mehrZeigen('Raum wird erstellt …'); $('bErstellen').disabled = $('bBeitreten').disabled = true;
  let raum; try { raum = await Gastgeber.oeffnen(wunsch); } catch (e) { if (lauf === netzLauf) { raumOffen = false; if (zustand !== 'menue') menue(); mehrZeigen(e.message, true); } return; }
  if (lauf !== netzLauf) { raum.destroy(); return; }
  raumOffen = true; $('eLink').value = einladungsLink(raum.code); $('raumCode').textContent = raum.code;
  netz = new AlsGastgeber(raum, { ...haken(), starten: (o) => {
    gefechtBauen(o); if (!o.wartet) { losspielen(); anzeige.hinweis(auftrag(), '', 3.2); return spiel; }
    zustand = 'warten'; steuerung.schalten(false); steuerung.loesen(); kam.zuruecksetzen(spiel.spieler.fahrzeug.kurs); anzeige.hud(false); anzeige.kartenbild(karte); anzeige.zeigen('raum'); return spiel;
  } });
  karte.natur.herstellen(); netz.runde(true); spielerZeigen(netz.ids);
}
async function raumBeitreten(eingabe) {
  const code = codeSaeubern(eingabe), lauf = ++netzLauf; if (!codeGueltig(code)) { mehrZeigen('Ein Raumcode hat 4 Zeichen, zum Beispiel AB12.', true, code); return; }
  mehrZeigen(`Verbinde mit Raum ${code} …`, false, code); $('bErstellen').disabled = $('bBeitreten').disabled = true;
  let raum; try { raum = await Gast.beitreten(code); } catch (e) { if (lauf === netzLauf) { adresse(); mehrZeigen(e.message, true, code); } return; }
  if (lauf !== netzLauf) { raum.destroy(); return; }
  adresse(code); let dabei = false;
  netz = new AlsGast(raum, { ...haken(), starten: (o) => {
    gefechtBauen(o); if (spiel.vorbei) { dabei = true; auswerten(); return spiel; }
    // Am Computer braucht der Browser einen Klick, bevor er den Mauszeiger einfängt. Auf Touch-Geräten geht es sofort los.
    if (steuerung.touch || dabei) { losspielen(); anzeige.hinweis(o.welt.wartet ? 'Der Gastgeber startet gleich' : auftrag(), '', 3.2); }
    else { zustand = 'warten'; steuerung.schalten(false); kam.zuruecksetzen(spiel.spieler.fahrzeug.kurs); anzeige.hud(false); anzeige.kartenbild(karte); $('bereitText').textContent = `Raum ${code}. ${o.welt.wartet ? 'Das Gefecht beginnt, sobald der Gastgeber startet. Du kannst dich schon umsehen.' : 'Das Gefecht läuft bereits.'}`; anzeige.zeigen('bereit'); }
    dabei ||= steuerung.touch; return spiel;
  } }, einst.panzer, erfolge.tarn);
  $('bMitspielen').addEventListener('click', () => (dabei = true), { once: true });
}
async function linkKopieren() {
  const e = $('eLink'); let ok = false; try { await navigator.clipboard.writeText(e.value); ok = true; } catch { e.focus(); e.select(); try { ok = document.execCommand('copy'); } catch { /* von Hand */ } }
  const b = $('bKopieren'); b.textContent = ok ? 'Kopiert' : 'Link ist markiert'; setTimeout(() => (b.textContent = 'Link kopieren'), 1800);
}
async function linkTeilen() {
  if (!navigator.share) { linkKopieren(); return; }
  try { await navigator.share({ title: 'Kettenstahl', text: 'Spiel mit mir Kettenstahl:', url: $('eLink').value }); } catch (e) { if (e.name !== 'AbortError') linkKopieren(); }
}

// ---------------------------------------------------------------- Schleife
/** Ein Schritt der Simulation, unabhängig vom Bild. Höchstens 1/60 s je Teilschritt. */
function simulieren(dt) {
  const f = spiel.spieler.fahrzeug, e = f.eingabe;
  if (zustand === 'spiel' && f.lebt && !spiel.vorbei) { const s = steuerung.fahren(); e.gas = s.gas; e.lenkung = s.lenkung; e.handbremse = s.handbremse; if (steuerung.feuerAbholen()) e.feuern = true;
    if (f.typ.kasematte && !e.gas && !e.lenkung && !e.handbremse) e.lenkung = f.nachdrehen(); } // Lauerbock folgt dem Ziel mit der ganzen Wanne
  else if (f.lebt && (spiel.vorbei || netz)) { e.gas = e.lenkung = 0; }
  const n = Math.max(1, Math.ceil(dt * 60 - 0.01)); for (let i = 0; i < n; i++) { spiel.schritt(dt / n); if (!spiel) return; } tutorial?.schritt(dt);
}
let langsam = 0; // Messungen in Folge, in denen auch die kleinste Auflösung nicht gereicht hat
let vorher = 0, bilder = 0, bildZeit = 0, messung = 0;
function schleife(t) {
  requestAnimationFrame(schleife); const roh = (t - vorher) / 1000; vorher = t; const dt = klemme(roh, 0.001, 0.1); bild(dt);
  bilder++; bildZeit += roh; if (bildZeit >= 1) { const fps = bilder / bildZeit; if (einst.fps) $('fps').textContent = `${Math.round(fps)} Bilder/s · ${renderer.info.render.calls} Aufrufe`; aufloesung(fps); bilder = bildZeit = 0; }
}
/** Bleibt das Tempo unter dem Ziel (60 am Computer, 30 auf dem Tablet), sinkt die Auflösung stufenweise. */
function aufloesung(fps) {
  if (!einst.dyn || document.hidden || !['spiel', 'tod'].includes(zustand)) { messung = 0; return; } const soll = steuerung.touch ? 30 : 60;
  messung = fps < soll * 0.88 ? Math.min(messung, 0) - 1 : fps > soll * 0.97 ? Math.max(messung, 0) + 1 : 0;
  langsam = fps < soll * 0.8 && skala <= 0.56 ? langsam + 1 : 0;
  if (einst.auto && langsam >= 4 && einst.grafik !== 'niedrig') { langsam = messung = 0; grafik(einst.grafik === 'hoch' ? 'mittel' : 'niedrig'); sichern(); return; }
  if (messung <= -2 && skala > 0.55) { skala = Math.max(0.55, skala - 0.12); messung = 0; groesse(); } else if (messung >= 14 && skala < 1) { skala = Math.min(1, skala + 0.06); messung = 0; groesse(); }
}
const _b = new THREE.Vector3();
/** Steht die Simulation? Im Mehrspieler läuft das Gefecht auch hinter der Pause weiter. */
const steht = () => zustand === 'ende' || (zustand === 'pause' && !netz);
function bild(dt) {
  if (zustand === 'laden') return; let k = kam.k;
  if (zustand === 'menue') {
    menuZeit += dt; const w = 2.62 + Math.sin(menuZeit * 0.09) * 0.16, p = schau.pos, hoch = innerWidth < 760; k = menuKam; const r = hoch ? 17 : 14.5; k.position.set(p.x + Math.sin(w) * r, 0, p.z + Math.cos(w) * r); k.position.y = Math.max(p.y + 1.9, karte.boden(k.position.x, k.position.z) + 0.9);
    _b.set(p.x, p.y + (hoch ? 0.4 : -0.75), p.z); k.lookAt(_b); if (!hoch) { k.translateX(-1.5); k.updateMatrixWorld(); } karte.schritt(dt); effekte.schritt(dt, karte); himmel.folgen(p, _b.set(0, 0, 0), dt); himmel.leuchten(schau);
  } else if (spiel) {
    const f0 = spiel.spieler.fahrzeug;
    if (!steht()) {
      if (f0.lebt) { const b = zustand === 'spiel' ? steuerung.blick(dt, kam.k.fov / 58) : { x: 0, y: 0 }; if (f0.lebt) kam.bild(dt, f0, b, spiel, effekte.wackeln); }
      simulieren(dt * zeitlupe); if (!spiel) return; const f = spiel.spieler.fahrzeug;
      if (!f.lebt) { const p = f.pos, w = (spiel.zeit - f.todZeit) * 0.12 + kam.yaw + Math.PI; _b.set(p.x + Math.sin(w) * 15, 0, p.z + Math.cos(w) * 15); _b.y = Math.max(p.y + 6, karte.boden(_b.x, _b.z) + 1.5); kam.k.position.lerp(_b, 1 - Math.exp(-dt * 2.4)); kam.k.fov = 58; kam.k.updateProjectionMatrix(); kam.k.lookAt(p.x, p.y + 1.5, p.z); if (zustand === 'tod') anzeige.wiederZeit(spiel.spieler.einstieg); }
      effekte.wackeln *= Math.exp(-dt * 4.2); spiel.imVisier = kam.zoom > 0; spiel.bild(dt * zeitlupe, k); kam.blickrichtung(_b); spiel.ohr.copy(k.position); ton.hoeren(k.position, -Math.cos(kam.yaw), Math.sin(kam.yaw)); ton.fahrzeuge(spiel.fahrzeuge, f);
      anzeige.bild(dt, spiel, f, kam, k, einst); if (endeIn > 0 && (endeIn -= dt) <= 0) auswerten();
    }
    k.updateMatrixWorld(); _b.set(0, 0, -1).transformDirection(k.matrixWorld).setY(0).normalize(); himmel.folgen(kam.zoom && f0.lebt ? _w.copy(kam.punkt) : _w.copy(spiel.spieler.fahrzeug.pos), kam.zoom && f0.lebt ? _n : _b, dt);
  }
  if (spiel && !steht()) himmel.leuchten(spiel.spieler.fahrzeug); if (himmel.art === 'regen' && !(zustand === 'pause' && !netz) && (donnerIn -= dt) <= 0) { donnerIn = zufall(16, 45); ton.donner(); }
  himmel.bild(dt, k); karte.bild(dt, k); if (spiel && !steht() && anzeige.trefferbild.an) anzeige.trefferbild.zeichnen(renderer, $('trefferRahmen'), dt); renderer.render(szene, k);
}
let donnerIn = 9;
const _w = new THREE.Vector3(), _n = new THREE.Vector3();

// Zugang für automatische Tests, siehe README.md
window.kettenstahl = { get spiel() { return spiel; }, get zustand() { return zustand; }, get kam() { return kam; }, get renderer() { return renderer; }, get tutorial() { return tutorial; }, get karte() { return karte; }, get szene() { return szene; }, einst, erfolge, wetterSetzen, get himmel() { return himmel; }, steuerung: () => steuerung, gefecht, platz, menue, einsteigen, simulieren, bild, grafik, setZustand: (z) => (zustand = z), REGELN, get netz() { return netz; }, raumErstellen, raumBeitreten };

starten().catch((e) => { console.error(e); anzeige.laden('Das Spiel konnte nicht starten: ' + (e.message || e), 0.02); });
