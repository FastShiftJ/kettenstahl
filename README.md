# Kettenstahl

Taktisches 3D-Panzerspiel im Browser von Fast-Shift_J Studios. Alle Panzer, Fraktionen, Namen und Karten sind frei erfunden.

## Spielen

Mit GitHub Pages läuft das Spiel direkt im Browser, ohne Installation.

## Lokal starten

Das Spiel lädt JavaScript-Module und braucht deshalb einen kleinen Webserver. Ein Doppelklick auf `index.html` reicht nicht.

```bash
cd kettenstahl
python3 -m http.server 8000
```

Danach `http://localhost:8000` öffnen. Es gibt keinen Bauschritt und zur Laufzeit keine Verbindung ins Internet.

## Steuerung

| Taste | Wirkung |
| --- | --- |
| W A S D | Fahren, im Stand auf der Stelle drehen |
| Maus | Zielen |
| Linksklick | Schießen |
| Rechtsklick, Mausrad | Zielfernrohr, Zoom |
| R | Reparieren |
| Leertaste | Handbremse |
| Esc | Pause |

### Touch

- Links irgendwo unten den Daumen aufsetzen: Der Joystick springt darunter.
- Rechts wischen zum Zielen. Auch vom Schussknopf aus lässt sich weiterzielen.
- Knöpfe für Schuss, Zoom, Reparatur, Bremse und Pause.
- Das Spiel erkennt selbst, ob Finger oder Maus und Tastatur benutzt werden.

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
| `src/ki.js`, `src/navigation.js` | Verhalten und Wegsuche der KI |
| `src/karte.js`, `src/karte/` | Gelände, Bauten, Natur, Himmel |
| `src/steuerung.js`, `src/kamera.js` | Eingaben und Kamera |
| `src/anzeige.js`, `src/trefferbild.js` | Anzeigen, Menüs, durchsichtiges Trefferbild |
| `src/tutorial.js` | Schießplatz |
| `src/effekte.js`, `src/ton.js` | Rauch, Staub, Feuer und erzeugter Ton |

## Erweitern

- **Werte ändern:** nur `src/daten.js`. Fahrzeugwerte stehen in `PANZER`, Rundenregeln in `REGELN`.
- **Flugzeuge oder Schiffe:** eine neue Klasse von `Fahrzeug` ableiten und statt `kettenantrieb.js` einen eigenen Antrieb schreiben. Spieler und KI steuern Fahrzeuge über dasselbe Feld `eingabe`.
- **Testen in der Konsole:** `kettenstahl.simulieren(60)` rechnet 60 Sekunden Gefecht im Zeitraffer.

## Lizenzen

Three.js: MIT, siehe `lib/LICENSE-three.txt`. Schriften Big Shoulders Display und Barlow Semi Condensed: SIL Open Font License, siehe `schriften/`.
