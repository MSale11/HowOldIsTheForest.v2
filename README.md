# How old is the forest

**Holz & Chronik · spielbarer Web-Prototyp 0.1**

Ein cozy 3D-Wirtschafts- und Erkundungsspiel: Bäume fällen, ihre Jahresringe lesen und entscheiden, ob ein Stamm schnelles Geld oder ein Stück Planetengeschichte wert ist. Der Rohstoff ist gleichzeitig Geld und Chronik.

## Schnellstart

Voraussetzung ist Node.js 22.12 oder neuer und ein PC-Browser mit Maus und Tastatur. Die GLB-Modelle und Ring-Texturen werden beim Start automatisch geladen; der Start-Button zeigt den Fortschritt.

```bash
npm install
npm run dev
```

Vite gibt die lokale Adresse aus. Der Entwicklungsserver bindet standardmäßig nur an `127.0.0.1`.

```bash
npm run build
npm run preview
```

## Kernschleife

1. Mit dem Scanner Art, ungefähres Alter, Rohholz-Wert und Säge-Anforderung ermitteln.
2. Mit der Säge im rhythmischen Timing-Fenster fällen. Der Stamm kippt physisch und kann an Nachbarn lehnen.
3. Den frischen Querschnitt grob scannen. Nach der Ring-Zähler-Freischaltung Ringe abtasten und Anomalien markieren.
4. Am Stamm zwischen Hackgut und Chronik-Block entscheiden.
5. Die Ladung schleppen oder über gebaute Rutschen und Seilbahnen zur Kapsel transportieren.
6. Im Terminal die Kapsel starten, Credits und Botanik-XP auszahlen lassen und neue Werkzeuge freischalten.

Es gibt keine Quoten, Timer, Verfall oder Fail-States.

## Steuerung

| Eingabe | Aktion |
|---|---|
| `WASD` | Bewegen |
| Maus | Third-Person-Kamera |
| `Shift` | Schnell gehen |
| `LMB` | Kontextabhängiges Hauptwerkzeug / Säge-Timing / Bauen |
| `RMB` | Scanner-Ping oder direkte Ring-Analyse |
| `1` / `2` | Scanner / Säge; im Bau-Modus Segment auswählen |
| `Q` / `E` | Werkzeug wechseln |
| `F` | Vorbereitete Ladung greifen oder ablegen |
| `B` | Bau-Modus für Rutschen und Seilbahnen |
| `R` | Bau-Segment rotieren |
| `X` | Nahes Segment mit voller Rückerstattung zurückbauen |
| `T` | Terrain-Modus für Rampen und Gräben |
| `Tab` | Camp-Terminal öffnen oder schließen |
| `M` | Ton umschalten |
| `H` | Feldhilfe |
| `Esc` | Analyse, Modus oder Pointer Lock verlassen |

Nach dem Fällen eines Segments setzt die Bau-Vorschau automatisch am Endpunkt an. So lassen sich lange Linien durch wiederholtes Klicken fortsetzen.

## Enthaltene Prototyp-Systeme

- Offene prozedurale Low-Poly-Region mit Starter-Lichtung, Hügeln, Schlucht und über 45 Bäumen
- Pioneer-Fichte, Eisen-Eiche, Harz-Zeder und nicht fällbare Chrono-Mammuts als sichtbare Progression
- Zufälliges Alter und altersabhängig mehr Anomalien; handplatzierte alte Exemplare für die ersten Chronik-Momente
- Fäll-Minispiel mit Holz-Härte, Säge-Stufen, Fallrichtung, Kipp-Animation und Nachbar-Lehnen
- Scan-Stufe 1 mit Unsicherheitsbereichen und Scan-Stufe 2 mit First-Person-Kamera, Auto-Zähler und Klick-Markierungen
- Brandnarbe, Sturm-Band, Frostlinie und hackelempfindliche Bernstein-Tasche
- Hackgut mit Preis- und Transportvorteil versus Chronik-Block mit Ringkontext
- Massenabhängiges Schleppen, Hangwiderstand, Hangrutsch-Physik und Transport-Zustand
- Rutschen- und Seilbahn-Segmente mit Snapping, Duplizier-Fortsatz, Übergabe an Folgesegmente und vollem Rückbau
- Terrain-Formung mit Rampen und Gräben auf demselben Höhenmodell wie Spieler und Ladung
- Kapsel mit Lieferschein, manueller oder automatischer Auszahlung, Camp-Statistik und Kran-Animation
- Drei Freischaltungen: Ring-Zähler, Säge Stufe 2 und Seilbahn-Kit
- Wachsende Planeten-Zeitachse, kurze Lore-Einträge und Anomalie-Katalog
- Prozedurale Web-Audio-Sounds für Wind, Säge, Zähler, Funde, Bau und Kapsel

