import { PLANT } from './core/constants';
import { BANK_IDS, BANK_RODS, type BankId } from './core/coreLayout';
import type { PlantState, BoronMode, TurbineMode } from './state';
import { N_LOOPS } from './state';
import { SEC } from './secondary/secondary';
import { CORE0 } from './thermal/rcs';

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
  };
  sg: { pBar: number; levelNR: number; levelWR: number; steam: number; fw: number; efw: number; qMW: number; fwValve: number; msiv: boolean; relief: number; safety: boolean; T: number }[];
  secondary: { headerPressureBar: number; condenserMbar: number; cwPumps: number; fwPumps: boolean[]; startupPump: boolean; fwHeaderBar: number; tFw: number; efw: boolean[]; bypass: number; bypassFlow: number };
  turbine: {
    genPowerMW: number;
    netMW: number;
    mechMW: number;
    valve: number;
    steamFlow: number;
    rpm: number;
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
    lAuto: boolean;
    rodBank: string;
    rodDir: number;
    rodSpeed: number;
    boronMode: BoronMode;
    boronRate: number;
    boronTarget: number;
    pzrPAuto: boolean;
    pzrPSpBar: number;
    pzrLAuto: boolean;
    pzrLSp: number;
    sgLAuto: boolean[];
    sgLSp: number;
    bypassAuto: boolean;
    bypassSpBar: number;
    reliefAuto: boolean;
    autoSync: boolean;
  };
  alarms: Record<string, boolean>;
  /** Wirkungsgrad brutto (%) */
  efficiency: number;
}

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
  for (let j = 0; j < c.axPower.length; j++) coreT.push(r.T[CORE0 + j]);
  const pctW = (w: number) => (100 * w) / (PLANT.W_CORE_NOM / N_LOOPS);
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
    })),
    secondary: {
      headerPressureBar: sec.pHeader * 10,
      condenserMbar: sec.pCond * 1e4,
      cwPumps: sec.cwPumps,
      fwPumps: Array.from(sec.fwPumps, (v) => v === 1),
      startupPump: sec.startupPump,
      fwHeaderBar: sec.pFwHeader * 10,
      tFw: sec.tFw,
      efw: Array.from(sec.efw, (v) => v === 1),
      bypass: sec.bypass,
      bypassFlow: sec.wBypass,
    },
    turbine: {
      genPowerMW: sec.pEl / 1e6,
      netMW: sec.pNet / 1e6,
      mechMW: sec.pMech / 1e6,
      valve: sec.tValve,
      steamFlow: sec.wTurbine,
      rpm: (sec.speed * 60 * PLANT.GRID_HZ) / (PLANT.GEN_POLES / 2),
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
      lAuto: ct.lAuto,
      rodBank: ct.rodBank,
      rodDir: ct.rodDir,
      rodSpeed: ct.rodDemandSpeed,
      boronMode: ct.boronMode,
      boronRate: ct.boronRate,
      boronTarget: ct.boronTarget,
      pzrPAuto: ct.pzrPAuto,
      pzrPSpBar: ct.pzrPSp * 10,
      pzrLAuto: ct.pzrLAuto,
      pzrLSp: ct.pzrLSp,
      sgLAuto: Array.from(ct.sgLAuto, (v) => v === 1),
      sgLSp: ct.sgLSp,
      bypassAuto: ct.bypassAuto,
      bypassSpBar: ct.bypassSp * 10,
      reliefAuto: ct.reliefAuto,
      autoSync: ct.autoSync,
    },
    alarms: { ...st.prot.alarms },
    efficiency: c.pTh > 1e6 ? (100 * sec.pEl) / c.pTh : 0,
  };
}

/** Kompakter Trendpunkt (1 Hz Simulationszeit) für Verlaufsanzeigen */
export interface TrendPoint {
  t: number;
  power: number;
  thermal: number;
  el: number;
  p: number;
  tAvg: number;
  tHot: number;
  tCold: number;
  pzrLevel: number;
  sgP: number;
  sgLevel: number;
  boron: number;
  rho: number;
  xe: number;
  dBank: number;
}

export function trendPoint(st: PlantState): TrendPoint {
  let dsum = 0;
  for (const i of BANK_RODS.D) dsum += st.core.rods[i];
  return {
    t: st.t,
    power: st.core.n * 100,
    thermal: st.core.pTh / 1e6,
    el: st.sec.pEl / 1e6,
    p: st.rcs.p * 10,
    tAvg: st.rcs.tAvg,
    tHot: st.rcs.tHot[0],
    tCold: st.rcs.tCold[0],
    pzrLevel: st.rcs.pzr.level,
    sgP: st.sg[0].p * 10,
    sgLevel: st.sg.reduce((a, g) => a + g.levelNR, 0) / st.sg.length,
    boron: st.core.boron,
    rho: st.core.rho,
    xe: st.core.rhoXe,
    dBank: dsum / BANK_RODS.D.length,
  };
}

void SEC;
