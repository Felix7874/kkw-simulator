import { PLANT } from '../core/constants';
import { kLiquid, kSteam, liquidCp, muLiquid, muSteam } from '../water/props';

/**
 * Wärmeübergang Hüllrohr → Kühlmittel und kritische Heizflächenbelastung.
 *
 *  - einphasig: Dittus–Boelter  Nu = 0,023·Re^0,8·Pr^0,4 (Untergrenze Nu = 8 für Misch-/Naturkonvektion)
 *  - unterkühltes/gesättigtes Blasensieden: Jens–Lottes  ΔT_sat = 25·(q''/10⁶)^0,25·e^(−p/6,2)  (q'' in W/m², p in MPa)
 *  - kritische Heizflächenbelastung: W-3 (Tong), SI-Form nach Todreas & Kazimi
 *  - Filmsieden nach DNB (vereinfacht konstanter Wärmeübergang) und Dampfkühlung bei freigelegtem Kern
 */

const P = PLANT;
const R_ROD = P.ROD_D / 2;
/** Strömungsquerschnitt je Stab (m²) und hydraulischer Durchmesser (m) – Unterkanal im Quadratgitter */
export const SUBCH_AREA = P.ROD_PITCH * P.ROD_PITCH - Math.PI * R_ROD * R_ROD;
export const SUBCH_DH = (4 * SUBCH_AREA) / (Math.PI * P.ROD_D);
/** Gesamter Strömungsquerschnitt im Kern (m²) */
export const CORE_FLOW_AREA = SUBCH_AREA * P.N_RODS_FUEL;
/** Anteil des Kernbypass-Massenstroms (kühlt die Stäbe nicht) */
export const CORE_BYPASS = 0.05;

export const REGIME = { SINGLE: 0, NUCLEATE: 1, FILM: 2, STEAM: 3 } as const;

export interface HtInput {
  /** Druck (MPa) */
  p: number;
  /** Kühlmitteltemperatur (°C), Sättigungstemperatur (°C) */
  Tb: number;
  Tsat: number;
  /** Gleichgewichtsdampfgehalt, Dampfvolumenanteil */
  xe: number;
  alpha: number;
  /** Massenstromdichte (kg/m²/s) */
  G: number;
  /** Kühlmittel-Enthalpie (kJ/kg) */
  h: number;
}

/** Einphasiger Wärmeübergangskoeffizient (W/m²/K) */
export function hSinglePhase(inp: HtInput): number {
  const T = inp.Tb;
  if (inp.alpha < 0.95) {
    const mu = muLiquid(T);
    const k = kLiquid(T);
    const cp = liquidCp(inp.p, inp.h) * 1e3;
    const Re = (Math.abs(inp.G) * SUBCH_DH) / mu;
    const Pr = (cp * mu) / k;
    const Nu = Math.max(0.023 * Math.pow(Re, 0.8) * Math.pow(Pr, 0.4), 8);
    return (Nu * k) / SUBCH_DH;
  }
  // Dampfkühlung (Kern freigelegt)
  const mu = muSteam(T);
  const k = kSteam(T);
  const Re = (Math.abs(inp.G) * SUBCH_DH) / mu;
  const Nu = Math.max(0.023 * Math.pow(Re, 0.8) * Math.pow(1.0, 0.4), 6);
  return (Nu * k) / SUBCH_DH;
}

/** Wandüberhitzung bei Blasensieden nach Jens–Lottes (K) */
export function jensLottes(qW: number, pMPa: number): number {
  return 25 * Math.pow(Math.max(qW, 0) / 1e6, 0.25) * Math.exp(-pMPa / 6.2);
}

/**
 * Effektiver Wärmeübergangskoeffizient (W/m²/K) für die nächste Brennstab-Rechnung, aus der zuletzt
 * berechneten Wärmestromdichte qW (W/m²) und dem Regime (Hysterese für Filmsieden).
 * Gibt das neue Regime im Rückgabeobjekt zurück.
 */
export function effectiveHtc(inp: HtInput, qW: number, regime: number, Tclad: number, chf: number, out: { h: number; regime: number }): void {
  if (inp.alpha >= 0.95) {
    out.h = hSinglePhase(inp);
    out.regime = REGIME.STEAM;
    return;
  }
  // Filmsieden: Eintritt bei q'' > CHF, Wiederbenetzung unterhalb T_min ≈ T_sat + 100 K
  let reg = regime;
  if (reg === REGIME.FILM || reg === REGIME.STEAM) {
    if (Tclad < inp.Tsat + 100 || qW < 0.5 * chf) reg = REGIME.SINGLE;
  }
  if (reg !== REGIME.FILM && reg !== REGIME.STEAM && qW > chf) reg = REGIME.FILM;
  if (reg === REGIME.FILM) {
    // Filmsieden (Bromley-Größenordnung) + Strahlung, vereinfacht
    out.h = 900 + 600 * (1 - inp.alpha);
    out.regime = REGIME.FILM;
    return;
  }
  const h1 = hSinglePhase(inp);
  const q = Math.max(qW, 1);
  const Tw1 = inp.Tb + q / h1;
  if (Tw1 > inp.Tsat) {
    const Tw2 = inp.Tsat + jensLottes(q, inp.p);
    if (Tw2 < Tw1) {
      out.h = q / Math.max(Tw2 - inp.Tb, 0.5);
      out.regime = REGIME.NUCLEATE;
      return;
    }
  }
  out.h = h1;
  out.regime = REGIME.SINGLE;
}

/**
 * Kritische Heizflächenbelastung (W/m²) nach W-3 (Tong).
 * Gültigkeitsbereich: p 6,9–15,9 MPa, G 1356–6800 kg/m²s, x −0,15…0,15. Außerhalb wird auf den Rand
 * begrenzt; bei kleinem Massenstrom zusätzlich mit √(G/1356) abgemindert (Modellgrenze, siehe docs/SOURCES.md).
 */
export function chfW3(pMPa: number, G: number, xe: number, hf: number, hIn: number): number {
  const p = Math.min(Math.max(pMPa, 6.9), 15.9);
  const g = Math.min(Math.max(Math.abs(G), 1356), 6800);
  const x = Math.min(Math.max(xe, -0.15), 0.15);
  const t1 = 2.022 - 0.06238 * p + (0.1722 - 0.01427 * p) * Math.exp((18.177 - 0.5987 * p) * x);
  const t2 = (0.1484 - 1.596 * x + 0.1729 * x * Math.abs(x)) * 2.326 * g + 3271;
  const t3 = 1.157 - 0.869 * x;
  const t4 = 0.2664 + 0.8357 * Math.exp(-124.1 * SUBCH_DH);
  const t5 = 0.8258 + 0.0003413 * Math.max(hf - hIn, 0);
  let q = t1 * t2 * t3 * t4 * t5 * 1e3; // kW/m² → W/m²
  if (Math.abs(G) < 1356) q *= Math.max(Math.sqrt(Math.abs(G) / 1356), 0.25);
  if (xe > 0.15) q *= Math.max(1 - (xe - 0.15) * 3, 0.15);
  if (pMPa < 6.9) q *= Math.max(0.6, pMPa / 6.9);
  return q;
}
