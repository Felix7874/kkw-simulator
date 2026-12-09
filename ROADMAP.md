# Roadmap

Jeder Meilenstein endet lauffähig, selbst getestet (Dev-Server + Playwright-Screenshots + Konsole
+ Vitest) und mit einem Git-Commit.

| # | Meilenstein | Inhalt | Status |
|---|---|---|---|
| M1 | Projektgerüst, Szene, Kamera, Qualitätsstufen | Vite/TS/Three, Engine mit Post-Processing, Orbit-/Flug-/FPS-Kamera, Qualitätsstufen + Auto-Erkennung, i18n DE/EN, HUD-Grundgerüst, Hinweisbanner | ☑ |
| M2 | Anlagenmodell Rohbau | Gelände, Fluss, Himmel; Reaktorgebäude (Stahlkugel + Betonhülle), RDB mit Einbauten, 193 BE, Steuerstabantriebe, 4 Schleifen (DE, HKMP, Leitungen), Druckhalter + Abblasetank, Notkühlsystem, BE-Becken, Lademaschine; Maschinenhaus (HD/ND-Turbine, Generator, Kondensator, Speisewasser), Kühlturm, Notstromdiesel, Trafos, Schaltanlage, Freileitung, Leitwarte, Nebengebäude, Zaun; KKS-Beschriftungen | ☑ (KKS-Labels vorbereitet, Anzeige in M5) |
| M3 | Simulationskern + Tests | IF97, Punktkinetik, Reaktivität, Xe/Sm, Nachzerfall, Brennstab, Primärkreis + Druckhalter, DE, Sekundärseite, Turbine/Generator, Regelungen (Grundstock), Worker mit Zeitraffer/Pause/Schritt/Replay, Vitest | ☑ |
| M4 | Leitwarte & Bedienelemente | 2D-Leitstand mit Mimik, Instrumenten, Schaltern mit Schutzklappe, Annunciator mit Priorität/Quittierung/Blinken, Alarmliste, Schichtbuch, Bandschreiber; Steuerstäbe einzeln/Bank/Gruppe, Bor, Pumpen, Ventile, Turbine, Generator-Sync, Netzschalter, Diesel; 3D-Leitwarte mit Live-Bildschirmen | ☑ |
| M5 | Visualisierungen | X-Ray (stufenlos), Schnittebenen X/Y/Z inkl. BE-Detail bis Brennstab, Explosionsansicht mit Hover-Labels, Ebenen-Manager, Heatmaps (BE, Leitungen), Strömungspartikel, Neutronenfluss radial/axial, Void, Xenon; Komponenten-Infopanel; Fokusfahrten, Touren, Foto-Modus; Tag/Nacht & Wetter; Kühlturm-Dampf, Wasser, Tscherenkow-Bloom | ☑ |
| M6 | Sicherheitssysteme & Störfälle | RESA (alle Kriterien, Verriegelungen), STEW, Notkühlung, Frischdampf-Absperrung, Notstrom (Dieselstart, Lastaufschaltung), H₂-Rekombinatoren, Venting; Szenarien: Turbinenschnellschluss, Notstromfall, kleines/großes Leck, HKMP-Ausfall, DE-Heizrohrleck, Steuerstab-Fehlfahrt, Speisewasserverlust, Station Blackout – je mit Lernziel, Timeline, Auswertung | ☑ |
| M7 | Geführter Modus, Bewertung, Speichern/Laden | Anfahren (heiß unterkritisch → kritisch → Sync → Volllast) mit Checkliste, Experten-Modus, Schwierigkeitsgrade, Score (Sicherheit/Effizienz/Stabilität), lokales Ranking, IndexedDB-Spielstände, Datei-Export/-Import | ☑ |
| M8 | Polish, Performance, Sound, Barrierefreiheit, Deployment | Prozeduraler Sound, Tastaturbedienung/ARIA/Kontraste, Performance-Feinschliff, GitHub-Pages-Workflow (nicht ausgelöst), README | ☑ |

## Ergebnis M4 (Kurzfassung)

- Elektrische Versorgung (Netz, Reservenetz, Inselbetrieb, 4 Diesel, Notstromschienen, Batterien), Lastabwurf
  mit Abfangventilen, 58 Meldungen mit ISA-18.1-Quittierfolge und Hupe, Schichtbuch mit Export.
- 2D-Leitstand mit 8 Bildern, Bedienfenstern, Schutzklappen, Tipptasten, Schreibern (1 h / 24 h).
- 3D-Warte mit 9 Live-Tafeln und 13 Live-Bildschirmen; Anvisieren + `E`/Klick öffnet das Leitstand-Bild;
  Innenraumbeleuchtung statt Außenlicht. Zeichenkosten (headless gemessen): Tafel ≈ 0,7 ms, Bildschirm
  ≈ 0,15 ms, gestaffelt ≈ 1 Hz – unkritisch für 60 FPS.
- Physik-Korrektur: HKMP-Rückströmung ≈ 30 % im 3-Pumpen-Betrieb, Pumpenauslauf mit Lagerreibung.

