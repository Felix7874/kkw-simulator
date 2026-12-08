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
}

export type BoronMode = 'auto' | 'borate' | 'dilute';
export type TurbineMode = 'off' | 'speed' | 'load';

export interface ControlState {
  /** Steuerstab-Automatik (D-Bank: Kühlmitteltemperatur) und L-Bank (Achsiale Leistungsverteilung) */
  rodAuto: boolean;
  lAuto: boolean;
  /** Handfahrbefehl: Bank (oder Einzelstab 'rod' mit rodSel) und Richtung (+1 = einfahren, −1 = ausfahren) */
  rodBank: BankId | 'none' | 'rod';
  rodSel: number;
  rodDir: number;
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
  ctrl: ControlState;
  prot: ProtectionState;
  /** freie Szenario-Daten (Störungen, Zeitmarken) */
  scenario: { id: string; t0: number; flags: Record<string, number> };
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
  };
  const ctrl: ControlState = {
    rodAuto: true,
    lAuto: false,
    rodBank: 'none',
    rodSel: 0,
    rodDir: 0,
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
  return { t: 0, steps: 0, core, rcs, sg, sec, elec, ctrl, prot, scenario: { id: 'free', t0: 0, flags: {} }, seed: 12345 };
}
