import { PLANT } from './core/constants';
import { N_ASSEMBLIES, RODS, type BankId } from './core/coreLayout';
import { NR } from './thermal/fuel';

/**
 * Vollständiger Anlagenzustand als reiner Datenbaum (nur Zahlen, Booleans, Strings und TypedArrays).
 * Damit lässt er sich mit structuredClone kopieren (Snapshots/Replay) und als JSON speichern.
 * Die Physik-Module arbeiten direkt auf diesen Feldern; abgeleitete Größen (z. B. Temperaturen)
 * werden nach jedem Schritt aktualisiert, damit Anzeige und Regelungen konsistente Werte sehen.
 */

export const NZ = PLANT.NZ;
export const N_RCS = 40;
export const N_LOOPS = 4;

export interface CoreState {
  /** relative Neutronendichte (1 = 100 % Spaltleistung) */
  n: number;
  /** Vorläuferkonzentrationen (6 Gruppen) */
  C: Float64Array;
  /** Nachzerfallswärme-Gruppen (Anteil der Nennleistung) */
  H: Float64Array;
  /** Gesamtreaktivität und Anteile (pcm) */
  rho: number;
  rhoRods: number;
  rhoBoron: number;
  rhoDoppler: number;
  rhoMod: number;
  rhoXe: number;
  rhoSm: number;
  rhoBurnup: number;
  /** Steuerelement-Einfahrgrad 0 (gezogen) … 1 (eingefahren) */
  rods: Float64Array;
  /** Fallzeit seit Auslösung (s); −1 = kein Fall */
  rodDrop: Float64Array;
  /** blockierte Steuerelemente (Störfall „Stab klemmt“) */
  rodStuck: Uint8Array;
  /** Borkonzentration im Primärkreis (ppm) */
  boron: number;
  /** mittlerer Kernabbrand (MWd/tSM) und Verteilungen */
  burnup: number;
  axBurnup: Float64Array;
  asmBurnup: Float64Array;
  /** Spaltproduktgifte je axialem Knoten (Reaktivitätseinheiten) */
  I: Float64Array;
  Xe: Float64Array;
  Pm: Float64Array;
  Sm: Float64Array;
  /** Flussformen (Mittel 1) */
  axPhi: Float64Array;
  axPower: Float64Array;
  axK: number;
  radPhi: Float64Array;
  radPower: Float64Array;
  radK: number;
  radTimer: number;
  /** Quadranten-Störung (absolut, z. B. 0,002) */
  tilt: Float64Array;
  /** Brennstab-Temperaturfelder: mittlerer Stab und Heißstab (NZ × NR) */
  fuel: Float64Array;
  hot: Float64Array;
  regime: Uint8Array;
  hotRegime: Uint8Array;
  /** Wärmestromdichte Hüllrohr (W/m²) mittlerer Stab / Heißstab */
  qWall: Float64Array;
  hotQWall: Float64Array;
  /** an das Kühlmittel übertragene Leistung je Knoten (W), Mittel über den Schritt */
  qCool: Float64Array;
  /** Hüllrohr-Außentemperatur Heißstab (°C) */
  hotTw: Float64Array;
  /** effektive Doppler-Brennstofftemperatur je Knoten (°C) */
  tEffNode: Float64Array;
  /** DNBR je Knoten (Heißkanal) */
  dnbr: Float64Array;
  /** abgeleitete Kenngrößen */
  pTh: number;
  pDecay: number;
  tFuelEff: number;
  tFuelEffRef: number;
  tFuelMax: number;
  tCladMax: number;
  period: number;
  sur: number;
  mdnbr: number;
  fq: number;
  fdh: number;
  ao: number;
  /** Brennstoffschaden-Indikator 0…1 (Hüllrohr > 1200 °C bzw. Schmelze) */
  damage: number;
}

export interface PzrState {
  M: number;
  U: number;
  level: number;
  x: number;
  T: number;
  vLiq: number;
  /** Heizer: Proportionalgruppe 0…1, Zusatzgruppen an/aus */
  heaterProp: number;
  heaterBackup: boolean;
  heaterPower: number;
  /** Sprühventil 0…1 und Sprühmassenstrom (kg/s) */
  spray: number;
  sprayW: number;
  /** Abblase- und Sicherheitsventile 0…1 */
  relief: number;
  safety: number;
  reliefW: number;
  /** Volumenausgleichsleitung (kg/s, + = in den Druckhalter) */
  surge: number;
  surgeH: number;
}

