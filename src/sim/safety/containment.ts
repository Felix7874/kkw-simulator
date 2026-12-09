import { pSatMPa } from '../water/props';
import { NR } from '../thermal/fuel';
import type { PlantState } from '../state';
import type { SimEvent } from './protection';

/**
 * Sicherheitsbehälter (Volldruck-Containment, Stahlkugel) als ein Gleichgewichtsknoten (M6).
 *
 * Zustand: Luftmasse m_L, Wassermasse m_W (Dampf + Sumpf), innere Energie U (Bezug: flüssiges Wasser 0 °C).
 * Gleichgewicht: gesucht T mit
 *   U = m_L·c_v,L·T + m_D·u_g(T) + (m_W − m_D)·u_f(T),   m_D = min(m_W, p_s(T)·V_G / (R_D·T_K))
 * Druck nach Dalton: p = (m_L·R_L + m_D·R_D + n_H2·R)·T_K / V_G.
 *
 * Wärmesenken (Stahlkugel + Innenbeton) als ein Knoten mit Wärmekapazität C_W; Wärmeübergang
 * Naturkonvektion + Kondensation nach Uchida: h = 0,38·(m_D/m_L)^0,7 kW/(m²·K) (begrenzt).
 * Ein Sprühsystem gibt es in deutschen DWR nicht – die Wärme geht in die Strukturen und später über
 * Sumpfumwälzung und Nachkühler ab.
 *
 * Wasserstoff aus der Zirkon-Wasserdampf-Reaktion (parabolisches Zeitgesetz, Arrhenius, E/R ≈ 20 100 K,
 * kalibriert auf ≈ 12 % Oxidation nach 600 s bei 1 200 °C), Abbau durch passive autokatalytische
 * Rekombinatoren (≈ 60 Stück, je ≈ 5 kg/h bei 4 Vol.-%). Reaktionswärme der Oxidation im Brennstab
 * und H₂-Verbrennung werden NICHT modelliert.
 *
 * Aktivität und Dosis sind qualitative Indikatoren (keine Nuklidrechnung, keine Ausbreitungsrechnung).
 */

export const CONT = {
  /** freies Volumen (m³) */
  V: 70000,
  /** Auslegungsdruck 5,3 bar Überdruck (MPa abs.) */
  P_DESIGN: 0.63,
  /** Wärmesenken: Kapazität (kJ/K), Fläche (m²), Naturkonvektion (kW/(m²·K)) */
  C_WALL: 1.2e7,
  A_WALL: 60000,
  H_NAT: 0.006,
  H_COND_MAX: 1.5,
  /** Wärmeabgabe der Kugel an die Umgebung (kW/K, Ringspalt) */
  UA_OUT: 40,
  T_OUT: 20,
  /** Zirkon im Kern (kg) und H₂-Ausbeute (kg H₂ je kg Zr: 4/91,2) */
  M_ZR: 23000,
  H2_PER_ZR: 4.032 / 91.22,
  ZR_A: 9.4,
  ZR_E: 20100,
  /** Rekombinatoren: Anzahl, Leistung je Stück (kg/s) bei 4 Vol.-%, Startkonzentration (Vol.-%) */
  PAR_N: 60,
  PAR_W4: 5 / 3600,
  PAR_START: 1,
  /** Venting: Massenstrom bei Auslegungsdruck (kg/s), Rückhaltefaktor Filter (Aerosole/Iod) */
  VENT_W: 12,
  VENT_FILTER: 0.02,
  /** Leckrate 0,25 Vol.-%/d bei Auslegungsdruck */
  LEAK_D: 0.0025,
  /** Abbau der luftgetragenen Aktivität (Ablagerung, Zerfall), Zeitkonstante (s) */
  TAU_ACT: 6 * 3600,
};

const R_AIR = 0.287; // kJ/(kg·K)
const R_V = 0.4615;
const CV_AIR = 0.718;
const K0 = 273.15;
const uf = (T: number): number => 4.18 * T;
const ug = (T: number): number => 2375 + 1.39 * T;
const pv = (T: number): number => pSatMPa(Math.min(Math.max(T, 0.01), 370)) * 1e3; // kPa

/** Dampfmasse im Gleichgewicht bei T (kg) */
function steamAt(mW: number, T: number): number {
  const vG = CONT.V - Math.max(mW, 0) * 0.001;
  return Math.min(Math.max(mW, 0), (pv(T) * vG) / (R_V * (T + K0)));
}

function energyAt(c: { mAir: number; mW: number }, T: number): number {
  const mD = steamAt(c.mW, T);
  return c.mAir * CV_AIR * T + mD * ug(T) + (c.mW - mD) * uf(T);
}

/** Temperatur, Dampfmasse und Druck aus (m_L, m_W, U, H₂) */
export function containmentEquilibrium(st: PlantState): void {
  const c = st.cont;
  let lo = 0;
  let hi = 450;
  for (let i = 0; i < 40; i++) {
    const m = 0.5 * (lo + hi);
    if (energyAt(c, m) > c.U) hi = m;
    else lo = m;
  }
  const T = 0.5 * (lo + hi);
  c.T = T;
  c.mSteam = steamAt(c.mW, T);
  const vG = CONT.V - Math.max(c.mW - c.mSteam, 0) * 0.001;
  const nH2 = c.h2 / 2.016;
  c.p = ((c.mAir * R_AIR + c.mSteam * R_V + nH2 * 8.314) * (T + K0)) / vG / 1e3;
  const nAir = c.mAir / 28.97;
  const nV = c.mSteam / 18.015;
  c.h2Pct = (100 * nH2) / Math.max(nH2 + nAir + nV, 1e-9);
}

