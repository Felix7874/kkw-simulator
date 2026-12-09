import { DECAY_HEAT_FRACTION, KINETICS, PLANT, REACTIVITY } from './core/constants';
import { BANK_RODS } from './core/coreLayout';
import { clamp } from './core/math';
import { buildTables, hLiquid, pSatMPa, satP, state, liquidCp, muLiquid, type SatProps } from './water/props';
import { newVesselState, vesselState } from './water/equilibrium';
import { createEmptyState, N_LOOPS, NZ, type PlantState } from './state';
import { CORE0, DC, HYD, L_CL, L_HL, L_SG, L_XO, loopMass, loopNode, momentumStep, pumpHead, UP, buoyancy, updateNodeProps, VOL } from './thermal/rcs';
import { SGC } from './thermal/sg';
import { lineDp, SEC } from './secondary/secondary';
import { CTRL } from './control/control';
import { initEccs } from './safety/eccs';
import { initContainment } from './safety/containment';
import { CORE_CAL, coreSteadyFuel, moderatorDensity, staticReactivity, updateShape } from './neutronics/coreModel';
import { decayHeatEquilibrium } from './neutronics/decayHeat';
import { poisonsEquilibrium } from './neutronics/poisons';
import { initAxialPhi, initialAssemblyBurnup, initRadialPhi } from './neutronics/shape';
import { pkEquilibrium } from './neutronics/kinetics';

/**
 * Anfangszustände und Kalibrierung.
 *
 * Die Kalibrierung bestimmt einmalig aus dem Referenzzustand (Volllast, Zyklusanfang, 1300 ppm, D-Bank 8 %,
 * Xe/Sm im Gleichgewicht) die Anlagenkonstanten: DE-Wärmedurchgang (p_DE = 64 bar bei Volllast),
 * Reibungsbeiwerte (Nenndurchsatz), Turbinen-Schluckfähigkeit und spezifische Arbeit (1410 MW brutto),
 * Referenzwerte für Doppler/Moderator und die Reaktivitätskonstante ρ₀ (kritisch im Referenzzustand).
 * Alle weiteren Zustände werden mit diesen Konstanten stationär gelöst (z. B. kritische Borkonzentration).
 */

export interface SteadyOptions {
  /** relative Reaktorleistung 0 … 1,05 (0 = heiß unterkritisch/Nulllast) */
  power: number;
  /** Zyklusabbrand (MWd/tSM) */
  burnup?: number;
  /** Xenon: Gleichgewicht zur Leistung oder xenonfrei */
  xenon?: 'eq' | 'none';
  /** D-Bank-Einfahrgrad (0 … 1) */
  dBank?: number;
  /** Borkonzentration vorgeben statt kritisch rechnen (ppm) */
  boron?: number;
}

const _s: SatProps = { p: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0, uf: 0, ug: 0 };
const _vs = newVesselState();
let calibrated = false;

const P_SG_100 = 6.4; // MPa
const T_VALVE_100 = 0.9;
const NR_LEVEL = 60;

function tOf(p: number, h: number): number {
  return state(p, h).T;
}
function hOfT(p: number, T: number): number {
  return hLiquid(p, T);
}

/** stationärer DE-Knoten: W(h_up − h) = UA(T(h) − T_s) → h (Newton) */
function sgNodeSteady(p: number, hUp: number, W: number, UA: number, Ts: number): number {
  let h = hUp;
  for (let i = 0; i < 30; i++) {
    const T = tOf(p, h);
    const cp = liquidCp(p, h);
    const f = W * (hUp - h) - UA * (T - Ts);
    const df = -W - UA / cp;
    const dh = -f / df;
    h += dh;
    if (Math.abs(dh) < 1e-9) break;
  }
  return h;
}

interface ThermalSolution {
  h: Float64Array;
  Ts: number;
  qSg: number; // kW je DE
}

/**
 * Stationäre Primärkreis-Enthalpien für Kernleistung pTh (W), Pumpenwärme je Schleife (W), Durchsatz W je Schleife,
 * Ziel-Mitteltemperatur tAvg; UA je DE (kW/K). Gibt Enthalpien und Sättigungstemperatur sekundär zurück.
 */
