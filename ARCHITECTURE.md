# Architektur – KKW-Simulator „Konvoi-S“ (fiktive Anlage)

> Vereinfachte Bildungssimulation, nicht für reale Anlagen geeignet.

## 1. Leitprinzipien

1. **Simulation strikt getrennt vom Rendering.** Alles unter `src/sim/` ist reines TypeScript ohne DOM-,
   Three.js- oder Worker-Abhängigkeiten. Es läuft identisch im Web Worker, in Vitest (headless) und
   theoretisch in Node.
2. **Deterministisch.** Feste Zeitschritte, keine `Math.random()`-Aufrufe in der Simulation, nur ein
   gesäter PRNG (`mulberry32`). Gleicher Startzustand + gleiche Befehlsfolge ⇒ gleiches Ergebnis.
3. **Physik vor Animation.** Jede Animation (Strömungspartikel, Dampffahne, Turbinendrehzahl,
   Heatmaps) wird aus Simulationsgrößen abgeleitet, nie umgekehrt.
4. **Ehrlichkeit.** Jede Vereinfachung steht in `docs/SOURCES.md` und im Infopanel („Modellgrenzen“).
5. **Statisch & kostenlos.** Keine Backends, keine Keys. Build = statischer Ordner `dist/`.

## 2. Technologie

| Bereich | Wahl | Begründung |
|---|---|---|
| Sprache | TypeScript (strict) | Typsicherheit für Physik und UI |
| Build | Vite | schnell, Worker-Support, statischer Output |
| 3D | Three.js (WebGL2) + Addons (EffectComposer, GTAO, Bloom, Sky, CSS2DRenderer) | ausgereift, MIT |
| UI | Vanilla TS + kleine DOM-Helfer, SVG/Canvas für Instrumente | kein Framework-Overhead, volle Kontrolle über 60 FPS |
| Tests | Vitest | gleiche Toolchain wie Vite |
| Audio | Web Audio API, prozedural | lizenzfrei |
| Speicher | localStorage (Einstellungen, Ranking) + IndexedDB (Spielstände) + Datei-Export (JSON) | ohne Server |

## 3. Modulübersicht

