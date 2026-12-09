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
3. **Kernfreilegung** bei Kühlmittelverlust aus Inventarbilanz abgeleitet (kollabierter Füllstand), keine
   Mehrdimensionalität, keine Reflutungsphänomene. Hüllrohrtemperaturen oberhalb ≈ 1.200 °C werden nur als
   „Kernschaden“ gewertet, Kernschmelze wird nicht modelliert.
4. **Leckausströmung:** unterkühlt nach Bernoulli, zweiphasig über eine vereinfachte kritische Ausströmung
   (HEM-artige Näherung), nicht Moody/Henry-Fauske im Detail.
5. **Dampferzeuger:** je ein Gleichgewichtsknoten Sekundärseite, UA-Wärmeübergang aus Auslegungspunkt,
   Schwell-/Schrumpfeffekt als empirischer Zusatzterm.
6. **Turbine/Generator:** Durchsatz ∝ Ventilhub × Druck, effektives Enthalpiegefälle, Verzögerungsglieder für
   HD/Zwischenüberhitzer/ND; Netz als starres Netz mit Polradwinkel-Gleichung.
7. **Regelungen und Reaktorschutz** sind an typische KWU-Konzepte angelehnt (Leistung folgt Turbine,
   Kühlmitteltemperatur-Programm, Leistungsbegrenzung, Steuerstabeinwurf), Grenzwerte und Verzögerungen
   sind **Annahmen**. Bankbezeichnungen und Gruppeneinteilung der Steuerelemente sind fiktiv.
8. **Elektrik:** Lastfluss nicht berechnet, nur Verfügbarkeitslogik der Schienen + Generatorleistung
   (Details siehe Abschnitt 5a).
9. **Containment:** ein Knoten (Luft + Dampf, Dalton), Wärmesenken als Einknotenmodell.
10. **Dosis:** Dosisleistung in Zonen als qualitative Skala (keine Strahlungstransportrechnung).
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

## 6. Lizenzen

Alle 3D-Modelle, Texturen und Klänge werden prozedural im Code erzeugt. Verwendete Bibliotheken: siehe
`docs/LICENSES.md`.