function solveThermal(p: number, pTh: number, qPump: number, Wk: number, tAvg: number, UA: number, axPower: Float64Array): ThermalSolution {
  const Wc = Wk * N_LOOPS;
  const qCoreKW = pTh / 1e3;
  // h_CL so, dass (T_HL + T_CL)/2 = tAvg
  let lo = hOfT(p, tAvg - 60);
  let hi = hOfT(p, tAvg + 5);
  for (let i = 0; i < 80; i++) {
    const m = 0.5 * (lo + hi);
    const tm = 0.5 * (tOf(p, m) + tOf(p, m + qCoreKW / Wc));
    if (tm > tAvg) hi = m;
    else lo = m;
  }
  const hCL = 0.5 * (lo + hi);
  const hHL = hCL + qCoreKW / Wc;
  const qPumpKW = qPump / 1e3;
  // T_s so, dass DE-Austritt + Pumpenwärme = h_CL
  const chainOut = (Ts: number): number => {
    let h = hHL;
    for (let s = 0; s < 4; s++) h = sgNodeSteady(p, h, Wk, UA / 4, Ts);
    return h + qPumpKW / Wk;
  };
  let a = 150;
  let b = tOf(p, hHL) - 0.01;
  for (let i = 0; i < 80; i++) {
    const m = 0.5 * (a + b);
    if (chainOut(m) > hCL) b = m;
    else a = m;
  }
  const Ts = 0.5 * (a + b);
  const h = new Float64Array(40);
  h[DC] = hCL;
  let hc = hCL;
  for (let j = 0; j < NZ; j++) {
    hc += (qCoreKW * axPower[j]) / NZ / Wc;
    h[CORE0 + j] = hc;
  }
  h[UP] = hc;
  for (let k = 0; k < N_LOOPS; k++) {
    h[loopNode(k, L_HL)] = hHL;
    let hs = hHL;
    for (let s = 0; s < 4; s++) {
      hs = sgNodeSteady(p, hs, Wk, UA / 4, Ts);
      h[loopNode(k, L_SG + s)] = hs;
    }
    h[loopNode(k, L_XO)] = hs + qPumpKW / Wk;
    h[loopNode(k, L_CL)] = hs + qPumpKW / Wk;
  }
  return { h, Ts, qSg: (qCoreKW + N_LOOPS * qPumpKW) / N_LOOPS };
}

function setRods(st: PlantState, dBank: number): void {
  st.core.rods.fill(0);
  for (const r of BANK_RODS.D) st.core.rods[r] = dBank;
}

/** Neutronik-Grundzustand für Leistung n (Gleichgewicht), inkl. Form-Iteration mit Xe/Doppler */
function initNeutronics(st: PlantState, n: number, burnup: number): void {
  const c = st.core;
  c.n = n;
  pkEquilibrium(c, n);
  decayHeatEquilibrium(c.H, n);
  c.burnup = burnup;
  initialAssemblyBurnup(c.asmBurnup);
  let mb = 0;
  for (let i = 0; i < c.asmBurnup.length; i++) mb += c.asmBurnup[i];
  mb /= c.asmBurnup.length;
  for (let i = 0; i < c.asmBurnup.length; i++) c.asmBurnup[i] += burnup * 0.9;
  for (let j = 0; j < NZ; j++) {
    const s = Math.sin((Math.PI * (j + 0.5)) / NZ);
    c.axBurnup[j] = (mb + burnup) * (0.72 + 0.4 * s);
  }
  initAxialPhi(c.axPhi);
  initRadialPhi(c.radPhi);
  c.axPhi.forEach((v, j) => (c.axPower[j] = v));
  updateShape(st, 0, true);
}

function shapeAndPoisons(st: PlantState, xenon: 'eq' | 'none'): number {
  const c = st.core;
  // Gedämpfte Fixpunkt-Iteration Form ↔ Xe/Doppler. Die Schleifenverstärkung der axialen Rückwirkung liegt
  // über 1 (ungedämpft pendelt die Iteration zwischen oben/unten), daher wird die Form relaxiert.
  const tmp = { I: new Float64Array(NZ), Xe: new Float64Array(NZ), Pm: new Float64Array(NZ), Sm: new Float64Array(NZ) };
  const prev = new Float64Array(NZ);
  const prevPhi = new Float64Array(NZ);
  let res = 1;
  for (let it = 0; it < 80; it++) {
    poisonsEquilibrium(tmp, xenon === 'eq' ? c.n : 0, c.axPower);
    c.I.set(tmp.I);
    c.Xe.set(tmp.Xe);
    c.Pm.set(tmp.Pm);
    // Samarium: stabil, nach Abschaltung bleibt der Gleichgewichtswert der Vorgeschichte (≈ γ_Pm/ν)
    poisonsEquilibrium(tmp, Math.max(c.n, 1), c.axPower);
    c.Sm.set(tmp.Sm);
    coreSteadyFuel(st);
    prev.set(c.axPower);
    prevPhi.set(c.axPhi);
    updateShape(st, 0, true);
    res = 0;
    for (let j = 0; j < NZ; j++) {
      res = Math.max(res, Math.abs(c.axPower[j] - prev[j]));
      c.axPower[j] = prev[j] + 0.3 * (c.axPower[j] - prev[j]);
      c.axPhi[j] = prevPhi[j] + 0.3 * (c.axPhi[j] - prevPhi[j]);
    }
    if (res < 1e-7) break;
  }
  return res;
}

