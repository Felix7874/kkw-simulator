# Roadmap

Jeder Meilenstein endet lauffähig, selbst getestet (Dev-Server + Playwright-Screenshots + Konsole
+ Vitest) und mit einem Git-Commit.

| # | Meilenstein | Inhalt | Status |
|---|---|---|---|
| M1 | Projektgerüst, Szene, Kamera, Qualitätsstufen | Vite/TS/Three, Engine mit Post-Processing, Orbit-/Flug-/FPS-Kamera, Qualitätsstufen + Auto-Erkennung, i18n DE/EN, HUD-Grundgerüst, Hinweisbanner | ☑ |
| M2 | Anlagenmodell Rohbau | Gelände, Fluss, Himmel; Reaktorgebäude (Stahlkugel + Betonhülle), RDB mit Einbauten, 193 BE, Steuerstabantriebe, 4 Schleifen (DE, HKMP, Leitungen), Druckhalter + Abblasetank, Notkühlsystem, BE-Becken, Lademaschine; Maschinenhaus (HD/ND-Turbine, Generator, Kondensator, Speisewasser), Kühlturm, Notstromdiesel, Trafos, Schaltanlage, Freileitung, Leitwarte, Nebengebäude, Zaun; KKS-Beschriftungen | ☑ (KKS-Labels vorbereitet, Anzeige in M5) |
| M3 | Simulationskern + Tests | IF97, Punktkinetik, Reaktivität, Xe/Sm, Nachzerfall, Brennstab, Primärkreis + Druckhalter, DE, Sekundärseite, Turbine/Generator, Regelungen (Grundstock), Worker mit Zeitraffer/Pause/Schritt/Replay, Vitest | ☑ |
| M4 | Leitwarte & Bedienelemente | 2D-Leitstand mit Mimik, Instrumenten, Schaltern mit Schutzklappe, Annunciator mit Priorität/Quittierung/Blinken, Alarmliste, Schichtbuch, Bandschreiber; Steuerstäbe einzeln/Bank/Gruppe, Bor, Pumpen, Ventile, Turbine, Generator-Sync, Netzschalter, Diesel; 3D-Leitwarte mit Live-Bildschirmen | ◐ in Arbeit (siehe „Zwischenstand M4“) |
| M5 | Visualisierungen | X-Ray (stufenlos), Schnittebenen X/Y/Z inkl. BE-Detail bis Brennstab, Explosionsansicht mit Hover-Labels, Ebenen-Manager, Heatmaps (BE, Leitungen), Strömungspartikel, Neutronenfluss radial/axial, Void, Xenon; Komponenten-Infopanel; Fokusfahrten, Touren, Foto-Modus; Tag/Nacht & Wetter; Kühlturm-Dampf, Wasser, Tscherenkow-Bloom | ☐ |
| M6 | Sicherheitssysteme & Störfälle | RESA (alle Kriterien, Verriegelungen), STEW, Notkühlung, Frischdampf-Absperrung, Notstrom (Dieselstart, Lastaufschaltung), H₂-Rekombinatoren, Venting; Szenarien: Turbinenschnellschluss, Notstromfall, kleines/großes Leck, HKMP-Ausfall, DE-Heizrohrleck, Steuerstab-Fehlfahrt, Speisewasserverlust, Station Blackout – je mit Lernziel, Timeline, Auswertung | ☐ |
| M7 | Geführter Modus, Bewertung, Speichern/Laden | Anfahren (kalt/heiß → kritisch → Sync → Volllast) mit Checkliste, Experten-Modus, Schwierigkeitsgrade, Score (Sicherheit/Effizienz/Stabilität), lokales Ranking, IndexedDB-Spielstände, Datei-Export/-Import | ☐ |
| M8 | Polish, Performance, Sound, Barrierefreiheit, Deployment | Prozeduraler Sound, Tastaturbedienung/ARIA/Kontraste, Performance-Feinschliff, GitHub-Pages-Workflow (nicht ausgelöst), README | ☐ |

## Zwischenstand M4 (Arbeitsstand gesichert, Fortsetzung auf Zuruf)

Fertig und im Browser getestet (keine Konsolenfehler, 38 Vitest-Tests grün, Typecheck sauber):
- Elektrische Versorgung (Netz/Reservenetz/Inselbetrieb, 4 Notstromdiesel, Notstromschienen, Batterien),
  Turbinen-Lastabwurf mit Abfangventilen, Meldekatalog (58 Meldungen) mit ISA-18.1-Quittierfolge und Hupe.
- 2D-Leitstand mit 8 Bildern (Übersicht-Fließbild, Reaktor, Primärkreis, DE/Speisewasser, Turbine, Elektro,
  Schreiber, Meldungen/Schichtbuch), Bedienfenstern, Schutzklappen, Seitenleiste mit RESA/TUSA.
- Layout-Korrekturen: Meldefenster-Texte (max. 2 Zeilen), Fließbild-Beschriftungen, Titelzeile.
- Physik: Rückströmung durch abgeschaltete HKMP auf ≈ 30 % kalibriert (K_REV = 2,0), Pumpenauslauf mit
  Lagerreibung (Stillstand nach ≈ 2–3 min).
- 3D-Warte: Live-Wartentafeln (Meldetableau, Fließbild-Ausschnitte, Rundinstrumente, Linienschreiber) und
  13 Live-Bildschirme (controlRoomLive.ts); Anvisieren + [E]/Klick öffnet das passende Leitstand-Bild.

Offen (nächste Schritte):
1. Innenraum-Belichtung der 3D-Warte: Himmels-/Sonnenlicht im Innenraum dämpfen bzw. Belichtung anpassen,
   solange die Kamera in der Warte ist (derzeit stark überbelichtet), Tafel-Emissive nachjustieren.
2. Erneuter Screenshot-Test der 3D-Warte (DE/EN), Performance-Messung der Live-Tafeln.
3. Doku: ARCHITECTURE.md (Module electrical/alarms/leitstand/controlRoomLive), SOURCES.md (Elektromodell,
   Meldegrenzwerte, Quittierfolge, Turbinenregler/Abfangventile, HKMP-Rückströmung).
4. `npm run build`, M4-Abschluss-Commit, Status ☑.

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