```
src/
├── main.ts                 Bootstrap: Engine, SimClient, UI verdrahten
├── app/                    Anwendungszustand, Einstellungen, i18n (DE/EN), Event-Bus, Schichtbuch,
│                           Szenario-/Übungstexte (scenarioText.ts, procedureText.ts), Kriterien (scenarioEval.ts),
│                           Rangliste (ranking.ts, localStorage), Spielstände (savegames.ts, IndexedDB + JSON)
├── sim/                    ★ reine Simulation (headless-fähig)
│   ├── core/               Konstanten (Anlagendaten), Typen, PRNG, Mathe-Helfer
│   ├── water/              IAPWS-IF97 (Regionen 1, 2, 4) + vorberechnete Tabellen
│   ├── neutronics/         Punktkinetik (6 Gruppen), Reaktivitätsbilanz, Xe/I/Sm/Pm,
│   │                       Nachzerfallswärme, axiale 1D-Diffusion, radiale 2D-Diffusion (193 BE),
│   │                       Abbrand
│   ├── thermal/            Brennstab (radial, 10 axiale Knoten), Heißkanal/DNBR,
│   │                       Primärkreis (Knotennetz, globaler Drucklöser), Druckhalter,
│   │                       HKMP & Schleifenimpuls, Dampferzeuger (4× Gleichgewichtsmodell)
│   ├── secondary/          Frischdampf-Sammler, Turbine, Generator/Netz-Synchronisation,
│   │                       Kondensator/Kühlturm, Speisewasser, Umleitstation
│   ├── electrical/         Netz/Reservenetz, Eigenbedarf (Normalnetz), Inselbetrieb, 4 Notstromschienen,
│   │                       4 Diesel (Autostart ≈ 10 s), Batterien (2 h) – electrical.ts
│   ├── control/            PID-Bausteine, Stab-, Druck-, Füllstands-, Speisewasser-,
│   │                       Turbinen-, Borregelung, Leistungsbegrenzung
│   ├── safety/             protection.ts (RESA-Kriterien, STEW, TUSA, Verriegelungen),
│   │                       breaks.ts (kritische/unterkritische Leckausströmung),
│   │                       eccs.ts (Notkühlkriterien, Druckspeicher, HD/ND-Einspeisung, Flutbehälter,
│   │                       Sumpfumschaltung, Nachkühlung, Teilabfahren, mobile DE-Bespeisung),
│   │                       containment.ts (Sicherheitsbehälter: Luft/Dampf/H₂, Kondensation, Zr-Oxidation,
│   │                       Rekombinatoren, gefilterte Druckentlastung, Leckage, qualitative Aktivität/Dosis)
│   ├── alarms/             Meldekatalog (81 Meldungen, Prio 1–3, 7 Tafelgruppen) + Grenzwertlogik
│   │                       (alarmDefs.ts, alarms.ts); die Quittierfolge liegt in der UI
│   ├── scenarios.ts        10 Störfall-Szenarien (Ausgangszustand, Störungen mit Zeitpunkt), Fehlerinjektion
│   │                       (`applyMalf`), Kennwerte für die Auswertung (`updateMetrics`), deterministisch
│   ├── session.ts          Übungssitzung (M7): Prozedur „Anfahren“ mit Schrittbedingungen, Zusatzstörungen je
│   │                       Schwierigkeitsgrad, Bewertungskennwerte (`sessionStep`) und Score (`computeScore`)
│   ├── plant.ts            Klasse `Plant`: Zustand + `step(dt)` + `apply(cmd)`
│   ├── state.ts            Zustandsbaum `PlantState` (nur Daten/TypedArrays ⇒ structuredClone-fähig)
│   ├── init.ts             Kalibrierung + stationäre Anfangszustände (Volllast, Teillast, Nulllast,
│   │                       heiß unterkritisch)
│   ├── commands.ts         Typisierte Bedienbefehle
│   ├── frame.ts            Kompakter Zustands-„Frame“ + Trendpunkte für Rendering/UI
│   ├── protocol.ts         Nachrichtentypen Hauptthread ⇄ Worker
│   ├── simClient.ts        Proxy im Hauptthread (postMessage, typisiert)
│   └── worker/sim.worker.ts  Fester Zeittakt, Zeitraffer, Pause/Schritt, Snapshot-Ringpuffer (Replay)
├── render/
│   ├── engine.ts           WebGLRenderer, EffectComposer, Render-Loop, Qualitätsstufen
│   ├── quality.ts          Auto-Erkennung (GPU-String + FPS-Messung) Low/Medium/High/Ultra
│   ├── materials/          Prozedurale PBR-Texturen (Beton, Stahl, Gitterrost, Normal/Roughness)
│   ├── plant/              Prozedurale Bauteil-Generatoren (Gebäude, RDB, Kern, Schleifen, …);
│   │                       controlRoom3d.ts (begehbare Warte) + controlRoomLive.ts (Live-Tafeln/-Bildschirme)
│   ├── environment/        Himmel, Sonne, Tageszeit, Wetter, Gelände, Fluss
│   ├── viz/                viewController.ts (X-Ray, Schnitte, Explosion, Ebenen, Beschriftungen),
│   │                       picking.ts (Auswahl/Hover), coreViz.ts (Kern-Heatmap, Stäbe, Tscherenkow,
│   │                       BE-Detail), flowViz.ts (Strömungspartikel, Leitungstemperatur, Drehteile),
│   │                       plumes.ts (Kühlturm-/Abblase-/Dieselschwaden, Leckstrahl, Venting), colormap.ts (Farbskalen)
│   └── cameras/            Orbit, Flug, First-Person mit Kollision, Fokusfahrten, Touren
├── ui/                     HUD, Toolbar, Panels (viewPanel.ts, infoPanel.ts, coreLegend.ts,
│                           liveValues.ts), Szenario-/Guided-UI
│   └── leitstand/          2D-Leitstand: leitstand.ts (Rahmen, Seitenleiste, Tastatur), annunciator.ts
│                           (ISA-18.1-Quittierfolge), mimic.ts (SVG-Fließbild), faceplate.ts (Bedienfenster),
│                           widgets.ts (Schalter mit Schutzklappe, Tipptasten, Sollwertsteller, Rundinstrumente),
│                           trendChart.ts (Linienschreiber), coreMap.ts, pages/ (9 Bilder)
│   └── scenarioPanel.ts    Übungen & Störfälle: Modus/Schwierigkeit, geführte Übungen, Szenarien, Lauf-Anzeige
│                           mit Checkliste und Live-Bewertung, Auswertung mit Score und lokaler Rangliste
│   └── savePanel.ts        Spielstände: speichern, laden, löschen, Datei-Export/-Import
│   └── helpPanel.ts        Hilfe (Taste `H`/`?`): erste Schritte, Tastenkürzel, Barrierefreiheit
└── audio/                  Prozedurales Sound-Design per WebAudio, keine Audiodateien:
                            audio.ts (gemeinsamer Kontext, Start erst nach Nutzergeste, rosa Rauschen),
                            horn.ts (Meldehupe), ambience.ts (ortsabhängige Umgebungsgeräusche)
tests/                      Vitest – Kernphysik & Anlagenverhalten (headless)
.github/workflows/          ci.yml (Typen, Tests, Build bei Push/PR), deploy-pages.yml (GitHub Pages, nur manuell)
```

