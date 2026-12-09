import { PLANT } from '../core/constants';
import { clamp, lag } from '../core/math';
import { satP, type SatProps } from '../water/props';
import { newVesselState, solveVessel, vesselState } from '../water/equilibrium';
import type { SgState } from '../state';

/**
 * Dampferzeuger-Sekundärseite als Gleichgewichtsbehälter (V = 150 m³):
 *   dM/dt = W_SW + W_NSW + W_Leck − W_FD − W_Abblase − W_Sicherheit
 *   dU/dt = Q + W_SW·h_SW + W_NSW·h_NSW + W_Leck·h_Leck − W_Dampf,ges·h_g
 * Druck aus (M, U, V). Schwellen/Schrumpfen: Dampfvolumen im Rohrbündel folgt mit τ = 3 s der
 * Dampfbildungsrate (Sieden + Entspannungsverdampfung bei Druckabfall) × Verweilzeit.
 * Füllstand Schmalbereich: Gemischvolumen 60 … 110 m³ ≙ 0 … 100 %.
 */

export const SGC = {
  V: PLANT.SG_V,
  /** Verweilzeit der Dampfblasen im Gemisch (s) und Zeitkonstante (s) */
  T_RES: 0.63,
  TAU_SW: 3,
  NR_LO: 60,
  NR_HI: 110,
  WR_HI: 125,
  /** primärseitiger Anteil am Wärmedurchgangswiderstand bei Nennstrom */
  R_PRIM: 0.4,
  /** UA je DE bei Nennbedingungen (kW/K), aus calib.ts */
  UA0: 0,
};

const _vs = newVesselState();
const _s1: SatProps = { p: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0, uf: 0, ug: 0 };
const _s2: SatProps = { p: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0, uf: 0, ug: 0 };

/** UA (kW/K) der 4 Rohrabschnitte eines DE in Abhängigkeit von Primärdurchsatz und Gemischstand */
export function sgUA(sg: SgState, Wloop: number, W0: number, out: Float64Array, off: number): void {
  const q = Math.max(Math.abs(Wloop) / W0, 0.005);
  const fFlow = 1 / (1 - SGC.R_PRIM + SGC.R_PRIM * Math.pow(q, -0.8));
  const vMix = sg.vLiq + sg.vSw;
  // ausgedampfter DE: nur noch geringer Wärmeübergang an überhitzten Dampf
  const fLev = sg.mLiq < 200 ? 0.0005 : clamp((vMix - 15) / (55 - 15), 0.005, 1);
  const ua = (SGC.UA0 * fFlow * fLev) / 4;
  for (let s = 0; s < 4; s++) out[off + s] = ua;
}

export interface SgInputs {
  /** übertragene Wärme (kW) */
  Q: number;
  hFw: number;
  hEfw: number;
  hLeak: number;
}

/** Bilanzschritt; Massenströme stehen im SgState (wSteam, wFw, wEfw, wRelief, wSafety, tubeLeakW) */
export function sgStep(sg: SgState, dt: number, inp: SgInputs): void {
  const pOld = sg.p;
  const sOld = satP(pOld, _s1);
  // austretender Dampf: gesättigt, bei vollständig ausgedampftem DE überhitzt (h = u + p·v)
  const hOut = sg.x < 1 ? sOld.hg : Math.max(sOld.hg, sg.U / sg.M + pOld * 1e3 * (SGC.V / sg.M));
  const wOut = sg.wSteam + sg.wRelief + sg.wSafety;
  sg.M += (sg.wFw + sg.wEfw + sg.tubeLeakW - wOut) * dt;
  sg.M = Math.max(sg.M, 50);
  sg.U += (inp.Q + sg.wFw * inp.hFw + sg.wEfw * inp.hEfw + sg.tubeLeakW * inp.hLeak - wOut * hOut) * dt;
  sg.Q = inp.Q * 1e3;
  const p = solveVessel(sg.M, sg.U, SGC.V, pOld);
  sg.p = p;
  vesselState(sg.M, sg.U, SGC.V, p, _vs);
  sg.x = _vs.x;
  sg.T = _vs.T;
  sg.vLiq = _vs.vLiq;
  sg.mLiq = _vs.mLiq;
  // Schwellvolumen
  const s = satP(p, _s1);
  const hfg = s.hg - s.hf;
  const dp = 0.05;
  const dhfdp = (satP(p + dp, _s2).hf - satP(Math.max(p - dp, 0.001), _s2).hf) / (2 * dp);
  const dpdt = (p - pOld) / dt;
  const subcoolLoad = (sg.wFw + sg.wEfw) * Math.max(s.hf - inp.hFw, 0);
  const gen = Math.max(inp.Q - subcoolLoad, 0) / hfg + Math.max((-dpdt * sg.mLiq * dhfdp) / hfg, -1e4);
  const target = sg.mLiq > 100 ? Math.max(gen, 0) * s.vg * SGC.T_RES : 0;
  sg.vSw = lag(sg.vSw, Math.min(target, 40), SGC.TAU_SW, dt);
  const vMix = sg.vLiq + sg.vSw;
  sg.levelNR = clamp(((vMix - SGC.NR_LO) / (SGC.NR_HI - SGC.NR_LO)) * 100, 0, 100);
  sg.levelWR = clamp((vMix / SGC.WR_HI) * 100, 0, 100);
}
