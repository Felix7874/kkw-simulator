# Quellen, Referenzwerte, Annahmen und Modellgrenzen

> **Vereinfachte Bildungssimulation, nicht für reale Anlagen geeignet.**
> Die simulierte Anlage „KKW Auenfeld“ ist **fiktiv**. Sie orientiert sich an der öffentlich
> beschriebenen deutschen Konvoi-Baulinie (Siemens/KWU, 4-Loop-DWR), ist aber keine Nachbildung
> einer realen Anlage. Wo öffentlich keine belastbaren Daten auffindbar waren, sind plausible
> Werte **als Annahme gekennzeichnet**.

Legende Spalte „Status“:
**Q** = durch die genannte Quelle gestützt · **Q~** = Quelle betrifft eine Vorgänger-/Schwesteranlage
oder nennt nur einen Näherungswert · **A** = Annahme (typischer Wert für große DWR, nicht verifiziert) ·
**K** = Kalibrierwert des Modells (so gewählt, dass das Modell den Referenzzustand trifft) ·
**D** = Darstellungsentscheidung (betrifft nur die Visualisierung, nicht die Simulation).

## 1. Recherchierte Quellen (Stand der Recherche: 08.12.2026)

| Kürzel | Quelle | Inhalt (verwendet) |
|---|---|---|
| [UM-BW] | Ministerium für Umwelt, Klima und Energiewirtschaft Baden-Württemberg, „Neckarwestheim GKN II – Daten der Anlage“ (Stand 17.05.2023), https://um.baden-wuerttemberg.de/de/umwelt-natur/kernenergie/kerntechnische-anlagen/kernkraftwerke-in-baden-wuerttemberg/neckarwestheim/neckarwestheim-gkn-ii/daten-der-anlage | 3.850 MWth, 1.440 MWe brutto, 1.310 MWe netto, 4 HKMP, 193 BE, 18×18 Stäbe, 61 Steuerelemente, UO₂ max. 4,4 % U-235, Hybridkühlturm |
| [WP-Konvoi] | Wikipedia (de), „Konvoi (Kernkraftwerk)“, Tabelle nach IAEO-PRIS (Stand 2010), https://de.wikipedia.org/wiki/Konvoi_(Kernkraftwerk) | Isar 2: 3.950/1.485/1.410 MW; Emsland: 3.850/1.406/1.335 MW; GKN 2: 3.850/1.400/1.310 MW; Kühlturmhöhen Isar 2 165 m, Emsland 152 m |
| [WP-Isar] | Wikipedia (de), „Kernkraftwerk Isar“, https://de.wikipedia.org/wiki/Kernkraftwerk_Isar | Isar 2: Naturzug-Nasskühlturm 165 m, Reaktorgebäude Stahlbeton > 1 m Wandstärke |
| [WP-GRA] | Wikipedia (de), „Kernkraftwerk Grafenrheinfeld“ (Vor-Konvoi), https://de.wikipedia.org/wiki/Kernkraftwerk_Grafenrheinfeld | RDB: Innendurchmesser 5 m, Höhe inkl. Stutzen 12,8 m, Wand 25 cm, ≈530 t; 193 BE, Brennstablänge 3,9 m, 103 t Brennstoff; 4 DE je 335 t, Ø 4,9 m, Höhe 21,3 m; Turbine 1 HD (65 bar Eintritt) + 2 ND, 1.500 min⁻¹, Abdampfdruck 0,088 bar; Kühltürme 143 m, Fuß-Ø 104 m, Austritt-Ø 64 m; 4 Notstromdiesel |
| [WP-BRO] | Wikipedia (en), „Brokdorf Nuclear Power Plant“ (Vor-Konvoi), https://en.wikipedia.org/wiki/Brokdorf_Nuclear_Power_Plant | 193 BE, 3.765 MWth, 103 t Schwermetall |
| [WP-KONVOI-EN] | Wikipedia (en), „Konvoi“, https://en.wikipedia.org/wiki/Konvoi | Konvoi = standardisierte KWU-DWR-Baulinie 1.300–1.400 MW („Baulinie 80“) |
| [BASE-C] | BASE, Glossar „Containment“, https://www.base.bund.de/shareddocs/glossareintraege/de/C/containment.html | Deutsche DWR: Stahlkugel ca. 56 m Ø, 30 mm Wand, umgeben von bis zu 2 m starker Stahlbetonhülle |
| [HÖHNE] | Höhne, Kliem: „Detailed Simulation of the Nominal Flow and Temperature Conditions in a Pre-Konvoi PWR Using Coupled CFD and Neutron Kinetics“, Fluids 5(3) 161 (2020), https://mdpi.com/2311-5521/5/3/161 | Massenstrom je Loop 4.910,5 kg/s, Kernmassenstrom 19.642 kg/s, RDB-Eintritt 293,8 °C, RDB-Druck 157 bar, mittlere Kernaufheizung ≈ 35 K, 193 BE |
| [KWB-SB] | RWE Power, Sicherheitsbericht Stilllegung und Abbau Biblis Block A (KWU-DWR, Vorgänger), Hessisches Ministerium (2021) | 4 Notstromdiesel im Nebenanlagengebäude, Druckhalter mit Abblasetank, vierfach redundante Flutbehälter, BE-Lagerbecken, Lademaschine, 3.517 MWth/1.200 MWe |
| [GKN1-SB] / Presse | Sicherheitsbericht GKN I (UM-BW) bzw. Presseberichte | Primärdruck „ca. 155–160 bar“, Sekundärseite „ca. 65 bar“, RDB-Eintritt ≈ 291 °C (GKN I) |
| [OSTI-SBLOCA] | „SB-LOCA beyond the design basis in a PWR“ (Siemens-Referenzanlage), https://www.osti.gov/etdeweb/servlets/purl/20241619 | 4 unabhängige HD-/ND-Einspeisestränge mit Einspeisung in heiße und kalte Stränge, Nachkühlung 4-strängig, **8 Druckspeicher (je Loop einer heiß- und einer kaltseitig)** |
| [Patent-RDB] | US-Patent 5204054 (allgemein, 1.300-MW-Anlage) | RDB ca. 12 m hoch, ≈5 m Innendurchmesser, ≈250 mm Wand, Auslegung 175 bar / ≈350 °C |
| [IF97] | IAPWS, „Revised Release on the IAPWS Industrial Formulation 1997 for the Thermodynamic Properties of Water and Steam“ (2007) | Gleichungen und Koeffizienten der Regionen 1, 2, 4, Verifikationswerte |
| [Keepin] | G. R. Keepin, T. F. Wimett, R. K. Zeigler, Phys. Rev. 107 (1957) 1044; Werte wie in Lamarsh/Baratta „Introduction to Nuclear Engineering“ tabelliert | 6 Gruppen verzögerter Neutronen U-235 (thermisch) |
| [WW] | K. Way, E. P. Wigner, Phys. Rev. 73 (1948) 1318; Form wie in Todreas/Kazimi bzw. Glasstone/Sesonske | Nachzerfallsleistung P/P₀ = 0,0622·[t^-0,2 − (t+T)^-0,2] |
| [Fink] | J. K. Fink, J. Nucl. Mater. 279 (2000) 1 | Wärmeleitfähigkeit UO₂ |
| [W-3] | L. S. Tong, W-3-CHF-Korrelation (SI-Form wie in Todreas/Kazimi, „Nuclear Systems I“) | Kritische Heizflächenbelastung, DNBR |
| [ISA-18.1] | ANSI/ISA-18.1-1979 (R2004), „Annunciator Sequences and Specifications“ (Norm, nicht im Volltext eingesehen; Folge-Kennungen wie in der Fachliteratur zitiert) | Quittierfolge „R“ (Ringback): kommend blinkt schnell + Hupe, quittiert Dauerlicht, gegangen blinkt langsam bis Rückstellen |
| [HP-HMI] | B. Hollifield, D. Oliver, I. Nimmo, E. Habibi: „The High Performance HMI Handbook“ (PAS, 2008); ANSI/ISA-101.01-2015 | Gestaltungsgrundsätze 2D-Leitstand: graue Grundgestaltung, Farbe nur für Abweichungen, analoge Bandanzeigen mit Normalbereich |
| [IEC 60073] | IEC 60073, „Basic and safety principles for man-machine interface – Coding principles for indicators and actuators“ (Norm, nicht im Volltext eingesehen) | Farbkodierung der Stellungsmelder auf den 3D-Wartentafeln (Schaltgeräte: rot = geschlossen/EIN, grün = offen/AUS) |