## Ergebnis M5 (Kurzfassung)

- Ansicht-Panel (`V`): X-Ray stufenlos, Explosion animiert, drei Schnittebenen (Position, Seite) mit Vorlagen
  Reaktorgebäude/RDB/Brennelement, Ebenen, KKS-Beschriftungen mit Live-Werten (entzerrt, max. 14).
- Picking mit Hover-Box und Infopanel (Live-Werte, Funktion, Modellgrenzen), Doppelklick-Fokusfahrt.
- Kern: 3D-Heatmap 193 × 10 (Leistungsdichte, Brennstoff-/Kühlmitteltemperatur, Xenon, Void) mit Legende und
  Zell-Tooltip; Steuerelemente folgen der Simulation (RESA sichtbar); Tscherenkow-Leuchten ∝ Leistung;
  BE-Detail (4.500 Stäbe) mit UO₂-Tabletten auf der Schnittfläche.
- Strömungspartikel (Richtung/Durchsatz, Farbe nach Temperatur), Leitungen nach Temperatur, drehende
  Turbinenwelle und HKMP, Kühlturm-Schwade ∝ Abwärme, Abblase- und Dieselschwaden.
- Touren „Rundflug“, „Weg der Energie“, „Sicherheitsbarrieren“; Foto-Modus mit PNG-Export.
- Innenraumlicht auch im Sicherheitsbehälter (vorher überbelichtet).
- Bewusst verschoben: Tag/Nacht & Wetter existierten bereits seit M1; Dosisleistung bleibt Zusatz-Feature.

## Ergebnis M6 (Kurzfassung)

- Simulationskern: Leck- und Heizrohrleck-Ausströmung (unterkühlt/kritisch, Gegendruck = SB-Druck mit
  Rückströmung), Notkühlkriterien und -aktionen, 4 Druckspeicher, HD-/ND-Einspeisung, Flutbehälter →
  Sumpfumschaltung, Nachkühlung, automatisches Teilabfahren 100 K/h, HKMP-Abschaltung bei geringer
  Unterkühlung, Notspeisung mit eigenen Dieseln, mobile DE-Bespeisung, Diesel-Instandsetzung.
- Sicherheitsbehälter: Luft/Dampf/H₂ in einem Knoten, Kondensation an den Strukturen, Zr-Oxidation je
  Kernknoten, 60 Rekombinatoren, gefilterte Druckentlastung, Leckage, qualitative Aktivität und Dosis.
- 10 Szenarien (Turbinenschnellschluss, Notstromfall, HKMP-Ausfall, Speisewasserverlust, Steuerstab-
  Fehlfahrt, kleines Leck, klemmendes DH-Abblaseventil, Heizrohrleck, 2F-Bruch, Station Blackout) mit
  Lernziel, typischem Ablauf, Handlungsschritten, Lauf-Anzeige und Auswertung (Kriterien + Zeitleiste aus dem
  Schichtbuch); freie Starts und frei aufschaltbare Störungen. Taste `N`.
- Leitstand-Bild „Notkühlung / SB“ (`F7`) mit Fließbild, 4 Strängen und allen neuen Bedienungen; 23 neue
  Meldungen (Gruppe „Sicherheitsbehälter“), Meldetableau verteilt die Spalten jetzt adaptiv; Schreiber-Vorlage
  „Sicherheit“ (SB-Druck, Hüllrohr, Leck, Einspeisung, RDB-Füllstand).
- 3D: Dampfstrahl an der Bruchstelle (beachtet Schnittebenen), Venting-Schwade am Kamin, Notkühl-Strömung
  aus den Simulationswerten.
- 11 neue Tests (`tests/safety.test.ts`), alle Szenarien headless geprüft. Bekannte Grenze: Spitzen-
  Hüllrohrtemperatur beim 2F-Bruch wird mangels Phasentrennung unterschätzt (dokumentiert in
  `docs/SOURCES.md` 5c und im Infopanel).

## Ergebnis M7 (Kurzfassung)

- Neuer Ausgangszustand „heiß unterkritisch“ (alle Bänke eingefahren, 1 657 ppm). Geführte Übung
  „Anfahren → Volllast“ mit 12 automatisch abgehakten Schritten, Hinweisen und Sprung ins Leitstand-Bild;
  der Fortschritt liegt im Anlagenzustand (Zurückspulen und Spielstände nehmen ihn mit), nach RESA beginnt
  die Checkliste von vorn.
- Stabsteuerung: Folgesteuerung S1–S4/L, Selbsthaltung mit Endlagen-Halt, Ausfahrsperre (Periode < 20 s,
  Hysterese bis 40 s). Stabregelung im unteren Leistungsbereich gedämpft (Gesamtdampf als Bezug,
  Periodenglied) – ohne das war das Anfahren nicht stabil machbar. AO-Meldung leistungsabhängig.
