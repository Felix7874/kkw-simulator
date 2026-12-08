import { DECAY_HEAT } from '../core/constants';

/**
 * Nachzerfallswärme als Summe von 11 Exponentialgruppen (Fit an Way-Wigner, T_Betrieb = 1 Jahr):
 *
 *   dH_i/dt = λ_i·(α_i·n − H_i)            (H_i als Anteil der Nennleistung)
 *   P_Nachzerfall / P_nenn = Σ H_i
 *
 * Im Gleichgewicht ist H_i = α_i·n; nach Abschaltung (n → 0) gilt Σ α_i·e^(−λ_i t) ≈ 0,0622·[t^−0,2 − (t+T)^−0,2].
 * Integration exakt für stückweise konstantes n.
 */
export function decayHeatEquilibrium(H: Float64Array, n: number): void {
  for (let i = 0; i < H.length; i++) H[i] = DECAY_HEAT.ALPHA[i] * n;
}

export function decayHeatStep(H: Float64Array, n: number, dt: number): void {
  for (let i = 0; i < H.length; i++) {
    const eq = DECAY_HEAT.ALPHA[i] * n;
    H[i] = eq + (H[i] - eq) * Math.exp(-DECAY_HEAT.LAMBDA[i] * dt);
  }
}

export function decayHeatTotal(H: Float64Array): number {
  let s = 0;
  for (let i = 0; i < H.length; i++) s += H[i];
  return s;
}

/** Way-Wigner-Referenz (Anteil der Vorleistung) für Tests/Anzeige */
export function wayWigner(t: number, tOp: number): number {
  return 0.0622 * (Math.pow(t, -0.2) - Math.pow(t + tOp, -0.2));
}