Nicht nutzbar (Zugriff verweigert/zu groß): Academia-Artikel „Konvoi PWR Core Model with TRACE and
SUBCHANFLOW“ (403), HZDR-Bericht ROCOM (Datei > 10 MB), Nucleopedia „KWU-Baulinie '80“ (403).

### Abgleich widersprüchlicher Werte
* **Thermische Leistung:** 3.850 MW (GKN II, Emsland – [UM-BW], [WP-Konvoi]) vs. 3.950 MW (Isar 2).
  Gewählt: **3.850 MWth** (offizielle Landesquelle).
* **Elektrische Leistung:** GKN II brutto 1.400 MW (PRIS 2010, [WP-Konvoi]) vs. 1.440 MW ([UM-BW], 2023,
  vermutlich nach Turbinen-Retrofit). Gewählt: **≈1.410 MWe brutto / ≈1.330 MWe netto** am Referenzpunkt
  (Wirkungsgrad brutto ≈ 36,6 %).
* **Primärdruck:** 155–160 bar je nach Quelle; [HÖHNE] 157 bar am RDB. Gewählt: **158 bar** Druckhalter-Sollwert
  (Vorgabe Auftrag, im Quellenband).
* **Kühlmitteltemperaturen:** RDB-Eintritt 293,8 °C [HÖHNE]; Aufheizung ≈ 35 K ⇒ Austritt ≈ 327 °C.
  Gewählt: **≈292 °C / ≈326 °C** (ergibt sich aus Leistung, Massenstrom und IF97).

## 2. Referenzwerte der fiktiven Anlage (Volllast)

| Größe | Wert im Modell | Status / Quelle |
|---|---|---|
| Thermische Reaktorleistung | 3.850 MW | Q [UM-BW] |
| El. Leistung brutto / netto | ≈1.410 / ≈1.330 MW | Q~ [WP-Konvoi], K (aus Turbinenmodell) |
| Brennelemente | 193, 18×18-24 (300 Brennstäbe, 24 Führungsrohre) | Q [UM-BW]; „-24“ Q~ (OSTI-Konferenzbeitrag zu Konvoi-BE) |
| Steuerelemente | 61, Ag-In-Cd (Absorber angenommen) | Q (Anzahl) [UM-BW]; Absorber A |
| Kernraster | 15×15-Raster ohne Ecken (Zeilenbreiten 7,11,13,13,15×7,13,13,11,7 = 193) | A (geometrisch notwendig) |
| Aktive Kernhöhe | 3,90 m | Q~ (Brennstablänge 3,9 m [WP-GRA]) |
| Brennstab Ø / Hülle / Pellet-Ø | 9,50 / 0,64 / 8,05 mm | A |
| Schwermetallmasse | 103 t | Q~ [WP-GRA], [WP-BRO] |
| Anreicherung | bis 4,4 % U-235 | Q [UM-BW] |
| Primärdruck (Sollwert) | 158 bar | Q~ |
| Kernmassenstrom | 4 × 4.910 kg/s ≈ 19.640 kg/s | Q~ [HÖHNE] |
| RDB-Eintritt / -Austritt | ≈292 / ≈326 °C | Q~ [HÖHNE], K |
| RDB Innen-Ø / Wand / Höhe | 5,0 m / 0,25 m / ≈12,8 m | Q~ [WP-GRA], [Patent-RDB] |
| Auslegungsdruck Primärkreis | 175 bar | Q~ [Patent-RDB] |
| Primärkreisvolumen (inkl. DH) | ≈ 340 m³ (Schleifen/RDB 275 m³ + DH 65 m³) | A |
| Druckhalter Volumen / Heizleistung | 65 m³ / 2,3 MW (Grund- und Zusatzheizer) | A |
| Druckhalter-Abblasetank | 40 m³ | A |
| HKMP | 4, ≈ 1.490 min⁻¹, Förderhöhe ≈ 95 m, ≈ 8,5 MW Wellenleistung je Pumpe, Auslauf auf halbe Drehzahl ≈ 15 s | A |
| Dampferzeuger | 4 U-Rohr-DE, je ≈ 962 MW; Höhe 21,3 m, Ø 4,9 m | Q~ (Abmessungen [WP-GRA]); Leistung K |
| Frischdampfdruck | ≈ 64 bar (Volllast), ≈ 76 bar (Nulllast, Sättigung bei 291 °C) | Q~ (Auftrag, [GKN1-SB] „ca. 65 bar“), Nulllast K |
| Frischdampfmassenstrom | ≈ 2.150 kg/s gesamt | K (Energiebilanz) |
| Speisewassertemperatur | 218 °C (Volllast) | A |
| Mittlere Kühlmitteltemperatur (Programm) | 291 °C (0 %) → 309 °C (100 %), linear | A |
| Turbine | 1 HD + 3 ND (zweiflutig), 1.500 min⁻¹ (4-poliger Generator, 50 Hz) | Q~ (1.500 min⁻¹ [WP-GRA]); Gehäusezahl A (GRA hat 2 ND) |
| Kondensatordruck | ≈ 0,05–0,09 bar (Modell: 0,054 bar bei 15 °C Kühlwasser; abhängig von Kühlwasser/Wetter) | Q~ [WP-GRA] 0,088 bar, K |
| Kühlturm | Naturzug-Nasskühlturm, 165 m hoch, Fuß-Ø 110 m | Q~ [WP-Isar]; Ø A |
| Sicherheitsbehälter | Stahlkugel 56 m Ø, 30 mm; Stahlbetonhülle bis 2 m | Q [BASE-C] |
| Freies Containmentvolumen | ≈ 70.000 m³ | A |
| Containment-Auslegungsdruck | 5,3 bar Überdruck | A |
| Notkühlung | 4 Stränge HD-Sicherheitseinspeisung (Nullförderhöhe ≈ 110 bar) + ND/Nachkühlung (≈ 10 bar), Einspeisung heiß- und kaltseitig; 8 Druckspeicher (≈ 25 bar, je 30 m³ Wasser); 4 Flutbehälter (je 400 m³, 2.200 ppm) | Q (Struktur [OSTI-SBLOCA], [KWB-SB]); Zahlenwerte A |
| Notstrom | 4 Notstromdiesel (je ≈ 7 MW) + 4 Notstandsdiesel (je ≈ 1,5 MW), Startzeit ≈ 10 s | Q~ (4 Diesel [WP-GRA], [KWB-SB]); Notstandsdiesel und Werte A |
| Notspeisesystem | 4 dieselbetriebene Notspeisepumpen je ≈ 25 kg/s | A |
| Sicherheitsbehälter-Sprühsystem | **in deutschen KWU-DWR nach unserem Kenntnisstand nicht vorhanden**; im Simulator als optionales, klar gekennzeichnetes Lernsystem | A |
| H₂-Rekombinatoren / gefilterte Druckentlastung | vorhanden (passive autokatalytische Rekombinatoren, Venting) | A (in deutschen Anlagen nachgerüstet; Kapazitäten A) |