export interface RcsState {
  /** Knoten-Enthalpie (kJ/kg), abgeleitet T (°C), Dichte, Dampfgehalt, Dampfvolumenanteil */
  h: Float64Array;
  T: Float64Array;
  rho: Float64Array;
  xe: Float64Array;
  alpha: Float64Array;
  /** Schleifenmassenströme (kg/s, + = Vorwärtsrichtung) und Kerndurchsatz */
  W: Float64Array;
  Wc: number;
  /** HKMP: Drehzahl (relativ), Ein/Aus, Strom verfügbar */
  pumpSpeed: Float64Array;
  pumpOn: Uint8Array;
  /** Systemdruck (MPa) und dessen Änderungsrate (MPa/s) */
  p: number;
  dpdt: number;
  /** Gesamtmasse Kühlmittel inkl. Druckhalter (kg) */
  Mtot: number;
  pzr: PzrState;
  /** Volumenregelsystem: Einspeisung, Entnahme (kg/s), Einspeisetemperatur (°C) */
  charging: number;
  letdown: number;
  chargingT: number;
  /** Zusatz-/Deionat-Einspeisung für Borieren/Verdünnen (kg/s) und deren Borgehalt (ppm) */
  makeup: number;
  makeupPpm: number;
  /** Abblasebehälter (Druckhalter-Abblasen): Masse (kg), Druck (MPa), Temperatur (°C) */
  prtM: number;
  prtP: number;
  prtT: number;
  prtRupture: boolean;
  /** Leck (M6): Massenstrom (kg/s), Fläche (m²), Knoten */
  breakArea: number;
  breakNode: number;
  breakW: number;
  /** Notkühlung (M6): eingespeister Massenstrom (kg/s) */
  siW: number;
  /** abgeleitete Messgrößen je Schleife (°C) */
  tHot: Float64Array;
  tCold: Float64Array;
  tAvg: number;
  dT: number;
  subcool: number;
  /** HKMP-Wärme gesamt (W) */
  pumpHeat: number;
}

export interface SgState {
  M: number;
  U: number;
  p: number;
  x: number;
  T: number;
  vLiq: number;
  mLiq: number;
  /** Schwellvolumen (m³) */
  vSw: number;
  levelNR: number;
  levelWR: number;
  /** Frischdampf (Leitung), Speisewasser, Notspeisewasser, Abblase-/Sicherheitsventil (kg/s) */
  wSteam: number;
  wFw: number;
  wEfw: number;
  wRelief: number;
  wSafety: number;
  /** übertragene Wärme (W) */
  Q: number;
  /** Speiseventil 0…1, FD-Absperrarmatur offen, Abblaseventil 0…1, Sicherheitsventil 0…1 */
  fwValve: number;
  msiv: boolean;
  relief: number;
  safety: number;
  /** Speisewassertemperatur (°C) */
  tFw: number;
  /** Heizrohrleck (M6): Massenstrom primär → sekundär (kg/s) */
  tubeLeakArea: number;
  tubeLeakW: number;
  /** Aktivität im Sekundärkreis (relativ, für Strahlungsanzeige M6) */
  activity: number;
}

export interface SecondaryState {
  /** Frischdampfsammler (MPa) */
  pHeader: number;
  /** Turbine: Stellventil (Ist/Soll 0…1), Schnellschluss, HD-/ND-Leistung (W), mech. Leistung */
  tValve: number;
  tValveDem: number;
  tTrip: boolean;
  pHP: number;
  pLP: number;
  pMech: number;
  wTurbine: number;
  /** Generator: Drehzahl (relativ, 1 = 1500 1/min), Phasenwinkel zum Netz (rad), Leistungsschalter */
  speed: number;
  phase: number;
  breaker: boolean;
  pEl: number;
  pNet: number;
  /** Umleitstation (0…1) und Massenstrom */
  bypass: number;
  wBypass: number;
  /** Kondensator: Druck (MPa), Kühlwasserpumpen (0…4), Vakuumpumpen */
  pCond: number;
  cwPumps: number;
  vacuumPumps: boolean;
  tCwIn: number;
  /** Speisewasserpumpen (3 × 50 %), Anfahrpumpe; Speisewasser-Sammeldruck (MPa) */
  fwPumps: Uint8Array;
  startupPump: boolean;
  pFwHeader: number;
  /** Speisewasser-Vorwärmung: Temperatur am Austritt der HD-Vorwärmer (°C) */
  tFw: number;
  /** Notspeisewasser-Stränge (4) laufen */
  efw: Uint8Array;
  /** Lastabwurf auf Eigenbedarf: Last des Generators im Inselbetrieb (W) */
  islandLoad: number;
}