/** Thermohydraulik + Sekundärseite stationär für Leistung pFrac */
function initThermal(st: PlantState, pFrac: number, UA: number): void {
  const r = st.rcs;
  const c = st.core;
  const p = PLANT.P_PRIMARY_NOM;
  r.p = p;
  r.pumpOn.fill(1);
  r.pumpSpeed.fill(1);
  const tAvg = PLANT.TAVG_0 + (PLANT.TAVG_100 - PLANT.TAVG_0) * clamp(pFrac, 0, 1);
  const pTh = PLANT.P_TH_NOM * ((1 - DECAY_HEAT_FRACTION) * c.n + DECAY_HEAT_FRACTION * c.n);
  // Durchsatz: bei kalibrierter Hydraulik iterativ aus der Impulsbilanz
  let Wk = HYD.W0;
  let qPump = HYD.DP0 > 0 ? (HYD.DP0 * (Wk / HYD.RHO_REF)) / PLANT.PUMP_EFF * 0.95 : 5.6e6;
  let sol = solveThermal(p, pTh, qPump, Wk, tAvg, UA, c.axPower);
  for (let it = 0; it < (HYD.K_L > 0 ? 6 : 1); it++) {
    r.h.set(sol.h);
    updateNodeProps(r);
    if (HYD.K_L > 0) {
      r.W.fill(Wk);
      r.Wc = Wk * N_LOOPS;
      for (let i = 0; i < 400; i++) momentumStep(r, 1);
      Wk = r.Wc / N_LOOPS;
      const rho = r.rho[loopNode(0, L_XO)];
      qPump = ((HYD.DP0 * pumpHead(1, Wk / HYD.W0) * (rho / HYD.RHO_REF) * (Wk / rho)) / PLANT.PUMP_EFF) * 0.95;
    }
    sol = solveThermal(p, pTh, qPump, Wk, tAvg, UA, c.axPower);
  }
  r.h.set(sol.h);
  r.W.fill(Wk);
  r.Wc = Wk * N_LOOPS;
  updateNodeProps(r);
  r.pumpHeat = qPump * N_LOOPS;
  // Druckhalter
  const pz = r.pzr;
  const levelSp = 28 + (55 - 28) * clamp((tAvg - PLANT.TAVG_0) / (PLANT.TAVG_100 - PLANT.TAVG_0), 0, 1);
  const s = satP(p, _s);
  const vl = (levelSp / 100) * PLANT.PZR_V;
  const ml = vl / s.vf;
  const mg = (PLANT.PZR_V - vl) / s.vg;
  pz.M = ml + mg;
  pz.U = ml * s.uf + mg * s.ug;
  vesselState(pz.M, pz.U, PLANT.PZR_V, p, _vs);
  pz.level = (100 * _vs.vLiq) / PLANT.PZR_V;
  pz.x = _vs.x;
  pz.T = _vs.T;
  pz.vLiq = _vs.vLiq;
  pz.heaterProp = 0.5;
  r.Mtot = loopMass(r, p) + pz.M;
  r.prtM = 25000;
  r.prtT = 40;
  r.prtP = 0.1;
  // Dampferzeuger
  const sec = st.sec;
  const load = clamp(pFrac, 0, 1);
  sec.tFw = 160 + (PLANT.T_FW_100 - 160) * load;
  const psg = pSatMPa(sol.Ts);
  const ss = satP(psg, _s);
  const hfw = hLiquid(psg, sec.tFw);
  for (let k = 0; k < N_LOOPS; k++) {
    const sg = st.sg[k];
    const Q = sol.qSg; // kW
    const wst = Q / (ss.hg - hfw);
    const gen = Math.max(Q - wst * Math.max(ss.hf - hfw, 0), 0) / (ss.hg - ss.hf);
    sg.vSw = gen * ss.vg * SGC.T_RES;
    const vMix = SGC.NR_LO + (NR_LEVEL / 100) * (SGC.NR_HI - SGC.NR_LO);
    const vl2 = vMix - sg.vSw;
    const m1 = vl2 / ss.vf;
    const m2 = (SGC.V - vl2) / ss.vg;
    sg.M = m1 + m2;
    sg.U = m1 * ss.uf + m2 * ss.ug;
    sg.p = psg;
    vesselState(sg.M, sg.U, SGC.V, psg, _vs);
    sg.x = _vs.x;
    sg.T = _vs.T;
    sg.vLiq = _vs.vLiq;
    sg.mLiq = _vs.mLiq;
    sg.levelNR = NR_LEVEL;
    sg.levelWR = (vMix / SGC.WR_HI) * 100;
    sg.wSteam = wst;
    sg.wFw = wst;
    sg.Q = Q * 1e3;
    sg.tFw = sec.tFw;
    sg.msiv = true;
  }
  st.ctrl.sgLSp = NR_LEVEL;
}

