import { PLANT } from '../core/constants';
import { clamp, lag, rateLimit, rootDecreasing } from '../core/math';
import { hLiquid, pSatMPa, satP, type SatProps } from '../water/props';
import type { SecondaryState, SgState } from '../state';

/**
 * Sekundärkreis (vereinfacht, algebraisch bzw. mit Verzögerungsgliedern):
 *  - Frischdampfleitungen: W_k = C·√(ρ_k·Δp) zum Sammler (Rückschlag: W ≥ 0); Sammler ohne Speicher.
 *  - Turbine: Schluckfähigkeit W = K_T·y·p_Sammler (Kegelgesetz, linearisiert); Leistung
 *    P = W·w_spez·[ln(p/p_K)/ln(p_0/p_K0)]^0,75·η_Teillast; HD-Anteil 32 % (τ 0,25 s), ND 68 % (τ 4 s, Zwischenüberhitzer).
 *  - Generator: am Netz drehzahlstarr; im Inselbetrieb/Leerlauf Drallsatz 2H·dω/dt = (P_m − P_Verlust)/S.
 *  - Umleitstation (60 %) in den Kondensator, FD-Abblaseregelventile (je ≈ 10 %) und Sicherheitsventile (je ≈ 25 %).
 *  - Kondensator: Druck = p_s(T_KW,ein + ΔT_KW + Grädigkeit) mit τ = 60 s; ohne Kühlwasser Vakuumverlust.
 *  - Speisewasser: 3 × 50 %-Pumpen + Anfahrpumpe, Kennlinie, je DE ein Regelventil; Notspeisewasser 4 × 25 kg/s.
 */

export const SEC = {
  C_LINE: 0.29,
  /** Schluckfähigkeit Turbine bei voll offenem Ventil (kg/s/MPa) – kalibriert in calib.ts */
  K_T: 360,
  /** Umleitstation 60 % (kg/s/MPa) */
  K_B: 199,
  K_RELIEF: 23.4,
  K_SAFETY: 75,
  P_SAFETY_OPEN: 8.7,
  P_SAFETY_CLOSE: 8.3,
  /** spezifische Arbeit bei Nennbedingungen (kJ/kg Frischdampf), kalibriert */
  W_SPEC: 681,
  P0_REF: 6.35,
  PC_REF: 0.0075,
  W_NOM: 2100,
  HP_FRAC: 0.32,
  TAU_HP: 0.25,
  TAU_LP: 4,
  ETA_GEN: 0.985,
  H_GEN: 4,
  S_BASE: 1600e6,
  P_WINDAGE: 0.004,
  /** Kondensator */
  DT_CW: 10,
  TTD: 4,
  TAU_COND: 60,
  /** Speisewasser */
  FW_SHUTOFF: 12,
  FW_PUMP_NOM: 1100,
  SU_PUMP_NOM: 200,
  FW_CV: 650,
  EFW_W: 25,
  EFW_T: 35,
  TAU_FW_T: 120,
};

const _s: SatProps = { p: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0, uf: 0, ug: 0 };

/**
 * Durchsatz einer FD-Leitung (kg/s) bei Druckdifferenz dp (MPa): turbulent W = C·√(ρ·Δp),
 * unterhalb ≈ 0,02 bar linear regularisiert (vermeidet unendliche Steigung bei Δp → 0). Kein Rückströmen.
 */
export function lineFlow(rho: number, dp: number): number {
  if (dp <= 0) return 0;
  return (SEC.C_LINE * Math.sqrt(rho * 1e6) * dp) / Math.sqrt(dp + 0.002);
}

/** Umkehrung von lineFlow: Druckabfall (MPa) für Durchsatz W (kg/s) */
export function lineDp(rho: number, W: number): number {
  const a2 = SEC.C_LINE * SEC.C_LINE * rho * 1e6;
  const W2 = W * W;
  return (W2 + Math.sqrt(W2 * W2 + 4 * a2 * W2 * 0.002)) / (2 * a2);
}