/**
 * Elektrische Energieversorgung (vereinfacht, nur Verfügbarkeitslogik):
 * 380-kV-Netz (Maschinentrafo), Reservenetz (Anfahrtrafo), Eigenbedarfsschienen (Normalnetz),
 * 4 Notstromschienen mit je einem Notstromdiesel, 4 Batterien (Gleichstrom, unterbrechungsfrei).
 */
export interface ElectricalState {
  gridOk: boolean;
  reserveOk: boolean;
  /** Eigenbedarf (Normalschienen) versorgt; Inselbetrieb über Generator */
  normalBus: boolean;
  island: boolean;
  /** Notstromschienen versorgt (4) */
  ebus: Uint8Array;
  /** Diesel: 0 aus, 1 startet, 2 läuft; Startzeitgeber (s); Automatik; Ausfall (Störung) */
  diesel: Uint8Array;
  dieselTimer: Float64Array;
  dieselAuto: Uint8Array;
  dieselFail: Uint8Array;
  /** Batterie-Ladezustand (0…1) */
  battery: Float64Array;
  /** Notstandsdiesel der Notspeisestränge ausgefallen (Störung, M6) */
  efwDieselFail: Uint8Array;
}

export type BoronMode = 'auto' | 'borate' | 'dilute';
export type TurbineMode = 'off' | 'speed' | 'load';

export interface ControlState {
  /** Steuerstab-Automatik (D-Bank: Kühlmitteltemperatur) und L-Bank (Achsiale Leistungsverteilung) */
  rodAuto: boolean;
  lAuto: boolean;
  /** Stab-Ausfahrsperre aktiv (kurze Periode) */
  rodBlock: boolean;
  /** Handfahrbefehl: Bank (oder Einzelstab 'rod' mit rodSel) und Richtung (+1 = einfahren, −1 = ausfahren) */
  rodBank: BankId | 'none' | 'rod';
  rodSel: number;
  rodDir: number;
  /** Folgesteuerung: Abschaltgruppen S1–S4, dann L nacheinander ausfahren (Anfahren) */
  rodSeq: boolean;
  rodDemandSpeed: number;
  tRef: number;
  tavgErrFilt: number;
  /** Bor: Modus, Einspeiserate (kg/s), Zielkonzentration (ppm) */
  boronMode: BoronMode;
  boronRate: number;
  boronTarget: number;
  /** Druckhalter: Druckregelung Automatik, Sollwert (MPa); Hand-Heizer/Sprühen */
  pzrPAuto: boolean;
  pzrPSp: number;
  heaterManual: number;
  sprayManual: number;
  /** Druckhalter-Niveauregelung: Automatik, Integrator, Hand-Einspeisung (kg/s), Entnahme-Sollwert */
  pzrLAuto: boolean;
  pzrLSp: number;
  pzrLI: number;
  chargingManual: number;
  letdownSp: number;
  /** DE-Niveauregelung (3-Komponenten) je DE */
  sgLAuto: Uint8Array;
  sgLSp: number;
  sgLI: Float64Array;
  fwValveManual: Float64Array;
  /** Turbine: Modus, Drehzahlsollwert (relativ), Leistung (W), Zielleistung (W), Rampe (W/s), Integrator */
  turbineMode: TurbineMode;
  speedSp: number;
  speedTarget: number;
  loadSp: number;
  loadTarget: number;
  loadRate: number;
  turbineI: number;
  autoSync: boolean;
  /** Umleitstation: Automatik, Sollwert (MPa), Integrator, Hand */
  bypassAuto: boolean;
  bypassSp: number;
  bypassI: number;
  bypassManual: number;
  /** Frischdampf-Abblaseregelventile: Automatik, Sollwert (MPa) */
  reliefAuto: boolean;
  reliefSp: number;
  reliefManual: Float64Array;
}

