import { rootDecreasing } from '../core/math';
import { liquidV, P_MAX, P_MIN, satP, state, type SatProps } from './props';

/**
 * Thermodynamisches Gleichgewicht eines geschlossenen Behälters (Druckhalter, Dampferzeuger-Sekundärseite):
 * gegeben Masse M (kg), innere Energie U (kJ) und Volumen V (m³) → Druck p (MPa) und Dampfgehalt x.
 *
 * Homogenes Gleichgewicht: Flüssigkeit und Dampf sind gesättigt (keine Unterkühlung/Überhitzung im Zweiphasengebiet).
 * Unterkühlte Flüssigkeit (Druckhalter „wassergefüllt“): Kompressibilität aus IF97-Tabellen.
 */

const _s: SatProps = { p: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0, uf: 0, ug: 0 };
let _x = 0;

/** Dampfgehalt der letzten vPU-Auswertung (kann < 0 / > 1 sein) */
export function lastQuality(): number {
  return _x;
}

/** spezifisches Volumen (m³/kg) bei Druck p (MPa) und spez. innerer Energie u (kJ/kg) */
export function vPU(p: number, u: number): number {
  const s = satP(p, _s);
  const dU = s.ug - s.uf;
  _x = (u - s.uf) / dU;
  if (_x <= 0) {
    // unterkühlte Flüssigkeit: h = u + p·v (p in kPa·m³/kg = kJ/kg)
    return liquidV(p, u + p * 1e3 * s.vf);
  }
  if (_x < 1) return s.vf + _x * (s.vg - s.vf);
  // überhitzter Dampf: Fixpunkt h = u + p·v
  let v = s.vg;
  for (let i = 0; i < 3; i++) v = state(p, u + p * 1e3 * v).v;
  return v;
}

/** Druck (MPa) eines Behälters mit M, U, V; pGuess als Startwert (warm start) */
export function solveVessel(M: number, U: number, V: number, pGuess: number): number {
  if (M <= 1e-6) return P_MIN;
  const u = U / M;
  return rootDecreasing((p) => M * vPU(p, u) - V, pGuess, 0.01, P_MIN * 1.01, P_MAX, 1e-7);
}

export interface VesselState {
  p: number;
  /** Dampfgehalt (Massenanteil) */
  x: number;
  /** Flüssigkeitsvolumen (m³) */
  vLiq: number;
  /** Flüssigkeitsmasse (kg) */
  mLiq: number;
  T: number;
  hf: number;
  hg: number;
  vf: number;
  vg: number;
}

/** Zustand eines Behälters nach der Drucklösung (Füllstandsberechnung) */
export function vesselState(M: number, U: number, V: number, p: number, out: VesselState): VesselState {
  const s = satP(p, _s);
  const u = M > 0 ? U / M : s.ug;
  const x = (u - s.uf) / (s.ug - s.uf);
  out.p = p;
  out.T = s.T;
  out.hf = s.hf;
  out.hg = s.hg;
  out.vf = s.vf;
  out.vg = s.vg;
  if (x <= 0) {
    out.x = 0;
    out.vLiq = V;
    out.mLiq = M;
    out.T = state(p, u + p * 1e3 * s.vf).T;
  } else if (x >= 1) {
    out.x = 1;
    out.vLiq = 0;
    out.mLiq = 0;
  } else {
    out.x = x;
    out.mLiq = M * (1 - x);
    out.vLiq = out.mLiq * s.vf;
  }
  return out;
}

export function newVesselState(): VesselState {
  return { p: 0, x: 0, vLiq: 0, mLiq: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0 };
}
