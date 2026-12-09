import { BANK_WORTH, DECAY_HEAT_FRACTION, KINETICS, PLANT, POISONS, REACTIVITY } from '../core/constants';
import { ASSEMBLIES, N_ASSEMBLIES, RODS } from '../core/coreLayout';
import { lag } from '../core/math';
import { satP, state, type SatProps, type WaterState } from '../water/props';
import { CORE0, DC } from '../thermal/rcs';
import { centerTemp, dopplerTemp, fuelNodeStep, fuelNodeSteady, NR, ROD_GEOM, type FuelStepResult } from '../thermal/fuel';
import { chfW3, CORE_BYPASS, CORE_FLOW_AREA, effectiveHtc, REGIME, type HtInput } from '../thermal/heatTransfer';
import { decayHeatStep, decayHeatTotal } from './decayHeat';
import { pkStep } from './kinetics';
import { poisonsStep } from './poisons';
import { alphaRho, rhoBoron, rhoBurnup, rhoRods } from './reactivity';
import { assemblyRodFraction, burnupDrho, nodeCover, solveAxial, solveRadial } from './shape';
import { NZ, type PlantState } from '../state';

/**
 * Kernmodell: Reaktivitätsbilanz, Punktkinetik mit Unterschritten, Brennstab-Wärmeleitung (mittlerer Stab
 * und Heißstab), Nachzerfallswärme, Xe/Sm, Abbrand, Leistungsform, Heißkanal-DNBR.
 *
 * Thermische Leistung:  P_th = P_nenn·[(1 − F_NZ)·n + Σ H_i]   (F_NZ: Nachzerfallsanteil im Gleichgewicht)
 * Doppler:              ρ_D = −A·(√T_eff − √T_eff,ref)          (T in K, Rowlands-Temperatur)
 * Moderator:            ρ_M = α_ρ(C_B)·(ρ_W − ρ_W,ref)           (flussgewichtete Kühlmitteldichte)
 */

/** Kalibrierte Kernkonstanten (calib.ts) */
export const CORE_CAL = {
  /** Reaktivitätskonstante (pcm), sodass der Referenzzustand kritisch ist */
  RHO0: 0,
  /** Referenz-Kühlmitteldichte (kg/m³) und -Brennstofftemperatur (°C) */
  RHO_W_REF: 707,
  T_F_REF: 600,
  /** Formfaktoren: lokale Stabwirkung axial (× Bankwert) und radial (absolut je voll eingefahrenem Stab) */
  C_AX_ROD: 1.5,
  C_RAD_ROD: 0.15,
  /** Abbrand-Störung axial (1/(MWd/t)) */
  AX_BURNUP: 3e-6,
  F_PIN: 1.06,
  F_ENG: 1.03,
  /** Beladeschema-Abflachung: zusätzliche Reaktivität am Kernrand (r/R)² (fiktive Optimierung) */
  LOAD_FLAT: 0.08,
  /** Skalierung der radialen Abbrand-Störung */
  BU_SCALE: 0.6,
};

const ROD_W = new Float64Array(RODS.length);
for (const r of RODS) ROD_W[r.rod] = (BANK_WORTH[r.bank] * 1e-5) / RODS.filter((x) => x.bank === r.bank).length;

const DZ_M = PLANT.CORE_HEIGHT / NZ;
const N_RODS = PLANT.N_RODS_FUEL;
const PERIM = Math.PI * PLANT.ROD_D;

// Arbeitsspeicher
const wts = new Float64Array(NZ);
const drhoAx = new Float64Array(NZ);
const drhoRad = new Float64Array(N_ASSEMBLIES);
const rodFrac = new Float64Array(N_ASSEMBLIES);
const qAcc = new Float64Array(NZ);
const htIn: HtInput[] = Array.from({ length: NZ }, () => ({ p: 0, Tb: 0, Tsat: 0, xe: 0, alpha: 0, G: 0, h: 0 }));
const hotIn: HtInput[] = Array.from({ length: NZ }, () => ({ p: 0, Tb: 0, Tsat: 0, xe: 0, alpha: 0, G: 0, h: 0 }));
const chfArr = new Float64Array(NZ);
const hotChf = new Float64Array(NZ);
const _fr: FuelStepResult = { qOut: 0, Ts: 0, Tw: 0 };
const _ht = { h: 0, regime: 0 };
const _sat: SatProps = { p: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0, uf: 0, ug: 0 };
const _ws: WaterState = { T: 0, v: 0, rho: 0, xe: 0, alpha: 0 };

