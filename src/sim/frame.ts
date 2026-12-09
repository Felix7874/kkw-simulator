import { PLANT, POISONS } from './core/constants';
import { BANK_IDS, BANK_RODS, type BankId } from './core/coreLayout';
import type { PlantState, BoronMode, TurbineMode, ScenarioMetrics, SessionState } from './state';
import { N_LOOPS } from './state';
import { CORE0, DC, UP, VOL } from './thermal/rcs';
import { ECCS } from './safety/eccs';
import { DIESEL_REPAIR_S } from './scenarios';

/**
 * Anzeige-Datensatz (Worker → UI), in Anzeige-Einheiten: bar, °C, MW, %, ppm, pcm, kg/s.
 * Bewusst flach und klein gehalten (wird ca. 10–20× pro Sekunde übertragen).
 */
export interface SimFrame {
  time: number;
  steps: number;
  reactor: {
    /** Neutronenleistung (% Nennleistung) und thermische Leistung (MW) */
    powerPct: number;
    thermalMW: number;
    decayMW: number;
    rho: number;
    rhoRods: number;
    rhoBoron: number;
    rhoDoppler: number;
    rhoMod: number;
    rhoXe: number;
    rhoSm: number;
    rhoBurnup: number;
    periodS: number;
    sur: number;
    boronPpm: number;
    burnup: number;
    tFuelEff: number;
    tFuelMax: number;
    tCladMax: number;
    mdnbr: number;
    fq: number;
    fdh: number;
    ao: number;
    axPower: number[];
    /** Xe-135 je axialem Knoten, relativ zum Gleichgewicht bei 100 % und flacher Form */
    axXe: number[];
    /** Dampfvolumenanteil des Kühlmittels je Kernknoten (0..1) */
    axVoid: number[];
    /** effektive Brennstofftemperatur je Knoten (°C, mittlerer Stab) */
    axTFuel: number[];
    radPower: Float32Array;
    rods: Float32Array;
    banks: Record<BankId, number>;
    trip: boolean;
    tripCause: string;
    stew: boolean;
    /** Impulsrate Quellbereich (1/s) */
    srCps: number;
    damage: number;
  };
  rcs: {
    pressureBar: number;
    pzrLevel: number;
    pzrT: number;
    heaterKW: number;
    spray: number;
    pzrRelief: boolean;
    porv: number;
    pzrSafety: number;
    heaterBackup: boolean;
    surge: number;
    tHot: number[];
    tCold: number[];
    tAvg: number;
    tRef: number;
    dT: number;
    loopFlowPct: number[];
    coreFlowPct: number;
    pumpSpeed: number[];
    pumpOn: boolean[];
    subcool: number;
    charging: number;
    letdown: number;
    coreT: number[];
    prtP: number;
    prtT: number;
    massT: number;
    /** „RDB-Füllstand“: Flüssigkeitsanteil der Behälterknoten (%), mittlerer Dampfanteil im Kern */
    vesselLevel: number;
    coreVoid: number;
    /** Leckmassenstrom (kg/s), Heizrohrleck gesamt (kg/s), Notkühl-Einspeisung gesamt (kg/s) */
    breakFlow: number;
    tubeLeak: number;
    siFlow: number;
    prtRupture: boolean;
  };
  sg: { pBar: number; levelNR: number; levelWR: number; steam: number; fw: number; efw: number; qMW: number; fwValve: number; msiv: boolean; relief: number; safety: boolean; T: number; activity: number; tubeLeak: number }[];
  eccs: {
    si: boolean;
    accPct: number[];
    accBar: number[];
    accFlow: number[];
    accIso: boolean[];
    hpRun: boolean[];
    lpRun: boolean[];
    hpMode: number[];
    lpMode: number[];
    hpFail: boolean[];
    lpFail: boolean[];
    hpFlow: number;
    lpFlow: number;
    fwstPct: number;
    sump: boolean;
    rhrMW: number;
    cooldown: boolean;
    cooldownT: number;
    mobileFeed: boolean;
    mobileFlow: number;
    efwDieselFail: boolean[];
  };
  cont: {
    pBar: number;
    T: number;
    tWall: number;
    h2Pct: number;
    h2Kg: number;
    h2MadeKg: number;
    sumpM3: number;
    activity: number;
    released: number;
    doseIn: number;
    doseFence: number;
    vent: number;
    ventFlow: number;
    isolated: boolean;
  };
  scenario: { id: string; t0: number; done: number; metrics: ScenarioMetrics };
  /** Übungssitzung (Kopie, M7) */
  session: SessionState;
  secondary: { headerPressureBar: number; condenserMbar: number; cwPumps: number; vacuumPumps: boolean; fwPumps: boolean[]; startupPump: boolean; fwHeaderBar: number; tFw: number; efw: boolean[]; bypass: number; bypassFlow: number; tCwIn: number };
  elec: { gridOk: boolean; reserveOk: boolean; normalBus: boolean; island: boolean; ebus: boolean[]; diesel: number[]; dieselTimer: number[]; dieselAuto: boolean[]; dieselFail: boolean[]; battery: number[]; /** Restzeit bis Reparatur gestörter Diesel möglich [s]; −1 = keine Störung */ dieselRepairIn: number };
  turbine: {
    genPowerMW: number;
    netMW: number;
    mechMW: number;
    valve: number;
    steamFlow: number;
    rpm: number;
    speed: number;
    speedSp: number;
    phaseDeg: number;
    breaker: boolean;
    trip: boolean;
    tripCause: string;
    loadTargetMW: number;
    loadSpMW: number;
    mode: TurbineMode;
  };
  ctrl: {
    rodAuto: boolean;
    rodBlock: boolean;
    rodSeq: boolean;
    lAuto: boolean;
    rodBank: string;
    rodSel: number;
    rodDir: number;
    rodSpeed: number;
    boronMode: BoronMode;
    boronRate: number;
    boronTarget: number;
    pzrPAuto: boolean;
    pzrPSpBar: number;
    heaterManual: number;
    sprayManual: number;
    porvManual: boolean;
    pzrLAuto: boolean;
    pzrLSp: number;
    chargingManual: number;
    letdownSp: number;
    sgLAuto: boolean[];
    sgLSp: number;
    fwValveManual: number[];
    bypassAuto: boolean;
    bypassSpBar: number;
    bypassManual: number;
    reliefAuto: boolean;
    reliefSpBar: number;
    reliefManual: number[];
    autoSync: boolean;
    speedTarget: number;
    loadRateMWmin: number;
  };
  prot: { lowPowerBypass: boolean; efwStart: boolean; si: boolean; tripTime: number };
  alarms: Record<string, boolean>;
  /** Wirkungsgrad brutto (%) */
  efficiency: number;
}

