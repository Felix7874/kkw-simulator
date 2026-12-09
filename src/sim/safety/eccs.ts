import { hLiquid, pSatMPa, tSatC } from '../water/props';
import { clamp } from '../core/math';
import type { PlantState } from '../state';
import { N_LOOPS, N_RCS } from '../state';
import { DC, UP } from '../thermal/rcs';
import { reactorTrip, turbineTrip, type SimEvent } from './protection';

/**
 * Not- und Nachkühlsystem (M6), vierfach redundant (je Strang eine Notstromschiene).
 *
 * Notkühlkriterien (vereinfacht, Annahme in Anlehnung an KWU-DWR):
 *   (Primärdruck < 110 bar UND Druckhalterfüllstand < 20 %) ODER Primärdruck < 90 bar
 *   ODER Sicherheitsbehälter-Überdruck > 30 mbar.
 * Folgeaktionen: RESA + TUSA, Gebäudeabschluss (u. a. Entnahme zu), Dieselstart, Start der HD- und
 * ND-Pumpen, automatisches Teilabfahren (sekundärseitig 100 K/h bis ≈ 20 bar Frischdampfdruck, Annahme),
 * Abschalten der HKMP bei Unterkühlung < 10 K (Annahme).
 *
 * Fördermengen (Kennlinie W = W_max·√(1 − p/p_0)):
 *   HD-Sicherheitseinspeisung: 4 × 25 kg/s, Nullförderhöhe 110 bar → kalte Stränge
 *   ND-Einspeisung/Nachkühlung: 4 × 220 kg/s, Nullförderhöhe 10 bar → heiß- und kaltseitig
 *   Druckspeicher: je Loop 2 × 30 m³ Wasser, Stickstoff 2 × 15 m³ bei 25 bar (isentrop, κ = 1,3),
 *   Rückschlagklappen; Ausströmung C_d·A·√(2·ρ·Δp) → heiß- und kaltseitig
 * Flutbehälter 4 × 400 m³ Borwasser (2 200 ppm, 30 °C), unter 5 % Umschaltung auf Sumpfbetrieb;
 * im Sumpfbetrieb kühlen die Nachkühler das angesaugte Wasser (Wirkungsgrad 0,6 gegen 30 °C).
 * Alle Zahlenwerte sind Annahmen in realistischer Größenordnung (siehe docs/SOURCES.md).
 */

export const ECCS = {
  SI_P: 11.0,
  SI_LEVEL: 20,
  SI_P_LOW: 9.0,
  SI_CONT_DP: 0.003,
  HP_P0: 11.0,
  HP_W: 25,
  LP_P0: 1.0,
  LP_W: 220,
  ACC_P0: 2.5,
  ACC_M0: 60000,
  ACC_VG0: 30,
  ACC_CA: 0.02,
  ACC_GAMMA: 1.3,
  FWST_M0: 4 * 400e3,
  FWST_LOW: 0.05,
  T_FWST: 30,
  BORON: 2200,
  RHR_EFF: 0.6,
  SUMP_MIN: 50e3,
  SUBCOOL_PUMP_TRIP: 10,
  COOLDOWN_RATE: 100 / 3600,
  COOLDOWN_P: 2.0,
  MOBILE_W: 24,
  MOBILE_P: 1.2,
};

/**
 * Einspeisung je Primärkreisknoten (kg/s) und deren Enthalpie (kJ/kg). Kaltseitige Einspeisung wird direkt
 * dem Ringraum zugeschlagen (die kalten Stränge münden dort) und als Durchströmung Ringraum → Kern →
 * oberes Plenum in der Energiebilanz geführt (`through`), heißseitige dem oberen Plenum.
 */
export interface Injection {
  w: Float64Array;
  h: Float64Array;
  through: number;
}

export function newInjection(): Injection {
  return { w: new Float64Array(N_RCS), h: new Float64Array(N_RCS), through: 0 };
}

function addInj(inj: Injection, node: number, w: number, h: number): void {
  if (w <= 0) return;
  const w0 = inj.w[node];
  inj.h[node] = (inj.h[node] * w0 + h * w) / (w0 + w);
  inj.w[node] = w0 + w;
}