/** Gewichte (Leistung²) für Reaktivitätsmittelung */
function updateWeights(st: PlantState): void {
  let s = 0;
  for (let j = 0; j < NZ; j++) {
    wts[j] = st.core.axPower[j] * st.core.axPower[j];
    s += wts[j];
  }
  for (let j = 0; j < NZ; j++) wts[j] /= s;
}

/** Kühlmitteldichte gewichtet über den Kern (kg/m³) */
export function moderatorDensity(st: PlantState): number {
  updateWeights(st);
  let rw = 0;
  for (let j = 0; j < NZ; j++) rw += wts[j] * st.rcs.rho[CORE0 + j];
  return rw;
}

/** Heißstab-Leistungsfaktor */
export function hotFactor(st: PlantState): number {
  let m = 0;
  for (let i = 0; i < N_ASSEMBLIES; i++) m = Math.max(m, st.core.radPower[i]);
  return m * CORE_CAL.F_PIN;
}

/** Statische Reaktivitätsanteile (ohne Doppler) aus dem aktuellen Zustand; setzt core.rho* (pcm) */
export function staticReactivity(st: PlantState): void {
  const c = st.core;
  const rw = moderatorDensity(st);
  c.rhoRods = rhoRods(c.rods);
  c.rhoBoron = rhoBoron(c.boron, rw, CORE_CAL.RHO_W_REF);
  c.rhoMod = alphaRho(c.boron) * (rw - CORE_CAL.RHO_W_REF);
  let xe = 0;
  let sm = 0;
  for (let j = 0; j < NZ; j++) {
    xe += wts[j] * c.Xe[j];
    sm += wts[j] * c.Sm[j];
  }
  c.rhoXe = -REACTIVITY.POISON_CORR * xe * 1e5;
  c.rhoSm = -REACTIVITY.POISON_CORR * sm * 1e5;
  c.rhoBurnup = rhoBurnup(c.burnup);
}

export function dopplerRho(tEffC: number): number {
  return -REACTIVITY.DOPPLER_A * (Math.sqrt(tEffC + 273.15) - Math.sqrt(CORE_CAL.T_F_REF + 273.15));
}

/** Kühlmittelbedingungen der Kernknoten für Wärmeübergang (mittlerer Kanal und Heißkanal) */
function coolantConditions(st: PlantState, fdh: number): void {
  const r = st.rcs;
  const s = satP(r.p, _sat);
  const G = ((1 - CORE_BYPASS) * r.Wc) / CORE_FLOW_AREA;
  const hIn = r.Wc >= 0 ? r.h[DC] : r.h[CORE0 + NZ - 1];
  for (let j = 0; j < NZ; j++) {
    const i = CORE0 + j;
    const a = htIn[j];
    a.p = r.p;
    a.Tb = r.T[i];
    a.Tsat = s.T;
    a.xe = r.xe[i];
    a.alpha = r.alpha[i];
    a.G = G;
    a.h = r.h[i];
    chfArr[j] = chfW3(r.p, G, r.xe[i], s.hf, hIn);
    // Heißkanal: Enthalpieanstieg × F_ΔH
    const hh = hIn + fdh * (r.h[i] - hIn);
    state(r.p, hh, _ws);
    const b = hotIn[j];
    b.p = r.p;
    b.Tb = _ws.T;
    b.Tsat = s.T;
    b.xe = _ws.xe;
    b.alpha = _ws.alpha;
    b.G = G;
    b.h = hh;
    hotChf[j] = chfW3(r.p, G, _ws.xe, s.hf, hIn);
  }
}

/**
 * Kern-Zeitschritt dt (s). Erwartet aktualisierte Kühlmittelgrößen (rcs.T, rho, xe …).
 * Ergebnis u. a. core.qCool (W je Kernknoten) für den Primärkreis.
 */
/** Schmelztemperatur UO₂ (°C) */
const T_MELT = 2850;

