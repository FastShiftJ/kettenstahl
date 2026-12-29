// Alle Zahlen des Spiels an einem Ort: Panzerwerte, Teams, Schwierigkeit, Grafikstufen.
export const AKZENT = '#FF7A1A';

export const TEAMS = [
  { id: 0, name: 'Glutwacht', kurz: 'GLU', farbe: '#FF7A1A', lack: ['#7d6a48', '#5a5136', '#93805a'], streifen: 0xff7a1a },
  { id: 1, name: 'Eiskontor', kurz: 'EIS', farbe: '#6CC7E8', lack: ['#6f7f86', '#4c5b63', '#8b9aa0'], streifen: 0x6cc7e8 },
];

/*
 * Maße in Metern, z zeigt nach vorn, y nach oben. Winkel der Platten in Grad gegen die Senkrechte.
 * panzer = Dicke in mm. Der Schussweg durch die Platte wird aus dem echten Auftreffwinkel berechnet.
 */
export const PANZER = {
  leicht: {
    id: 'leicht', name: 'Flinkdorn', klasse: 'Leichter Panzer',
    text: 'Schnell und wendig, aber dünn gepanzert. Umfahre den Gegner und triff Seite oder Heck.',
    leben: 100, masse: 14,
    tempo: 18, rueckwaerts: 0.42, schub: 6.4, leistung: 52, bremse: 12, gasZeit: 0.22,
    wende: 72, wendeBeschl: 210, haftung: 10,
    turm: 52, rohrTempo: 30, rohrMin: -9, rohrMax: 22,
    nachladen: 3.6, durchschlag: 118, schaden: 36, v0: 330, streuung: 1.6, einzielen: 1.1, kaliber: 0.8,
    feder: { hz: 1.7, daempfung: 0.3, nicken: 0.017, rueckstoss: 0.34 },
    wanne: { zB: 2.7, zH: -2.45, yB: 0.42, yM: 0.86, yD: 1.3, xU: 0.8, xO: 1.28, vornO: 62, vornU: 48, seite: 14, heck: 12 },
    turmForm: { y: 1.3, z: -0.55, vorn: 1.05, hinten: -1.15, h: 0.5, x: 0.92, neigVorn: 58, wange: 38, neigSeite: 28, neigHeck: 20 },
    rohr: { y: 0.24, z: 0.85, l: 3.5, r: 0.055 },
    laufwerk: { n: 5, r: 0.36, von: 1.55, bis: -1.6, vorn: [2.18, 0.52, 0.27], hinten: [-2.08, 0.55, 0.29], breite: 0.38, x: 1.05 },
    panzer: { 'Bug oben': 32, 'Bug unten': 28, Seite: 20, Heck: 12, Dach: 10, Boden: 10, Turmfront: 38, Turmwange: 30, Turmseite: 22, Turmheck: 14, Blende: 45, Kette: 14 },
    teile: {
      motor: { in: 'wanne', min: [-0.62, 0.5, -2.2], max: [0.62, 1.15, -1.15] },
      munition: { in: 'wanne', min: [-0.62, 0.5, -0.1], max: [-0.12, 1.0, 0.95] },
      turm: { in: 'wanne', min: [-0.75, 1.0, -1.2], max: [0.75, 1.3, 0.2] },
      kanone: { in: 'turm', min: [-0.18, 0.05, -0.35], max: [0.18, 0.42, 0.95] },
    },
  },
  mittel: {
    id: 'mittel', name: 'Harrstein', klasse: 'Mittlerer Panzer',
    text: 'Ausgewogen. Schräge Front, brauchbares Tempo und eine Kanone, die fast jede Seite durchschlägt.',
    leben: 150, masse: 34,
    tempo: 12.5, rueckwaerts: 0.42, schub: 3.5, leistung: 23, bremse: 8.5, gasZeit: 0.45,
    wende: 44, wendeBeschl: 95, haftung: 11,
    turm: 32, rohrTempo: 20, rohrMin: -8, rohrMax: 18,
    nachladen: 6.2, durchschlag: 162, schaden: 60, v0: 300, streuung: 1.35, einzielen: 1.8, kaliber: 1.05,
    feder: { hz: 1.25, daempfung: 0.27, nicken: 0.026, rueckstoss: 0.36 },
    wanne: { zB: 3.2, zH: -3.05, yB: 0.46, yM: 1.0, yD: 1.6, xU: 0.98, xO: 1.58, vornO: 52, vornU: 48, seite: 6, heck: 10 },
    turmForm: { y: 1.6, z: 0.15, vorn: 1.35, hinten: -1.45, h: 0.78, x: 1.2, neigVorn: 26, wange: 48, neigSeite: 16, neigHeck: 10 },
    rohr: { y: 0.36, z: 1.2, l: 4.3, r: 0.08 },
    laufwerk: { n: 6, r: 0.42, von: 2.05, bis: -2.05, vorn: [2.72, 0.62, 0.33], hinten: [-2.68, 0.64, 0.35], breite: 0.52, x: 1.3 },
    panzer: { 'Bug oben': 86, 'Bug unten': 74, Seite: 48, Heck: 32, Dach: 18, Boden: 18, Turmfront: 108, Turmwange: 84, Turmseite: 55, Turmheck: 36, Blende: 120, Kette: 20 },
    teile: {
      motor: { in: 'wanne', min: [-0.8, 0.56, -2.8], max: [0.8, 1.4, -1.4] },
      munition: { in: 'wanne', min: [0.1, 0.56, 0.5], max: [0.85, 1.2, 1.9] },
      turm: { in: 'wanne', min: [-0.95, 1.25, -0.8], max: [0.95, 1.6, 1.1] },
      kanone: { in: 'turm', min: [-0.24, 0.1, -0.5], max: [0.24, 0.62, 1.3] },
    },
  },
  schwer: {
    id: 'schwer', name: 'Grollwart', klasse: 'Schwerer Panzer',
    text: 'Langsam, mit sehr dicker Front und schwerem Kaliber. Zeig dem Gegner nie die Seite.',
    leben: 220, masse: 62,
    tempo: 8, rueckwaerts: 0.45, schub: 2.1, leistung: 13, bremse: 5.5, gasZeit: 0.8,
    wende: 25, wendeBeschl: 42, haftung: 12,
    turm: 18, rohrTempo: 12, rohrMin: -7, rohrMax: 16,
    nachladen: 9.5, durchschlag: 222, schaden: 96, v0: 275, streuung: 1.5, einzielen: 2.6, kaliber: 1.45,
    feder: { hz: 0.92, daempfung: 0.24, nicken: 0.034, rueckstoss: 0.3 },
    wanne: { zB: 3.75, zH: -3.75, yB: 0.5, yM: 1.12, yD: 1.95, xU: 1.18, xO: 1.95, vornO: 34, vornU: 44, seite: 2, heck: 6 },
    turmForm: { y: 1.95, z: 0.35, vorn: 1.75, hinten: -2.1, h: 1.02, x: 1.55, neigVorn: 12, wange: 40, neigSeite: 8, neigHeck: 6 },
    rohr: { y: 0.5, z: 1.7, l: 4.5, r: 0.125 },
    laufwerk: { n: 8, r: 0.38, von: 2.6, bis: -2.6, vorn: [3.25, 0.72, 0.38], hinten: [-3.25, 0.72, 0.4], breite: 0.68, x: 1.58 },
    panzer: { 'Bug oben': 158, 'Bug unten': 112, Seite: 80, Heck: 50, Dach: 26, Boden: 26, Turmfront: 188, Turmwange: 150, Turmseite: 95, Turmheck: 60, Blende: 210, Kette: 28 },
    teile: {
      motor: { in: 'wanne', min: [-0.95, 0.62, -3.45], max: [0.95, 1.7, -1.9] },
      munition: { in: 'turm', min: [-1.05, 0.15, -1.9], max: [1.05, 0.75, -1.05] },
      turm: { in: 'wanne', min: [-1.1, 1.5, -0.85], max: [1.1, 1.95, 1.5] },
      kanone: { in: 'turm', min: [-0.32, 0.15, -0.6], max: [0.32, 0.85, 1.7] },
    },
  },
  /** Ohne Drehturm: Der Aufbau sitzt fest auf der Wanne, das Rohr schwenkt nur wenige Grad. */
  jaeger: {
    id: 'jaeger', name: 'Lauerbock', klasse: 'Jagdpanzer', kasematte: true, turmWeite: 10,
    text: 'Flach, mit der stärksten Kanone, aber ohne Drehturm. Zum Zielen dreht sich der ganze Panzer. Lauere und wechsle dann die Stellung.',
    leben: 135, masse: 31,
    tempo: 11.5, rueckwaerts: 0.6, schub: 3.3, leistung: 20, bremse: 8.5, gasZeit: 0.45,
    wende: 40, wendeBeschl: 105, haftung: 11.5,
    turm: 16, rohrTempo: 14, rohrMin: -6, rohrMax: 16,
    nachladen: 8, durchschlag: 252, schaden: 88, v0: 350, streuung: 0.95, einzielen: 1.7, kaliber: 1.3,
    feder: { hz: 1.2, daempfung: 0.28, nicken: 0.024, rueckstoss: 0.3 },
    wanne: { zB: 3.25, zH: -3.1, yB: 0.44, yM: 0.95, yD: 1.32, xU: 1.0, xO: 1.6, vornO: 58, vornU: 48, seite: 10, heck: 12 },
    turmForm: { y: 1.32, z: -0.35, vorn: 2.55, hinten: -1.75, h: 0.62, x: 1.36, neigVorn: 58, wange: 62, neigSeite: 24, neigHeck: 22 },
    rohr: { y: 0.24, z: 1.75, l: 4.7, r: 0.095 },
    laufwerk: { n: 6, r: 0.41, von: 2.1, bis: -2.1, vorn: [2.76, 0.62, 0.32], hinten: [-2.72, 0.62, 0.34], breite: 0.52, x: 1.32 },
    panzer: { 'Bug oben': 104, 'Bug unten': 78, Seite: 38, Heck: 24, Dach: 14, Boden: 16, Turmfront: 112, Turmwange: 70, Turmseite: 38, Turmheck: 24, Blende: 150, Kette: 18 },
    teile: {
      motor: { in: 'wanne', min: [-0.8, 0.54, -2.85], max: [0.8, 1.2, -1.75] },
      munition: { in: 'wanne', min: [-0.9, 0.54, -0.9], max: [-0.2, 1.15, 0.7] },
      turm: { in: 'wanne', min: [-0.5, 0.95, 0.75], max: [0.5, 1.28, 1.6] },
      kanone: { in: 'turm', min: [-0.26, 0.02, 0.5], max: [0.26, 0.5, 1.9] },
    },
  },
};
export const PANZER_LISTE = [PANZER.leicht, PANZER.mittel, PANZER.schwer, PANZER.jaeger];

