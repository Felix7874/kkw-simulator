import { BETA_I, KINETICS } from '../core/constants';

/**
 * Punktkinetik mit 6 Gruppen verzögerter Neutronen:
 *
 *   dn/dt  = (ρ − β)/Λ · n + Σ λ_i C_i + S
 *   dC_i/dt = β_i/Λ · n − λ_i C_i
 *
 * n: relative Neutronendichte (1 = 100 % Spaltleistung), C_i in denselben Einheiten, ρ absolut (nicht pcm),
 * Λ: prompte Generationszeit (s), S: Quelle (1/s).
 *
 * Verfahren: implizites Euler-Verfahren; die Vorläufer werden analytisch eliminiert, sodass pro Schritt
 * nur eine skalare Gleichung gelöst wird (unbedingt stabil, auch überprompt-kritisch).
 *   C_i' = (C_i + h·β_i/Λ·n') / (1 + h λ_i)
 *   n'·[1 − h(ρ−β)/Λ − Σ h² λ_i β_i / (Λ(1+hλ_i))] = n + Σ h λ_i C_i/(1+hλ_i) + h S
 */
/** Zustand der Punktkinetik (relative Neutronendichte n, Vorläufer C_i) */
export interface PkState {
  n: number;
  C: Float64Array;
}

/** Ein impliziter Schritt der Länge h (s) mit Reaktivität rho (absolut) und Quelle S (1/s). */
export function pkStep(s: PkState, h: number, rho: number, source: number): void {
  const L = KINETICS.LAMBDA_PROMPT;
  const beta = KINETICS.BETA_EFF;
  let a = 1 - (h * (rho - beta)) / L;
  let rhs = s.n + h * source;
  for (let i = 0; i < 6; i++) {
    const li = KINETICS.LAMBDA_I[i];
    const d = 1 + h * li;
    a -= (h * h * li * BETA_I[i]) / (L * d);
    rhs += (h * li * s.C[i]) / d;
  }
  const n1 = Math.max(rhs / a, 0);
  for (let i = 0; i < 6; i++) s.C[i] = (s.C[i] + ((h * BETA_I[i]) / L) * n1) / (1 + h * KINETICS.LAMBDA_I[i]);
  s.n = n1;
}

/** Vorläufer im Gleichgewicht zu n (kritischer Zustand) */
export function pkEquilibrium(s: PkState, n0: number): void {
  s.n = n0;
  for (let i = 0; i < 6; i++) s.C[i] = (BETA_I[i] / (KINETICS.LAMBDA_I[i] * KINETICS.LAMBDA_PROMPT)) * n0;
}

/** Bequeme Klassenform (Tests, Werkzeuge) */
export class PointKinetics implements PkState {
  n = 1;
  readonly C = new Float64Array(6);
  source: number = KINETICS.SOURCE;

  constructor(n0 = 1) {
    pkEquilibrium(this, n0);
  }

  setEquilibrium(n0: number): void {
    pkEquilibrium(this, n0);
  }

  step(h: number, rho: number): void {
    pkStep(this, h, rho, this.source);
  }
}

/**
 * Inhour-Gleichung: Reaktivität zu einer stabilen Periode T (s):
 *   ρ = Λ/T + Σ β_i / (1 + λ_i T)
 */
export function inhourRho(T: number): number {
  let r = KINETICS.LAMBDA_PROMPT / T;
  for (let i = 0; i < 6; i++) r += BETA_I[i] / (1 + KINETICS.LAMBDA_I[i] * T);
  return r;
}

/** Stabile Periode zu positiver Reaktivität ρ (Bisektion auf der Inhour-Gleichung) */
export function inhourPeriod(rho: number): number {
  let lo = 1e-4;
  let hi = 1e7;
  for (let k = 0; k < 200; k++) {
    const mid = Math.sqrt(lo * hi);
    if (inhourRho(mid) > rho) lo = mid;
    else hi = mid;
  }
  return Math.sqrt(lo * hi);
}