/** Sekundärseite (Turbine, Generator, Kondensator, Speisewasser) stationär */
function initSecondary(st: PlantState, online: boolean): void {
  const sec = st.sec;
  const sg = st.sg;
  const wst = sg[0].wSteam;
  const rho = 1 / satP(sg[0].p, _s).vg;
  const dp = lineDp(rho, wst);
  sec.pHeader = sg[0].p - dp;
  sec.cwPumps = 4;
  sec.vacuumPumps = true;
  const ctrl = st.ctrl;
  ctrl.bypassSp = pSatMPa(PLANT.TAVG_0 + 0.5);
  if (online) {
    sec.tValve = (N_LOOPS * wst) / (SEC.K_T * sec.pHeader);
    sec.tValveDem = sec.tValve;
    sec.wTurbine = N_LOOPS * wst;
    sec.bypass = 0;
    sec.wBypass = 0;
    sec.fwPumps.set([1, 1, 0]);
    sec.startupPump = false;
  } else {
    sec.tValve = 0;
    sec.tValveDem = 0;
    sec.wTurbine = 0;
    sec.bypass = (N_LOOPS * wst) / (SEC.K_B * sec.pHeader);
    sec.wBypass = N_LOOPS * wst;
    sec.fwPumps.set([0, 0, 0]);
    sec.startupPump = true;
  }
  // Kondensator stationär
  const cw = 1;
  const f = (0.8 * sec.wTurbine + sec.wBypass) / SEC.W_NOM;
  const T = sec.tCwIn + (SEC.DT_CW * f) / cw + SEC.TTD * Math.min(f / cw, 1.5) + 1;
  sec.pCond = Math.min(pSatMPa(T), 0.101);
  // Turbine/Generator
  if (online) {
    const ratio = Math.log(sec.pHeader / sec.pCond) / Math.log(SEC.P0_REF / SEC.PC_REF);
    const q = Math.min(sec.wTurbine / SEC.W_NOM, 1.2);
    const w = SEC.W_SPEC * Math.pow(ratio, 0.75) * (1 - 0.12 * (1 - Math.min(q, 1)) ** 2);
    const P = sec.wTurbine * w * 1e3;
    sec.pHP = SEC.HP_FRAC * P;
    sec.pLP = (1 - SEC.HP_FRAC) * P;
    sec.pMech = P;
    sec.speed = 1;
    sec.phase = 0;
    sec.breaker = true;
    sec.pEl = (P - SEC.P_WINDAGE * SEC.S_BASE) * SEC.ETA_GEN;
    ctrl.turbineMode = 'load';
    ctrl.loadSp = sec.pEl;
    ctrl.loadTarget = sec.pEl;
    ctrl.loadRate = (0.02 * PLANT.P_EL_NOM) / 60;
    ctrl.turbineI = sec.tValve;
    ctrl.speedSp = 1;
    ctrl.speedTarget = 1;
  } else {
    sec.pHP = sec.pLP = sec.pMech = 0;
    sec.speed = 0;
    sec.breaker = false;
    sec.pEl = 0;
    ctrl.turbineMode = 'off';
    ctrl.loadSp = 0;
    ctrl.loadTarget = 0;
    ctrl.loadRate = (0.02 * PLANT.P_EL_NOM) / 60;
    ctrl.bypassI = sec.bypass;
  }
  sec.pNet = sec.pEl - PLANT.P_AUX_NOM;
  // Speisewasser: Ventilstellungen passend zum Durchsatz
  let cap = 0;
  for (let i = 0; i < 3; i++) if (sec.fwPumps[i]) cap += SEC.FW_PUMP_NOM;
  if (sec.startupPump) cap += SEC.SU_PUMP_NOM;
  const wTot = sg.reduce((a, s) => a + s.wFw, 0);
  sec.pFwHeader = SEC.FW_SHUTOFF * (1 - 0.45 * (wTot / cap) ** 2);
  for (const s of sg) s.fwValve = clamp(s.wFw / (SEC.FW_CV * Math.sqrt(Math.max(sec.pFwHeader - s.p, 0.01))), 0, 1);
  // Druckhalter/Volumenregelung
  const r = st.rcs;
  r.letdown = ctrl.letdownSp;
  r.charging = ctrl.letdownSp;
  r.chargingT = Math.min(r.tCold[1] - 25, 270);
  ctrl.pzrLSp = r.pzr.level;
  ctrl.tRef = r.tAvg;
}