## 3. Kernphysik-Daten

| Größe | Wert | Status |
|---|---|---|
| Verzögerte Neutronen β_i (U-235 thermisch) | 0,000215 · 0,001424 · 0,001274 · 0,002568 · 0,000748 · 0,000273 (Σ 0,0065) | Q [Keepin] |
| Zerfallskonstanten λ_i | 0,0124 · 0,0305 · 0,111 · 0,301 · 1,14 · 3,01 s⁻¹ | Q [Keepin] |
| β_eff im Modell | 0,0060 (Gruppenanteile proportional skaliert; berücksichtigt Pu-Anteil Zyklusmitte) | A |
| Prompte Generationszeit Λ | 2,0·10⁻⁵ s | A |
| Doppler-Rückwirkung | ρ_D = −A·(√T_f − √T_f,ref), A so, dass ≈ −2,8 pcm/K bei Volllast | A |
| Moderatordichte-Koeffizient | α_W(C) = 32,5 − 0,0104·C pcm/(kg/m³), zusammen mit dem Bordichte-Effekt (−8,5·C·ρ/ρ_ref) effektiv 32,5 − 0,0225·C ⇒ MTK ≈ −70 pcm/K bei 0 ppm, ≈ −7 pcm/K bei 1.300 ppm (310 °C) | A |
| Borwirksamkeit | −8,5 pcm/ppm (heiß), skaliert mit Wasserdichte | A |
| Gesamtwert Steuerelemente | ≈ −9.500 pcm (alle 61 eingefahren, heiß) | A |
| Stabwert-Verlauf | S-Kurve ρ(z) = W·[z/H − sin(2πz/H)/(2π)] | A (Standard-Näherung) |
| I-135: Ausbeute / λ | 0,0639 / 2,93·10⁻⁵ s⁻¹ (T½ = 6,57 h) | Q (Standardwerte) |
| Xe-135: dir. Ausbeute / λ / σ_a | 0,00237 / 2,09·10⁻⁵ s⁻¹ (T½ = 9,14 h) / 2,65·10⁻¹⁸ cm² | Q (Standardwerte) |
| Pm-149 / Sm-149 | Ausbeute 0,0113, λ_Pm = 3,63·10⁻⁶ s⁻¹; σ_a,Sm = 4,1·10⁻²⁰ cm² | Q (Standardwerte) |
| Thermischer Neutronenfluss Volllast | 3,0·10¹³ cm⁻²s⁻¹ (Kern-Mittel) | A |
| Abbrand-Reaktivitätsverlust | kritische Borkonzentration ≈ 1.300 ppm (BOC, HFP, Xe-Gleichgewicht) → 0 ppm am Zyklusende (≈ 12.000 MWd/tSM) | A |
| Nachzerfallswärme | Summe von 11 Exponentialtermen (Σα ≈ 0,0786 bei unendlicher Betriebszeit), Least-Squares-Fit an Way-Wigner, max. Abweichung ≈ 0,7 % zwischen 1 s und 10⁶ s (T_Betrieb = 1 Jahr, siehe `tests/decayHeat.test.ts`) | Q [WW] + K |

### 3a. Kalibrierung des Modells (automatisch beim Start, `src/sim/init.ts`)

Beim Start wird das Modell einmalig so kalibriert, dass der Volllastpunkt exakt getroffen wird. Die
Ergebnisse sind **keine** recherchierten Anlagendaten, sondern Modellparameter (Status K):

| Parameter | Kalibrierziel | Ergebnis |
|---|---|---|
| UA der Dampferzeuger | Frischdampfdruck 64 bar bei 3.850 MW und T_mittel 309 °C | UA per Bisektion (Primärseiten-Widerstandsanteil 0,4 angenommen) |
| Strömungsbeiwerte K_Schleife / K_Kern | 55 % / 45 % des Pumpen-Förderdrucks, Nennmassenstrom 4.910 kg/s je Schleife | – |
| T_f,ref, ρ_W,ref | Doppler-/Moderator-Referenz = Volllastzustand | 618 K (effektive Brennstofftemperatur nach Rowlands), 702 kg/m³ |
| ρ_0 (Überschussreaktivität) | kritisch bei 1.300 ppm, BOC, Xe/Sm-Gleichgewicht, D-Bank 8 % eingefahren | ≈ 14.370 pcm |
| Turbinen-Schluckfähigkeit K_T | Ventilhub 0,90 bei Volllast | – |
| Spez. Arbeit der Turbine | 1.410 MW brutto | Wirkungsgrad brutto 36,6 % |

Volllast-Ergebnis nach Kalibrierung (Test `tests/plant.test.ts`): T_heiß 326,1 °C, T_kalt 291,9 °C,
Frischdampf 2.099 kg/s, F_Q 1,93, F_ΔH 1,52, AO −8 %, min. DNBR 3,46, max. Brennstoffzentraltemperatur
≈ 1.390 °C, Xe ≈ −2.730 pcm, Sm ≈ −580 pcm.

### 3b. Leistungsform (fiktiver Kernbeladeplan)

* Axial: 1-Gruppen-Diffusion, 10 Knoten, D = 1,3 cm, Σ_a = 0,02 cm⁻¹, Extrapolationslänge 12 cm.
* Radial: 1-Gruppen-Diffusion auf 193 BE; Beladung „low leakage“ angenähert durch einen Abbrandgradienten
  (frische BE innen/außen gemischt, fiktiv) und einen Glättungsterm (LOAD_FLAT = 0,08). Ergebnis F_xy ≈ 1,43.
* Lokale Reaktivitätsbeiträge: Stäbe (C_AX_ROD = 1,5, C_RAD_ROD = 0,15), Xe/Sm, Moderator, Doppler,
  axialer Abbrand. Alle diese Faktoren sind **Annahmen**, so gewählt, dass typische Formfaktoren entstehen.

## 4. Stoffwerte Wasser/Dampf

* IAPWS-IF97 Region 1 (Flüssigkeit), Region 2 (Dampf), Region 4 (Sättigungslinie) **exakt** nach [IF97],
  gegen die offiziellen Verifikationstabellen getestet (`tests/if97.test.ts`).
* **Nicht implementiert:** Region 3 (nahe kritischer Punkt, p > 165,3 bar und T > 623 K) und Region 5.
  Oberhalb von 165 bar werden die Regionen 1 und 2 extrapoliert (Fehler im Bereich weniger Prozent bis
  ≈ 190 bar). Das betrifft nur Drucktransienten oberhalb der Abblaseventil-Ansprechdrücke.