/** Frischdampfsammler: Druck und Leitungsdurchsätze (in sg[k].wSteam) */
export function solveHeader(sg: SgState[], sec: SecondaryState, condOk: boolean, dt: number): void {
  const kOut = SEC.K_T * sec.tValve + (condOk ? SEC.K_B * sec.bypass : 0);
  const rho = [0, 0, 0, 0];
  let pmax = 0;
  for (let k = 0; k < 4; k++) {
    rho[k] = 1 / satP(sg[k].p, _s).vg;
    if (sg[k].msiv) pmax = Math.max(pmax, sg[k].p);
  }
  if (pmax <= 0) {
    for (const s of sg) s.wSteam = 0;
    sec.pHeader = lag(sec.pHeader, sec.pCond, 30, dt);
    sec.wTurbine = SEC.K_T * sec.tValve * sec.pHeader;
    sec.wBypass = 0;
    return;
  }
  const lines = (ph: number): number => {
    let w = 0;
    for (let k = 0; k < 4; k++) if (sg[k].msiv) w += lineFlow(rho[k], sg[k].p - ph);
    return w;
  };
  const ph = kOut > 1e-9 ? rootDecreasing((p) => lines(p) - kOut * p, sec.pHeader > 0 ? sec.pHeader : pmax * 0.98, 0.01, 0, pmax, 1e-7) : pmax;
  sec.pHeader = ph;
  for (let k = 0; k < 4; k++) sg[k].wSteam = sg[k].msiv ? lineFlow(rho[k], sg[k].p - ph) : 0;
  sec.wTurbine = SEC.K_T * sec.tValve * ph;
  sec.wBypass = condOk ? SEC.K_B * sec.bypass * ph : 0;
}

/** FD-Abblase- und Sicherheitsventile je DE */
export function reliefFlows(sg: SgState): void {
  if (sg.p > SEC.P_SAFETY_OPEN) sg.safety = 1;
  else if (sg.p < SEC.P_SAFETY_CLOSE) sg.safety = 0;
  sg.wRelief = SEC.K_RELIEF * sg.relief * sg.p;
  sg.wSafety = SEC.K_SAFETY * sg.safety * sg.p;
}

/** Turbinenleistung und Generator */
export function turbineStep(sec: SecondaryState, dt: number, gridOk: boolean): void {
  // Ventil: Schnellschluss in 0,2 s, sonst begrenzte Stellgeschwindigkeit
  const dem = sec.tTrip ? 0 : clamp(sec.tValveDem, 0, 1);
  // Stellventil: normal 10 %/s; bei Lastabwurf (Überdrehzahl) schnelles Schließen über Schnellschlusskolben
  const fast = sec.tTrip || (dem < sec.tValve - 0.05 && sec.speed > 1.01);
  sec.tValve = rateLimit(sec.tValve, dem, fast ? (sec.tTrip ? 5 : 2) : 0.1, dt);
  const W = sec.wTurbine;
  let w = 0;
  if (sec.pHeader > sec.pCond * 1.5 && W > 0) {
    const ratio = Math.log(sec.pHeader / sec.pCond) / Math.log(SEC.P0_REF / SEC.PC_REF);
    const q = Math.min(W / SEC.W_NOM, 1.2);
    w = SEC.W_SPEC * Math.pow(Math.max(ratio, 0), 0.75) * (1 - 0.12 * (1 - Math.min(q, 1)) ** 2);
  }
  const P = W * w * 1e3; // W
  sec.pHP = lag(sec.pHP, SEC.HP_FRAC * P, SEC.TAU_HP, dt);
  // Abfangventile vor den ND-Teilen schließen bei Schnellschluss und Lastabwurf (Überdrehzahl ohne Netz)
  const intercept = sec.tTrip || (!sec.breaker && sec.speed > 1.01);
  sec.pLP = intercept ? lag(sec.pLP, 0, 0.3, dt) : lag(sec.pLP, (1 - SEC.HP_FRAC) * P, SEC.TAU_LP, dt);
  sec.pMech = sec.pHP + sec.pLP;
  const lossW = SEC.P_WINDAGE * SEC.S_BASE * sec.speed * sec.speed;
  if (sec.breaker && gridOk) {
    // drehzahlstarr am Netz
    sec.speed = 1;
    sec.pEl = (sec.pMech - lossW) * SEC.ETA_GEN;
  } else {
    sec.breaker = false;
    // Inselbetrieb: Generator trägt den Eigenbedarf
    const acc = (sec.pMech - lossW - sec.islandLoad / SEC.ETA_GEN) / SEC.S_BASE / (2 * SEC.H_GEN);
    sec.speed = Math.max(0, sec.speed + acc * dt);
    sec.phase += 2 * Math.PI * PLANT.GRID_HZ * (sec.speed - 1) * dt;
    sec.phase = Math.atan2(Math.sin(sec.phase), Math.cos(sec.phase));
    sec.pEl = sec.islandLoad;
  }
}