/** einmalige Kalibrierung der Anlagenkonstanten am Referenzzustand */
export function calibrate(): void {
  if (calibrated) return;
  calibrated = true;
  buildTables();
  const st = createEmptyState();
  setRods(st, 0.08);
  st.core.boron = REACTIVITY.CB_BOC;
  initNeutronics(st, 1, 0);
  // Hydraulik-Referenz: Dichte im Pumpenbogen bei Volllast
  const p = PLANT.P_PRIMARY_NOM;
  const tcold = PLANT.TAVG_100 - 17.5;
  HYD.RHO_REF = state(p, hLiquid(p, tcold)).rho;
  HYD.MU_REF = muLiquid(PLANT.TAVG_100);
  HYD.DP0 = HYD.RHO_REF * 9.81 * PLANT.PUMP_HEAD_NOM;
  const qPump = ((HYD.DP0 * (HYD.W0 / HYD.RHO_REF)) / PLANT.PUMP_EFF) * 0.95;
  // UA so, dass p_DE(100 %) = 6,4 MPa
  const TsTarget = satP(P_SG_100, _s).T;
  const tAvg = PLANT.TAVG_100;
  let lo = 1e4;
  let hi = 1e6;
  for (let i = 0; i < 60; i++) {
    const m = Math.sqrt(lo * hi);
    const sol = solveThermal(p, PLANT.P_TH_NOM, qPump, HYD.W0, tAvg, m, st.core.axPower);
    if (sol.Ts > TsTarget) hi = m;
    else lo = m;
  }
  SGC.UA0 = Math.sqrt(lo * hi);
  initThermal(st, 1, SGC.UA0);
  // Reibungsbeiwerte: Pumpenförderdruck + Auftrieb = Reibung bei W0 (55 % Schleife / 45 % Behälter)
  const r = st.rcs;
  const dpPump = HYD.DP0 * pumpHead(1, 1) * (r.rho[loopNode(0, L_XO)] / HYD.RHO_REF);
  const dpTot = dpPump + buoyancy(r, 0);
  HYD.K_L = (0.55 * dpTot) / (HYD.W0 * HYD.W0);
  HYD.K_C = (0.45 * dpTot) / (N_LOOPS * HYD.W0) ** 2;
  // Kern: Form/Xe/Doppler iterieren, dann Referenzen festlegen
  shapeAndPoisons(st, 'eq');
  initThermal(st, 1, SGC.UA0);
  coreSteadyFuel(st);
  CORE_CAL.T_F_REF = st.core.tFuelEff;
  CORE_CAL.RHO_W_REF = moderatorDensity(st);
  staticReactivity(st);
  const c = st.core;
  CORE_CAL.RHO0 = -(c.rhoRods + c.rhoBoron + c.rhoMod + c.rhoXe + c.rhoSm + c.rhoBurnup);
  // Sekundärseite: Turbinenventil 90 % bei Volllast, spezifische Arbeit für 1410 MW brutto
  const wst = st.sg[0].wSteam;
  const rho = 1 / satP(st.sg[0].p, _s).vg;
  const ph = st.sg[0].p - lineDp(rho, wst);
  SEC.K_T = (N_LOOPS * wst) / (T_VALVE_100 * ph);
  SEC.W_NOM = N_LOOPS * wst;
  st.sec.tCwIn = 22;
  const f = 0.8;
  const pc = pSatMPa(st.sec.tCwIn + SEC.DT_CW * f + SEC.TTD * f + 1);
  const ratio = Math.log(ph / pc) / Math.log(SEC.P0_REF / SEC.PC_REF);
  const pMechNeed = PLANT.P_EL_NOM / SEC.ETA_GEN + SEC.P_WINDAGE * SEC.S_BASE;
  SEC.W_SPEC = pMechNeed / (SEC.W_NOM * 1e3 * Math.pow(ratio, 0.75));
  void VOL;
  void CTRL;
}