### Grob oder fein

| Anomalie | Hackgut | Chronik-Block |
|---|---|---|
| Brandnarbe, Sturm-Band, Frostlinie | Fund überlebt, Positions- und Reihenfolgekontext geht verloren | Fund und Kontext bleiben erhalten |
| Bernstein-Tasche | Fund wird zerstört | Fund überlebt nur bei schonendem Transport über 40 % Zustand |

Nur markierte Anomalien erzeugen Chronik-Funde. Ein Block mit mindestens 85 % gelesener Ringfolge und ohne verlorene Markierungen gibt einen zusätzlichen Kontext-Fund.

## Tests und Checks

```bash
npm test
npm run build
npm audit
```

Für die Browser-Tests einmalig Chromium installieren:

```bash
npx playwright install chromium
npm run test:e2e
```

Auf einem nackten Linux-System können zusätzlich `npx playwright install-deps chromium` nötig sein. Die E2E-Tests starten ausschließlich einen lokalen Server auf `127.0.0.1:4173` und prüfen:

- 3D-Start, vollständig laden aller 41 GLB-Modelle und 20 Texturen sowie WASD- und A/D-Bewegung ohne Browserfehler
- Fällen, Block-Entscheidung, Kapsel-Lieferschein und Auszahlung
- echten Maus-Raycast am 3D-Querschnitt, Klick-Markierung und Chronik-Wachstum
- Segmentbau, Rotation, Duplizier-Fortsatz, Freischaltung und Rückbau
- autonomen Ladungstransport über verbundene Rutschen bis in die Kapsel

## Projektstruktur

```text
src/domain/       Reine Regeln für Wald, Ringe, Ökonomie und Progression
src/systems/      Three.js-Welt, Spieler, Terrain, Logistik, Audio und UI
src/game.js       Interaction- und Spielzustands-Orchestrierung
src/main.js       Browser-Einstieg und Asset-Ladevorgang
assets/           GLB-Modelle für Bäume, Camp, Werkzeuge und Logistik
textures/         Ring-Basistexturen und Anomalie-Vorschauen
README_ASSETS.md  Asset-Pack-Dokumentation und Zuordnungen
tests/            Vitest-Unit-Tests
e2e/              Playwright-Browser-Tests
```

Die GLB-Modelle und PNG-Texturen werden lokal aus `assets/` und `textures/` geladen. Fehlt ein Asset, bleibt die prozedurale Standardgrafik als Fallback aktiv. Die Anomalien werden weiterhin an ihren logischen Positionen gezeichnet, damit sichtbare Markierung und Maus-Raycast exakt zusammenpassen. Sounds werden prozedural per WebAudio erzeugt; es werden keine externen Laufzeit-APIs benötigt.

## Bewusste Prototyp-Grenzen

- Säge Stufe 3 und das Fällen der Chrono-Mammuts sind nicht freigeschaltet; Scanner-Lore und sichtbare Riesen sind enthalten.
- Scheiben-Schneidetisch, Fabrik und Schiene sind Camp-Platzhalter; der Kran ist animierte Camp-Deko.
- Lastentiere, Glas-Birke, Urbäume, Replanting, weitere Regionen und die Forschungs-Kopplung Lore → Tech gehören nicht zum Prototyp.
- Der Spielstand gilt für die aktuelle Browser-Session; es gibt noch keine Persistenz.