export function initEccs(st: PlantState): void {
  const e = st.eccs;
  e.accM.fill(ECCS.ACC_M0);
  e.accVg.fill(ECCS.ACC_VG0);
  e.accP.fill(ECCS.ACC_P0);
  e.accIso.fill(0);
  e.accW.fill(0);
  e.hpRun.fill(0);
  e.lpRun.fill(0);
  e.hpMode.fill(0);
  e.lpMode.fill(0);
  e.hpFail.fill(0);
  e.lpFail.fill(0);
  e.fwst = ECCS.FWST_M0;
  e.sump = false;
  e.cooldown = false;
  e.mobileFeed = false;
}

/** Frischdampfdruck-Sollwert des Teilabfahrens (MPa) oder Infinity */
export function cooldownP(st: PlantState): number {
  return st.eccs.cooldown ? pSatMPa(st.eccs.cooldownT) : Infinity;
}

/** Notkühlkriterien erfüllt? */
export function siCriteria(st: PlantState): string {
  const r = st.rcs;
  if (!st.prot.lowPowerBypass) {
    if (r.p < ECCS.SI_P && r.pzr.level < ECCS.SI_LEVEL) return 'pLowLevelLow';
    if (r.p < ECCS.SI_P_LOW) return 'pVeryLow';
  }
  if (st.cont.p - 0.1 > ECCS.SI_CONT_DP) return 'contPressure';
  return '';
}

export function siActuate(st: PlantState, cause: string, events: SimEvent[]): void {
  const p = st.prot;
  if (p.si) return;
  p.si = true;
  events.push({ t: st.t, code: 'si.start', sev: 3, detail: cause });
  reactorTrip(st, 'si', events);
  turbineTrip(st, 'si', events);
  if (!st.cont.isolated) {
    st.cont.isolated = true;
    events.push({ t: st.t, code: 'cont.isolation', sev: 2 });
  }
  const el = st.elec;
  for (let k = 0; k < 4; k++) if (el.diesel[k] === 0 && el.dieselAuto[k] && !el.dieselFail[k]) {
    el.diesel[k] = 1;
    el.dieselTimer[k] = 0;
  }
  const e = st.eccs;
  if (!e.cooldown) {
    e.cooldown = true;
    let ts = 0;
    for (const sg of st.sg) ts = Math.max(ts, sg.T);
    e.cooldownT = ts;
    events.push({ t: st.t, code: 'eccs.cooldown', sev: 1 });
  }
}

const wHp = new Float64Array(N_LOOPS);
const wLp = new Float64Array(N_LOOPS);

/**
 * Schritt des Notkühlsystems. Füllt `inj` mit den Einspeisungen und gibt den Sumpf-Ansaugstrom zurück.
 */