export function coreStep(st: PlantState, dt: number): void {
  const c = st.core;
  const fdh = hotFactor(st);
  coolantConditions(st, fdh);
  staticReactivity(st);
  const rhoStatic = CORE_CAL.RHO0 + c.rhoRods + c.rhoBoron + c.rhoMod + c.rhoXe + c.rhoSm + c.rhoBurnup;
  const beta = KINETICS.BETA_EFF;
  const Lam = KINETICS.LAMBDA_PROMPT;
  const dropping = c.rodDrop.some((t) => t >= 0 && t < 4);
  qAcc.fill(0);
  const n0 = c.n;
  let tleft = dt;
  let rhoTot = 0;
  let hotTmax = 0;
  while (tleft > 1e-12) {
    // Doppler aus aktuellem Brennstoffzustand
    let tf = 0;
    for (let j = 0; j < NZ; j++) tf += wts[j] * c.tEffNode[j];
    c.tFuelEff = tf > 0 ? tf : c.tFuelEff;
    c.rhoDoppler = dopplerRho(c.tFuelEff);
    rhoTot = (rhoStatic + c.rhoDoppler) * 1e-5;
    // Unterschrittweite: genau bei großer Reaktivität, grob im stationären Betrieb
    let h = Math.abs(rhoTot) < 1e-3 && !dropping ? 0.25 : 0.05;
    if (rhoTot > 0.8 * beta) h = Math.min(h, (0.2 * Lam) / Math.max(rhoTot - beta, 0.1 * beta));
    h = Math.min(h, tleft);
    if (tleft - h < 1e-9) h = tleft;
    // Punktkinetik (implizit, Vorläufer analytisch eliminiert)
    pkStep(c, h, rhoTot, KINETICS.SOURCE);
    decayHeatStep(c.H, c.n, h);
    const pTh = PLANT.P_TH_NOM * ((1 - DECAY_HEAT_FRACTION) * c.n + decayHeatTotal(c.H));
    const pFuel = pTh * PLANT.FUEL_DEPOSIT;
    // Brennstab je Knoten
    for (let j = 0; j < NZ; j++) {
      const qLin = (pFuel * c.axPower[j]) / NZ / (N_RODS * DZ_M);
      const off = j * NR;
      const a = htIn[j];
      effectiveHtc(a, c.qWall[j], c.regime[j], c.fuel[off + 4], chfArr[j], _ht);
      c.regime[j] = _ht.regime;
      fuelNodeStep(c.fuel, off, qLin, h, a.Tb, _ht.h, PLANT.H_GAP, _fr);
      c.qWall[j] = _fr.qOut / PERIM;
      c.tEffNode[j] = dopplerTemp(c.fuel, off, _fr.Ts);
      qAcc[j] += _fr.qOut * h;
      // Heißstab
      const b = hotIn[j];
      effectiveHtc(b, c.hotQWall[j], c.hotRegime[j], c.hot[off + 4], hotChf[j], _ht);
      c.hotRegime[j] = _ht.regime;
      fuelNodeStep(c.hot, off, qLin * fdh, h, b.Tb, _ht.h, PLANT.H_GAP, _fr);
      c.hotQWall[j] = _fr.qOut / PERIM;
      c.hotTw[j] = _fr.Tw;
    }
    c.pTh = pTh;
    tleft -= h;
  }
  c.rho = rhoTot * 1e5;
  c.pDecay = PLANT.P_TH_NOM * decayHeatTotal(c.H) - PLANT.P_TH_NOM * DECAY_HEAT_FRACTION * 0; // Anzeige: gesamte Nachzerfallsleistung
  // Wärme an das Kühlmittel (W je Knoten): Hüllrohr-Wärmestrom + direkte Deposition (γ/n im Moderator)
  for (let j = 0; j < NZ; j++) {
    c.qCool[j] = (qAcc[j] / dt) * N_RODS * DZ_M + (c.pTh * (1 - PLANT.FUEL_DEPOSIT) * c.axPower[j]) / NZ;
  }
  // Periode / Anstiegsrate (gefiltert)
  if (c.n > 1e-12 && n0 > 1e-12) {
    const omega = Math.log(c.n / n0) / dt;
    const prev = Number.isFinite(c.period) && c.period !== 0 ? 1 / c.period : 0;
    const om = lag(prev, omega, 1.0, dt);
    c.period = Math.abs(om) < 1e-6 ? Infinity : 1 / om;
    c.sur = (om * 60) / Math.LN10; // Dekaden pro Minute
  }
  // Xe/Sm
  poisonsStep(c, c.n, c.axPower, dt);
  // Abbrand
  const dB = (c.pTh / 1e6) * (dt / 86400) / PLANT.HM_MASS_T;
  c.burnup += dB;
  for (let j = 0; j < NZ; j++) c.axBurnup[j] += dB * c.axPower[j];
  for (let i = 0; i < N_ASSEMBLIES; i++) c.asmBurnup[i] += dB * c.radPower[i];
  // Heißkanal: DNBR, Spitzentemperaturen
  let mdnbr = 99;
  let tmax = 0;
  let tclad = 0;
  for (let j = 0; j < NZ; j++) {
    const q = c.hotQWall[j];
    c.dnbr[j] = q > 1e3 ? Math.min(hotChf[j] / q, 99) : 99;
    mdnbr = Math.min(mdnbr, c.dnbr[j]);
    tmax = Math.max(tmax, centerTemp(c.hot, j * NR));
    tclad = Math.max(tclad, c.hot[j * NR + 4]);
    hotTmax = Math.max(hotTmax, c.hotTw[j]);
  }
  c.mdnbr = mdnbr;
  // Oberhalb der UO₂-Schmelztemperatur (≈ 2 850 °C) begrenzt: Schmelzen, Verlagerung und Schmelze-Beton-
  // Wechselwirkung sind nicht modelliert (Simulation verlässt hier ihren Gültigkeitsbereich).
  if (tmax > T_MELT || tclad > T_MELT) {
    for (const arr of [c.fuel, c.hot]) for (let i = 0; i < arr.length; i++) if (arr[i] > T_MELT) arr[i] = T_MELT;
    tmax = Math.min(tmax, T_MELT);
    tclad = Math.min(tclad, T_MELT);
    hotTmax = Math.min(hotTmax, T_MELT);
  }
  c.tFuelMax = tmax;
  c.tCladMax = Math.max(tclad, hotTmax);
  if (c.tCladMax > 1200) c.damage = Math.min(1, c.damage + dt * (c.tCladMax - 1200) * 1e-4);
  // Leistungsform
  updateShape(st, dt);
}