/** Xe-Gleichgewicht bei 100 % und Formfaktor 1 (Bezugsgröße für axXe) */
const P = POISONS;
const XE_EQ_100 = (((P.GAMMA_I + P.GAMMA_XE) * P.SIGMA_XE) / P.NU) * P.PHI_100 / (P.LAMBDA_XE + P.SIGMA_XE * P.PHI_100);

export function buildFrame(st: PlantState): SimFrame {
  const c = st.core;
  const r = st.rcs;
  const sec = st.sec;
  const ct = st.ctrl;
  const banks = {} as Record<BankId, number>;
  for (const b of BANK_IDS) {
    const rods = BANK_RODS[b];
    let s = 0;
    for (const i of rods) s += c.rods[i];
    banks[b] = s / rods.length;
  }
  const coreT: number[] = [];
  const axVoid: number[] = [];
  for (let j = 0; j < c.axPower.length; j++) {
    coreT.push(r.T[CORE0 + j]);
    axVoid.push(r.alpha[CORE0 + j]);
  }
  const pctW = (w: number) => (100 * w) / (PLANT.W_CORE_NOM / N_LOOPS);
  const e = st.eccs;
  const cn = st.cont;
  const b = (a: ArrayLike<number>): boolean[] => Array.from(a, (v) => v === 1);
  return {
    time: st.t,
    steps: st.steps,
    reactor: {
      powerPct: c.n * 100,
      thermalMW: c.pTh / 1e6,
      decayMW: c.pDecay / 1e6,
      rho: c.rho,
      rhoRods: c.rhoRods,
      rhoBoron: c.rhoBoron,
      rhoDoppler: c.rhoDoppler,
      rhoMod: c.rhoMod,
      rhoXe: c.rhoXe,
      rhoSm: c.rhoSm,
      rhoBurnup: c.rhoBurnup,
      periodS: c.period,
      sur: c.sur,
      boronPpm: c.boron,
      burnup: c.burnup,
      tFuelEff: c.tFuelEff,
      tFuelMax: c.tFuelMax,
      tCladMax: c.tCladMax,
      mdnbr: c.mdnbr,
      fq: c.fq,
      fdh: c.fdh,
      ao: c.ao,
      axPower: Array.from(c.axPower),
      axXe: Array.from(c.Xe, (x) => x / XE_EQ_100),
      axVoid,
      axTFuel: Array.from(c.tEffNode),
      radPower: Float32Array.from(c.radPower),
      rods: Float32Array.from(c.rods),
      banks,
      trip: st.prot.reactorTrip,
      tripCause: st.prot.tripCause,
      stew: st.prot.stew,
      srCps: c.n * 1e11,
      damage: c.damage,
    },
    rcs: {
      pressureBar: r.p * 10,
      pzrLevel: r.pzr.level,
      pzrT: r.pzr.T,
      heaterKW: r.pzr.heaterPower / 1e3,
      spray: r.pzr.spray,
      pzrRelief: r.pzr.relief > 0 || r.pzr.safety > 0,
      porv: r.pzr.relief,
      pzrSafety: r.pzr.safety,
      heaterBackup: r.pzr.heaterBackup,
      surge: r.pzr.surge,
      tHot: Array.from(r.tHot),
      tCold: Array.from(r.tCold),
      tAvg: r.tAvg,
      tRef: ct.tRef,
      dT: r.dT,
      loopFlowPct: Array.from(r.W, pctW),
      coreFlowPct: (100 * r.Wc) / PLANT.W_CORE_NOM,
      pumpSpeed: Array.from(r.pumpSpeed),
      pumpOn: Array.from(r.pumpOn, (v) => v === 1),
      subcool: r.subcool,
      charging: r.charging,
      letdown: r.letdown,
      coreT,
      prtP: r.prtP * 10,
      prtT: r.prtT,
      massT: r.Mtot / 1000,
      vesselLevel: vesselLevel(st),
      coreVoid: axVoid.reduce((a, x) => a + x, 0) / axVoid.length,
      breakFlow: r.breakW,
      tubeLeak: st.sg.reduce((a, g) => a + g.tubeLeakW, 0),
      siFlow: r.siW,
      prtRupture: r.prtRupture,
    },
    sg: st.sg.map((g) => ({
      pBar: g.p * 10,
      levelNR: g.levelNR,
      levelWR: g.levelWR,
      steam: g.wSteam,
      fw: g.wFw,
      efw: g.wEfw,
      qMW: g.Q / 1e6,
      fwValve: g.fwValve,
      msiv: g.msiv,
      relief: g.relief,
      safety: g.safety > 0,
      T: g.T,
      activity: g.activity,
      tubeLeak: g.tubeLeakW,
    })),
    eccs: {
      si: st.prot.si,
      accPct: Array.from(e.accM, (m) => (100 * m) / ECCS.ACC_M0),
      accBar: Array.from(e.accP, (p) => p * 10),
      accFlow: Array.from(e.accW),
      accIso: b(e.accIso),
      hpRun: b(e.hpRun),
      lpRun: b(e.lpRun),
      hpMode: Array.from(e.hpMode),
      lpMode: Array.from(e.lpMode),
      hpFail: b(e.hpFail),
      lpFail: b(e.lpFail),
      hpFlow: e.hpW,
      lpFlow: e.lpW,
      fwstPct: (100 * e.fwst) / ECCS.FWST_M0,
      sump: e.sump,
      rhrMW: e.qRhr / 1e6,
      cooldown: e.cooldown,
      cooldownT: e.cooldownT,
      mobileFeed: e.mobileFeed,
      mobileFlow: e.mobileW,
      efwDieselFail: b(st.elec.efwDieselFail),
    },
    cont: {
      pBar: cn.p * 10,
      T: cn.T,
      tWall: cn.tWall,
      h2Pct: cn.h2Pct,
      h2Kg: cn.h2,
      h2MadeKg: cn.h2Made,
      sumpM3: Math.max(0, cn.mW - cn.mSteam) / 1000,
      activity: cn.activity,
      released: cn.released,
      doseIn: cn.doseIn,
      doseFence: cn.doseFence,
      vent: cn.vent,
      ventFlow: cn.ventW,
      isolated: cn.isolated,
    },
    scenario: { id: st.scenario.id, t0: st.scenario.t0, done: st.scenario.done, metrics: { ...st.scenario.metrics } },
    session: { ...st.session, stepT: st.session.stepT.slice(), score: { ...st.session.score, p1Last: { ...st.session.score.p1Last } } },
    secondary: {
      headerPressureBar: sec.pHeader * 10,
      condenserMbar: sec.pCond * 1e4,
      cwPumps: sec.cwPumps,
      vacuumPumps: sec.vacuumPumps,
      tCwIn: sec.tCwIn,
      fwPumps: Array.from(sec.fwPumps, (v) => v === 1),
      startupPump: sec.startupPump,
      fwHeaderBar: sec.pFwHeader * 10,
      tFw: sec.tFw,
      efw: Array.from(sec.efw, (v) => v === 1),
      bypass: sec.bypass,
      bypassFlow: sec.wBypass,
    },
    elec: {
      gridOk: st.elec.gridOk,
      reserveOk: st.elec.reserveOk,
      normalBus: st.elec.normalBus,
      island: st.elec.island,
      ebus: Array.from(st.elec.ebus, (v) => v === 1),
      diesel: Array.from(st.elec.diesel),
      dieselTimer: Array.from(st.elec.dieselTimer),
      dieselAuto: Array.from(st.elec.dieselAuto, (v) => v === 1),
      dieselFail: Array.from(st.elec.dieselFail, (v) => v === 1),
      dieselRepairIn: st.elec.dieselFail.some((v) => v === 1) ? Math.max(0, DIESEL_REPAIR_S - (st.t - (st.scenario.flags.dieselFailT ?? -1e9))) : -1,
      battery: Array.from(st.elec.battery),
    },
    turbine: {
      genPowerMW: sec.pEl / 1e6,
      netMW: sec.pNet / 1e6,
      mechMW: sec.pMech / 1e6,
      valve: sec.tValve,
      steamFlow: sec.wTurbine,
      rpm: (sec.speed * 60 * PLANT.GRID_HZ) / (PLANT.GEN_POLES / 2),
      speed: sec.speed,
      speedSp: ct.speedSp,
      phaseDeg: (sec.phase * 180) / Math.PI,
      breaker: sec.breaker,
      trip: sec.tTrip,
      tripCause: st.prot.turbineTripCause,
      loadTargetMW: ct.loadTarget / 1e6,
      loadSpMW: ct.loadSp / 1e6,
      mode: ct.turbineMode,
    },
    ctrl: {
      rodAuto: ct.rodAuto,
      rodBlock: ct.rodBlock,
      rodSeq: ct.rodSeq,
      lAuto: ct.lAuto,
      rodBank: ct.rodBank,
      rodSel: ct.rodSel,
      rodDir: ct.rodDir,
      rodSpeed: ct.rodDemandSpeed,
      boronMode: ct.boronMode,
      boronRate: ct.boronRate,
      boronTarget: ct.boronTarget,
      pzrPAuto: ct.pzrPAuto,
      pzrPSpBar: ct.pzrPSp * 10,
      heaterManual: ct.heaterManual,
      sprayManual: ct.sprayManual,
      porvManual: st.scenario.flags.porvManual === 1,
      pzrLAuto: ct.pzrLAuto,
      pzrLSp: ct.pzrLSp,
      chargingManual: ct.chargingManual,
      letdownSp: ct.letdownSp,
      sgLAuto: Array.from(ct.sgLAuto, (v) => v === 1),
      sgLSp: ct.sgLSp,
      fwValveManual: Array.from(ct.fwValveManual),
      bypassAuto: ct.bypassAuto,
      bypassSpBar: ct.bypassSp * 10,
      bypassManual: ct.bypassManual,
      reliefAuto: ct.reliefAuto,
      reliefSpBar: ct.reliefSp * 10,
      reliefManual: Array.from(ct.reliefManual),
      autoSync: ct.autoSync,
      speedTarget: ct.speedTarget,
      loadRateMWmin: (ct.loadRate * 60) / 1e6,
    },
    prot: { lowPowerBypass: st.prot.lowPowerBypass, efwStart: st.prot.efwStart, si: st.prot.si, tripTime: st.prot.tripTime },
    alarms: { ...st.prot.alarms },
    efficiency: c.pTh > 1e6 ? (100 * sec.pEl) / c.pTh : 0,
  };
}

