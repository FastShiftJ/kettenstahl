# Kettenstahl

Taktisches 3D-Panzerspiel im Browser von Fast-Shift_J Studios. Alle Panzer, Fraktionen, Namen und Karten sind frei erfunden.

## Spielen

Das Spiel läuft direkt im Browser, ohne Installation. Der Einzelspieler geht auf jedem Webserver, auch auf GitHub Pages. Der Mehrspieler braucht Cloudflare Workers.

### Spielarten

- **Brücke:** 5 gegen 5 um den Punkt in der Mitte.
- **Konvoi:** Vier Lastwagen fahren durch das Tal. Mindestens zwei müssen ankommen. Ohne Begleitung in der Nähe bleiben sie stehen.

Dazu gibt es vier Wetter: Abend, Regen, Nebel und Nacht. Sie ändern Sicht, Haftung und was die KI sieht.

### Aufträge

Jeden Tag drei Einsätze, dazu Erfolge, die Tarnmuster freischalten. Der Stand liegt nur im Browser (`kettenstahl-fortschritt`) und zählt nur im Einzelspieler.

## Mehrspieler

Bis zu 4 Spieler fahren gemeinsam für die Glutwacht. Freie Plätze übernimmt die KI, auch wenn jemand mitten im Gefecht geht.

1. Im Menü „Mehrspieler“ und „Raum erstellen“ wählen.
2. Den Raumcode ansagen (Mitspieler geben ihn unter „Mehrspieler“ ein) oder den Link verschicken. Wer beitritt, kann sich schon umsehen.
3. „Gefecht starten“ drücken.

Der Gastgeber rechnet KI, Schaden, Punkt und Tickets. Verlässt er das Spiel oder wechselt er im Gefecht den Tab, endet der Raum für alle. Nur auf dem Einladungsschirm darf er den Tab wechseln, damit er den Link verschicken kann. Im Mehrspieler wird nichts gespeichert.

### Auf Cloudflare veröffentlichen

Im Cloudflare-Dashboard unter „Workers“ dieses Repository verbinden, mit Build-Befehl `npm run build` und Deploy-Befehl `npx wrangler deploy`. Oder von Hand:

```bash
npm install
```

```bash
npm run build
```

```bash
npx wrangler deploy
```

### Verbindung

Der Worker (`worker/index.ts`) leitet nur Nachrichten weiter, ein Durable Object pro Raumcode. Das Spiel versucht zuerst WebSocket und wechselt nach spätestens 4,5 Sekunden auf normale HTTP-Anfragen. Beide Wege lassen sich in einem Raum mischen.

Der HTTP-Weg braucht viele Anfragen: gemessen etwa 20 pro Sekunde und Spieler, also knapp 10.000 pro Spieler in einer Runde von 8 Minuten. Bei einem Tarif mit Tageslimit lohnt sich ein Blick auf den Verbrauch.

### Tests

```bash
npm test
```

Startet `wrangler dev --local` und spielt mit mehreren Browsern: WebSocket, blockierter WebSocket, gemischt, volle Räume, Schüsse und Treffer in beide Richtungen, Verlassen. Braucht einmalig `npx playwright install chromium`.

## Lokal starten

Das Spiel lädt JavaScript-Module und braucht deshalb einen kleinen Webserver. Ein Doppelklick auf `index.html` reicht nicht.

```bash
cd kettenstahl
python3 -m http.server 8000
```

Danach `http://localhost:8000` öffnen. So läuft der Einzelspieler ohne Bauschritt. Mit Mehrspieler startet man stattdessen `npm run dev` (vorher einmal `npm install`).

## Steuerung

| Taste | Wirkung |
| --- | --- |
| W A S D | Fahren, im Stand auf der Stelle drehen |
| Maus | Zielen |
| Linksklick, F | Schießen |
| Rechtsklick, Mausrad, Umschalt | Zielfernrohr, Zoom |
| R | Reparieren |
| Leertaste | Handbremse |
| L | Scheinwerfer bei Nacht |
| Esc | Pause |

### Touch

- Links irgendwo unten den Daumen aufsetzen: Der Joystick springt darunter.
- Rechts wischen zum Zielen. Auch vom Schussknopf aus lässt sich weiterzielen.
- Knöpfe für Schuss, Zoom, Reparatur, Bremse und Pause.
- Tablet mit Tastatur: WASD fahren und gleichzeitig mit dem Finger die Sicht drehen. Die Touch-Knöpfe bleiben dabei sichtbar.
- Am Computer erkennt das Spiel selbst, ob Finger oder Maus benutzt werden.

Die Grafikstufe steht auf „Automatisch“: Das Spiel startet passend zum Gerät und senkt bei zu wenig Bildern pro Sekunde erst die Auflösung, dann die Stufe.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `src/daten.js` | Alle Zahlen: Panzer, Teams, Regeln, Schwierigkeit, Grafikstufen |
| `src/main.js` | Start, Bildschleife, Wechsel zwischen Menü, Gefecht und Auswertung |
| `src/spiel.js` | Ein Gefecht: Granaten, Punkt, Tickets, Wiedereinstieg |
| `src/fahrzeuge/fahrzeug.js` | Gemeinsame Grundlage aller Fahrzeuge |
| `src/fahrzeuge/kettenantrieb.js` | Fahrphysik für Kettenfahrzeuge |
| `src/fahrzeuge/panzer.js`, `modell.js` | Turm und Kanone, sichtbares Modell |
| `src/schaden.js` | Flugbahn, Auftreffwinkel, Durchschlag, Bauteile |
| `src/konvoi.js`, `src/fortschritt.js` | Spielart Konvoi; Einsätze, Erfolge und Tarnmuster |
| `src/ki.js`, `src/navigation.js` | Verhalten und Wegsuche der KI |
| `src/karte.js`, `src/karte/` | Gelände, Bauten, Natur, Himmel |
| `src/steuerung.js`, `src/kamera.js` | Eingaben und Kamera |
| `src/anzeige.js`, `src/trefferbild.js` | Anzeigen, Menüs, durchsichtiges Trefferbild |
| `src/netz/relay.js`, `raum.js` | Verbindung über WebSocket oder HTTP, Räume und Fehlermeldungen |
| `src/netz/mehrspieler.js`, `fern.js` | Abgleich des Gefechts, ferngelenkte Panzer |
| `worker/index.ts` | Vermittler auf Cloudflare |
| `src/tutorial.js` | Schießplatz |
| `src/effekte.js`, `src/ton.js` | Rauch, Staub, Feuer und erzeugter Ton |

## Erweitern

- **Werte ändern:** nur `src/daten.js`. Fahrzeugwerte stehen in `PANZER`, Rundenregeln in `REGELN`.
- **Flugzeuge oder Schiffe:** eine neue Klasse von `Fahrzeug` ableiten und statt `kettenantrieb.js` einen eigenen Antrieb schreiben. Spieler und KI steuern Fahrzeuge über dasselbe Feld `eingabe`.
- **Testen in der Konsole:** `kettenstahl.simulieren(60)` rechnet 60 Sekunden Gefecht im Zeitraffer.

## Lizenzen

Three.js: MIT, siehe `lib/LICENSE-three.txt`. Schriften Big Shoulders Display und Barlow Semi Condensed: SIL Open Font License, siehe `schriften/`.
