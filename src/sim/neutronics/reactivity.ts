import { BANK_WORTH, REACTIVITY } from '../core/constants';
import { RODS, BANK_RODS, type BankId } from '../core/coreLayout';

/**
 * Reaktivitätsbilanz (alle Werte in pcm = 10⁻⁵):
 *   ρ = ρ₀ + ρ_Stäbe + ρ_Bor + ρ_Doppler + ρ_Moderator + ρ_Xe + ρ_Sm + ρ_Abbrand
 * ρ₀ wird bei der Initialisierung so kalibriert, dass der Referenzzustand (Volllast, Xe-GG) kritisch ist.
 */

/** Integraler Stabwert (S-Kurve) als Anteil des Bankwerts bei Einfahrgrad z (0 = gezogen, 1 = eingefahren) */
export function rodSCurve(z: number): number {
  const c = Math.min(Math.max(z, 0), 1);
  return c - Math.sin(2 * Math.PI * c) / (2 * Math.PI);
}

const ROD_WORTH: Float64Array = (() => {
  const w = new Float64Array(RODS.length);
  for (const r of RODS) w[r.rod] = BANK_WORTH[r.bank] / BANK_RODS[r.bank as BankId].length;
  return w;
})();

/** Stabwert (pcm, negativ) aller Steuerelemente */
export function rhoRods(insertion: Float64Array): number {
  let s = 0;
  for (let i = 0; i < insertion.length; i++) s += ROD_WORTH[i] * rodSCurve(insertion[i]);
  return -s;
}

/** Moderatordichte-Koeffizient (pcm pro kg/m³) in Abhängigkeit der Borkonzentration */
export function alphaRho(cbPpm: number): number {
  return Math.max(REACTIVITY.ALPHA_RHO_MIN, REACTIVITY.ALPHA_RHO_0 - REACTIVITY.ALPHA_RHO_PER_PPM * cbPpm);
}

export function rhoModerator(rhoW: number, rhoRef: number, cbPpm: number): number {
  return alphaRho(cbPpm) * (rhoW - rhoRef);
}

export function rhoBoron(cbPpm: number, rhoW: number, rhoRef: number): number {
  return -REACTIVITY.BORON_WORTH * cbPpm * (rhoW / rhoRef);
}

export function rhoDoppler(tFuelEffK: number, tRefK: number): number {
  return -168 * (Math.sqrt(Math.max(tFuelEffK, 1)) - Math.sqrt(tRefK));
}

export function rhoBurnup(burnupMWdT: number): number {
  return -((REACTIVITY.CB_BOC * REACTIVITY.BORON_WORTH) / REACTIVITY.CYCLE_LENGTH) * burnupMWdT;
}

/** Moderatortemperaturkoeffizient (pcm/K) bei gegebener Dichteänderung dρ/dT (kg/m³/K) */
export function mtc(cbPpm: number, drhoDT: number): number {
  return alphaRho(cbPpm) * drhoDT;
}
