import { PLANT } from '../core/constants';

/**
 * Radiale Wärmeleitung im Brennstab (je axialem Knoten, ein repräsentativer Stab):
 * 4 Pellet-Ringe gleicher Dicke + 1 Hüllrohrknoten; Spalt als Wärmeleitwert h_gap.
 *
 *   C_i·dT_i/dt = G_(i−1)(T_(i−1) − T_i) + G_i(T_(i+1) − T_i) + q'_i        (je Meter Stablänge)
 *
 * Implizites Euler-Verfahren (tridiagonal, unbedingt stabil). Leitfähigkeiten explizit aus dem alten Zustand.
 * Stoffwerte: UO₂ nach Fink (2000), 95 % TD; Zircaloy-4 vereinfacht linear.
 * Temperaturen in °C, Leistungen in W/m.
 */

export const NR = 5; // 4 Pellet-Ringe + Hülle
const R_P = PLANT.PELLET_D / 2;
const R_CO = PLANT.ROD_D / 2;
const R_CI = R_CO - PLANT.CLAD_T;
const R_CM = 0.5 * (R_CI + R_CO);
const RHO_UO2 = 10400; // kg/m³ (95 % TD)
const RHO_ZR = 6550;
const CP_ZR = 330; // J/kg/K

const RB = [0, 0.25 * R_P, 0.5 * R_P, 0.75 * R_P, R_P];
const AREA = new Float64Array(4);
const RC = new Float64Array(4);
for (let i = 0; i < 4; i++) {
  AREA[i] = Math.PI * (RB[i + 1] ** 2 - RB[i] ** 2);
  RC[i] = Math.sqrt(0.5 * (RB[i] ** 2 + RB[i + 1] ** 2));
}
const A_PELLET = Math.PI * R_P * R_P;
const A_CLAD = Math.PI * (R_CO * R_CO - R_CI * R_CI);

/** Wärmeleitfähigkeit UO₂ (W/m/K), Fink 2000, T in °C */
export function kUO2(Tc: number): number {
  const t = (Math.max(Tc, 20) + 273.15) / 1000;
  return 100 / (7.5408 + 17.692 * t + 3.6142 * t * t) + (6400 / Math.pow(t, 2.5)) * Math.exp(-16.35 / t);
}
/** Wärmekapazität UO₂ (J/kg/K), vereinfachter Fit 300–2500 K */
export function cpUO2(Tc: number): number {
  const T = Math.max(Tc, 20) + 273.15;
  return Math.min(Math.max(264 + 0.047 * (T - 300) - 2.0e6 / (T * T), 230), 420);
}
/** Wärmeleitfähigkeit Zircaloy-4 (W/m/K) */
export function kZr(Tc: number): number {
  return 12.6 + 0.0118 * Math.max(Tc, 20);
}

// Arbeitsspeicher (allokationsfrei)
const a = new Float64Array(NR);
const b = new Float64Array(NR);
const c = new Float64Array(NR);
const d = new Float64Array(NR);
const cp_ = new Float64Array(NR);
const dp_ = new Float64Array(NR);

export interface FuelStepResult {
  /** Wärmestrom an das Kühlmittel am Schrittende (W/m) */
  qOut: number;
  /** Pellet-Oberflächentemperatur (°C) */
  Ts: number;
  /** Hüllrohr-Außentemperatur (°C) */
  Tw: number;
}

/**
 * Ein Zeitschritt für einen Stabknoten.
 * T: Temperaturfeld (NR Werte ab Offset off), qLin: Stableistung (W/m), Tb: Kühlmittel (°C),
 * hConv: Wärmeübergangskoeffizient (W/m²/K), hGap: Spaltleitwert (W/m²/K).
 */