## 4. Datenfluss

```
 ┌──────────────── Hauptthread ────────────────┐            ┌──────────── Web Worker ────────────┐
 │                                              │  Command   │                                     │
 │  UI (Leitstand, Panels) ──── cmd ───────────────────────► │  Plant.apply(cmd)                   │
 │                                              │            │      │                              │
 │  SimClient ◄──────────── SimFrame (≈20 Hz) ◄──────────────│  loop: n × Plant.step(dt_fix)       │
 │     │  latestFrame                            │            │      │   (n = Zeitraffer × Δt_wall) │
 │     ├──► Renderer (60 FPS liest Frame,        │            │  Snapshot-Ringpuffer (Replay)       │
 │     │     interpoliert, Partikel/Heatmaps)    │            │  Trend-Puffer (Bandschreiber)       │
 │     ├──► UI-Update (≈10 Hz, nur Diffs)        │            └─────────────────────────────────────┘
 │     └──► Audio (Pegel aus Drehzahlen/Alarmen) │
 └──────────────────────────────────────────────┘
```

* **Commands** sind kleine, serialisierbare Objekte (`{type:'rodBankMove', bank:'D', dir:+1}`).
  Sie werden mit dem Simulationszeitpunkt protokolliert (Schichtbuch, Replay, Bewertung).
* **SimFrame** ist ein flaches, strukturiert klonbares Objekt (~10 kB) mit allen Anzeigegrößen,
  der 193-BE-Leistungskarte, axialen Profilen, Alarmzuständen und Ereignissen seit dem letzten Frame.
* Das Rendering kennt **keine** Physik; es liest nur Frames.

## 5. Simulationskern (Kurzfassung)