/** Lastwagen im Konvoi. Er benutzt dieselbe Grundlage wie die Panzer, hat aber Räder und keine Kanone. */
export const LASTER = {
  id: 'laster', name: 'Lastwagen', klasse: 'Konvoi', kasematte: true, turmWeite: 0, unbewaffnet: true, raeder: true, text: '',
  leben: 900, masse: 12,
  tempo: 4.4, rueckwaerts: 0.6, schub: 3, leistung: 30, bremse: 6, gasZeit: 0.6,
  wende: 46, wendeBeschl: 90, haftung: 9,
  turm: 1, rohrTempo: 1, rohrMin: 0, rohrMax: 0,
  nachladen: 1, durchschlag: 0, schaden: 0, v0: 300, streuung: 1, einzielen: 1, kaliber: 0.5,
  feder: { hz: 1.4, daempfung: 0.22, nicken: 0.03, rueckstoss: 0 },
  wanne: { zB: 3.3, zH: -3.3, yB: 0.6, yM: 0.92, yD: 1.2, xU: 0.7, xO: 1.2, vornO: 6, vornU: 30, seite: 0, heck: 4 },
  turmForm: { y: 1.2, z: 0, vorn: 3.15, hinten: -3.25, h: 1.6, x: 1.2, neigVorn: 12, wange: 62, neigSeite: 3, neigHeck: 2 },
  rohr: { y: 0.7, z: 0, l: 0.5, r: 0.02 },
  laufwerk: { n: 3, r: 0.5, von: 2.1, bis: -2.55, vorn: [2.1, 0.5, 0.5], hinten: [-2.55, 0.5, 0.5], breite: 0.36, x: 1.05, achsen: [2.1, -1.4, -2.55] },
  panzer: { 'Bug oben': 14, 'Bug unten': 12, Seite: 8, Heck: 8, Dach: 5, Boden: 6, Turmfront: 12, Turmwange: 10, Turmseite: 6, Turmheck: 6, Blende: 1, Kette: 3 },
  teile: { motor: { in: 'wanne', min: [-0.6, 0.7, 1.7], max: [0.6, 1.2, 3.0] } },
};
const ALLE = { ...PANZER, laster: LASTER };
/** Werte zu einer Kennung, auch wenn sie aus dem Netz kommt. */
export const typVon = (id) => (Object.hasOwn(ALLE, id) ? ALLE[id] : PANZER.mittel);