/** Flüssigkeitsanteil der Behälterknoten (Ringraum, Kern, oberes Plenum) in % – grober „RDB-Füllstand“ */
export function vesselLevel(st: PlantState): number {
  const r = st.rcs;
  let v = 0;
  let l = 0;
  for (let i = DC; i <= UP; i++) {
    v += VOL[i];
    l += VOL[i] * (1 - r.alpha[i]);
  }
  return (100 * l) / v;
}

/** Kompakter Trendpunkt (1 Hz Simulationszeit) für Verlaufsanzeigen */
export interface TrendPoint {
  t: number;
  /** Reaktorleistung (%), thermisch (MW), Generator brutto (MW) */
  power: number;
  thermal: number;
  el: number;
  /** Primärdruck (bar), Temperaturen (°C), DH-Füllstand (%) */
  p: number;
  tAvg: number;
  tRef: number;
  tHot: number;
  tCold: number;
  pzrLevel: number;
  subcool: number;
  flow: number;
  /** Frischdampfdruck DE1/Sammler (bar), mittlerer DE-Füllstand (%), Dampf/Speisewasser gesamt (kg/s) */
  sgP: number;
  header: number;
  sgLevel: number;
  steam: number;
  fw: number;
  /** Bor (ppm), Reaktivitäten (pcm), Stabstellungen (% eingefahren) */
  boron: number;
  rho: number;
  xe: number;
  dBank: number;
  lBank: number;
  /** Formfaktoren und Grenzen */
  ao: number;
  mdnbr: number;
  tFuelMax: number;
  /** Turbine: Ventil (%), Drehzahl (1/min), Kondensatordruck (mbar), Umleitstation (%) */
  valve: number;
  rpm: number;
  cond: number;
  bypass: number;
  /** M6: SB-Druck (bar abs.), max. Hüllrohrtemperatur (°C), Leck- und Einspeisestrom (kg/s), RDB-Füllstand (%) */
  contP: number;
  tClad: number;
  leak: number;
  inject: number;
  vessel: number;
}

