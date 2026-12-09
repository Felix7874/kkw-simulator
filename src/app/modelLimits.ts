import type { Bilingual } from './i18n';

/**
 * „Modellgrenzen“ je Komponente: was die Simulation vereinfacht oder gar nicht abbildet.
 * Wird im Infopanel angezeigt, damit niemand die Werte mit einer realen Anlage verwechselt.
 * Komponenten ohne eigenen Eintrag erhalten den allgemeinen Text ihrer Gruppe bzw. GENERIC.
 */

const GENERIC: Bilingual = {
  de: 'Nur als 3D-Modell dargestellt; die Komponente hat kein eigenes Simulationsmodell.',
  en: 'Shown as a 3D model only; the component has no simulation model of its own.',
};

const L: Record<string, Bilingual> = {
  core: {
    de: 'Punktkinetik mit 6 Gruppen verzögerter Neutronen; Leistungsform als 10 axiale Knoten × radialer Formfaktor statt 3D-Diffusion. Xenon/Iod axial, Abbrand über den Zyklus nur als Parameter. Keine BE-genaue Abbrandverteilung, kein Brennstabversagen, keine Kernschmelze. Die 3D-Heatmap setzt lokale Werte aus axialem Profil × radialem BE-Faktor zusammen (Darstellungsnäherung; radiales Xenon aus der Gleichgewichtsbeziehung, Void heuristisch). Anfahren nur aus „heiß unterkritisch“: kein Aufheizen aus kaltem Zustand, keine Kritikalitätsvorhersage, keine Messbereichsumschaltung Quell-/Zwischen-/Leistungsbereich.',
    en: 'Point kinetics with 6 delayed-neutron groups; power shape as 10 axial nodes × radial form factor instead of 3D diffusion. Axial xenon/iodine, cycle burnup only as a parameter. No assembly-level burnup map, no fuel rod failure, no core melt. The 3D heatmap combines local values from axial profile × radial assembly factor (display approximation; radial xenon from the equilibrium relation, void heuristic). Startup only from “hot subcritical”: no heat-up from cold, no estimated critical position, no source/intermediate/power range switching.',
  },
  rpv: {
    de: 'Ein Kühlmittelvolumen pro Bereich (Downcomer, Kern, oberes Plenum) mit Mischungsansatz; keine 3D-Strömung, keine Spannungs-/Versprödungsrechnung (PTS).',
    en: 'One coolant volume per region (downcomer, core, upper plenum) with a mixing approach; no 3D flow, no stress/embrittlement analysis (PTS).',
  },
  crdm: {
    de: 'Stabbänke D, L und S1–S4 sowie Einzelstabfahrt mit fester Fahrgeschwindigkeit und tabellierter differentieller Stabwirkung. Folgesteuerung S1–S4/L und Ausfahrsperre (Periode < 20 s, Hysterese bis 40 s) sind vereinfachte Annahmen. Kein Stabauswurf-Störfall, keine Stabstellungs-Messfehler.',
    en: 'Banks D, L and S1–S4 plus single-rod motion with fixed speed and tabulated differential worth. The S1–S4/L sequence and the withdrawal block (period < 20 s, hysteresis to 40 s) are simplified assumptions. No rod-ejection accident, no rod-position indication errors.',
  },
  pzr: {
    de: 'Zweiphasiges Gleichgewichtsmodell (Sättigungszustand) mit Heizern, Sprühung, Abblase- und Sicherheitsventilen; keine thermische Schichtung, kein Ungleichgewicht zwischen Dampf und Wasser.',
    en: 'Two-phase equilibrium model (saturation) with heaters, spray, relief and safety valves; no thermal stratification, no vapour/liquid non-equilibrium.',
  },
  prt: {
    de: 'Einfache Massen- und Energiebilanz mit Berstscheibe; keine Kondensationsdynamik.',
    en: 'Simple mass and energy balance with rupture disc; no condensation dynamics.',
  },
  sg: {
    de: 'U-Rohr-Dampferzeuger als Wärmeübertrager mit gemitteltem Wärmedurchgang, Sekundärseite als gesättigtes Volumen mit Schwell-/Schrumpfeffekt (vereinfacht). Heizrohrleck als Ausströmung aus dem kalten Ende der Schleife (Bernoulli) mit qualitativer Aktivitätsverschleppung; kein Rohrbündel-Detail.',
    en: 'U-tube steam generator as heat exchanger with averaged heat transfer, secondary side as saturated volume with simplified swell/shrink. Tube leak as discharge from the cold end of the loop (Bernoulli) with qualitative activity carry-over; no tube-bundle detail.',
  },
  mcp: {
    de: 'Homologe Pumpenkennlinie (vereinfacht), Auslaufen über Schwungmasse; keine Dichtungs- oder Lagerdynamik, keine Kavitation.',
    en: 'Simplified homologous pump curve, coast-down via flywheel; no seal or bearing dynamics, no cavitation.',
  },
  loop: {
    de: 'Eindimensionale Impulsbilanz je Schleife mit Transportverzögerung der Temperaturen; kein Naturumlauf im Detail, keine Zweiphasenströmung in den Leitungen.',
    en: 'One-dimensional momentum balance per loop with temperature transport delay; no detailed natural circulation, no two-phase flow in the piping.',
  },
  safety: {
    de: 'Druckspeicher als adiabat expandierendes Gaspolster mit Ausströmbeiwert; HD- und ND-Pumpen mit linearer Förderkennlinie bis zur Nullförderhöhe (≈ 110 bzw. 10 bar), Flutbehälter und Sumpf als Massenbilanz, Nachkühler mit festem Wirkungsgrad. Keine Rohrleitungshydraulik, keine Mindestmengenleitung, keine Sumpfsieb-Verstopfung, keine Gemischwirkung in der Einspeisestelle (Einspeisung direkt in Ringraum bzw. oberes Plenum).',
    en: 'Accumulators as an adiabatically expanding gas cushion with a discharge coefficient; HP and LP pumps with a linear head curve up to shut-off (≈ 110 and 10 bar), flooding tanks and sump as mass balance, RHR heat exchanger with fixed effectiveness. No piping hydraulics, no minimum-flow line, no sump screen clogging, no mixing effects at the injection point (injection directly into downcomer or upper plenum).',
  },
  turbine: {
    de: 'Turbosatz als Leistungsbilanz mit Wirkungsgradkennlinie und Drehzahl-Bewegungsgleichung; keine Stufenberechnung, keine Schwingungen, keine Wellenexzentrizität, kein Anwärmen und keine Haltepunkte im Hochlauf.',
    en: 'Turbine set as power balance with efficiency curve and speed equation of motion; no stage calculation, no vibration, no shaft eccentricity, no warm-up and no hold points during run-up.',
  },
  generator: {
    de: 'Wirkleistung aus mechanischer Leistung mit festem Wirkungsgrad; keine Blindleistung, keine Erregung, keine Netzfrequenzdynamik.',
    en: 'Active power from mechanical power with fixed efficiency; no reactive power, no excitation, no grid frequency dynamics.',
  },
  condenser: {
    de: 'Kondensatordruck aus Wärmeabfuhr und Kühlwasserzustand (Kennlinie); keine Luftansammlung, kein Kondensatstau im Detail.',
    en: 'Condenser pressure from heat rejection and cooling water state (characteristic); no air in-leakage, no detailed hotwell dynamics.',
  },
  feed: {
    de: 'Speisewasser als Massenstrom mit Füllstandsregler je Dampferzeuger; Vorwärmstrecke nur als Speisewassertemperatur-Kennlinie.',
    en: 'Feedwater as mass flow with level controller per steam generator; preheater train only as a feedwater temperature characteristic.',
  },
  steam: {
    de: 'Frischdampfsammler als ein Druckvolumen; Leitungsdruckverluste und Wasserschläge sind nicht modelliert.',
    en: 'Main steam header as a single pressure volume; line pressure losses and water hammer are not modelled.',
  },
  cooling: {
    de: 'Kühlturm und Kühlwasser als stationäre Kennlinie (Wärmeabfuhr → Kaltwassertemperatur); Wetter beeinflusst die Simulation nicht.',
    en: 'Cooling tower and cooling water as a steady-state characteristic (heat rejection → cold water temperature); weather does not affect the simulation.',
  },
  electrical: {
    de: 'Schienen als Verfügbarkeitslogik (Netz, Reserve, Notstrom-Diesel mit Startzeit); keine Lastfluss- oder Kurzschlussrechnung.',
    en: 'Busbars as availability logic (grid, reserve, emergency diesels with start time); no load-flow or short-circuit calculation.',
  },
  structure: {
    de: 'Bauwerk ohne Simulationsmodell; Abmessungen an Konvoi-Anlagen angelehnt, aber vereinfacht und nicht maßstabsgetreu in allen Details.',
    en: 'Structure without a simulation model; dimensions based on Konvoi plants but simplified and not to scale in every detail.',
  },
  containment: {
    de: 'Ein einziger Gasraum (Luft, Dampf, Wasserstoff nach Dalton) mit Sumpf und einer Wärmesenke für alle Strukturen (Kondensation nach Uchida). Keine Raumaufteilung, keine Schichtung, keine Wasserstoffverbrennung, keine Sprühung (in deutschen DWR nicht vorhanden). H₂ aus parabolischer Zirkon-Oxidation; Reaktionswärme und Kernschmelze nicht modelliert. Aktivität und Dosis sind qualitative Lernwerte.',
    en: 'A single gas space (air, steam, hydrogen via Dalton) with sump and one heat sink for all structures (Uchida condensation). No compartments, no stratification, no hydrogen combustion, no spray (not present in German PWRs). H₂ from parabolic zirconium oxidation; reaction heat and core melt not modelled. Activity and dose are qualitative teaching values.',
  },
  pool: {
    de: 'Das Brennelementlagerbecken ist nur dargestellt; Nachzerfallswärme der gelagerten Elemente wird nicht simuliert.',
    en: 'The spent fuel pool is shown only; decay heat of the stored assemblies is not simulated.',
  },
  controlRoom: {
    de: 'Tafeln und Bildschirme zeigen echte Simulationswerte, sind aber eine vereinfachte, fiktive Gestaltung – keine Nachbildung einer realen Warte.',
    en: 'Panels and screens show real simulation values but are a simplified, fictional design – not a replica of a real control room.',
  },
};