export interface ProtectionState {
  reactorTrip: boolean;
  tripCause: string;
  tripTime: number;
  turbineTripCause: string;
  /** Steuerstab-Einwurf (Teilabschaltung) aktiv */
  stew: boolean;
  /** Notkühl-/Notspeise-Anregung (M6 erweitert) */
  si: boolean;
  efwStart: boolean;
  /** Abschaltsignale überbrückt (Anfahren): z. B. Kühlmitteldurchsatz bei Nulllast */
  lowPowerBypass: boolean;
  /** Warnungen/Grenzwerte (Bitmaske, für Annunciator) */
  alarms: Record<string, boolean>;
  /** Kühlmittelverlust-Indikator für Bewertung */
  generatorMisSync: boolean;
}

/**
 * Not- und Nachkühlsystem (M6), 4 Stränge:
 *  - 4 × 2 Druckspeicher (je Loop zusammengefasst: Wasser, Stickstoffpolster, Absperrung),
 *  - 4 HD-Sicherheitseinspeisepumpen, 4 ND-Einspeise-/Nachkühlpumpen (an den Notstromschienen),
 *  - 4 Flutbehälter (Borwasser), danach Sumpfumwälzung über die Nachkühler.
 */
export interface EccsState {
  /** Druckspeicher-Wassermasse je Loop (kg), Gasvolumen (m³), Gasdruck (MPa), abgesperrt, Massenstrom (kg/s) */
  accM: Float64Array;
  accVg: Float64Array;
  accP: Float64Array;
  accIso: Uint8Array;
  accW: Float64Array;
  /** Pumpen laufen; Betriebsart 0 = Automatik (läuft bei Notkühlsignal), 1 = Hand-Aus, 2 = Hand-Ein; Ausfall (Störung) */
  hpRun: Uint8Array;
  lpRun: Uint8Array;
  hpMode: Uint8Array;
  lpMode: Uint8Array;
  hpFail: Uint8Array;
  lpFail: Uint8Array;
  /** Fördermengen gesamt (kg/s) */
  hpW: number;
  lpW: number;
  /** Flutbehälter-Inhalt gesamt (kg) */
  fwst: number;
  /** Sumpfbetrieb (Ansaugung aus dem Gebäudesumpf) */
  sump: boolean;
  /** Nachkühler-Wärmeabfuhr (W) */
  qRhr: number;
  /** Teilabfahren (sekundärseitige Abkühlung 100 K/h) aktiv, Ziel-Sättigungstemperatur (°C) */
  cooldown: boolean;
  cooldownT: number;
  /** Notfallmaßnahme: mobile Einspeisung in die DE (sekundärseitiges Bleed & Feed) */
  mobileFeed: boolean;
  mobileW: number;
}

/**
 * Sicherheitsbehälter (Containment, M6): ein Gleichgewichtsknoten Luft + Wasser/Dampf (Dalton),
 * Wärmesenken (Stahlkugel + Innenbeton) als Einknotenmodell, Wasserstoff, Rekombinatoren, Venting.
 */
export interface ContainmentState {
  /** Druck (MPa abs.), Temperatur Atmosphäre (°C) */
  p: number;
  T: number;
  /** Luftmasse (kg), Wassermasse gesamt (kg, Dampf + Sumpf), Dampfmasse (kg) */
  mAir: number;
  mW: number;
  mSteam: number;
  /** innere Energie (kJ, Bezug flüssiges Wasser 0 °C) */
  U: number;
  /** Temperatur der Wärmesenken (°C) */
  tWall: number;
  /** Wasserstoff: erzeugt (kg), vorhanden (kg), Volumenanteil (%) */
  h2Made: number;
  h2: number;
  h2Pct: number;
  /** oxidierter Zirkon-Anteil je axialem Kernknoten (0…1) */
  zrOx: Float64Array;
  /** Abschluss (Isolation) ausgelöst */
  isolated: boolean;
  /** gefilterte Druckentlastung: Ventilstellung 0…1, Massenstrom (kg/s) */
  vent: number;
  ventW: number;
  /** Aktivität im SB (relativ, 1 ≙ Kühlmittelaktivität des gesamten Primärkreises) und freigesetzt (relativ) */
  activity: number;
  released: number;
  /** Dosisleistung (qualitativ, mSv/h) im SB und am Anlagenzaun */
  doseIn: number;
  doseFence: number;
}