export const TEIL_NAMEN = { motor: 'Motor', kette: 'Kette', turm: 'Turmantrieb', kanone: 'Kanone', munition: 'Munition' };
export const teilName = (typ, teil) => (typ.raeder && teil === 'kette' ? 'Räder' : typ.kasematte && teil === 'turm' ? 'Richtantrieb' : TEIL_NAMEN[teil]);
export const REPARIERBAR = ['motor', 'kette', 'turm', 'kanone'];
export const DEFEKT_AB = 0.4; // unter diesem Zustand ist ein Bauteil ausgefallen

/** Schwierigkeit: gilt für die gegnerische KI. Eigene KI fährt immer auf "Mittel". */
export const STUFEN = {
  leicht: { id: 'leicht', name: 'Leicht', reaktion: 2.2, fehler: 0.05, restfehler: 0.0095, beruhigen: 2.4, vorhalt: 0.55, deckung: 0.25, schwachstelle: 0.1, sicht: 230, ladeZuschlag: 1.35, text: 'Gegner zielen langsam und ungenau.' },
  mittel: { id: 'mittel', name: 'Mittel', reaktion: 1.15, fehler: 0.026, restfehler: 0.0042, beruhigen: 1.6, vorhalt: 0.85, deckung: 0.6, schwachstelle: 0.45, sicht: 290, ladeZuschlag: 1.1, text: 'Gegner nutzen Deckung und kennen Schwachstellen.' },
  schwer: { id: 'schwer', name: 'Schwer', reaktion: 0.55, fehler: 0.013, restfehler: 0.0016, beruhigen: 1.0, vorhalt: 1, deckung: 0.88, schwachstelle: 0.85, sicht: 340, ladeZuschlag: 1, text: 'Gegner reagieren schnell und zielen auf dünne Platten.' },
};

