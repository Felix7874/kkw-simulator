# KKW-Simulator „KKW Auenfeld“

Interaktiver 3D-Kernkraftwerk-Simulator im Browser: ein fiktiver Druckwasserreaktor mit 4 Schleifen
(an die deutsche Konvoi-Baulinie angelehnt, ≈ 3 850 MWth / 1 410 MWe brutto), mit physikalischem
Simulationskern, 2D-Leitstand, begehbarer 3D-Anlage, Störfall-Szenarien und geführtem Anfahren.

> ⚠ **Vereinfachte Bildungssimulation, nicht für reale Anlagen geeignet.**
> Die Anlage ist fiktiv. Werte und Verhalten sind plausibel, aber stark vereinfacht; jede Komponente nennt
> im Infofenster ihre Modellgrenzen, Quellen und Annahmen stehen in [`docs/SOURCES.md`](docs/SOURCES.md).

![Gesamtansicht der fiktiven Anlage mit Reaktorgebäude, Maschinenhaus und Kühlturm](docs/screenshot.jpg)

**100 % kostenlos und statisch:** keine Server, keine Konten, keine API-Schlüssel, kein Tracking. Alles läuft
im Browser; Einstellungen, Rangliste und Spielstände bleiben lokal (localStorage/IndexedDB). Alle Modelle,
Texturen und Klänge werden im Code erzeugt – es gibt keine fremden Assets (siehe
[`docs/LICENSES.md`](docs/LICENSES.md)).

## Was die Simulation kann

- **Reaktorphysik:** Punktkinetik mit 6 Gruppen verzögerter Neutronen, Reaktivitätsbilanz (Stäbe, Bor,
  Doppler, Moderator, Xenon/Samarium, Abbrand), Nachzerfallswärme, axiale und radiale Leistungsverteilung
  (193 Brennelemente), Brennstabtemperaturen, DNBR.
- **Thermohydraulik:** Primärkreis mit Druckhalter, 4 Hauptkühlmittelpumpen, 4 Dampferzeuger, Wasser-/Dampf-
  Stoffwerte nach IAPWS-IF97, Naturumlauf, Leckausströmung.
- **Sekundärseite und Netz:** Turbine, Generator mit Synchronisation, Kondensator/Kühlturm, Speisewasser,
  Umleitstation, Eigenbedarf, Inselbetrieb, 4 Notstromdiesel, Batterien.
- **Leittechnik und Schutz:** Stab-, Druck-, Füllstands-, Speisewasser- und Turbinenregelung, RESA mit
  allen Kriterien, Turbinenschnellschluss, Notkühlung (Druckspeicher, HD/ND), Sicherheitsbehälter mit H₂
  und gefilterter Druckentlastung, 81 Meldungen mit Quittierfolge.
- **Übungen:** geführtes Anfahren vom heißen, unterkritischen Zustand bis Volllast (12 Schritte mit Hinweisen)
  oder im Experten-Modus, 3 Schwierigkeitsgrade, Bewertung (Sicherheit/Stabilität/Effizienz), lokale Rangliste.
- **10 Störfälle** mit Lernziel, Ablauf und Auswertung: Turbinenschnellschluss, Notstromfall,
  Hauptkühlmittelpumpen-Ausfall, Speisewasserverlust, Steuerstab-Fehlfahrt, kleines Leck, klemmendes
  Druckhalter-Abblaseventil, Dampferzeuger-Heizrohrleck, großes Leck (2F-Bruch), Station Blackout.
- **Zeit:** Pause, Einzelschritt, Zeitraffer bis ×1000, 60 s zurückspulen; Spielstände speichern/laden und als
  Datei exportieren/importieren.

## Was man sieht und bedient

- **3D-Anlage** (Three.js): Reaktorgebäude mit Stahlkugel und Betonhülle, Reaktordruckbehälter mit Kern,
  Schleifen, Maschinenhaus, Kühlturm, Diesel, Schaltanlage; Tag/Nacht und Wetter. Orbit-, Flug- und
  Rundgang-Kamera, Touren, Foto-Modus.
- **Ansicht (`V`):** Röntgenblick, Schnittebenen bis zum einzelnen Brennstab, Explosionsansicht, Ebenen,
  Heatmaps (Leistung, Temperatur, Xenon, Dampfanteil), Strömungspartikel, Beschriftungen mit Live-Werten.
- **Leitstand (`L`, Bilder `F1`–`F9`):** Fließbild, Reaktor, Primärkreis, Speisewasser, Turbine, Elektrik,
  Sicherheit, Schreiber, Meldungen/Schichtbuch; Schalter mit Schutzklappe, Tipptasten. Zusätzlich eine
  begehbare 3D-Warte mit Live-Tafeln und -Bildschirmen.
- **Sound** (in den Einstellungen einschalten): Meldehupe und ortsabhängige Umgebungsgeräusche (Turbosatz,
  Transformator, Abblaseventile, Kühlturm, Diesel, Pumpen) – alles prozedural.
- **Barrierefreiheit:** vollständige Tastaturbedienung (Hilfe mit allen Kürzeln: `H`), Dialoge mit Fokusführung,
  Screenreader-Beschriftungen und Live-Regionen, Hochkontrast, reduzierte Bewegung, Sprache Deutsch/Englisch.
- **Qualitätsstufen** Low/Medium/High/Ultra mit automatischer Erkennung und Herabstufung bei zu wenig FPS.

Erste Schritte: Die Anlage startet bei Volllast. `L` öffnet den Leitstand, `N` die Übungen und Störfälle,
`H` die Hilfe.