* Zur Laufzeit: vorberechnete Tabellen v(p,h), T(p,h) für Flüssigkeit und Dampf (inkl. metastabiler
  Fortsetzung zur glatten Interpolation), Sättigungstabelle über p; Zweiphasengebiet exakt per Hebelregel.

## 5. Vereinfachungen (Auswahl, vollständige Liste auch im Infopanel „Modellgrenzen“)

1. **Neutronik:** Punktkinetik für die Amplitude, Leistungsform quasistatisch aus 1D-axialer und 2D-radialer
   Ein-Gruppen-Diffusion (Synthese, keine echte 3D-Nodalmethode, keine Zwei-Gruppen-Rechnung).
   Reaktivitätskoeffizienten sind konstante bzw. einfache Funktionen, nicht aus Wirkungsquerschnitten berechnet.
2. **Thermohydraulik:** ein einheitlicher Systemdruck im Primärkreis (keine Druckverluste in der Druckbilanz),
   homogenes Gleichgewichts-Zweiphasenmodell (kein Schlupf, keine thermische Nichtgleichgewichtsphase),
   Druckhalter im thermodynamischen Gleichgewicht, ein mittlerer Kernkanal + rechnerischer Heißkanal.
3. **Kernfreilegung** bei Kühlmittelverlust ergibt sich aus dem homogenen Zweiphasenmodell (kein Schlupf, keine
   Phasentrennung im Kern): der Kern „schäumt“ statt freizufallen, der RDB-Füllstand ist ein kollabierter
   Füllstand aus der Inventarbilanz. Keine Mehrdimensionalität, keine Reflutungsphänomene (Quench-Front,
   Wassermitriss). Hüllrohrtemperaturen oberhalb ≈ 1.200 °C werden als „Kernschaden“ gewertet; Kernschmelze und
   Verlagerung werden nicht modelliert (Brennstofftemperatur auf den UO₂-Schmelzpunkt begrenzt). Details und
   Folgen siehe Abschnitt 5c.
4. **Leckausströmung:** unterkühlt nach Bernoulli, zweiphasig über eine vereinfachte kritische Ausströmung
   (HEM-artige Näherung), nicht Moody/Henry-Fauske im Detail (Werte in Abschnitt 5c).
5. **Dampferzeuger:** je ein Gleichgewichtsknoten Sekundärseite, UA-Wärmeübergang aus Auslegungspunkt,
   Schwell-/Schrumpfeffekt als empirischer Zusatzterm.
6. **Turbine/Generator:** Durchsatz ∝ Ventilhub × Druck, effektives Enthalpiegefälle, Verzögerungsglieder für
   HD/Zwischenüberhitzer/ND; Netz als starres Netz mit Polradwinkel-Gleichung.
7. **Regelungen und Reaktorschutz** sind an typische KWU-Konzepte angelehnt (Leistung folgt Turbine,
   Kühlmitteltemperatur-Programm, Leistungsbegrenzung, Steuerstabeinwurf), Grenzwerte und Verzögerungen
   sind **Annahmen**. Bankbezeichnungen und Gruppeneinteilung der Steuerelemente sind fiktiv.
8. **Elektrik:** Lastfluss nicht berechnet, nur Verfügbarkeitslogik der Schienen + Generatorleistung
   (Details siehe Abschnitt 5a).
9. **Containment:** ein Knoten (Luft + Dampf + H₂, Dalton), Wärmesenken als Einknotenmodell (Abschnitt 5c).
10. **Aktivität und Dosis:** relative, qualitative Lernwerte (keine Nuklidbilanz, keine Strahlungstransport- oder
    Ausbreitungsrechnung).
11. **Kritische Wärmestromdichte:** W-3-Korrelation (SI nach Todreas/Kazimi), Eingangsgrößen auf ihren
    Gültigkeitsbereich begrenzt, bei kleinen Massenströmen mit √(G/1356) abgemindert – außerhalb des
    Gültigkeitsbereichs nur qualitativ.
12. **Druckhalter und Dampferzeuger** sind Gleichgewichtsbehälter (M, U, V ⇒ p); der Druckhalter-Wärmeverlust
    (150 kW) und die Heizer-Proportionalgruppe ergeben eine kleine bleibende Regelabweichung (≈ +0,4 bar).
13. **Drosselungen** (Frischdampfleitung, Ventile) isenthalp, Turbine mit effektivem Enthalpiegefälle statt
    Dampfzustandsverlauf; Zwischenüberhitzer und Vorwärmstrecke nicht einzeln modelliert (Speisewassertemperatur
    als lastabhängige Verzögerung).
14. **Nach Turbinenschnellschluss** fährt die Stabregelung über die T_mittel-Abweichung den Reaktor auf
    Teillast/Nullast, die Umleitstation übernimmt die Wärme. Eine echte Leistungsbegrenzung (LEBEGRA) mit
    Stufenkonzept ist nicht modelliert.
15. **Brennstab:** 5 radiale Knoten (4 Pellet + Hülle), Wärmeleitfähigkeit UO₂ nach Fink, Spaltleitwert konstant,
    kein Abbrandeinfluss auf Wärmeleitfähigkeit, keine Hüllrohr-Oxidation/Verformung.
16. **KKS-Kennzeichen** an Bauteilen sind an die Systematik angelehnt, aber vereinfacht und fiktiv.
17. **HKMP-Rückströmung:** Eine abgeschaltete Hauptkühlmittelpumpe wird von den laufenden Schleifen rückwärts
    durchströmt; eine Rücklaufsperre ist nicht modelliert. Die Pumpenkennlinie hat für Rückströmung einen
    erhöhten Widerstandsbeiwert (K_REV = 2,0 statt 0,35), kalibriert auf ≈ 30 % Rückströmung in der
    abgeschalteten Schleife und ≈ 75 % Kerndurchsatz im 3-Pumpen-Betrieb (Größenordnung für 4-Loop-DWR,
    **Annahme**). Der Pumpenauslauf folgt s = 1/(1 + t/τ) mit τ = 15 s (hydraulisches Moment ∝ s²) plus
    Lager-/Dichtungsreibung unterhalb 25 % Drehzahl (Stillstand nach ≈ 2–3 min, **Annahme**).

## 5a. Leittechnik, Elektrik und Meldungen (M4) – Annahmen

**Elektrische Versorgung** (`src/sim/electrical/electrical.ts`, reine Verfügbarkeitslogik):

| Größe | Wert | Anmerkung |
|---|---|---|
| Eigenbedarf bei Volllast | 75 MW | ≈ 5 % der Bruttoleistung (Größenordnung KWU-DWR) |
| Eigenbedarf im Inselbetrieb | 75 MW · (0,3 + 0,7 · min(1, n + 0,2)) | sinkt mit der Reaktorleistung |
| Zulässiges Drehzahlband Inselbetrieb | 0,94 … 1,08 (relativ) | außerhalb: Eigenbedarf spannungslos |
| Dieselstartzeit bis Lastübernahme | 10 s | Annahme; reale Anlagen ≈ 10–15 s |
| Batterieentladung / -ladung | 2 h / 8 h | Annahme |
| Verbraucher an Notstromschienen | Volumenregelpumpen, DH-Zusatzheizer, Borsäure-Einspeisung, DH-Entnahme | in M6 zusätzlich Not-/Nachkühlpumpen |

