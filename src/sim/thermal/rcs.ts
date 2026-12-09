import { PLANT } from '../core/constants';
import { rootDecreasing } from '../core/math';
import { liquidCp, liquidV, muLiquid, P_MAX, P_MIN, satP, state, type SatProps, type WaterState } from '../water/props';
import { vPU, vesselState, newVesselState } from '../water/equilibrium';
import { N_LOOPS, N_RCS, NZ, type RcsState } from '../state';

/**
 * Primärkreis: 40 Knoten (Ringraum, 10 Kernknoten, oberes Plenum, je Schleife heißer Strang, 4 DE-Abschnitte,
 * Pumpenbogen + Pumpe, kalter Strang). Druckhalter als Gleichgewichtsbehälter.
 *
 * Energie (nichtkonservative Form, implizit/Upwind):
 *   M_i·dh_i/dt = |W|·(h_stromauf − h_i) + Σ Zuflüsse·(h_x − h_i) + Q_i + V_i·dp/dt
 * Jeder Knoten ist affin in h(Ringraum) bzw. h(oberes Plenum); die Mischung in diesen beiden Knoten
 * ergibt ein 2×2-System. Rückströmung in einzelnen Schleifen wird unterstützt.
 *
 * Impuls je Schleife (Kreis: Ringraum → Kern → Plenum → Schleife k → Ringraum):
 *   I_L·dW_k/dt + I_C·dW_c/dt = Δp_Pumpe(s, W_k) − K_L·W_k|W_k| − K_C·W_c|W_c| − g·Σρ_iΔz_i,   W_c = Σ W_k
 * semi-implizit linearisiert; die Kopplung über W_c ist eine Rang-1-Matrix (Sherman–Morrison).
 *
 * Druck: Volumenbedingung. Die Schleifenknoten haben festes Volumen, ihre Masse folgt aus ρ(p, h).
 * Gesucht ist p, sodass der Druckhalter mit der Restmasse M_ges − M_Schleife(p) und seiner Energie
 * genau sein Volumen füllt. Das erfasst Wärmedehnung (Ein-/Ausströmen), Kompressibilität bei
 * wassergefülltem Druckhalter und Ausdampfen in den Schleifen (Zweiphasen-Knoten).
 */

// ---------------- Topologie ----------------
export const DC = 0;
export const CORE0 = 1;
export const UP = 11;
export const LOOP_BASE = 12;
export const NPL = 7;
export const L_HL = 0;
export const L_SG = 1; // 1..4
export const L_XO = 5;
export const L_CL = 6;
export const loopNode = (k: number, off: number): number => LOOP_BASE + k * NPL + off;
export const PZR_LOOP = 0;
export const SPRAY_LOOPS = [0, 1];
export const CHARGING_NODE = loopNode(1, L_CL);
export const LETDOWN_NODE = loopNode(3, L_XO);

/** Knotenvolumina (m³) */
export const VOL = new Float64Array(N_RCS);
/** Höhendifferenz in Vorwärts-Strömungsrichtung (m) */
export const DZ = new Float64Array(N_RCS);
(() => {
  VOL[DC] = 42;
  DZ[DC] = -6.4;
  for (let j = 0; j < NZ; j++) {
    VOL[CORE0 + j] = 19 / NZ;
    DZ[CORE0 + j] = PLANT.CORE_HEIGHT / NZ;
  }
  VOL[UP] = 48;
  DZ[UP] = 2.5;
  const lv = [8.2, 4.8, 4.8, 4.8, 4.8, 11, 3];
  const lz = [1, 5.5, 5.5, -5.5, -5.5, -1, 0];
  for (let k = 0; k < N_LOOPS; k++)
    for (let o = 0; o < NPL; o++) {
      VOL[loopNode(k, o)] = lv[o];
      DZ[loopNode(k, o)] = lz[o];
    }
})();
export const V_LOOPS = VOL.reduce((a, b) => a + b, 0);