| Teilmodell | Verfahren | Zeitschritt |
|---|---|---|
| Punktkinetik (6 verzögerte Gruppen + Quelle) | implizites Euler-Verfahren, analytische Elimination der Vorläufer | adaptive Subschritte: 0,25 s bei \|ρ\| < 100 pcm, sonst 0,05 s; nahe prompt-kritisch h ≤ 0,2·Λ/(ρ−β) |
| Reaktivität | Stäbe (S-Kurve je Bank), Bor, Doppler (√T), Moderatordichte (bordichteabhängig), Xe, Sm, Abbrand | pro TH-Schritt |
| Xe/I, Sm/Pm | ODEs pro axialem Knoten (10), Gewichtung mit P² – ermöglicht axiale Xenon-Schwingungen | pro TH-Schritt |
| Leistungsform | axial: 1D-Ein-Gruppen-Diffusion (10 Knoten, warm gestartete Iterationen), radial: 2D-Diffusion auf 193 BE (Synthese) | axial jeder Schritt, radial alle 2 s |
| Nachzerfallswärme | Summe von Exponentialtermen, gefittet an Way-Wigner, mit Betriebsgeschichte | pro TH-Schritt |
| Brennstab | radiale Wärmeleitung (Pellet 4 Ringe, Spalt, Hülle), implizit, 10 axiale Knoten, mittlerer Stab + Heißstab (F_Q) | Simulationsschritt |
| Primärkreis | 40 Knoten (Ringraum, 10 Kernknoten, oberes Plenum, 4×7 Schleifenknoten), implizites Upwind – Energieketten affin in h_Ringraum/h_Plenum ⇒ 2×2-Lösung; DE-Wärme implizit linearisiert; **ein** Systemdruck aus Volumenbedingung (Bracketing + Illinois) | Simulationsschritt |
| Druckhalter | Gleichgewichts-Zweiphasenknoten, Heizer, Sprühen, Abblase-/Sicherheitsventile | 0,1 s |
| Schleifenströmung | Impulsbilanz je Schleife + Kern, semi-implizit mit Rang-1-Update (Sherman–Morrison); Pumpenkennlinie in 4 Quadranten, Reibung mit Re-Korrektur, Auftrieb ⇒ Naturumlauf, Rückströmung | Simulationsschritt |
| Dampferzeuger | 4× Gleichgewichtsmodell (M, U, V) ⇒ Druck, Füllstand inkl. Schwell-/Schrumpfeffekt | 0,1 s |
| Turbine/Generator | Dampfdurchsatz ∝ Ventil·Druck, HD/ND-Verzögerungen, Rotorgleichung, Polradwinkel am Netz | 0,1 s |
| Regelungen | PI(D)-Glieder mit Totzonen, Stellgeschwindigkeiten, Verriegelungen | 0,1 s |
| Sicherheitssysteme | Grenzwertlogik mit Verzögerungen, 2-von-4-Auswahl (vereinfacht) | 0,1 s |
| Leck / Heizrohrleck | unterkühlt Bernoulli, gesättigt HEM-artige kritische Massenstromdichte, Dampf nach idealem Gas, Mischung über Dampfgehalt; nach unten durch unterkritische Ausströmung begrenzt | mit Leck 0,05 s, großes Leck 0,02 s |
| Notkühlung | Druckspeicher (adiabat, γ = 1,3), HD/ND-Pumpen mit Förderkennlinie, Flutbehälter → Sumpf, Nachkühler; Einspeisung kaltseitig in den Ringraum (Durchströmung Ringraum → Kern → oberes Plenum), heißseitig ins obere Plenum | mit Notkühlsignal 0,1 s |
| Sicherheitsbehälter | ein Gasknoten (Luft + Dampf + H₂, Dalton), Wasser/Sumpf, Wandwärmesenke mit Kondensation (Uchida), Zr-Oxidation (parabolisch, Arrhenius) je Kernknoten, 60 Rekombinatoren, Venting, Leckage | Simulationsschritt |