export function fuelNodeStep(T: Float64Array, off: number, qLin: number, h: number, Tb: number, hConv: number, hGap: number, out: FuelStepResult): void {
  // Leitwerte je Meter (W/m/K)
  const G = [0, 0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const k = kUO2(0.5 * (T[off + i] + T[off + i + 1]));
    G[i] = (2 * Math.PI * k) / Math.log(RC[i + 1] / RC[i]);
  }
  const k3 = kUO2(T[off + 3]);
  const kc = kZr(T[off + 4]);
  const rGap = 1 / (2 * Math.PI * R_P * hGap);
  const rIn = Math.log(R_P / RC[3]) / (2 * Math.PI * k3) + rGap + Math.log(R_CM / R_CI) / (2 * Math.PI * kc);
  G[3] = 1 / rIn;
  const rCladOut = Math.log(R_CO / R_CM) / (2 * Math.PI * kc);
  const rConv = 1 / (2 * Math.PI * R_CO * Math.max(hConv, 1));
  const Gc = 1 / (rCladOut + rConv);

  for (let i = 0; i < NR; i++) {
    const Ci = i < 4 ? RHO_UO2 * cpUO2(T[off + i]) * AREA[i] : RHO_ZR * CP_ZR * A_CLAD;
    const ci = Ci / h;
    const gl = i > 0 ? G[i - 1] : 0;
    const gr = i < 4 ? G[i] : Gc;
    a[i] = -gl;
    c[i] = i < 4 ? -gr : 0;
    b[i] = ci + gl + gr;
    d[i] = ci * T[off + i] + (i < 4 ? (qLin * AREA[i]) / A_PELLET : 0) + (i === 4 ? Gc * Tb : 0);
  }
  // Thomas
  cp_[0] = c[0] / b[0];
  dp_[0] = d[0] / b[0];
  for (let i = 1; i < NR; i++) {
    const m = b[i] - a[i] * cp_[i - 1];
    cp_[i] = c[i] / m;
    dp_[i] = (d[i] - a[i] * dp_[i - 1]) / m;
  }
  T[off + NR - 1] = dp_[NR - 1];
  for (let i = NR - 2; i >= 0; i--) T[off + i] = dp_[i] - cp_[i] * T[off + i + 1];

  const Tclad = T[off + 4];
  out.qOut = Gc * (Tclad - Tb);
  const qGap = G[3] * (T[off + 3] - Tclad);
  out.Ts = Tclad + qGap * (rGap + Math.log(R_CM / R_CI) / (2 * Math.PI * kc));
  out.Tw = Tclad - out.qOut * rCladOut;
}

/** Stationäres Temperaturfeld (für die Initialisierung): iteriert fuelNodeStep mit großem Zeitschritt */
export function fuelNodeSteady(T: Float64Array, off: number, qLin: number, Tb: number, hConv: number, hGap: number, out: FuelStepResult): void {
  for (let i = 0; i < NR; i++) if (!(T[off + i] > 0)) T[off + i] = Tb;
  for (let it = 0; it < 60; it++) fuelNodeStep(T, off, qLin, 1e4, Tb, hConv, hGap, out);
}

/** Effektive Brennstofftemperatur für den Doppler-Effekt (Rowlands): T_eff = T_s + 4/9·(T_z − T_s) */
export function dopplerTemp(T: Float64Array, off: number, Ts: number): number {
  // Zentraltemperatur aus Ring 0 und 1 extrapoliert
  const Tz = T[off] + (T[off] - T[off + 1]) * (RC[0] / (RC[1] - RC[0])) * 0.5;
  return Ts + (4 / 9) * (Tz - Ts);
}

/** Zentraltemperatur (°C) für Anzeige */
export function centerTemp(T: Float64Array, off: number): number {
  return T[off] + (T[off] - T[off + 1]) * (RC[0] / (RC[1] - RC[0])) * 0.5;
}

/** Mittlere Pellettemperatur (°C) */
export function meanPelletTemp(T: Float64Array, off: number): number {
  let s = 0;
  for (let i = 0; i < 4; i++) s += T[off + i] * AREA[i];
  return s / A_PELLET;
}

export const ROD_GEOM = { R_P, R_CI, R_CO, A_PELLET };