export const REGELN = {
  dauer: 480, tickets: 240, ticketProPanzer: 9, ticketTakt: 1.6, // alle x Sekunden 1 Ticket, wenn der Punkt gehalten wird
  punktRadius: 38, einnahmeZeit: 14, proTeam: 5, wiedereinstieg: 5, kiWiedereinstieg: 9, schutzZeit: 4,
};

/** Tarnmuster für den eigenen Panzer. Womit man sie freischaltet, steht in fortschritt.js. */
export const TARNUNG = {
  werk: { id: 'werk', name: 'Werkslack', farben: ['#7d6a48', '#5a5136', '#93805a'], muster: 'wolken' },
  herbst: { id: 'herbst', name: 'Herbstlaub', farben: ['#8a5a2c', '#5a3a22', '#b3853d'], muster: 'wolken' },
  splitter: { id: 'splitter', name: 'Splitter', farben: ['#7c7a5c', '#474a38', '#a59a72'], muster: 'splitter' },
  moor: { id: 'moor', name: 'Moor', farben: ['#4e5a3c', '#2f3828', '#6f7448'], muster: 'streifen' },
  regenguss: { id: 'regenguss', name: 'Regenguss', farben: ['#67717a', '#434c55', '#8a959c'], muster: 'streifen' },
  mitternacht: { id: 'mitternacht', name: 'Mitternacht', farben: ['#343b4c', '#1f2430', '#4a5468'], muster: 'splitter' },
  raster: { id: 'raster', name: 'Raster', farben: ['#8b8468', '#5b5c48', '#b1a888'], muster: 'raster' },
  glut: { id: 'glut', name: 'Glut', farben: ['#3b322c', '#241d19', '#d8631a'], muster: 'raster' },
};