/** Hydraulik-Parameter (werden in calib.ts aus dem Referenzzustand bestimmt) */
export const HYD = {
  W0: PLANT.W_CORE_NOM / N_LOOPS,
  /** Trägheiten (1/m) */
  I_L: 400,
  I_C: 12,
  /** Nennförderdruck je Pumpe (Pa) bei Referenzdichte */
  DP0: 0,
  RHO_REF: 745,
  MU_REF: 9.0e-5,
  K_L: 0,
  K_C: 0,
};

/**
 * Pumpenkennlinie (Homologie, vereinfacht): H/H0 = 1,25·s|s| + 0,1·s·q − k·q|q|
 * mit k = 0,35 bei Vorwärtsströmung und k = K_REV bei Rückströmung (durchströmte, (fast) stehende Pumpe:
 * deutlich höherer Widerstand). K_REV ist so gewählt, dass bei 3-Pumpen-Betrieb die Rückströmung durch
 * die abgeschaltete Schleife ≈ 30 % des Schleifen-Nenndurchsatzes und der Kerndurchsatz ≈ 75 % beträgt
 * (Größenordnung für 4-Loop-DWR; keine Rücklaufsperre modelliert).
 */
const K_REV = 2.0;
export function pumpHead(s: number, q: number): number {
  const k = q < 0 ? K_REV : 0.35;
  return 1.25 * s * Math.abs(s) + 0.1 * s * q - k * q * Math.abs(q);
}
function pumpHeadDq(s: number, q: number): number {
  const k = q < 0 ? K_REV : 0.35;
  return 0.1 * s - 2 * k * Math.abs(q);
}

const _ws: WaterState = { T: 0, v: 0, rho: 0, xe: 0, alpha: 0 };
const _sat: SatProps = { p: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0, uf: 0, ug: 0 };

/** abgeleitete Knotengrößen aus (p, h) aktualisieren */
export function updateNodeProps(r: RcsState): void {
  for (let i = 0; i < N_RCS; i++) {
    state(r.p, r.h[i], _ws);
    r.T[i] = _ws.T;
    r.rho[i] = _ws.rho;
    r.xe[i] = _ws.xe;
    r.alpha[i] = _ws.alpha;
  }
  let th = 0;
  let tc = 0;
  for (let k = 0; k < N_LOOPS; k++) {
    r.tHot[k] = r.T[loopNode(k, L_HL)];
    r.tCold[k] = r.T[loopNode(k, L_CL)];
    th += r.tHot[k];
    tc += r.tCold[k];
  }
  r.tAvg = (th + tc) / (2 * N_LOOPS);
  r.dT = (th - tc) / N_LOOPS;
  const ts = satP(r.p, _sat).T;
  let tmax = -1e9;
  for (let i = CORE0; i <= UP; i++) tmax = Math.max(tmax, r.T[i]);
  for (let k = 0; k < N_LOOPS; k++) tmax = Math.max(tmax, r.tHot[k]);
  r.subcool = ts - tmax;
}

// ---------------- Impuls ----------------
const Fk = new Float64Array(N_LOOPS);
const Dk = new Float64Array(N_LOOPS);

/** Auftriebsterm des Kreises über Schleife k (Pa): −g·Σρ_iΔz_i */
export function buoyancy(r: RcsState, k: number): number {
  let s = r.rho[DC] * DZ[DC] + r.rho[UP] * DZ[UP];
  for (let j = 0; j < NZ; j++) s += r.rho[CORE0 + j] * DZ[CORE0 + j];
  for (let o = 0; o < NPL; o++) s += r.rho[loopNode(k, o)] * DZ[loopNode(k, o)];
  return -9.81 * s;
}

/** Reibungsbeiwert-Korrektur für kleine Re (Blasius-artig, begrenzt) */
function fricFactor(q: number, mu: number): number {
  const re = Math.max(Math.abs(q) * (HYD.MU_REF / mu), 1e-3);
  return Math.min(Math.max(Math.pow(re, -0.2), 1), 3.5);
}