Simulationsschritt: 0,1 s (Zeitraffer ≤ ×10), 0,25 s (≤ ×100), 0,5 s (darüber); bei offenem Leck oder
Notkühlsignal unterteilt `Plant.step` intern feiner (siehe Tabelle). Reihenfolge je Schritt
(`Plant.step`): Befehle → Elektrik (Netz, Eigenbedarf, Diesel) → Regelungen/Pumpen → Primärkreis-Impuls → Kern (Neutronik + Brennstab) →
Primärkreis-Energie → Druck → Abblasetank → Sekundärseite (Abblaseventile, Sammler, Speisewasser,
Dampferzeuger, Turbine, Kondensator) → Reaktorschutz → Meldungen. Gemessen: ≈ 0,12 ms pro 0,1-s-Schritt (Node 22, ein Kern) ⇒ ×1000 läuft
mit großem Puffer.

Stoffwerte: IAPWS-IF97 Regionen 1, 2 und 4 exakt implementiert und gegen die offiziellen
Verifikationswerte getestet; zur Laufzeit werden daraus Tabellen (p,h) → (v,T) vorberechnet und
bilinear interpoliert; im Zweiphasengebiet exakte Hebelregel auf der Sättigungslinie.

## 6. Rendering

* **Szenengraph nach Komponenten**: Jede Komponente ist ein `THREE.Group` mit Metadaten
  (`id`, `kks`, `layer`, `kind: structure|component`, `simBinding`). Darauf bauen Picking,
  Ebenen-Manager, X-Ray, Explosion und Infopanel auf.
* **Performance**: InstancedMesh für Wiederholteile (193 BE, Brennstäbe, Gitterroste, Geländer,
  Bäume, Masten), zusammengeführte Geometrien pro Komponente, LOD für Brennelemente (Box → Detail
  mit 300 Stäben nur bei Nähe/Auswahl), Schatten nur ab „High“.
* **Materialien**: `MeshStandardMaterial` mit prozeduralen Canvas-Texturen (Albedo, Normal,
  Roughness); per `onBeforeCompile` erweitert um X-Ray-Fresnel-Glühen und Schnittflächen-Färbung
  (`gl_FrontFacing`-Trick als günstige „Kappe“).
* **Ansicht (M5)**: `ViewController` hält den gesamten Ansichtszustand (X-Ray 0–1, drei Schnittebenen mit
  Position/Seite, Explosion, Ebenen, Beschriftungen, Daten-Overlays) und wirkt ausschließlich über geteilte
  Shader-Uniforms und die Komponenten-Registry – Regler lösen keine Shader-Neukompilierung aus (nur das
  Umschalten von `transparent` beim Röntgen-Einstieg). Touren und Spielstände setzen denselben Zustand.
* **Beschriftungen**: Auswahl nach scheinbarer Größe (Radius/Entfernung), Entzerrung im Bildraum (keine
  Überlappung, max. 14), keine Labels für Komponenten in geschlossenen Gebäuden oder hinter einer
  Schnittebene (CSS-Labels werden sonst nicht verdeckt). Live-Werte (2 Hz) aus `liveValues.ts`.
* **Picking**: Strahl zuerst gegen die Bounding-Boxen aller Komponenten, präzise Tests nur für Kandidaten in
  Entfernungsreihenfolge (≤ 10 Hz). Bei starkem Röntgen werden Bauwerke übersprungen, weggeschnittene
  Treffer verworfen.
* **Kern-Heatmap**: 193 × 10 Zellen als eine `InstancedMesh` (unbeleuchtet, Instanzfarben, 4 Hz). Lokale
  Werte = axiales Sim-Profil × radialer BE-Faktor (Leistung, Kühlmittel-/Brennstofftemperatur, Xenon über
  die Gleichgewichtsbeziehung, Void heuristisch). Farbskalen: Größen einfarbig hell→dunkel, Abweichungen
  zweifarbig blau↔rot mit grauer Mitte (kein Regenbogen). Tooltip mit BE-Koordinate und Höhe.
* **BE-Detail**: Mittelreihe (15 BE) als 18×18-Gitter (4.500 Brennstäbe + 360 Führungsrohre, Abstandshalter,
  Kopf/Fuß) instanziert; auf der Schnittfläche zeigt ein Shader die UO₂-Tabletten (Rückseiten-Trick).