/** Kennwerte für die Szenario-Auswertung (M6) */
export interface ScenarioMetrics {
  tCladMax: number;
  mdnbrMin: number;
  pMax: number;
  subcoolMin: number;
  contPMax: number;
  h2Max: number;
  released: number;
  /** Zeit mit freigelegtem Kern (s), Zeitpunkt RESA / Notkühlung (s seit Störung) */
  uncovered: number;
  tTrip: number;
  tSi: number;
  /** Sicherheitsventile Frischdampf angesprochen (s), Primärkreis-Massenverlust (kg) */
  msSafetyS: number;
  massLost: number;
}

/**
 * Bewertungskennwerte einer Übung (M7): laufend integriert ab Sitzungsbeginn, rein aus dem
 * Anlagenzustand (deterministisch, wird mit Spielständen gespeichert).
 */
export interface ScoreMetrics {
  /** bewertete Zeit (s); davon Leistungsbetrieb (Generator am Netz, Reaktor > 5 %) */
  t: number;
  tPower: number;
  /** Integrale im Leistungsbetrieb: |T_mittel − T_ref| (K·s), |p − p_soll| (bar·s), mittlere |DE-Niveau − Soll| (%·s) */
  tavgDev: number;
  pDev: number;
  sgDev: number;
  /** Anzahl RESA, Turbinenschnellschlüsse, Prio-1-Meldungen (Anstiege) */
  trips: number;
  turbineTrips: number;
  p1Alarms: number;
  /** Zeit mit ansprechenden Sicherheitsventilen (DH oder FD, s), aktiver Ausfahrsperre (s), Überleistung > 105 % (s) */
  safetyValveS: number;
  rodBlockS: number;
  overPowerS: number;
  /** kürzeste positive Reaktorperiode (s), max. Brennstofftemperatur (°C), min. DNBR (bei P > 5 %) */
  periodMin: number;
  tFuelMax: number;
  mdnbrMin: number;
  /** erzeugte elektrische Energie (MWh) */
  energyMWh: number;
  /** Merker für Flankenerkennung (vorheriger Zustand) */
  prevTrip: number;
  prevTurbTrip: number;
  /** Prio-1-Meldungen: letzter Zeitpunkt „aktiv“ je Meldung (Entprellung: erneutes Kommen zählt erst nach 30 s) */
  p1Last: Record<string, number>;
}

/** Übungsmodus: frei, geführt (Checkliste mit Hinweisen) oder Experte (ohne Checkliste) */
export type SessionMode = 'free' | 'guided' | 'expert';

export interface SessionState {
  mode: SessionMode;
  /** Schwierigkeitsgrad 1 Einsteiger, 2 Fortgeschritten, 3 Experte */
  difficulty: 1 | 2 | 3;
  /** Beginn der Bewertung (s Simulationszeit) */
  t0: number;
  /** Prozedur ('' = keine), aktueller Schritt, Haltezeit im Schritt (s), Abschlusszeitpunkte je Schritt (s, −1 offen) */
  proc: string;
  step: number;
  hold: number;
  stepT: number[];
  /** Ziel erreicht (s Simulationszeit, −1 offen) */
  done: number;
  /** bereits ausgelöste Zusatzstörungen (Bitmaske) */
  disturb: number;
  score: ScoreMetrics;
}

export interface PlantState {
  /** Simulationszeit (s) */
  t: number;
  /** Schrittzähler (für Determinismus-Prüfung) */
  steps: number;
  core: CoreState;
  rcs: RcsState;
  sg: SgState[];
  sec: SecondaryState;
  elec: ElectricalState;
  eccs: EccsState;
  cont: ContainmentState;
  ctrl: ControlState;
  prot: ProtectionState;
  /** Szenario: Kennung, Zeitpunkt der Störung (s), angewendete Ereignisse, freie Merker, Auswertung */
  scenario: { id: string; t0: number; done: number; flags: Record<string, number>; metrics: ScenarioMetrics };
  /** Übungssitzung: Modus, Schwierigkeit, Checklisten-Fortschritt, Bewertung (M7) */
  session: SessionState;
  /** Zufallszustand (deterministisches Messrauschen) */
  seed: number;
}