## Lokal starten

Voraussetzungen: [Node.js](https://nodejs.org/) ≥ 22 und ein aktueller Browser mit WebGL2 (Chrome, Edge,
Firefox, Safari; die Selbsttests liefen mit Chromium).

```bash
npm ci
```

```bash
npm run dev
```

Danach <http://localhost:5173/> öffnen. Weitere Befehle:

| Befehl | Zweck |
|---|---|
| `npm test` | Tests des Simulationskerns, der Szenarien, der Spielstände und der Sound-Pegel (Vitest, ≈ 35 s) |
| `npm run typecheck` | strenge TypeScript-Prüfung |
| `npm run build` | statische Seite nach `dist/` |
| `npm run preview` | den Build lokal ansehen |

## Veröffentlichen (kostenlos)

Der Build ist eine rein statische Seite mit relativen Pfaden (`base: './'`). Er funktioniert deshalb in
einem Unterordner (GitHub Pages) genauso wie auf einer eigenen Domain (Cloudflare Pages).

### GitHub Pages

1. Auf GitHub ein (öffentliches) Repository anlegen und den Code hochladen:

   ```bash
   git remote add origin https://github.com/<benutzer>/<repository>.git
   ```

   ```bash
   git push -u origin main
   ```

2. Im Repository: **Settings → Pages → Build and deployment → Source: „GitHub Actions“**.
3. **Actions → „Deploy GitHub Pages“ → „Run workflow“.** Der Workflow
   ([`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)) testet, baut und
   veröffentlicht. Er startet **nur von Hand**, nie automatisch beim Push.
4. Die Seite liegt danach unter `https://<benutzer>.github.io/<repository>/`.

Unabhängig davon prüft [`.github/workflows/ci.yml`](.github/workflows/ci.yml) jeden Push und Pull Request
(Typen, Tests, Build), veröffentlicht aber nichts. GitHub Actions ist für öffentliche Repositories kostenlos.

### Cloudflare Pages

Ein kostenloses Cloudflare-Konto genügt (keine Zahlungsdaten nötig). Zwei Wege:

- **Mit Git-Anbindung:** Cloudflare-Dashboard → *Workers & Pages* → *Create* → *Pages* → Repository
  verbinden. Build-Befehl `npm run build`, Ausgabeverzeichnis `dist`, Umgebungsvariable
  `NODE_VERSION = 22`. Cloudflare baut dann bei jedem Push neu – wer das nicht möchte, schaltet in den
  Projekteinstellungen die automatischen Deployments ab.
- **Direkt hochladen:** lokal `npm run build`, dann im Dashboard *Upload assets* den Ordner `dist` hochladen
  oder per Kommandozeile:

  ```bash
  npx wrangler pages deploy dist --project-name kkw-simulator
  ```

`public/_headers` sorgt auf Cloudflare dafür, dass die gehashten Dateien unter `/assets/` lange im Cache bleiben.

## Projektaufbau

```
src/sim/       Simulationskern (läuft headless und im Web Worker, keine DOM-/Three.js-Abhängigkeit)
src/render/    3D: Engine, Qualitätsstufen, prozedurale Anlage, Visualisierungen, Kameras
src/ui/        HUD, Panels, 2D-Leitstand, Übungen, Spielstände, Hilfe
src/app/       App-Verdrahtung, Einstellungen, Übersetzungen, Schichtbuch, Rangliste, Spielstände
src/audio/     prozeduraler Sound (WebAudio)
tests/         Vitest
docs/          Quellen/Annahmen (SOURCES.md), Lizenzen (LICENSES.md)
```

Details: [`ARCHITECTURE.md`](ARCHITECTURE.md) (Aufbau, Datenfluss, Modelle) und
[`ROADMAP.md`](ROADMAP.md) (Meilensteine M1–M8 mit Ergebnissen).

## Modellgrenzen (Auswahl)

Ehrlich gesagt ist das hier kein Auslegungs- oder Schulungssimulator. Insbesondere:

- Kernphysik als Punktkinetik; die Leistungsform kommt aus 10 axialen Knoten × radialem Formfaktor statt
  aus einer 3D-Diffusionsrechnung. Keine Abbrandkarte je Brennelement, kein Brennstabversagen, keine
  Kernschmelze.
- Thermohydraulik mit wenigen Knoten und Mischungsansatz, keine 3D-Strömung. Sicherheitsbehälter als ein
  einziger Gasraum (keine Räume, keine Schichtung, keine H₂-Verbrennung); Aktivität und Dosis nur qualitativ.
- Leittechnik, Schutzkriterien und Grenzwerte sind plausibel gewählt, nicht die einer realen Anlage.
- Anfahren nur aus „heiß unterkritisch“ (kein Aufheizen, keine Kritikalitätsvorhersage).
- Klänge sind nicht kalibriert; Pegel und Ausbreitung sind grobe Näherungen.

Die vollständige Liste steht in [`docs/SOURCES.md`](docs/SOURCES.md) und im Infofenster jeder Komponente
(Reiter „Modellgrenzen“).

## Datenschutz

Die Seite lädt nichts nach und sendet nichts. Gespeichert wird nur im eigenen Browser: Einstellungen,
Rangliste und Spielername (localStorage) sowie Spielstände (IndexedDB). Exportierte Spielstände sind
JSON-Dateien auf dem eigenen Rechner.

## Lizenz

Code: MIT, siehe [`LICENSE`](LICENSE). Bibliotheken und Herkunft aller Bestandteile:
[`docs/LICENSES.md`](docs/LICENSES.md).