* **Strömung**: ≈ 3.200 Partikel (High/Ultra; Medium ≈ 2.400, Low ≈ 1.600) als ein `THREE.Points`-Overlay (ohne Tiefentest, mit Schnittebenen),
  Positionen aus vorab gleichabständig abgetasteten Pfaden (keine Kurvenauswertung pro Frame),
  Geschwindigkeit ∝ Durchsatz, Farbe nach Temperatur. Schwaden als Billboard-Instanzen.
* **Post-Processing** (je Qualitätsstufe): RenderPass → GTAO (High/Ultra) → UnrealBloom
  (Tscherenkow, Lampen) → OutputPass (ACES-Tonemapping).
* **Qualitätsstufen**: Low/Medium/High/Ultra steuern Pixelratio, Schatten, AO, Bloom, Partikelzahlen,
  Instanz-Detail. Auto-Erkennung über `WEBGL_debug_renderer_info` + laufende FPS-Messung mit
  automatischer Herabstufung.

## 7. UI

* **HUD**: Kennzahlen (Reaktorleistung, el. Leistung, Druck, Temperaturen), Zeitsteuerung,
  Alarmzeile, Sprachumschalter, Hinweis „Vereinfachte Bildungssimulation …“.
* **Panels**: Ansicht (Taste `V`: X-Ray, Explosion, Beschriftungen, Schnittebenen mit Vorlagen
  Reaktorgebäude/RDB/Brennelement, Daten-Overlays, Ebenen, Touren, Foto-Modus), Infopanel (Klick auf ein
  Bauteil: Live-Werte, Funktion, Modellgrenzen; Doppelklick fliegt hin, Röntgen schaltet sich zu, wenn das
  Bauteil in einem Gebäude steckt). Touren: „Rundflug“, „Weg der Energie“, „Sicherheitsbarrieren“ mit
  Erklärtexten; eigene Mausbewegung oder `Esc` beendet sie. Foto-Modus: UI aus, `P` speichert PNG (2×).
* **2D-Leitstand** (Vollbild-Überlagerung, Taste `L`, Bilder `F1`–`F9`): Meldetableau oben (7 Gruppen, Spalten
  je Gruppe so verteilt, dass alle Gruppen nebeneinander mit gleicher Zeilenzahl stehen;
  Quittierfolge ISA-18.1 „R“: neu = schnelles Blinken + Hupe, quittiert = Dauerlicht, gegangen =
  langsames Blinken bis Rückstellen), darunter das gewählte Bild und eine feste Seitenleiste
  (Hauptkennwerte, RESA/TUSA von Hand, Quittieren/Hupe ab/Rückstellen). Bilder: Übersicht
  (SVG-Fließbild, Symbole öffnen Bedienfenster), Reaktor, Primärkreis, DE/Speisewasser, Turbine,
  Elektro (Einpolschaltbild), Notkühlung/Sicherheitsbehälter (Fließbild, 4 Stränge mit Wahlschaltern
  AUS/AUTO/EIN, Druckspeicher-Absperrung, Notkühlsignal rücksetzen, Teilabfahren, mobile DE-Bespeisung,
  Venting, H₂/Aktivität/Dosis), Schreiber (1 h mit 1 s, 24 h verdichtet), Meldungen + Schichtbuch (Export).
  Gestaltung nach High-Performance-HMI: ruhige Grautöne, Farbe nur für Abweichungen; folgenschwere
  Befehle hinter Schutzklappe (4 s scharf), Stabfahren als Tipptaste (fährt nur, solange gedrückt).
  Solange der Leitstand offen ist, rendert die 3D-Szene nur mit 4 Hz und die Kamera ignoriert Tasten.
