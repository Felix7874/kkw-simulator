# Lizenzen und Herkunft

## Eigener Code

Der gesamte Quellcode dieses Projekts (Simulation, 3D-Modelle, Texturen, Klänge, Oberfläche) steht unter der
MIT-Lizenz, siehe [`LICENSE`](../LICENSE).

## Keine fremden Assets

| Art | Herkunft |
|---|---|
| 3D-Modelle | prozedural im Code erzeugt (`src/render/plant/`) – keine Modelldateien |
| Texturen | prozedural zur Laufzeit erzeugt (`src/render/materials/`) – keine Bilddateien |
| Himmel | `Sky`-Shader aus den Three.js-Beispielen (MIT, Teil des Pakets `three`) |
| Klänge | prozedural per WebAudio (Oszillatoren, gefiltertes Rauschen; `src/audio/`) – keine Audiodateien |
| Schriften | Systemschriften des Browsers (`Segoe UI`, `DejaVu Sans`, `system-ui` …) – keine Schriftdateien |
| Symbole | Unicode-Zeichen und inline gezeichnete SVG-Elemente |

Damit enthält das Projekt **keine** Assets Dritter; CC0-Assets waren nicht nötig. Sollten später welche
hinzukommen, werden sie hier mit Quelle, Autor und Lizenz (nur CC0) eingetragen.

## Bibliotheken

### In der ausgelieferten Seite enthalten

| Paket | Version | Lizenz | Verwendung |
|---|---|---|---|
| [three](https://github.com/mrdoob/three.js) | 0.187.0 | MIT | 3D-Rendering; aus `three/examples/jsm`: `OrbitControls`, `Sky`, `EffectComposer`, `RenderPass`, `GTAOPass`, `UnrealBloomPass`, `OutputPass`, `CSS2DRenderer`, `BufferGeometryUtils` |

### Nur zur Entwicklung (nicht in `dist/`)

| Paket | Lizenz | Verwendung |
|---|---|---|
| [vite](https://github.com/vitejs/vite) (mit Rolldown) | MIT | Dev-Server, Build |
| [typescript](https://github.com/microsoft/TypeScript) | Apache-2.0 | Typprüfung |
| [vitest](https://github.com/vitest-dev/vitest) | MIT | Tests |
| [@types/three](https://github.com/three-types/three-ts-types) | MIT | Typdefinitionen |
| [@types/node](https://github.com/DefinitelyTyped/DefinitelyTyped) | MIT | Typdefinitionen |

Für die Selbsttests wurden außerhalb des Repositorys zusätzlich Playwright (Apache-2.0) und axe-core
(MPL-2.0) verwendet; beide sind keine Projektabhängigkeiten.

### GitHub Actions (nur in den Workflows)

`actions/checkout`, `actions/setup-node`, `actions/configure-pages`, `actions/upload-pages-artifact`,
`actions/deploy-pages` – jeweils MIT, von GitHub bereitgestellt.

## Daten und Gleichungen

* Wasser-/Dampfstoffwerte: Gleichungen und Koeffizienten aus der IAPWS-IF97 (internationaler Standard der
  International Association for the Properties of Water and Steam, frei veröffentlicht), selbst
  implementiert in `src/sim/water/`.
* Kerndaten (verzögerte Neutronen, Nachzerfallswärme, Xenon/Samarium usw.) sind physikalische Konstanten
  bzw. Werte aus der Fachliteratur, als Zahlen übernommen und in [`SOURCES.md`](SOURCES.md) belegt.
* Die Anlage „KKW Auenfeld“ ist fiktiv. Abmessungen und Betriebswerte orientieren sich an öffentlich
  zugänglichen Angaben zu Konvoi-Anlagen; es wurden keine Pläne, Fotos oder Unterlagen realer Anlagen
  übernommen.