/** Förderdruck einer Pumpe (Pa) */
export function pumpDp(r: RcsState, k: number): number {
  const q = r.W[k] / HYD.W0;
  return HYD.DP0 * pumpHead(r.pumpSpeed[k], q) * (r.rho[loopNode(k, L_XO)] / HYD.RHO_REF);
}

export function momentumStep(r: RcsState, dt: number): void {
  const W0 = HYD.W0;
  const muL = muLiquid(r.tAvg);
  const qc = r.Wc / (N_LOOPS * W0);
  const fc = fricFactor(qc, muL);
  const Fc = -HYD.K_C * fc * r.Wc * Math.abs(r.Wc);
  const Jc = -2 * HYD.K_C * fc * Math.abs(r.Wc);
  const c = HYD.I_C / dt - Jc;
  let sF = 0;
  let sInv = 0;
  for (let k = 0; k < N_LOOPS; k++) {
    const q = r.W[k] / W0;
    const s = r.pumpSpeed[k];
    const rr = r.rho[loopNode(k, L_XO)] / HYD.RHO_REF;
    const fl = fricFactor(q, muL);
    const H = HYD.DP0 * pumpHead(s, q) * rr;
    const dH = (HYD.DP0 * pumpHeadDq(s, q) * rr) / W0;
    const F = H - HYD.K_L * fl * r.W[k] * Math.abs(r.W[k]) + Fc + buoyancy(r, k);
    const J = dH - 2 * HYD.K_L * fl * Math.abs(r.W[k]);
    Fk[k] = F;
    Dk[k] = Math.max(HYD.I_L / dt - J, HYD.I_L / dt);
    sF += F / Dk[k];
    sInv += 1 / Dk[k];
  }
  const S = sF / (1 + c * sInv);
  let wc = 0;
  for (let k = 0; k < N_LOOPS; k++) {
    r.W[k] += (Fk[k] - c * S) / Dk[k];
    wc += r.W[k];
  }
  r.Wc = wc;
}

/** Pumpenwärme (W) aus hydraulischer Leistung und Wirkungsgrad */
export function pumpHeat(r: RcsState, k: number): number {
  const dp = Math.max(pumpDp(r, k), 0);
  const qv = Math.abs(r.W[k]) / r.rho[loopNode(k, L_XO)];
  return r.pumpSpeed[k] > 0.01 ? ((dp * qv) / PLANT.PUMP_EFF) * 0.95 : 0;
}

// ---------------- Energie ----------------
const den = new Float64Array(N_RCS);
const num = new Float64Array(N_RCS);
const A = new Float64Array(N_RCS);
const B = new Float64Array(N_RCS);
const REF = new Uint8Array(N_RCS); // 0 = DC, 1 = UP
const uaLin = new Float64Array(N_RCS);
const uaConst = new Float64Array(N_RCS);
const LOOP_FWD = [L_HL, 1, 2, 3, 4, L_XO, L_CL];
const LOOP_REV = [L_CL, L_XO, 4, 3, 2, 1, L_HL];
const CORE_FWD = Array.from({ length: NZ }, (_, j) => j);
const CORE_REV = CORE_FWD.slice().reverse();

export interface EnergyInputs {
  /** zugeführte Wärme je Knoten (kW): Kern, Pumpen, Verluste */
  q: Float64Array;
  /** DE: Sättigungstemperatur sekundär (°C) und UA je Rohrabschnitt (kW/K), 4 × 4 */
  sgTs: Float64Array;
  sgUA: Float64Array;
  /** äußere Zuflüsse je Knoten (kg/s, nur > 0 wirkt auf h) und deren Enthalpie (kJ/kg) */
  extW: Float64Array;
  extH: Float64Array;
  /** zusätzliche Durchströmung Ringraum → Kern → oberes Plenum aus der Notkühl-Einspeisung (kg/s) */
  through?: number;
}

/** Ergebnis: an die DE abgegebene Wärme je Schleife (kW, positiv = primär → sekundär) */
export const sgHeat = new Float64Array(N_LOOPS);