/** leerer Zustand mit korrekt dimensionierten Feldern (Werte werden von init.ts gesetzt) */
export function createEmptyState(): PlantState {
  const f = (n: number) => new Float64Array(n);
  const core: CoreState = {
    n: 0,
    C: f(6),
    H: f(11),
    rho: 0,
    rhoRods: 0,
    rhoBoron: 0,
    rhoDoppler: 0,
    rhoMod: 0,
    rhoXe: 0,
    rhoSm: 0,
    rhoBurnup: 0,
    rods: f(RODS.length),
    rodDrop: f(RODS.length).fill(-1),
    rodStuck: new Uint8Array(RODS.length),
    boron: 0,
    burnup: 0,
    axBurnup: f(NZ),
    asmBurnup: f(N_ASSEMBLIES),
    I: f(NZ),
    Xe: f(NZ),
    Pm: f(NZ),
    Sm: f(NZ),
    axPhi: f(NZ),
    axPower: f(NZ),
    axK: 1,
    radPhi: f(N_ASSEMBLIES),
    radPower: f(N_ASSEMBLIES),
    radK: 1,
    radTimer: 0,
    tilt: f(4),
    fuel: f(NZ * NR),
    hot: f(NZ * NR),
    regime: new Uint8Array(NZ),
    hotRegime: new Uint8Array(NZ),
    qWall: f(NZ),
    hotQWall: f(NZ),
    qCool: f(NZ),
    hotTw: f(NZ),
    tEffNode: f(NZ).fill(300),
    dnbr: f(NZ),
    pTh: 0,
    pDecay: 0,
    tFuelEff: 0,
    tFuelEffRef: 0,
    tFuelMax: 0,
    tCladMax: 0,
    period: Infinity,
    sur: 0,
    mdnbr: 99,
    fq: 1,
    fdh: 1,
    ao: 0,
    damage: 0,
  };
  const pzr: PzrState = {
    M: 0,
    U: 0,
    level: 0,
    x: 0,
    T: 0,
    vLiq: 0,
    heaterProp: 0,
    heaterBackup: false,
    heaterPower: 0,
    spray: 0,
    sprayW: 0,
    relief: 0,
    safety: 0,
    reliefW: 0,
    surge: 0,
    surgeH: 0,
  };
  const rcs: RcsState = {
    h: f(N_RCS),
    T: f(N_RCS),
    rho: f(N_RCS),
    xe: f(N_RCS),
    alpha: f(N_RCS),
    W: f(N_LOOPS),
    Wc: 0,
    pumpSpeed: f(N_LOOPS),
    pumpOn: new Uint8Array(N_LOOPS),
    p: 0,
    dpdt: 0,
    Mtot: 0,
    pzr,
    charging: 0,
    letdown: 0,
    chargingT: 0,
    makeup: 0,
    makeupPpm: 0,
    prtM: 0,
    prtP: 0,
    prtT: 0,
    prtRupture: false,
    breakArea: 0,
    breakNode: 0,
    breakW: 0,
    siW: 0,
    tHot: f(N_LOOPS),
    tCold: f(N_LOOPS),
    tAvg: 0,
    dT: 0,
    subcool: 0,
    pumpHeat: 0,
  };
  const sg: SgState[] = [];
  for (let k = 0; k < N_LOOPS; k++) {
    sg.push({
      M: 0,
      U: 0,
      p: 0,
      x: 0,
      T: 0,
      vLiq: 0,
      mLiq: 0,
      vSw: 0,
      levelNR: 0,
      levelWR: 0,
      wSteam: 0,
      wFw: 0,
      wEfw: 0,
      wRelief: 0,
      wSafety: 0,
      Q: 0,
      fwValve: 0,
      msiv: true,
      relief: 0,
      safety: 0,
      tFw: 0,
      tubeLeakArea: 0,
      tubeLeakW: 0,
      activity: 0,
    });
  }
  const sec: SecondaryState = {
    pHeader: 0,
    tValve: 0,
    tValveDem: 0,
    tTrip: false,
    pHP: 0,
    pLP: 0,
    pMech: 0,
    wTurbine: 0,
    speed: 0,
    phase: 0,
    breaker: false,
    pEl: 0,
    pNet: 0,
    bypass: 0,
    wBypass: 0,
    pCond: 0,
    cwPumps: 0,
    vacuumPumps: false,
    tCwIn: 22,
    fwPumps: new Uint8Array(3),
    startupPump: false,
    pFwHeader: 0,
    tFw: 0,
    efw: new Uint8Array(4),
    islandLoad: 0,
  };
  const elec: ElectricalState = {
    gridOk: true,
    reserveOk: true,
    normalBus: true,
    island: false,
    ebus: new Uint8Array(4).fill(1),
    diesel: new Uint8Array(4),
    dieselTimer: f(4),
    dieselAuto: new Uint8Array(4).fill(1),
    dieselFail: new Uint8Array(4),
    battery: f(4).fill(1),
    efwDieselFail: new Uint8Array(4),
  };
  const eccs: EccsState = {
    accM: f(4),
    accVg: f(4),
    accP: f(4),
    accIso: new Uint8Array(4),
    accW: f(4),
    hpRun: new Uint8Array(4),
    lpRun: new Uint8Array(4),
    hpMode: new Uint8Array(4),
    lpMode: new Uint8Array(4),
    hpFail: new Uint8Array(4),
    lpFail: new Uint8Array(4),
    hpW: 0,
    lpW: 0,
    fwst: 0,
    sump: false,
    qRhr: 0,
    cooldown: false,
    cooldownT: 0,
    mobileFeed: false,
    mobileW: 0,
  };
  const cont: ContainmentState = {
    p: 0.1,
    T: 30,
    mAir: 0,
    mW: 0,
    mSteam: 0,
    U: 0,
    tWall: 30,
    h2Made: 0,
    h2: 0,
    h2Pct: 0,
    zrOx: f(NZ),
    isolated: false,
    vent: 0,
    ventW: 0,
    activity: 0,
    released: 0,
    doseIn: 0,
    doseFence: 0,
  };
  const ctrl: ControlState = {
    rodAuto: true,
    lAuto: false,
    rodBlock: false,
    rodBank: 'none',
    rodSel: 0,
    rodDir: 0,
    rodSeq: false,
    rodDemandSpeed: 0,
    tRef: 0,
    tavgErrFilt: 0,
    boronMode: 'auto',
    boronRate: 3,
    boronTarget: 0,
    pzrPAuto: true,
    pzrPSp: PLANT.P_PRIMARY_NOM,
    heaterManual: 0,
    sprayManual: 0,
    pzrLAuto: true,
    pzrLSp: 50,
    pzrLI: 0,
    chargingManual: 0,
    letdownSp: 8,
    sgLAuto: new Uint8Array(4).fill(1),
    sgLSp: 60,
    sgLI: f(4),
    fwValveManual: f(4),
    turbineMode: 'off',
    speedSp: 0,
    speedTarget: 0,
    loadSp: 0,
    loadTarget: 0,
    loadRate: 0,
    turbineI: 0,
    autoSync: true,
    bypassAuto: true,
    bypassSp: 7.6,
    bypassI: 0,
    bypassManual: 0,
    reliefAuto: true,
    reliefSp: 8.2,
    reliefManual: f(4),
  };
  const prot: ProtectionState = {
    reactorTrip: false,
    tripCause: '',
    tripTime: -1,
    turbineTripCause: '',
    stew: false,
    si: false,
    efwStart: false,
    lowPowerBypass: false,
    alarms: {},
    generatorMisSync: false,
  };
  return {
    t: 0,
    steps: 0,
    core,
    rcs,
    sg,
    sec,
    elec,
    eccs,
    cont,
    ctrl,
    prot,
    scenario: { id: 'free', t0: -1, done: 0, flags: {}, metrics: newMetrics() },
    session: newSession(),
    seed: 12345,
  };
}

export function newScore(): ScoreMetrics {
  return {
    t: 0,
    tPower: 0,
    tavgDev: 0,
    pDev: 0,
    sgDev: 0,
    trips: 0,
    turbineTrips: 0,
    p1Alarms: 0,
    safetyValveS: 0,
    rodBlockS: 0,
    overPowerS: 0,
    periodMin: 1e9,
    tFuelMax: 0,
    mdnbrMin: 99,
    energyMWh: 0,
    prevTrip: 0,
    prevTurbTrip: 0,
    p1Last: {},
  };
}

export function newSession(): SessionState {
  return { mode: 'free', difficulty: 1, t0: 0, proc: '', step: 0, hold: 0, stepT: [], done: -1, disturb: 0, score: newScore() };
}

export function newMetrics(): ScenarioMetrics {
  return {
    tCladMax: 0,
    mdnbrMin: 99,
    pMax: 0,
    subcoolMin: 999,
    contPMax: 0,
    h2Max: 0,
    released: 0,
    uncovered: 0,
    tTrip: -1,
    tSi: -1,
    msSafetyS: 0,
    massLost: 0,
  };
}