- Übungsmodus Geführt/Experte, 3 Schwierigkeitsgrade (Toleranzen, Zusatzstörungen Speisepumpe bzw.
  Kühlwasserpumpen, Punktefaktor); Bewertung Sicherheit/Stabilität/Effizienz aus deterministischen
  Kennwerten, live in der Lauf-Anzeige und als Auswertung mit Abzügen, auch für die Störfall-Szenarien.
- Lokale Rangliste (localStorage, beste 20 je Übung; Eintrag erst nach Erreichen des Ziels bzw. der
  Mindestdauer).
- Spielstände in IndexedDB (Zustand + Metadaten + Schichtbuch), Datei-Export/-Import `*.kkwsave.json` mit
  strenger Prüfung. `Strg+S` öffnet den Dialog.
- Tests: 9 neue (`tests/session.test.ts`, `tests/savegames.test.ts`), u. a. komplettes Anfahren bis Volllast
  headless; Browser-Test von Speichern → Export → Import → Laden. Hinweis: IndexedDB ist in der
  Test-Sandbox sehr langsam (≈ 2 s je Schreibvorgang auch auf leerer Seite); die Oberfläche zeigt daher
  „Speichere …/Lade …“ an.

## Ergebnis M8 (Kurzfassung)

- Sound: gemeinsamer WebAudio-Kontext (startet erst nach der ersten Nutzeraktion, keine Autoplay-Warnung),
  Meldehupe plus ortsabhängige Umgebungsgeräusche – Transformator (100 Hz), Turbosatz (Drehzahl-abhängige
  Tonhöhe, hörbares Auslaufen), Abblase-/Sicherheitsventile, Kühlturm, Diesel, HKMP und Leckstrahl im
  Sicherheitsbehälter, Lüftung, Wind/Regen. Abstandsdämpfung und Gebäudedämmung je Hörort; eigener Schalter
  „Umgebungsgeräusche“, Klanggraph wird beim Ausschalten abgebaut. Pegellogik als reine Funktion getestet.
- Barrierefreiheit: Hilfe-Dialog (`H`/`?`) mit allen Tastenkürzeln, Tastatur-Orbit, Dialoge mit Fokusfalle
  und Fokus-Rückgabe, `Esc` nur für den obersten Dialog, Szenen-Kürzel ruhen hinter Dialogen; Landmark,
  ARIA-Beschriftungen (auch übersetzt), `aria-pressed`, Alarme als `role=alert`, sichtbarer Fokus auf der
  3D-Fläche, Kontrast der unbeleuchteten Meldefenster auf ≥ 4,5 : 1 angehoben. axe-core: 0 Verstöße in
  Hauptansicht, Hilfe, Spielständen, Übungen und allen Leitstand-Bildern (DE und EN). „Reduzierte Bewegung“
  wirkt jetzt tatsächlich (war vorher nur als Einstellung vorhanden): keine Blink-/Gleitanimationen,
  Kamerafahrten springen; System-Vorgaben werden beim ersten Start übernommen; Seitenzoom erlaubt.
- Feinschliff: Werkzeugleiste ohne Zeilenumbruch im Englischen, übersetzte Tooltips, Schwierigkeitsauswahl
  mit Beschreibung statt überlanger Optionen, „Panels“ statt „Control“.
- Performance: Three.js als eigener Chunk (≈ 170 kB gzip, bleibt zwischen Versionen im Cache), App-Code
  ≈ 166 kB gzip; Cache-Header für Cloudflare (`public/_headers`).
- Deployment: `ci.yml` (Typen, Tests, Build bei Push/PR) und `deploy-pages.yml` (GitHub Pages, **nur manuell**);
  Anleitung für GitHub Pages und Cloudflare Pages in der README. Nichts wurde veröffentlicht.
- Doku: deutsche `README.md`, `docs/LICENSES.md`, `LICENSE` (MIT), Abschnitt 5e (Klang) in `docs/SOURCES.md`.

## Zusatz-Features (nach M8, in dieser Reihenfolge)

1. BE-Wechsel/Abbrand-Modus mit Kernbeladeplan
2. Dosisleistungs-Visualisierung & Strahlenschutzbereiche
3. (Sound ist bereits in M8)
4. Wiki/Lernmodus im Infopanel (Grundstock bereits ab M5)
5. SWR-Vergleich (vereinfacht)
6. Mobile/Gamepad/WebXR
7. Screenshot-/Replay-Export

## Risiken & Gegenmaßnahmen

| Risiko | Gegenmaßnahme |
|---|---|
| Steife Gleichungen (Punktkinetik, Druck) | implizite Verfahren, Subschritte, globaler Druck-Löser mit Bisektion als Rückfallebene |
| Zeitraffer ×1000 zu teuer | Tabellen-Stoffwerte, Allokationsfreiheit im Schritt, adaptive Schrittweite in ruhigen Phasen, Anzeige der tatsächlich erreichten Rate |
| Integrierte GPUs | Qualitätsstufen, Instancing, Draw-Call-Budget, FPS-Wächter mit Auto-Downgrade |
| Fehlende öffentliche Konvoi-Detaildaten | als Annahme kennzeichnen (docs/SOURCES.md), plausible Werte aus Vorgänger-/Vergleichsanlagen |