function chain(nodes: number[], base: number, W: number, ref: number): number {
  let a = 0;
  let b = 1;
  let last = -1;
  for (const o of nodes) {
    const i = base + o;
    const d = den[i] + W;
    const ai = num[i] / d;
    const bi = W / d;
    a = ai + bi * a;
    b = bi * b;
    A[i] = a;
    B[i] = b;
    REF[i] = ref;
    last = i;
  }
  return last;
}

export function energyStep(r: RcsState, dt: number, inp: EnergyInputs): void {
  const dpdt = r.dpdt * 1e3; // kPa/s
  for (let i = 0; i < N_RCS; i++) {
    const M = VOL[i] * r.rho[i];
    den[i] = M / dt;
    num[i] = (M * r.h[i]) / dt + inp.q[i] + VOL[i] * dpdt;
    if (inp.extW[i] > 0) {
      den[i] += inp.extW[i];
      num[i] += inp.extW[i] * inp.extH[i];
    }
    uaLin[i] = 0;
    uaConst[i] = 0;
  }
  // Druckhalter-Ausströmung in den heißen Strang
  const pzr = r.pzr;
  if (pzr.surge < 0) {
    const i = loopNode(PZR_LOOP, L_HL);
    den[i] += -pzr.surge;
    num[i] += -pzr.surge * pzr.surgeH;
  }
  // DE-Wärmeübergang implizit linearisiert: Q = −UA·(T_i + (h' − h)/c_p − T_s)
  for (let k = 0; k < N_LOOPS; k++) {
    for (let s = 0; s < 4; s++) {
      const i = loopNode(k, L_SG + s);
      const UA = inp.sgUA[k * 4 + s];
      const Ts = inp.sgTs[k];
      const cp = r.xe[i] < 0 ? liquidCp(r.p, r.h[i]) : 1e4;
      uaLin[i] = UA / cp;
      uaConst[i] = -UA * (r.T[i] - r.h[i] / cp - Ts);
      den[i] += uaLin[i];
      num[i] += uaConst[i];
    }
  }
  // Ketten aufbauen
  let a11 = den[DC];
  let a22 = den[UP];
  let a12 = 0;
  let a21 = 0;
  let b1 = num[DC];
  let b2 = num[UP];
  for (let k = 0; k < N_LOOPS; k++) {
    const W = r.W[k];
    const base = LOOP_BASE + k * NPL;
    if (W >= 0) {
      const last = chain(LOOP_FWD, base, W, 1);
      a11 += W;
      a12 -= W * B[last];
      b1 += W * A[last];
    } else {
      const last = chain(LOOP_REV, base, -W, 0);
      a22 += -W;
      a21 -= -W * B[last];
      b2 += -W * A[last];
    }
  }
  const Wc = r.Wc + (inp.through ?? 0);
  if (Wc >= 0) {
    const last = chain(CORE_FWD, CORE0, Wc, 0);
    a22 += Wc;
    a21 -= Wc * B[last];
    b2 += Wc * A[last];
  } else {
    const last = chain(CORE_REV, CORE0, -Wc, 1);
    a11 += -Wc;
    a12 -= -Wc * B[last];
    b1 += -Wc * A[last];
  }
  const det = a11 * a22 - a12 * a21;
  const hDC = (b1 * a22 - a12 * b2) / det;
  const hUP = (a11 * b2 - a21 * b1) / det;
  r.h[DC] = hDC;
  r.h[UP] = hUP;
  for (let i = 0; i < N_RCS; i++) {
    if (i === DC || i === UP) continue;
    r.h[i] = A[i] + B[i] * (REF[i] === 0 ? hDC : hUP);
  }
  for (let k = 0; k < N_LOOPS; k++) {
    let q = 0;
    for (let s = 0; s < 4; s++) {
      const i = loopNode(k, L_SG + s);
      q += -(uaConst[i] - uaLin[i] * r.h[i]);
    }
    sgHeat[k] = q;
  }
}