export function eccsStep(st: PlantState, dt: number, inj: Injection, events: SimEvent[]): number {
  const r = st.rcs;
  const e = st.eccs;
  const prot = st.prot;
  inj.w.fill(0);
  inj.h.fill(0);
  inj.through = 0;
  if (!prot.si) {
    const cause = siCriteria(st);
    if (cause) siActuate(st, cause, events);
  }
  // HKMP-Abschaltung bei Notkühlung und geringer Unterkühlung (Kavitationsschutz)
  if (prot.si && r.subcool < ECCS.SUBCOOL_PUMP_TRIP && r.pumpOn.some((x) => x === 1)) {
    r.pumpOn.fill(0);
    events.push({ t: st.t, code: 'pump.tripSi', sev: 2 });
  }
  const p = r.p;
  const hAcc = hLiquid(Math.max(p, 0.1), ECCS.T_FWST);
  // Druckspeicher (passiv)
  let accTot = 0;
  for (let k = 0; k < N_LOOPS; k++) {
    e.accP[k] = ECCS.ACC_P0 * Math.pow(ECCS.ACC_VG0 / e.accVg[k], ECCS.ACC_GAMMA);
    let w = 0;
    const dp = e.accP[k] - p;
    if (!e.accIso[k] && e.accM[k] > 0 && dp > 0) {
      w = Math.min(ECCS.ACC_CA * Math.sqrt(2 * 1000 * dp * 1e6), e.accM[k] / dt);
      const before = e.accM[k];
      e.accM[k] -= w * dt;
      e.accVg[k] += (w * dt) / 1000;
      if (before === ECCS.ACC_M0) events.push({ t: st.t, code: 'eccs.accInject', sev: 2, detail: String(k + 1) });
    }
    e.accW[k] = w;
    accTot += w;
    addInj(inj, UP, 0.5 * w, hAcc);
    addInj(inj, DC, 0.5 * w, hAcc);
    inj.through += 0.5 * w;
  }
  // Sumpfumschaltung
  if (!e.sump && e.fwst < ECCS.FWST_LOW * ECCS.FWST_M0) {
    e.sump = true;
    events.push({ t: st.t, code: 'eccs.sump', sev: 2 });
  }
  const sumpWater = st.cont.mW - st.cont.mSteam;
  const suction = e.sump ? sumpWater > ECCS.SUMP_MIN : e.fwst > 0;
  // Pumpen
  let hpW = 0;
  let lpW = 0;
  wHp.fill(0);
  wLp.fill(0);
  for (let k = 0; k < 4; k++) {
    const pow = st.elec.ebus[k] === 1;
    const wantHp = e.hpMode[k] === 2 || (e.hpMode[k] === 0 && prot.si);
    const wantLp = e.lpMode[k] === 2 || (e.lpMode[k] === 0 && prot.si);
    e.hpRun[k] = wantHp && pow && !e.hpFail[k] ? 1 : 0;
    e.lpRun[k] = wantLp && pow && !e.lpFail[k] ? 1 : 0;
    if (!suction) continue;
    if (e.hpRun[k]) wHp[k] = ECCS.HP_W * Math.sqrt(clamp(1 - p / ECCS.HP_P0, 0, 1));
    if (e.lpRun[k]) wLp[k] = ECCS.LP_W * Math.sqrt(clamp(1 - p / ECCS.LP_P0, 0, 1));
    hpW += wHp[k];
    lpW += wLp[k];
  }
  // Wassertemperatur: Flutbehälter oder Sumpf über Nachkühler
  let tInj = ECCS.T_FWST;
  e.qRhr = 0;
  let wSump = 0;
  const wPump = hpW + lpW;
  if (e.sump) {
    const tS = st.cont.T;
    tInj = tS - ECCS.RHR_EFF * Math.max(0, tS - ECCS.T_FWST);
    e.qRhr = wPump * 4.18 * (tS - tInj) * 1e3;
    wSump = wPump;
  } else {
    const take = Math.min(wPump * dt, e.fwst);
    if (wPump > 0 && take < wPump * dt) {
      const f = take / (wPump * dt);
      hpW *= f;
      lpW *= f;
      for (let k = 0; k < 4; k++) {
        wHp[k] *= f;
        wLp[k] *= f;
      }
    }
    e.fwst -= take;
  }
  const hInj = hLiquid(Math.max(p, 0.1), tInj);
  for (let k = 0; k < 4; k++) {
    addInj(inj, DC, wHp[k] + 0.5 * wLp[k], hInj);
    addInj(inj, UP, 0.5 * wLp[k], hInj);
    inj.through += wHp[k] + 0.5 * wLp[k];
  }
  e.hpW = hpW;
  e.lpW = lpW;
  r.siW = accTot + hpW + lpW;
  // Teilabfahren
  if (e.cooldown) e.cooldownT = Math.max(tSatC(ECCS.COOLDOWN_P), e.cooldownT - ECCS.COOLDOWN_RATE * dt);
  // mobile Einspeisung in die DE (Notfallmaßnahme, Feuerlösch-/Mobilpumpe ≈ 12 bar)
  e.mobileW = 0;
  if (e.mobileFeed) for (const sg of st.sg) e.mobileW += (ECCS.MOBILE_W / 4) * clamp((ECCS.MOBILE_P - sg.p) / 0.3, 0, 1);
  return wSump;
}

/** Anteil der mobilen Einspeisung für DE k (kg/s) */
export function mobileFeedFor(st: PlantState, k: number): number {
  if (!st.eccs.mobileFeed) return 0;
  return (ECCS.MOBILE_W / 4) * clamp((ECCS.MOBILE_P - st.sg[k].p) / 0.3, 0, 1);
}