export function trendPoint(st: PlantState): TrendPoint {
  const bank = (b: BankId): number => {
    let s = 0;
    for (const i of BANK_RODS[b]) s += st.core.rods[i];
    return (100 * s) / BANK_RODS[b].length;
  };
  let lvl = 0;
  let steam = 0;
  let fw = 0;
  for (const g of st.sg) {
    lvl += g.levelNR / st.sg.length;
    steam += g.wSteam;
    fw += g.wFw + g.wEfw;
  }
  const sec = st.sec;
  return {
    t: st.t,
    power: st.core.n * 100,
    thermal: st.core.pTh / 1e6,
    el: sec.pEl / 1e6,
    p: st.rcs.p * 10,
    tAvg: st.rcs.tAvg,
    tRef: st.ctrl.tRef,
    tHot: st.rcs.tHot[0],
    tCold: st.rcs.tCold[0],
    pzrLevel: st.rcs.pzr.level,
    subcool: st.rcs.subcool,
    flow: (100 * st.rcs.Wc) / PLANT.W_CORE_NOM,
    sgP: st.sg[0].p * 10,
    header: sec.pHeader * 10,
    sgLevel: lvl,
    steam,
    fw,
    boron: st.core.boron,
    rho: st.core.rho,
    xe: st.core.rhoXe,
    dBank: bank('D'),
    lBank: bank('L'),
    ao: st.core.ao,
    mdnbr: Math.min(st.core.mdnbr, 10),
    tFuelMax: st.core.tFuelMax,
    valve: sec.tValve * 100,
    rpm: (sec.speed * 60 * PLANT.GRID_HZ) / (PLANT.GEN_POLES / 2),
    cond: sec.pCond * 1e4,
    bypass: sec.bypass * 100,
    contP: st.cont.p * 10,
    tClad: st.core.tCladMax,
    leak: st.rcs.breakW + st.sg.reduce((a, g) => a + g.tubeLeakW, 0),
    inject: st.rcs.siW,
    vessel: vesselLevel(st),
  };
}