// ---------------- Druck / Druckhalter ----------------
export interface PressureInputs {
  /** Netto äußerer Massenstrom in die Schleifen (kg/s): Einspeisung − Entnahme − Leck */
  netExt: number;
  /** Sprühmassenstrom (kg/s) und dessen Enthalpie */
  sprayW: number;
  sprayH: number;
  /** Abblasen aus dem Druckhalter (kg/s) */
  reliefW: number;
  /** Heizleistung minus Verluste (kW) */
  heat: number;
  /** Mindestdruck (MPa): bei offenem Leck der Gegendruck im Sicherheitsbehälter, sonst 0 */
  pFloor: number;
}

const _vs = newVesselState();

/** Schleifenmasse (kg) bei Druck p mit den aktuellen Enthalpien */
export function loopMass(r: RcsState, p: number): number {
  const s = satP(p, _sat);
  let m = 0;
  for (let i = 0; i < N_RCS; i++) {
    const h = r.h[i];
    let v: number;
    if (h <= s.hf) v = liquidV(p, h);
    else if (h < s.hg) v = s.vf + ((h - s.hf) / (s.hg - s.hf)) * (s.vg - s.vf);
    else v = state(p, h, _ws).v;
    m += VOL[i] / v;
  }
  return m;
}

/**
 * Druckschritt. Rückgabe: Rückströmung über das Leck (kg/s, ≥ 0). Bei offenem Leck kann der Primärdruck
 * nicht unter den Gegendruck fallen – fehlendes Volumen füllt sich über das Leck aus dem
 * Sicherheitsbehälter (vereinfacht als Wasser mit Knotenenthalpie, Druckhalter dabei unverändert).
 */
export function pressureStep(r: RcsState, dt: number, inp: PressureInputs): number {
  const pz = r.pzr;
  const Vp = PLANT.PZR_V;
  const M0 = pz.M;
  const U0 = pz.U;
  const Mtot = r.Mtot + (inp.netExt - inp.reliefW) * dt;
  const hIn = r.h[loopNode(PZR_LOOP, L_HL)];
  // Ausström-Enthalpie: gesättigte Flüssigkeit (oder Dampf bei leerem Druckhalter)
  const sOld = satP(r.p, _sat);
  const hOut = pz.level > 0.5 ? sOld.hf : sOld.hg;
  const hRel = sOld.hg;
  let lastMp = M0;
  let lastU = U0;
  let lastSurge = 0;
  const resid = (p: number): number => {
    const Mp = Mtot - loopMass(r, p);
    const surge = (Mp - M0) / dt - inp.sprayW + inp.reliefW;
    const hs = surge >= 0 ? hIn : hOut;
    const U = U0 + (surge * hs + inp.sprayW * inp.sprayH - inp.reliefW * hRel + inp.heat) * dt;
    lastMp = Mp;
    lastU = U;
    lastSurge = surge;
    if (Mp <= 1) return -Vp * (1 + (1 - Mp) * 1e-3);
    return Mp * vPU(p, U / Mp) - Vp;
  };
  const lo = Math.max(P_MIN * 2, inp.pFloor);
  let p = rootDecreasing(resid, Math.max(r.p, lo), 0.002, lo, P_MAX, 1e-7);
  let back = 0;
  let mt = Mtot;
  if (inp.pFloor > 0 && p <= lo * (1 + 1e-6) && resid(lo) < 0) {
    p = lo;
    mt = loopMass(r, p) + M0;
    back = Math.max(0, (mt - Mtot) / dt);
    lastMp = M0;
    lastU = U0;
    lastSurge = 0;
  } else resid(p);
  r.dpdt = (p - r.p) / dt;
  r.p = p;
  r.Mtot = mt;
  pz.surge = lastSurge;
  pz.surgeH = lastSurge >= 0 ? hIn : hOut;
  pz.M = Math.max(lastMp, 1);
  pz.U = lastU;
  vesselState(pz.M, pz.U, Vp, p, _vs);
  pz.x = _vs.x;
  pz.T = _vs.T;
  pz.vLiq = _vs.vLiq;
  pz.level = (100 * _vs.vLiq) / Vp;
  return back;
}