/** Axiale (jeden Schritt, warm) und radiale (alle 2 s) Formfunktion aktualisieren */
export function updateShape(st: PlantState, dt: number, force = false): void {
  const c = st.core;
  const r = st.rcs;
  // axiale Störungen
  let mXe = 0;
  let mRho = 0;
  let mT = 0;
  let mB = 0;
  for (let j = 0; j < NZ; j++) {
    mXe += c.Xe[j] + c.Sm[j];
    mRho += r.rho[CORE0 + j];
    mT += Math.sqrt(c.tEffNode[j] + 273.15);
    mB += c.axBurnup[j];
  }
  mXe /= NZ;
  mRho /= NZ;
  mT /= NZ;
  mB /= NZ;
  // effektiver lokaler Dichtekoeffizient: Wasser + dichteproportionales Bor
  const aR = (alphaRho(c.boron) - (REACTIVITY.BORON_WORTH * c.boron) / CORE_CAL.RHO_W_REF) * 1e-5;
  for (let j = 0; j < NZ; j++) {
    let rod = 0;
    for (let i = 0; i < RODS.length; i++) if (c.rods[i] > 0) rod += ROD_W[i] * nodeCover(c.rods[i], j, NZ);
    const tj = Math.sqrt(c.tEffNode[j] + 273.15);
    drhoAx[j] =
      -CORE_CAL.C_AX_ROD * rod -
      REACTIVITY.POISON_CORR * (c.Xe[j] + c.Sm[j] - mXe) +
      aR * (r.rho[CORE0 + j] - mRho) -
      REACTIVITY.DOPPLER_A * 1e-5 * (tj - mT) -
      CORE_CAL.AX_BURNUP * (c.axBurnup[j] - mB);
  }
  c.axK = solveAxial(c.axPhi, c.axPower, drhoAx, PLANT.CORE_HEIGHT * 100, c.axK, force ? 300 : 8);
  // radial
  c.radTimer += dt;
  if (force || c.radTimer >= 2) {
    c.radTimer = 0;
    assemblyRodFraction(c.rods, c.axPower, rodFrac);
    let mb = 0;
    for (let i = 0; i < N_ASSEMBLIES; i++) mb += burnupDrho(c.asmBurnup[i]);
    mb /= N_ASSEMBLIES;
    for (const a of ASSEMBLIES) {
      const rr = Math.min(a.r / 7.5, 1);
      drhoRad[a.index] = CORE_CAL.BU_SCALE * (burnupDrho(c.asmBurnup[a.index]) - mb) + CORE_CAL.LOAD_FLAT * rr * rr - CORE_CAL.C_RAD_ROD * rodFrac[a.index] + c.tilt[a.quadrant];
    }
    c.radK = solveRadial(c.radPhi, c.radPower, drhoRad, c.radK, force ? 300 : 12);
  }
  // Kenngrößen
  let top = 0;
  let bot = 0;
  let fz = 0;
  for (let j = 0; j < NZ; j++) {
    if (j < NZ / 2) bot += c.axPower[j];
    else top += c.axPower[j];
    fz = Math.max(fz, c.axPower[j]);
  }
  c.ao = (100 * (top - bot)) / (top + bot);
  let fxy = 0;
  for (let i = 0; i < N_ASSEMBLIES; i++) fxy = Math.max(fxy, c.radPower[i]);
  c.fdh = fxy * CORE_CAL.F_PIN;
  c.fq = fxy * fz * CORE_CAL.F_PIN * CORE_CAL.F_ENG;
}