Bei Unterspannung des Eigenbedarfs lösen HKMP, Haupt-Speisepumpen, Kühlwasser- und Vakuumpumpen aus und
müssen nach Spannungswiederkehr von Hand wieder eingeschaltet werden (keine automatische Lastaufschaltung).

**Turbinenregelung beim Lastabwurf:** Drehzahl-PI-Regler (K_p = 20 ≙ 5 % Statik, K_i = 2 1/s), Schnellschluss
der Stellventile und Abfangventile vor den ND-Teilen bei Lastabwurf (Generatorschalter AUS bei laufender
Turbine), Integrator-Rücksetzung beim Öffnen des Generatorschalters. Ergebnis im Test: Lastabwurf auf
Eigenbedarf ohne RESA, Überdrehzahl ≤ 8 %. Beim Hochlauf mit automatischer Synchronisation schwingt die
Drehzahl um ≈ 1 % über (akzeptiert, reale Turbinenregler erreichen < 0,5 %).

**Meldungen** (`src/sim/alarms/`, 58 Meldungen, Priorität 1 = Gefahr/rot, 2 = Störung/gelb, 3 = Betrieb/weiß).
Ausgewählte Grenzwerte (alle **Annahmen**, an üblichen Auslegungsabständen zum Schutzgrenzwert orientiert):

| Meldung | Grenzwert |
|---|---|
| Leistung hoch | n > 103 % |
| Periode kurz | 0 < T < 20 s |
| DNBR niedrig | MDNBR < 1,6 (bei n > 5 %) |
| BS-Temperatur hoch | T_max > 1.800 °C |
| Axiale / radiale Schieflast | \|AO\| > 10 % bzw. Quadranten-Schieflast > 2 % |
| D-Bank Einfahrgrenze | D-Bank > 60 % eingefahren (Leistungsbetrieb) |
| DH-Druck hoch / niedrig | > 163 bar / < 152 bar |
| DH-Füllstand hoch / niedrig | > 75 % / < 20 % |
| T-mittel-Abweichung | \|T_m − T_soll\| > 3 K |
| Unterkühlung niedrig | < 15 K |
| Kühlmitteldurchsatz | < 90 % des Nenndurchsatzes (bei n > 5 %) |
| T heiß hoch | > 332 °C |
| Abblasebehälter Druck hoch | > 3 bar |
| DE-Füllstand niedrig / hoch / Abweichung | < 35 % / > 75 % / > 10 % vom Sollwert (Schmalbereich) |
| FD-Druck hoch / niedrig | > 80 bar / < 55 bar |
| Überdrehzahl | > 105 % |
| Kondensatorvakuum schlecht | > 150 mbar (bei laufender Turbine) |
| Batterie | Ladezustand < 50 % |

**Quittierfolge:** angelehnt an ISA-18.1, Folge „R“ (mit Rückmeldung): kommend = schnelles Blinken + Hupe,
quittiert = Dauerlicht, gegangen nach Quittierung = langsames Blinken bis „Rückstellen“, gegangen vor
Quittierung = weiter schnelles Blinken. Der Quittierzustand ist reine Bedienoberfläche, nicht Teil der
Simulation (Spielstände enthalten ihn nicht). Meldungen, die beim Laden schon anstehen, gelten als quittiert.

**Gestaltung:** 2D-Leitstand nach dem High-Performance-HMI-Ansatz (ISA-101, Hollifield et al.: graue
Grundgestaltung, Farbe nur für Abweichungen und Meldungen). Die 3D-Wartentafeln sind dagegen an ältere
KWU-Mosaiktafeln angelehnt; Stellungsmelder nach IEC 60073 für Schaltgeräte: rot = EIN/AUF, grün = AUS/ZU.
Der Aufbau (Tafelsegmente, Pulte, Schichtleiterplatz) ist eine freie Gestaltung, keine Nachbildung einer
realen Warte.

## 5c. Sicherheitssysteme und Störfälle (M6) – Annahmen

Umsetzung: `src/sim/safety/breaks.ts`, `eccs.ts`, `containment.ts`, `src/sim/scenarios.ts`.
Öffentlich belastbare Detaildaten der Konvoi-Sicherheitssysteme waren nicht auffindbar; die Werte sind
**Größenordnungen für große KWU-DWR** und für die Lernziele gewählt.

**Lecks und Ausströmung**

| Größe | Wert | Status |
|---|---|---|
| Kleines Leck (Szenario) | 25 cm² im kalten Strang Loop 1 | A |
| Großes Leck (2F-Bruch) | 0,88 m² = 2 × Querschnitt einer HKM-Leitung mit ≈ 750 mm Innendurchmesser | A |
| Heizrohrleck (2F-Bruch eines Heizrohrs) | 2 × 3,0 cm² (Rohr-Innendurchmesser ≈ 19,6 mm) | A |
| Ausflussbeiwert | 0,61 (scharfkantige Öffnung) | A |
| unterkühlt | G = C_D·√(2ρΔp) | Lehrbuchform |
| gesättigt (kritisch) | G = 16.000 kg/(m²·s)·(p/7 MPa)^0,6, Dampf G = 0,667·√(pρ), Mischung über Dampfgehalt; nach oben durch die unterkritische Ausströmung gegen den Gegendruck begrenzt | A (Größenordnung HEM-Grenzmassenstromdichte) |
| Gegendruck | Druck im Sicherheitsbehälter; fällt der Primärdruck darunter, strömt Gas zurück (Primärkreis bleibt ≥ SB-Druck) | Modellannahme |
| Abblasebehälter | Berstscheibe öffnet ⇒ Ausströmung des Druckhalter-Abblasestroms in den SB | A |

**Not- und Nachkühlsystem** (4 Stränge, im Modell je Strang ein Druckspeicher, eine HD- und eine ND-Pumpe)

| Größe | Wert | Status |
|---|---|---|
| Notkühlkriterien | p < 110 bar **und** DH-Füllstand < 20 %, **oder** p < 90 bar, **oder** SB-Druck > 30 mbar Ü | A (angelehnt an KWU-Konzept) |
| Folgeaktionen | RESA, TUSA, Gebäudeabschluss, Start der Notstromdiesel, automatisches Teilabfahren der Sekundärseite mit 100 K/h, HKMP-Abschaltung bei Unterkühlung < 10 K | A |
| Teilabfahren | Sollwert der FD-Abblase-/Umleitregelung = Sättigungsdruck einer mit 100 K/h sinkenden Temperatur, Ende bei 20 bar | A (Zielwert bewusst tief gewählt, damit ND-Einspeisung erreicht wird) |
| Druckspeicher | real 8 (je Loop heiß- und kaltseitig) [OSTI-SBLOCA]; Modell 4 Stränge je 60 t Wasser, 30 m³ Gas, 25 bar, adiabat γ = 1,3, C_D·A = 0,02 m², Rückschlag: Einspeisung nur bei p_Speicher > p_RCS | Q~ (Anordnung) / A (Werte) |
| HD-Sicherheitseinspeisung | 4 × 25 kg/s, linear bis Nullförderung bei 110 bar | A |
| ND-Einspeisung/Nachkühlung | 4 × 220 kg/s, linear bis Nullförderung bei 10 bar | A |
| Flutbehälter | 4 × 400 t, 2.200 ppm Bor, 30 °C [KWB-SB: vierfach redundant] | Q~ (Anzahl) / A (Werte) |
| Sumpfumschaltung | wenn Flutbehälter < 5 %; Sumpfwasser über Nachkühler (Wirkungsgrad 0,6 gegen 30 °C) | A |
| Einspeiseorte | kaltseitig in den Ringraum mit Durchströmung Ringraum → Kern → oberes Plenum, heißseitig ins obere Plenum | Modellannahme |
| Notspeisesystem | eigene Notspeise-Diesel (unabhängig von den Notstromdieseln), Füllstandsführung über die DE-Schmalbereichsmessung | A |
| Mobile DE-Bespeisung | 24 kg/s gesamt, sobald der DE-Druck < 12 bar ist | A |
| Instandsetzung Notstromdiesel (Szenario) | frühestens 30 min nach dem Ausfall | D (didaktisch) |

