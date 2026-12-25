# Holz & Chronik – Prototyp-Asset-Pack (v1)

Prozedural erzeugte Low-Poly-3D-Assets (GLB) + Ring-Texturen (PNG) für den
"Holz & Chronik"-Prototyp (Web: Three.js / Babylon.js, PC Maus+Tastatur).

Alle GLB-Dateien sind glTF 2.0-konform, Y-up, Maßeinheit ~Meter, Ursprung am Fußpunkt
(bei Segmenten: Ursprung in der Mitte, Ausrichtung entlang Z für Snapping).

## Ordnerstruktur

```
assets/
  fichte_jung.glb, fichte_alt.glb        Pioneer-Fichte (jung/alt)
  eiche_jung.glb, eiche_alt.glb          Eisen-Eiche
  zeder_jung.glb, zeder_alt.glb          Harz-Zeder (mit Bernstein-Akzent)
  mammut_jung.glb, mammut_alt.glb        Chrono-Mammut (Hero-Asset, ~29m alt)
  stumpf_{art}.glb                       Baumstumpf je Art, Deckel mit eingebetteter Ring-Textur
  stumpf_{art}_brand/_sturm/_frost/_bernstein.glb   Stümpfe mit Anomalie-Variante
  saege.glb                              Handsäge (Werkzeug Stufe 1)
  scanner.glb                            Hand-Scanner mit Emissive-Display
  lupe.glb                               Ring-Zähler-Lupe (Scan-Stufe 2)
  kapsel.glb                             Abwurf-/Rückführ-Kapsel (Camp-Zentrum, ~4m)
  terminal.glb                            Kapsel-Terminal (Emissive-Screen)
  lager.glb                               Lager-Plattform mit Kisten
  rutsche_segment.glb                     Rutschen-Segment (Halbrohr, 4m lang, Snapping entlang Z)
  seilbahn_anker.glb                      Seilbahn-Mast (7m, Umlenkrolle oben)
  seilbahn_kafig.glb                      Seilbahn-Kabine mit Hänger
  schiene_segment.glb                     Schienen-Segment (3m, Deko/Lockmittel)
  schneidetisch.glb                       Scheiben-Schneidetisch (Camp-Platzhalter Scan-Stufe 3)
  stein.glb, busch.glb                    Scatter-Props
textures/
  ring_{art}.png                          Ring-Textur je Art (512x512, 20 Varianten gesamt)
  ring_{art}_{anomalie}.png               Varianten: brand, sturm, frost, bernstein
```

## Anomalie-Zuordnung (aus GDD Abschnitt 3.3)

| Variante | Anomalie-Typ | Häcksel-Verhalten |
|---|---|---|
| `_brand` | Brandnarbe (schwarzer Keil) | grob: überlebt das Häckseln |
| `_sturm` | Sturm-Band (dunkles Ringband) | grob: überlebt |
| `_frost` | Frost-Linie (bläulicher Ring) | grob: überlebt |
| `_bernstein` | Bernstein-Taschen (goldene Flecken) | **fein: zerstört beim Häckseln** |

## Einbindung (Three.js)

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const loader = new GLTFLoader();

// Baum
loader.load('assets/fichte_alt.glb', (g) => scene.add(g.scene));

// Stumpf mit Anomalie: Textur ist bereits im GLB eingebettet (Deckel-UV gemappt)
loader.load('assets/stumpf_eiche_brand.glb', (g) => scene.add(g.scene));
```

Babylon.js: `BABYLON.SceneLoader.ImportMeshAsync("", "assets/", "kapsel.glb", scene)`.

## Hinweise für Vibe Code

- **Skalierung:** Bäume 4–29 m hoch, Kapsel-Radius 1.8 m, Rutsche-Segmente 4 m
  (Aneinanderreihen via Snapping an den Z-Enden ±2.0 m), Schienen 3 m.
- **Jung/Alt:** Varianten unterscheiden sich in Größe UND Proportionswerten
  (Alt = breitere Kronen, dickere Stümpfe, mehr Ringe in der Textur).
- **Stumpf-Deckel:** Für die Ring-Analyse-Mechanik optional die eingebettete
  Textur zur Laufzeit gegen die freien PNGs in `textures/` austauschen
  (z. B. bei gehäckselten Stümpfen eine "zerstörte" Variante zeigen).
- **Materialwerte:** PBR mit Metallic/Roughness gesetzt (Werkzeuge metallisch,
  Holz matt, Displays mit Emissive-Faktor). Bei Flat-Shading-Stil einfach
  MeshStandardMaterial/Emissive-Map so belassen.
- **Performance:** Alle Assets < 800 Dreiecke; Bäume/Props lassen sich per
  InstancedMesh massenhaft streuen.

## Implementierung im Web-Prototyp

- `src/systems/assets.js` lädt alle GLB-Modelle und PNG-Texturen vor dem Spielstart.
  Fehlende Dateien werden protokolliert; prozedurale Ersatzmodelle bleiben aktiv.
- Bäume, Stümpfe, Camp, Streu-Props, Werkzeuge, Rutschen und Seilbahnen verwenden
  die GLBs. Geometrie und Materialien werden pro Instanz geklont.
- Die Basisdateien `ring_{art}.png` bilden den Querschnitt. Anomalien werden an ihren
  logischen Radialpositionen gezeichnet, damit Bild und Maus-Raycast übereinstimmen.
- Die Varianten `_brand`, `_sturm`, `_frost` und `_bernstein` werden für Stumpf- und
  UI-Vorschauen verwendet. Intern gilt die Zuordnung `storm` → `sturm` und
  `amber` → `bernstein`.
- Audiodateien sind nicht Teil dieses Packs; der Sound bleibt prozedural per WebAudio.
