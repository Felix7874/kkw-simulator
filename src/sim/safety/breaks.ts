import { pSatMPa, satP, type SatProps } from '../water/props';

/**
 * Leckausströmung (M6) – vereinfachte kritische Ausströmung, nur für Bildungszwecke.
 *
 *  - unterkühlte Flüssigkeit: Bernoulli bis zum Sättigungsdruck plus gesättigter Anteil
 *      G = C_d·√(2·ρ·(p − max(p_s(T), p_b))) + G_f(p_s)
 *  - gesättigte Flüssigkeit (HEM-ähnliche Näherung):  G_f(p) ≈ 16 000 · (p / 7 MPa)^0,6  kg/(m²·s)
 *  - gesättigter Dampf (ideales Gas, κ ≈ 1,3, kritisch):  G_g = 0,667·√(p·ρ_g)
 *  - Zweiphasengemisch: G = (1 − α)·G_f + α·G_g (α = Dampfvolumenanteil)
 *  - unterkritisch (kleines Druckverhältnis): begrenzt auf C_d·√(2·ρ_m·(p − p_b))
 * Größenordnung: 15,8 MPa / 292 °C unterkühlt ≈ 80 000 kg/(m²·s), 7 MPa gesättigt ≈ 16 000 kg/(m²·s).
 * Moody, Henry-Fauske oder Nichtgleichgewichts-Effekte sind NICHT modelliert.
 */

export const BREAK = {
  CD: 0.61,
  G_SAT7: 1.6e4,
  /** Leckquerschnitte (m²) der Szenarien */
  SMALL: 0.0025, // 25 cm²
  LARGE: 0.88, // 2F-Bruch einer Hauptkühlmittelleitung (2 × ≈ 0,44 m²)
  /** ein Heizrohr (Innen-Ø ≈ 19,6 mm), beidseitig abgerissen */
  TUBE: 2 * 3.0e-4,
};

const _s: SatProps = { p: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0, uf: 0, ug: 0 };

const gSatLiquid = (p: number): number => BREAK.G_SAT7 * Math.pow(Math.max(p, 0.005) / 7, 0.6);

/**
 * Massenstromdichte (kg/(m²·s)) aus einem Knoten mit Druck p (MPa), Temperatur T (°C), Dichte rho (kg/m³)
 * und Dampfvolumenanteil alpha gegen den Gegendruck pb (MPa).
 */
export function breakFlux(p: number, T: number, rho: number, alpha: number, pb: number): number {
  if (p <= pb + 1e-6) return 0;
  const s = satP(p, _s);
  const sub = BREAK.CD * Math.sqrt(2 * rho * (p - pb) * 1e6);
  let g: number;
  if (alpha <= 1e-4 && T < s.T - 0.2) {
    const ps = Math.min(pSatMPa(T), p);
    const dpl = p - Math.max(ps, pb);
    g = BREAK.CD * Math.sqrt(2 * rho * Math.max(dpl, 0) * 1e6) + (ps > pb ? gSatLiquid(ps) : 0);
  } else {
    const gg = 0.667 * Math.sqrt((p * 1e6) / s.vg);
    g = (1 - alpha) * gSatLiquid(p) + alpha * gg;
  }
  return Math.min(g, sub);
}