const GROUP: Record<string, string> = {
  internals: 'rpv',
  coreBarrel: 'core',
  rpvHead: 'crdm',
  eccs: 'safety',
  recomb: 'containment',
  spray: 'containment',
  vent: 'containment',
  refuel: 'pool',
  polarCrane: 'structure',
  shell: 'structure',
  turbineHall: 'structure',
  hpTurbine: 'turbine',
  msr: 'steam',
  msLines: 'steam',
  valveHouse: 'steam',
  bypass: 'steam',
  fwTank: 'feed',
  fwPumps: 'feed',
  preheaters: 'feed',
  efw: 'safety',
  cwPipes: 'cooling',
  coolingTower: 'cooling',
  intake: 'cooling',
  mainTrafo: 'electrical',
  auxTrafo: 'electrical',
  switchyard: 'electrical',
  powerLine: 'electrical',
  dieselA: 'electrical',
  dieselB: 'electrical',
  controlBuilding: 'structure',
  auxBuilding: 'structure',
  stack: 'structure',
  office: 'structure',
  site: 'structure',
};

export function modelLimits(id: string): Bilingual {
  if (L[id]) return L[id];
  const m = /^(sg|mcp|loop|acc|flood|lpTurbine)\d$/.exec(id);
  if (m) return L[m[1] === 'acc' || m[1] === 'flood' ? 'safety' : m[1] === 'lpTurbine' ? 'turbine' : m[1]];
  const g = GROUP[id];
  return (g && L[g]) || GENERIC;
}