* **Übungen** (Taste `N`): Übungsmodus „Geführt“ (Checkliste hakt Schritte automatisch ab, Hinweis zum
  aktuellen Schritt mit Sprung ins passende Leitstand-Bild) oder „Experte“ (nur Ziel und Fortschritt,
  Punktefaktor ×1,2); Schwierigkeit Einsteiger/Fortgeschritten/Experte (Toleranzen, Zusatzstörungen,
  Punktefaktor). Geführte Übung „Anfahren: heiß unterkritisch → Volllast“ (12 Schritte). Bewertung live in
  der Lauf-Anzeige und in der Auswertung (Sicherheit/Stabilität/Effizienz, Abzüge), lokale Rangliste.
  Reaktor-Bild: Folgesteuerung S1–S4/L, Selbsthaltung mit STOPP, Lampe Ausfahrsperre.
* **Spielstände** (Toolbar „Speichern“, `Strg+S`): Speichern im Browser, Liste mit Laden/Export/Löschen,
  Import von `*.kkwsave.json`; beim Laden kommen Zustand, Checkliste und Schichtbuch zurück.
* **Szenarien** (im selben Panel): 10 Störfälle mit Lernziel, typischem Ablauf und Handlungsschritten; Start aus
  definiertem Ausgangszustand, Störung nach 20 s Vorlauf. Lauf-Anzeige (unten rechts) mit Zeit seit
  Störungsbeginn; Auswertung mit Kriterien (Hüllrohrtemperatur, DNBR, Drücke, H₂, Freisetzung, …) und
  Zeitleiste aus dem Schichtbuch. Zusätzlich freie Starts (Volllast/50 %/Nulllast) und frei aufschaltbare
  Störungen.
* **Hilfe** (`?` in der Kopfzeile, Taste `H`): erste Schritte, alle Tastenkürzel, Hinweise zur Barrierefreiheit.
* **Sound** (Einstellungen → Sound, standardmäßig aus): Meldehupe und Umgebungsgeräusche. Jede Quelle hat
  einen Ort im Lageplan (Maschinenhaus, Trafo, Abblaseschalldämpfer, Kühlturm, Diesel, HKMP im
  Sicherheitsbehälter); Pegel aus dem Anlagenzustand, Abstandsdämpfung r₀/r und Gebäudedämmung je
  Hörort (Warte, Sicherheitsbehälter, Maschinenhaus, draußen). Tonhöhen folgen Turbinendrehzahl bzw.
  Netzfrequenz (hörbares Auslaufen nach TUSA). Der Klanggraph wird beim Ausschalten abgebaut.
* **Barrierefreiheit**: alle Funktionen per Tastatur (Tastatur-Orbit mit Pfeiltasten/±, Leitstand `F1`–`F9`,
  Tab-Reihenfolge), Dialoge mit Fokusfalle, `Esc` schließt nur den obersten Dialog, Fokus kehrt zurück;
  Szenen-Tastenkürzel ruhen, solange ein Dialog offen ist. ARIA-Rollen/-Beschriftungen (Landmark `main`,
  Werkzeugleiste mit `aria-pressed`, Live-Regionen für Meldungen, Alarme als `role=alert`), sichtbarer Fokus
  auch auf der 3D-Fläche, Kontrast ≥ 4,5 : 1 (geprüft mit axe-core, 0 Verstöße in Hauptansicht, Hilfe,
  Spielständen, Übungen und Leitstand), Hochkontrast-Modus, „Reduzierte Bewegung“ (keine Blink-/
  Gleitanimationen, Kamerafahrten springen). Systemeinstellungen `prefers-reduced-motion`/
  `prefers-contrast` werden beim ersten Start übernommen; Zoomen der Seite ist erlaubt.
* **3D-Leitwarte**: 9 Tafelsegmente mit Live-Meldetableau, Fließbild-Ausschnitten (Stellungsmelder rot =
  EIN/AUF, grün = AUS/ZU), Rundinstrumenten und Linienschreibern sowie 13 Live-Bildschirme. Gezeichnet
  wird nur, solange die Kamera in der Warte ist (Tafeln/Bildschirme gestaffelt ≈ 1 Hz, Tableau nur bei
  Zustandswechsel/Blinkphase). Anvisieren (Fadenkreuz) bzw. Mauszeiger + `E`/Klick öffnet das passende
  Leitstand-Bild. Im Innenraum blendet die Umgebung Sonne, Himmelslicht und Umgebungsspiegelung aus
  (sonst fehlt die Verdeckung des Ambientlichts) und ersetzt sie durch neutrales Raumlicht.