**Sicherheitsbehälter**

| Größe | Wert | Status |
|---|---|---|
| Freies Volumen | 70.000 m³ (Stahlkugel ≈ 56 m Ø [BASE-C]) | Q~ (Kugel) / A (Volumen) |
| Auslegungsdruck | 5,3 bar Ü (6,3 bar abs.) | A |
| Wärmesenken | ein Knoten: 1,2·10⁷ kJ/K, 60.000 m²; Naturkonvektion 6 W/(m²·K), Kondensation nach Uchida h = 380·(m_Dampf/m_Luft)^0,7 W/(m²·K), begrenzt auf 1,5 kW/(m²·K); Abgabe an den Ringspalt 40 kW/K | Uchida (Literaturform, nicht im Original eingesehen) / A |
| Kontrollrechnung | 100 t Sattdampf in den SB ⇒ ≈ 4,6 bar abs., ≈ 190 °C ohne Wärmesenken (Handrechnung, Test `safety.test.ts`) | geprüft |
| Zirkon im Kern | 23 t; H₂-Ausbeute 4,03/91,2 kg H₂ je kg Zr | A |
| Zr-Oxidation | parabolisch, k = 9,4·exp(−20.100 K/T) (Anteil²/s), je axialer Kernknoten ab 850 °C; E/R in der Größenordnung von Cathcart-Pawel (≈ 167 kJ/mol), Vorfaktor kalibriert auf ≈ 12 % Oxidation nach 600 s bei 1.200 °C | Q~ (E/R, aus der Literatur bekannt, nicht im Original eingesehen) / K |
| Rekombinatoren | 60 Stück, je ≈ 5 kg/h H₂ bei 4 Vol.-%, Start ab 1 Vol.-%, linear in der Konzentration | A |
| Untere Zündgrenze H₂ | 4 Vol.-% (Meldung, Bewertungskriterium); Verbrennung wird nicht simuliert | allgemein bekannt |
| Gefilterte Druckentlastung | 12 kg/s bei Auslegungsdruck (∝ √Überdruck), Rückhaltung luftgetragener Aktivität Faktor 0,02 | A (qualitativ) |
| Leckage | 0,25 Vol.-%/d bei Auslegungsdruck (∝ Überdruck) | A |
| Aktivität | relative Größe: Eintrag ∝ Leckmasse/Primärkreismasse × Faktor (1 + 50·Hüllrohrschaden + 5.000·Kernschaden); Abbau mit τ = 6 h; Dosisleistung SB = 0,005 + 40·Aktivität mSv/h, Zaun = 10⁻⁴ + 2·Freisetzung mSv/h | D (qualitative Lernwerte, nicht für Strahlenschutzaussagen) |
| UO₂-Schmelzpunkt | Brennstofftemperatur auf 2.850 °C begrenzt (keine Schmelz-/Verlagerungsmodellierung) | A |

**Szenarien und Auswertung** (Start nach 20 s Vorlauf aus definiertem Ausgangszustand; deterministisch)

| Kriterium | Grenze | Status |
|---|---|---|
| max. Hüllrohrtemperatur | ≤ 1.200 °C | A (übliches Akzeptanzkriterium für Kühlmittelverluststörfälle, hier didaktisch) |
| min. DNBR | ≥ 1,3 | A |
| max. Primärdruck | ≤ 175 bar (Auslegung [Patent-RDB]) | Q~ |
| max. SB-Druck | ≤ 6,3 bar abs. | A |
| max. H₂ | < 4 Vol.-% | s. o. |
| Freisetzung | < 10⁻⁴ (relativ) | D |
| FD-Sicherheitsventile | < 120 s offen | D |
| Endzustand „stabil“ | Unterkühlung > 10 K, RDB-Füllstand > 90 %, Hüllrohr < 400 °C | D |
| Wärmesenke (Station Blackout) | Hüllrohr < 400 °C, RDB-Füllstand > 80 % | D |

Ergebnisse der Prüfläufe (headless, ohne Bedienhandlung):
* **Kleines Leck 25 cm²:** Notkühlsignal nach ≈ 12 s über SB-Druck > 30 mbar, HD fördert ≈ 65–80 kg/s,
  Teilabfahren ≈ 94 K/h, Hüllrohr bleibt im Bereich der Kühlmitteltemperatur.
* **2F-Bruch:** Druckentlastung in ≈ 20 s, Druckspeicher unter 25 bar, ND unter 10 bar, Wiederauffüllung
  ≈ 60 s, SB-Spitzendruck ≈ 4 bar abs.
* **Heizrohrleck:** ≈ 42 kg/s, RESA nach ≈ 14 min über DH-Füllstand, Notkühlsignal kurz danach.
* **Station Blackout** (inkl. Notspeise-Diesel): DE ausgedampft nach ≈ 2 h, Kernfreilegung nach ≈ 3,3 h,
  Hüllrohr > 1.200 °C nach ≈ 4 h, H₂ ≈ 11 Vol.-% ohne Gegenmaßnahmen (mobile Bespeisung verhindert das).
* **Speisewasserverlust:** RESA nach ≈ 27 s, Notspeisung hält ≈ 55 % DE-Füllstand.
* **Klemmendes DH-Abblaseventil:** DH-Füllstand steigt auf 100 %, obwohl Kühlmittel verloren geht
  (TMI-artige Fehlanzeige), Berstscheibe des Abblasebehälters öffnet, Notkühlsignal.
* **Steuerstab-Fehlfahrt beim Anfahren:** RESA nach ≈ 15 s über kurze Periode.

**Modellgrenzen (M6) – bewusst nicht abgebildet**
1. Kein Schlupf, keine Phasentrennung: beim 2F-Bruch wird die Spitzen-Hüllrohrtemperatur deutlich
   **unterschätzt** (Modell ≈ 300 °C; Auslegungsrechnungen realer Anlagen ergeben mehrere hundert Grad mehr),
   weil der Kern während der Druckentlastung als Gemisch gekühlt bleibt und keine Siedekrise im Blowdown,
   keine Wiederauffüllphase und keine Quench-Front simuliert werden.
2. Keine Loop-Seal-Effekte, kein Reflux-Kondensationsbetrieb im Detail, keine Gegenstrombegrenzung (CCFL).
3. Keine HKMP-Dichtungsleckage im Station Blackout.
4. Keine Reaktionswärme der Zr-Oxidation, keine Hüllrohrverformung/-berstung, keine Spaltproduktfreisetzung
   im Detail.