/** Kritische Borkonzentration für den aktuellen Zustand (ppm) */
export function criticalBoron(st: PlantState): number {
  const c = st.core;
  let cb = c.boron;
  for (let it = 0; it < 30; it++) {
    c.boron = cb;
    staticReactivity(st);
    const rest = CORE_CAL.RHO0 + c.rhoRods + c.rhoMod + c.rhoXe + c.rhoSm + c.rhoBurnup + c.rhoDoppler;
    const rw = moderatorDensity(st);
    const perPpm = REACTIVITY.BORON_WORTH * (rw / CORE_CAL.RHO_W_REF);
    const cbNew = Math.max(rest / perPpm, 0);
    if (Math.abs(cbNew - cb) < 1e-6) break;
    cb = cbNew;
  }
  c.boron = cb;
  staticReactivity(st);
  return cb;
}

/** Stationärer Anfangszustand */
export function buildSteadyState(opt: SteadyOptions): PlantState {
  calibrate();
  const st = createEmptyState();
  const power = clamp(opt.power, 0, 1.05);
  const xenon = opt.xenon ?? 'eq';
  const burnup = opt.burnup ?? 0;
  const n = Math.max(power, 1e-6);
  setRods(st, opt.dBank ?? (power > 0.2 ? 0.08 : 0.45));
  st.core.boron = opt.boron ?? REACTIVITY.CB_BOC * (1 - burnup / REACTIVITY.CYCLE_LENGTH);
  initNeutronics(st, n, burnup);
  initThermal(st, power, SGC.UA0);
  shapeAndPoisons(st, xenon);
  initThermal(st, power, SGC.UA0);
  coreSteadyFuel(st);
  if (opt.boron === undefined) criticalBoron(st);
  else staticReactivity(st);
  const c = st.core;
  c.rho = CORE_CAL.RHO0 + c.rhoRods + c.rhoBoron + c.rhoMod + c.rhoXe + c.rhoSm + c.rhoBurnup + c.rhoDoppler;
  c.tFuelEffRef = CORE_CAL.T_F_REF;
  initSecondary(st, power >= 0.1);
  st.ctrl.boronTarget = c.boron;
  st.ctrl.rodAuto = power >= 0.1;
  st.prot.lowPowerBypass = false;
  st.core.period = Infinity;
  initEccs(st);
  initContainment(st);
  return st;
}

export const SCENARIO_STATES = {
  hfp: () => buildSteadyState({ power: 1 }),
  hfpMoc: () => buildSteadyState({ power: 1, burnup: 6000 }),
  part50: () => buildSteadyState({ power: 0.5 }),
  hzp: () => buildSteadyState({ power: 1e-6, xenon: 'none', dBank: 0.45 }),
  hsb: () => buildHotStandby(),
};

/**
 * Heiß unterkritisch (Ausgangszustand für das geführte Anfahren, M7): Primärkreis auf Nulllast-
 * Temperatur und Betriebsdruck, alle Steuerelemente eingefahren, Borkonzentration so, dass der Reaktor
 * mit voll ausgefahrenen Abschalt-/L-Bänken und D-Bank bei ≈ 45 % kritisch wird (xenonfrei).
 * Die Neutronendichte startet auf Quellniveau (Gleichgewicht der Quelle mit der Unterkritikalität).
 */
export function buildHotStandby(): PlantState {
  const st = buildSteadyState({ power: 1e-6, xenon: 'none', dBank: 0.45 });
  const c = st.core;
  c.rods.fill(1);
  staticReactivity(st);
  c.rho = CORE_CAL.RHO0 + c.rhoRods + c.rhoBoron + c.rhoMod + c.rhoXe + c.rhoSm + c.rhoBurnup + c.rhoDoppler;
  // Quellgleichgewicht: n = S·Λ/(−ρ) (ρ absolut), Vorläufer im Gleichgewicht dazu
  const n = Math.min(1e-6, (KINETICS.SOURCE * KINETICS.LAMBDA_PROMPT) / Math.max(1e-4, -c.rho * 1e-5));
  pkEquilibrium(c, n);
  st.ctrl.rodAuto = false;
  st.ctrl.lAuto = false;
  return st;
}