## 8. Persistenz

* `localStorage`: Einstellungen (`kkw-sim.settings.v1`, inkl. Übungsmodus/Schwierigkeit, Ton/Umgebung), Rangliste
  (`kkw-sim.ranking.v1`, beste 20 je Übung), Spielername.
* `IndexedDB` (`kkw-sim`, Stores `meta` und `data`): Spielstände = `PlantState` + Metadaten + Schichtbuch.
  Eine Verbindung wird wiederverwendet; Listenabfragen verwerfen verspätete ältere Ergebnisse.
* Export/Import: JSON-Datei (`*.kkwsave.json`, `kind: "kkw-sim-save"`, `version: 1`); TypedArrays als
  `{"$ta":"f64","d":[…]}`, ∞ als `{"$n":"Infinity"}`. Import mit strenger Strukturprüfung gegen einen leeren
  Zustand (Typen, Längen, Aufzählungen), ältere Stände werden ergänzt.

## 9. Tests

`tests/` (Vitest, headless):
IF97-Verifikation, stationäre Kritikalität, Periode nach Reaktivitätssprung vs. Inhour-Gleichung,
Xenon-Gleichgewicht und Xenon-Peak nach Abschaltung, Nachzerfallswärme vs. Way-Wigner,
Energiebilanz im stationären Betrieb, Stabilität bei Volllast, RESA-Verhalten, Naturumlauf,
Notstromfall (Diesel übernehmen), Lastabwurf auf Eigenbedarf ohne RESA, Einzelstabfahrt,
Meldungsfreiheit bei Volllast, Turbinenhochlauf mit automatischer Synchronisation; M6 (safety.test.ts):
Leckausströmung (Größenordnungen), Sicherheitsbehälter-Druck nach Dampfeintrag gegen Handrechnung,
kleines/großes Leck, Heizrohrleck, Station Blackout, Speisewasserverlust, Steuerstab-Fehlfahrt,
Turbinenschnellschluss, Determinismus der Szenarien; M7 (session.test.ts, savegames.test.ts): Folgesteuerung,
Ausfahrsperre ohne RESA, geführtes Anfahren bis Volllast mit Zusatzstörung, Score-Formeln, Neustart der
Checkliste nach RESA, verlustfreie JSON-Rundreise mit identischem Weiterlauf, Abweisen manipulierter Dateien.
M8 (ambience.test.ts): Pegellogik der Umgebungsgeräusche (Abstands-/Gebäudedämpfung, Turbosatz nur bei
Drehzahl, Abblaseventile, Regen nur draußen). Browser-Selbsttests (Playwright, außerhalb des Repos):
Audio-Graph nach Nutzergeste, Pegel je Hörort, Ein/Aus per Tastatur; axe-core-Prüfung, Fokusfalle,
Tastatur-Orbit.

## 10. Build & Deployment

* `npm run build` → `dist/` (statisch, relative Pfade). Three.js liegt in einem eigenen Chunk (`three-*.js`),
  der zwischen Versionen der Seite im Browser-Cache bleibt.
* `.github/workflows/ci.yml`: bei jedem Push/PR Typprüfung, Tests, Build – veröffentlicht nichts.
* `.github/workflows/deploy-pages.yml`: GitHub Pages, **nur** per „Run workflow“ (workflow_dispatch).
* Cloudflare Pages: Build-Befehl `npm run build`, Ausgabeordner `dist` (siehe README); `public/_headers`
  setzt lange Cache-Zeiten für die gehashten Dateien unter `/assets/`.