export const MODI = {
  gefecht: { id: 'gefecht', name: 'Brücke', text: 'Nehmt die Brücke in der Mitte ein und haltet sie.' },
  konvoi: { id: 'konvoi', name: 'Konvoi', text: 'Bringt mindestens 2 von 4 Lastwagen durch das Tal.' },
};
/** Konvoi: Lastwagen, Reserve der Angreifer, Vorbereitungszeit, Umkreis, in dem eine Begleitung nötig ist. */
export const KONVOI = { laster: 4, noetig: 2, reserve: 16, vorlauf: 14, begleitung: 75 };

/**
 * Wetter wirkt auf alle gleich. sicht = Faktor für die KI, sichtweite = so weit reichen Entfernungsmesser und Vorhersage im
 * Fadenkreuz, haftung/tempo/staub = Boden.
 */
export const WETTER = {
  abend: { id: 'abend', name: 'Abend', sicht: 1, sichtweite: 900, haftung: 1, tempo: 1, staub: 1, text: 'Klare Sicht bis zum Rand des Tals.' },
  regen: { id: 'regen', name: 'Regen', sicht: 0.78, sichtweite: 420, haftung: 0.74, tempo: 0.92, staub: 0.04, text: 'Nasser Boden: längere Bremswege, weniger Sicht.' },
  nebel: { id: 'nebel', name: 'Nebel', sicht: 0.5, sichtweite: 190, haftung: 0.95, tempo: 1, staub: 0.5, text: 'Gegner tauchen erst auf kurze Entfernung auf.' },
  nacht: { id: 'nacht', name: 'Nacht', sicht: 0.5, sichtweite: 260, haftung: 1, tempo: 1, staub: 0.9, dunkel: true, text: 'Scheinwerfer zeigen dir den Weg, verraten dich aber.' },
};

export const GRAFIK = {
  niedrig: { id: 'niedrig', name: 'Niedrig', pixel: 1, schatten: 0, gras: 0, partikel: 450, sicht: 900, regen: 900, spuren: 900, baumWind: false, licht: 0, text: 'Ohne Schattenwurf und Gras, für schwächere Geräte.' },
  mittel: { id: 'mittel', name: 'Mittel', pixel: 1.25, schatten: 1024, schattenWeite: 70, gras: 5200, grasWeite: 44, partikel: 900, sicht: 1500, regen: 2200, spuren: 1800, baumWind: true, licht: 1, text: 'Schatten in der Nähe, etwas Gras. Empfohlen für Tablets.' },
  hoch: { id: 'hoch', name: 'Hoch', pixel: 2, schatten: 2048, schattenWeite: 110, gras: 17000, grasWeite: 70, partikel: 1600, sicht: 2200, regen: 4200, spuren: 3200, baumWind: true, licht: 2, text: 'Weite Schatten, dichtes Gras, volle Auflösung.' },
};

export const SCHWERKRAFT = 9.81;
export const LUFTWIDERSTAND = 0.12; // Granate verliert pro Sekunde etwa 11 % Tempo
export const KI_NAMEN = [
  ['Ampel', 'Bussard', 'Cobalt', 'Distel', 'Esche', 'Flocke', 'Ginster', 'Hammer'],
  ['Quarz', 'Rauhreif', 'Sichel', 'Treibeis', 'Ulme', 'Vektor', 'Winter', 'Zinn'],
];