/** Kondensatordruck (MPa) */
export function condenserStep(sec: SecondaryState, dt: number): void {
  const cw = sec.cwPumps / 4;
  let target: number;
  if (cw > 0 && sec.vacuumPumps) {
    const f = (0.8 * sec.wTurbine + sec.wBypass) / SEC.W_NOM;
    const dT = (SEC.DT_CW * f) / cw;
    const T = sec.tCwIn + dT + SEC.TTD * Math.min(f / cw, 1.5) + 1;
    target = Math.min(pSatMPa(T), 0.101);
  } else if (cw > 0 && !sec.vacuumPumps && sec.pCond < 0.03) {
    // Vakuum hält ohne Vakuumpumpen nur kurzzeitig (Luft-Einbruch)
    target = 0.101;
  } else {
    target = 0.101;
  }
  const tau = target > sec.pCond && cw === 0 ? 40 : SEC.TAU_COND;
  sec.pCond = lag(sec.pCond, target, tau, dt);
}

/** Speisewasser: Pumpenkennlinie + Regelventile → sg[k].wFw; Notspeisewasser */
export function feedwaterStep(sg: SgState[], sec: SecondaryState, dt: number, normalBus: boolean): void {
  let cap = 0;
  for (let i = 0; i < 3; i++) if (sec.fwPumps[i]) cap += SEC.FW_PUMP_NOM;
  if (sec.startupPump) cap += SEC.SU_PUMP_NOM;
  if (!normalBus) cap = 0;
  if (cap <= 0) {
    for (const s of sg) s.wFw = 0;
    sec.pFwHeader = 0;
  } else {
    const flows = (ph: number): number => {
      let w = 0;
      for (const s of sg) if (ph > s.p) w += s.fwValve * SEC.FW_CV * Math.sqrt(ph - s.p);
      return w;
    };
    const g = (ph: number): number => {
      const W = flows(ph);
      return SEC.FW_SHUTOFF * (1 - 0.45 * (W / cap) ** 2) - ph;
    };
    const ph = rootDecreasing(g, sec.pFwHeader > 0 ? sec.pFwHeader : 8, 0.05, 0, SEC.FW_SHUTOFF, 1e-6);
    sec.pFwHeader = ph;
    for (const s of sg) s.wFw = ph > s.p ? s.fwValve * SEC.FW_CV * Math.sqrt(ph - s.p) : 0;
  }
  // Vorwärmung: Speisewassertemperatur folgt der Turbinenlast (Anzapfdampf)
  const load = clamp(sec.wTurbine / SEC.W_NOM, 0, 1.1);
  const target = 160 + (PLANT.T_FW_100 - 160) * load;
  sec.tFw = lag(sec.tFw, target, SEC.TAU_FW_T, dt);
  for (let k = 0; k < 4; k++) {
    sg[k].tFw = sec.tFw;
    sg[k].wEfw = sec.efw[k] && sg[k].p < 10 ? SEC.EFW_W : 0;
  }
}

export function fwEnthalpy(p: number, T: number): number {
  return hLiquid(Math.max(p, 0.1), T);
}