5. Keine Wasserstoffverbrennung oder -verteilung (ein Gasraum), keine Schichtung im SB.
6. Keine Kernschmelze, keine Verlagerung, keine RDB-Versagensmodelle.
7. Keine Sprühung (in deutschen DWR nicht vorhanden – korrekt so), keine Sumpfsieb-Verstopfung.
8. Zielwert des Teilabfahrens (20 bar) ist eine Annahme; die reale Fahrweise ist anlagenspezifisch.
9. Aktivität und Dosis sind rein qualitative Lernwerte.

## 5d. Anfahren, Übungen, Bewertung und Spielstände (M7) – Annahmen

**Ausgangszustand „heiß unterkritisch“ (`hsb`, `src/sim/init.ts`)**

| Größe | Wert im Modell | Bemerkung |
|---|---|---|
| Kühlmittel | 291 °C, 158 bar, 4 HKMP in Betrieb | Wärmezufuhr über die Pumpen; Aufheizen aus kaltem Zustand ist **nicht** abgebildet |
| Steuerstäbe | alle Bänke ganz eingefahren | Abschaltgruppen S1–S4, L-Bank, D-Bank |
| Borsäure | 1 657 ppm | kritische Konzentration bei Nulllast mit D-Bank 45 % eingefahren, ohne Xenon |
| Reaktivität | ≈ −9 000 pcm | Neutronenfluss nur durch die Neutronenquelle (≈ 6·10⁻⁹ der Nennleistung) |
| Speisewasser | Anfahrpumpe, Hauptspeisepumpen aus | Anfahrpumpe reicht bis ≈ 15 % Last |

**Stabsteuerung beim Anfahren (`src/sim/control/control.ts`)**

| Funktion | Annahme | Begründung |
|---|---|---|
| Folgesteuerung | zieht S1 → S2 → S3 → S4 → L nacheinander mit Nenngeschwindigkeit (≈ 195 s je Bank) | reale Anlagen ziehen die Abschaltgruppen ebenfalls automatisch; im Modell vereinfacht |
| Selbsthaltung | Fahrbefehl bleibt bis Endlage oder STOPP stehen | Bedienkomfort im Simulator |
| Ausfahrsperre | kommt bei Periode < 20 s, geht über 40 s, nur unter 20 % Leistung | Werte angenommen; ohne Hysterese „taktet“ das Ausfahren an der Grenze und die Reaktivität wächst weiter (Test `session.test.ts`) |
| RESA kurze Periode | unverändert 10 s | siehe 5a |
| Stabregelung D-Bank | Fehlanpassung jetzt gegen **gesamte Dampfabnahme** (Turbine + Umleitstation); unter 30 % Leistung zusätzlich Periodenglied 60 K·s·(1/T); Ausfahrgeschwindigkeit zwischen 80 s und 20 s Periode linear auf null | ohne diese Dämpfung pendelte die Regelung nach dem Synchronisieren zwischen 3 % und 14 % Leistung, weil Doppler- und Moderatorrückwirkung bei kleiner Leistung schwach sind |
| AO-Meldung | ab 50 % Leistung, Band ±10 %/P (bei Volllast ±10 %) | vorher ±10 % ab 10 % Leistung – beim Anfahren mit tiefer D-Bank dauerhaft anstehend |

**Geführtes Anfahren (Ergebnis des Automaten in `tests/session.test.ts`, Grad 2)**

| Phase | Simulationszeit (≈) | Beobachtung |
|---|---|---|
| S1–S4, L ausgefahren | 0:16 h | ρ ≈ −775 pcm, weiterhin unterkritisch |
| kritisch (D-Bank ≈ 44 %) | 0:35 h | Periode ≈ 20 s, Ausfahrsperre spricht kurz an |
| 5–8 % Leistung, Turbine hochgefahren, synchronisiert | 1:10 h | T-mittel 293,8 °C, Umleitstation führt den Dampf ab |
| Stabregelung AUTO, 250 MW, Speisepumpen | 1:27 h | Leistungsschwankung nach Aufschalten ±2 % (vorher ±5 %) |
| Deborieren auf 1 610 ppm, Lastanstieg 30 MW/min | bis 2:05 h | Speisepumpen-Ausfall bei 40 % (Grad 2) → Reservepumpe |
| Volllast 1 410 MW, 5 min stabil | 2:10 h | T-mittel 308,5/309 °C, 157–158 bar, D-Bank ≈ 13 %, AO ≈ −5 % |

Ziel-Borkonzentration: ohne Deborieren ist die D-Bank bei ≈ 60 % Last ganz gezogen (Leistungsdefekt
≈ 1 700 pcm). 1 540 ppm → D-Bank bei Volllast ≈ 40 % (AO-Meldung, Brennstofftemperatur-Meldung),
1 625 ppm → D-Bank vor 100 % ganz gezogen, 1 610 ppm → D-Bank ≈ 13–20 %. Xenon baut sich erst über Stunden
auf; danach muss weiter deboriert werden (nicht Teil der Übung).

**Bewertung (`src/sim/session.ts`, rein rechnerisch aus Kennwerten im Anlagenzustand)**

| Teilnote | Berechnung (0–100) |
|---|---|
| Sicherheit | 100 − 35 je RESA − 10 je Turbinenschnellschluss (nicht als RESA-Folge) − 4 je Prio-1-Meldung (max. 30; erneutes Kommen derselben Meldung zählt erst nach 30 s) − Sicherheitsventil-Zeit/6 s (max. 20) − 10 (Periode < 20 s) bzw. 20 (< 12 s) − Ausfahrsperre-Zeit/4 s (max. 15) − Überleistung-Zeit/4 s (max. 15) − 10 (DNBR < 1,5) − 10 (Brennstoff > 1 800 °C). Szenarien: Anteil erfüllter Kriterien |
| Stabilität | 100 − (15·⟨\|ΔT-mittel\|⟩/K + 4·⟨\|Δp\|⟩/bar + 2·⟨\|ΔDE-Niveau\|⟩/%) / Toleranz; Mittel über den Leistungsbetrieb (Generator am Netz, P > 5 %); Toleranz 1,5 / 1,0 / 0,7 je Schwierigkeitsgrad |
| Effizienz | Anfahren: 100 bis zur Richtzeit 130 min, dann linear auf 0 bei 3 × Richtzeit; unvollständig: 60 × Anteil erledigter Schritte. Freier Betrieb: erzeugte Energie / (1 410 MW × Zeit). Szenarien: keine |
| Gesamt | 50 % Sicherheit, 25 % Stabilität, 25 % Effizienz (fehlende Teilnoten herausgerechnet) |
| Punkte | Gesamt × 1,0 / 1,25 / 1,5 (Schwierigkeit) × 1,2 im Experten-Modus |

Schwierigkeitsgrade beim Anfahren: Grad 2 – Ausfall einer Hauptspeisepumpe bei 40 % Leistung; Grad 3 –
zusätzlich Ausfall von 2 Kühlwasserpumpen bei 70 %. Gewichte, Abzüge und Richtzeit sind didaktische
Festlegungen ohne reales Vorbild.

**Spielstände (`src/app/savegames.ts`)**: vollständiger `PlantState` (inkl. Sitzung/Checkliste) +
Metadaten + Schichtbuch in IndexedDB; Export/Import als JSON mit `kind`/`version`, TypedArrays und ∞
explizit kodiert. Der Import prüft Struktur, Typen, Feldlängen und Aufzählungswerte gegen einen leeren
Zustand; unbekannte Felder werden verworfen, fehlende ergänzt. Test: Rundreise ist bitgenau, die
Simulation läuft danach identisch weiter. Nicht gespeichert: Schreiber-Verlauf und Zurückspul-Puffer
(beginnen nach dem Laden neu).