/**
 * Stationäre Brennstabtemperaturen für die aktuelle Leistung und Kühlmittelzustände (Initialisierung).
 * Setzt fuel/hot, qWall, tEffNode, tFuelEff und qCool.
 */
export function coreSteadyFuel(st: PlantState): void {
  const c = st.core;
  const fdh = hotFactor(st);
  coolantConditions(st, fdh);
  updateWeights(st);
  const pTh = PLANT.P_TH_NOM * ((1 - DECAY_HEAT_FRACTION) * c.n + decayHeatTotal(c.H));
  c.pTh = pTh;
  const pFuel = pTh * PLANT.FUEL_DEPOSIT;
  let tf = 0;
  for (let j = 0; j < NZ; j++) {
    const qLin = (pFuel * c.axPower[j]) / NZ / (N_RODS * DZ_M);
    const off = j * NR;
    for (let pass = 0; pass < 2; pass++) {
      const q0 = qLin / PERIM;
      effectiveHtc(htIn[j], q0, REGIME.SINGLE, 0, chfArr[j], _ht);
      c.regime[j] = _ht.regime;
      fuelNodeSteady(c.fuel, off, qLin, htIn[j].Tb, _ht.h, PLANT.H_GAP, _fr);
      c.qWall[j] = _fr.qOut / PERIM;
      c.tEffNode[j] = dopplerTemp(c.fuel, off, _fr.Ts);
      effectiveHtc(hotIn[j], q0 * fdh, REGIME.SINGLE, 0, hotChf[j], _ht);
      c.hotRegime[j] = _ht.regime;
      fuelNodeSteady(c.hot, off, qLin * fdh, hotIn[j].Tb, _ht.h, PLANT.H_GAP, _fr);
      c.hotQWall[j] = _fr.qOut / PERIM;
      c.hotTw[j] = _fr.Tw;
    }
    tf += wts[j] * c.tEffNode[j];
    c.qCool[j] = (pTh * c.axPower[j]) / NZ;
  }
  c.tFuelEff = tf;
  c.rhoDoppler = dopplerRho(tf);
  let mdnbr = 99;
  let tmax = 0;
  let tclad = 0;
  for (let j = 0; j < NZ; j++) {
    const q = c.hotQWall[j];
    c.dnbr[j] = q > 1e3 ? Math.min(hotChf[j] / q, 99) : 99;
    mdnbr = Math.min(mdnbr, c.dnbr[j]);
    tmax = Math.max(tmax, centerTemp(c.hot, j * NR));
    tclad = Math.max(tclad, c.hotTw[j]);
  }
  c.mdnbr = mdnbr;
  c.tFuelMax = tmax;
  c.tCladMax = tclad;
}

/** Mittlerer thermischer Fluss für Anzeige (cm⁻²s⁻¹) */
export function meanFlux(st: PlantState): number {
  return POISONS.PHI_100 * st.core.n;
}

export { ROD_GEOM };
