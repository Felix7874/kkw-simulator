import { POISONS, REACTIVITY } from '../core/constants';

/**
 * Xenon/Jod und Samarium/Promethium je axialem Knoten.
 * Konzentrationen werden direkt in Reaktivitätseinheiten geführt: X̃ = σ_X·X/(ν·Σ_f) usw.
 *
 *   dĨ/dt  = γ_I·σ_X/ν·φ − λ_I·Ĩ
 *   dX̃/dt  = γ_X·σ_X/ν·φ + λ_I·Ĩ − (λ_X + σ_X·φ)·X̃
 *   dP̃/dt  = γ_Pm·σ_Sm/ν·φ − λ_Pm·P̃
 *   dS̃/dt  = λ_Pm·P̃ − σ_Sm·φ·S̃
 *
 * φ: thermischer Fluss (cm⁻²s⁻¹) im Knoten. ρ_Xe = −k·Σ w_j X̃_j (w: Fluss²-Gewichte).
 * I und Pm exakt (lineare ODE), Xe/Sm implizit (Zeitskalen ≫ Zeitschritt).
 */
export interface PoisonState {
  I: Float64Array;
  Xe: Float64Array;
  Pm: Float64Array;
  Sm: Float64Array;
}

export function createPoisons(nz: number): PoisonState {
  return { I: new Float64Array(nz), Xe: new Float64Array(nz), Pm: new Float64Array(nz), Sm: new Float64Array(nz) };
}

const P = POISONS;

/** Gleichgewicht bei relativer Leistung n und Formfunktion shape (Mittel 1) */
export function poisonsEquilibrium(s: PoisonState, n: number, shape: Float64Array): void {
  for (let j = 0; j < s.I.length; j++) {
    const phi = P.PHI_100 * n * shape[j];
    s.I[j] = ((P.GAMMA_I * P.SIGMA_XE) / P.NU) * phi / P.LAMBDA_I;
    s.Xe[j] = (((P.GAMMA_I + P.GAMMA_XE) * P.SIGMA_XE) / P.NU) * phi / (P.LAMBDA_XE + P.SIGMA_XE * phi);
    s.Pm[j] = ((P.GAMMA_PM * P.SIGMA_SM) / P.NU) * phi / P.LAMBDA_PM;
    s.Sm[j] = phi > 0 ? P.GAMMA_PM / P.NU : s.Sm[j];
  }
}

export function poisonsStep(s: PoisonState, n: number, shape: Float64Array, dt: number): void {
  const eI = Math.exp(-P.LAMBDA_I * dt);
  const ePm = Math.exp(-P.LAMBDA_PM * dt);
  for (let j = 0; j < s.I.length; j++) {
    const phi = P.PHI_100 * Math.max(n, 0) * shape[j];
    const Ieq = ((P.GAMMA_I * P.SIGMA_XE) / P.NU) * phi / P.LAMBDA_I;
    const I0 = s.I[j];
    s.I[j] = Ieq + (I0 - Ieq) * eI;
    const Iavg = 0.5 * (I0 + s.I[j]);
    s.Xe[j] = (s.Xe[j] + dt * (((P.GAMMA_XE * P.SIGMA_XE) / P.NU) * phi + P.LAMBDA_I * Iavg)) / (1 + dt * (P.LAMBDA_XE + P.SIGMA_XE * phi));
    const Pmeq = ((P.GAMMA_PM * P.SIGMA_SM) / P.NU) * phi / P.LAMBDA_PM;
    const Pm0 = s.Pm[j];
    s.Pm[j] = Pmeq + (Pm0 - Pmeq) * ePm;
    const Pmavg = 0.5 * (Pm0 + s.Pm[j]);
    s.Sm[j] = (s.Sm[j] + dt * P.LAMBDA_PM * Pmavg) / (1 + dt * P.SIGMA_SM * phi);
  }
}

/** Gewichtete Reaktivität (pcm, negativ) eines Gifts */
export function poisonRho(arr: Float64Array, weights: Float64Array): number {
  let s = 0;
  for (let j = 0; j < arr.length; j++) s += weights[j] * arr[j];
  return -REACTIVITY.POISON_CORR * s * 1e5;
}