/** Anfangszustand: 30 °C, 1 bar, 50 % rel. Feuchte, trockener Sumpf */
export function initContainment(st: PlantState): void {
  const c = st.cont;
  const T = 30;
  const pV = 0.5 * pv(T);
  c.mAir = ((100 - pV) * CONT.V) / (R_AIR * (T + K0));
  c.mW = (pV * CONT.V) / (R_V * (T + K0));
  c.U = c.mAir * CV_AIR * T + c.mW * ug(T);
  c.tWall = T;
  c.h2 = 0;
  c.h2Made = 0;
  c.zrOx.fill(0);
  c.isolated = false;
  c.vent = 0;
  c.ventW = 0;
  c.activity = 0;
  c.released = 0;
  containmentEquilibrium(st);
}

export interface ContainmentInflow {
  /** Massenstrom (kg/s) und Enthalpie (kJ/kg) aus dem Leck */
  wBreak: number;
  hBreak: number;
  /** Abblasedampf nach Bersten der Berstscheibe des Abblasebehälters */
  wRelief: number;
  hRelief: number;
  /** Ansaugung der Not-/Nachkühlpumpen aus dem Sumpf (kg/s), Enthalpie des Sumpfwassers wird intern bestimmt */
  wSump: number;
  /** relative Aktivität des Primärkühlmittels (1 = normal) */
  aRcs: number;
  /** Primärkühlmittelmasse (kg) zur Normierung */
  mRcs: number;
}

export function containmentStep(st: PlantState, dt: number, inp: ContainmentInflow, events: SimEvent[]): void {
  const c = st.cont;
  // Zu- und Abflüsse
  c.mW += (inp.wBreak + inp.wRelief - inp.wSump) * dt;
  c.U += (inp.wBreak * inp.hBreak + inp.wRelief * inp.hRelief - inp.wSump * uf(c.T)) * dt;
  // Wärmesenken
  const ratio = c.mSteam / Math.max(c.mAir, 1);
  const hc = Math.min(CONT.H_COND_MAX, 0.38 * Math.pow(ratio, 0.7));
  const qWall = (CONT.H_NAT + hc) * CONT.A_WALL * (c.T - c.tWall);
  c.U -= qWall * dt;
  c.tWall += ((qWall - CONT.UA_OUT * (c.tWall - CONT.T_OUT)) / CONT.C_WALL) * dt;
  // Wasserstoff: Zr-Oxidation je Kernknoten (mittlerer Stab, Hüllrohr-Temperatur)
  const core = st.core;
  const ox = c.zrOx;
  const nz = ox.length;
  let dH2 = 0;
  for (let j = 0; j < nz; j++) {
    const tc = core.fuel[j * NR + NR - 1];
    if (tc < 850) continue;
    const k = CONT.ZR_A * Math.exp(-CONT.ZR_E / (tc + K0));
    const f = ox[j];
    const fn = Math.min(1, Math.sqrt(f * f + 2 * k * dt));
    dH2 += ((fn - f) * CONT.M_ZR * CONT.H2_PER_ZR) / nz;
    ox[j] = fn;
  }
  if (dH2 > 0) {
    const before = c.h2Made;
    c.h2Made += dH2;
    c.h2 += dH2;
    if (before < 1 && c.h2Made >= 1) events.push({ t: st.t, code: 'cont.h2', sev: 2 });
  }
  // Rekombinatoren: R ∝ Konzentration oberhalb der Startschwelle und Druck; Reaktionswärme 120 MJ/kg H₂
  if (c.h2 > 0 && c.h2Pct > CONT.PAR_START) {
    const r = Math.min(c.h2 / dt, CONT.PAR_N * CONT.PAR_W4 * ((c.h2Pct - CONT.PAR_START) / 3) * (c.p / 0.15));
    c.h2 -= r * dt;
    c.mAir -= 8 * r * dt;
    c.mW += 9 * r * dt;
    c.U += 1.2e5 * r * dt;
  }
  // gefilterte Druckentlastung (Venting) und Leckage
  const pOver = Math.max(0, c.p - 0.1);
  c.ventW = c.vent > 0 ? c.vent * CONT.VENT_W * Math.sqrt(pOver / (CONT.P_DESIGN - 0.1)) : 0;
  const gasM = c.mAir + c.mSteam + c.h2;
  let actOut = 0;
  if (c.ventW > 0 && gasM > 0) {
    const f = Math.min(0.2, (c.ventW * dt) / gasM);
    const dAir = c.mAir * f;
    const dV = c.mSteam * f;
    c.mAir -= dAir;
    c.mW -= dV;
    c.h2 -= c.h2 * f;
    c.U -= dAir * (CV_AIR + R_AIR) * c.T + dV * (ug(c.T) + R_V * (c.T + K0));
    // Edelgase ungefiltert (Anteil ≈ 5 %), Aerosole/Iod gefiltert
    actOut += c.activity * f * (0.05 + 0.95 * CONT.VENT_FILTER);
    c.activity -= c.activity * f;
  }
  const leak = (CONT.LEAK_D / 86400) * (pOver / (CONT.P_DESIGN - 0.1)) * dt;
  actOut += c.activity * leak;
  c.activity -= c.activity * leak;
  // Aktivitätseintrag mit dem Leck, Abbau
  c.activity += ((inp.wBreak + inp.wRelief) * dt * inp.aRcs) / Math.max(inp.mRcs, 1e4);
  c.activity *= Math.exp(-dt / CONT.TAU_ACT);
  c.released += actOut;
  containmentEquilibrium(st);
  // Dosisleistung (qualitativ): Grundpegel + ∝ Aktivität
  c.doseIn = 0.005 + 40 * c.activity;
  c.doseFence = 1e-4 + 2 * c.released;
}