**Modellgrenzen (M7)**
1. Anfahren nur aus „heiß unterkritisch“; Aufheizen mit HKMP-Wärme, Druckaufbau und Entgasung aus kaltem
   Zustand sind nicht abgebildet.
2. Keine Kritikalitätsvorhersage (ECP) und keine Quellbereichs-/Zwischenbereichs-Instrumentierung mit
   Messbereichsumschaltung; die Leistungsanzeige ist durchgehend linear-logarithmisch.
3. Xenon-Aufbau nach dem Anfahren und die nötige weitere Deborierung sind nicht Teil der Übung.
4. Turbinen-Anwärmen, Wellenexzentrizität, Dehnungsdifferenzen und Haltepunkte im Hochlauf fehlen.
5. Bewertung und Ranglisten-Punkte sind didaktische Festlegungen.

## 5e. Klang (M8) – Annahmen

Alle Klänge sind prozedural (WebAudio: Oszillatoren und gefiltertes rosa Rauschen). Die Pegel sind
**nicht kalibriert** (keine dB-Werte); es geht um plausible Zusammenhänge zwischen Anlagenzustand, Ort und
Klang. Hörposition = Kamera.

| Quelle (Ort) | Klang | Abhängigkeit | Status |
|---|---|---|---|
| Maschinentransformator (Trafo-Platz) | 100 Hz + 200/300 Hz | Magnetostriktion schwingt mit doppelter Netzfrequenz; hörbar, solange der Trafo unter Spannung steht, etwas lauter mit Last | Q~ (Physik), Pegel D |
| Turbosatz (Maschinenhaus) | Welle 25 Hz × n, Pol 50 Hz × n (4-polig, 1 500 min⁻¹), Schaufelton 25 Hz × 48 × n | Drehzahl n; Strömungsrauschen ∝ √(Dampfmenge), Umleitstation ∝ √(Umleitmenge) | Frequenzen Q~, Schaufelzahl A, Pegel D |
| Frischdampf-Abblase-/Sicherheitsventile (Schalldämpfer auf der Armaturenkammer) | breitbandiges Zischen + Grollen | ∝ √(Σ 0,6·Abblasestellung + Sicherheitsventile offen) | D |
| Kühlturm | „Regen“ der Rieselzone (Band 300 Hz–2,6 kHz) | ∝ laufende Kühlwasserpumpen | D |
| Notstromdiesel (Gebäude A/B) | Zündfrequenz ≈ 200 Hz (16 Zylinder, 1 500 min⁻¹ → 1 500/60 × 16/2) + Brummen | Diesel läuft/startet; beim Start steigt die Tonhöhe | A |
| Hauptkühlmittelpumpen (Sicherheitsbehälter) | tiefes Rauschen + Drehklang 24,75 Hz | ∝ mittlere Pumpendrehzahl | A |
| Leck/Abblasebehälter (Sicherheitsbehälter) | breitbandiges Tosen | ∝ √(Leckmassenstrom/400 kg/s) + Druckhalter-Abblase-/Sicherheitsventile (×2 bei geborstener Berstscheibe) | D |
| Lüftung | tiefes Rauschen | Warte > Sicherheitsbehälter > Maschinenhaus | D |
| Wetter (draußen) | Wind (langsam schwankend), Regen | Wettereinstellung | D |

Ausbreitung: Amplitude 1 innerhalb eines Nahbereichs r₀ (12–60 m je Quelle), darüber r₀/r (Kugelwelle,
−6 dB je Abstandsverdopplung). Gebäudedämmung als fester Faktor je Wand: Warte ≈ 0,035 (≈ −29 dB),
Sicherheitsbehälter ≈ 0,03 (≈ −30 dB), Maschinenhaus ≈ 0,13 (≈ −18 dB) – **A**. Keine Reflexionen,
Laufzeiten, Richtwirkung oder Bodendämpfung.

## 5b. Visualisierung (M5) – Annahmen

| Größe | Wert / Vorgehen | Status |
|---|---|---|
| BE-Gitter | 18×18 Positionen: 300 Brennstäbe + 24 Führungsrohre, Stabteilung 12,7 mm, BE-Teilung 230 mm | Q [UM-BW] (Bauart s. o.); Stabteilung und Führungsrohr-Anordnung A |
| Führungsrohr Ø | 12,4 mm | A |
| Abstandshalter | 9 Stück, je ≈ 4 cm hoch, gleichmäßig über die aktive Höhe | A |
| UO₂-Tablette | Höhe ≈ 11 mm (Ø 8,05 mm, s. o.) | A (typischer Wert) |
| Lokale Heatmap-Werte | Leistung = F_rad(BE) · F_ax(Knoten); Kühlmittel: Aufwärmspanne ∝ BE-Leistung (gleicher Durchsatz je BE); Brennstoff: Temperaturhub über Kühlmittel ∝ lokale Leistung; Xenon radial über X ∝ φ/(λ+σφ); Void = Knotenmittel · F_rad² | D (Darstellungsnäherung, nicht Teil der Simulation) |
| Farbskalen | Temperaturen/Void einfarbig hell→dunkel; Leistung (Bezug Mittelwert) und Xenon (Bezug Gleichgewicht bei 100 %) zweifarbig blau↔rot mit grauer Mitte; Pole auf Farbfehlsichtigkeit geprüft (ΔE ≥ 22 protan) | D |
| Strömungsgeschwindigkeit (Anzeige) | HKM-Leitung 4 m/s · Durchsatz/Nenn (real ≈ 15 m/s), Frischdampf 8 m/s, Speisewasser 2,2 m/s, Kühlwasser 2,5 m/s – bewusst verlangsamt | D |
| Kühlwasser-Rücklauf | T_ein + 11 K · (abgeführte Wärme/2.440 MW) · (4/Pumpen) | A |
| Drehbewegungen | Turbinenwelle 0,8 U/s bei 1.500 min⁻¹, HKMP-Laufrad 1,2 U/s bei Nenndrehzahl (verlangsamt gegen Stroboskop-Effekt) | D |
| Kühlturm-Schwade | Menge ∝ (thermische − elektrische Leistung); Wetter/Luftfeuchte ohne Einfluss | D |
| Tscherenkow-Leuchten | Helligkeit ∝ √(thermische Leistung) einschließlich Nachzerfallswärme; künstlerische Darstellung (im geschlossenen RDB real nicht sichtbar) | D |
| Leckstrahl (3D) | Dampfstrahl an der Bruchstelle im kalten Strang Loop 1, Stärke ∝ √(Leckmassenstrom); nur mit Röntgen/Schnitt sichtbar | D |
| Venting-Schwade (3D) | am Fortluftkamin, Menge ∝ Venting-Massenstrom | D |
| Notkühl-Strömung (3D) | Partikel in den Einspeiseleitungen ∝ Pumpen- und Druckspeicher-Einspeisung | D |

## 6. Lizenzen

Alle 3D-Modelle, Texturen und Klänge werden prozedural im Code erzeugt. Verwendete Bibliotheken und
Herkunft aller Bestandteile: siehe `docs/LICENSES.md`.
