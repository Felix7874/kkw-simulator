import type { PlantState } from './state';
import { N_LOOPS, NZ } from './state';
import { CORE0, L_CL, L_HL, loopNode } from './thermal/rcs';
import { BREAK } from './safety/breaks';
import { turbineTrip, type SimEvent } from './safety/protection';

/**
 * Störungen („Malfunctions“) und Störfall-Szenarien (M6). Rein deterministisch: Ein Szenario ist eine
 * Liste von Störungen mit Zeitpunkt relativ zum Störungsbeginn t0. Der Fortschritt (`done`) liegt im
 * Anlagenzustand, damit Zurückspulen/Replay und Speichern funktionieren. Texte (Lernziel, Ablauf,
 * Hinweise) liegen getrennt in der UI (src/app/scenarioText.ts).
 */

export type MalfId =
  | 'loca'
  | 'sgtr'
  | 'grid'
  | 'dieselFail'
  | 'efwDieselFail'
  | 'hpFail'
  | 'lpFail'
  | 'fwLoss'
  | 'rcpTrip'
  | 'rodRunaway'
  | 'rodDrop'
  | 'porvStuck'
  | 'turbineTrip'
  | 'fwPumpTrip'
  | 'cwPumpTrip';

export interface Malf {
  id: MalfId;
  /** Strang/Loop/DE/Stab; −1 = alle */
  idx?: number;
  /** Fläche (m²), an/aus (1/0) */
  value?: number;
}

export type BaseState = 'hfp' | 'hfpMoc' | 'part50' | 'hzp' | 'hsb';

export interface ScenarioDef {
  id: string;
  base: BaseState;
  /** Normalbetrieb vor Störungsbeginn (s) */
  delay: number;
  events: { at: number; malf: Malf }[];
  /** empfohlene Mindestdauer bis zur Auswertung (s nach t0) */
  minTime: number;
  difficulty: 1 | 2 | 3;
}

export const SCENARIOS: ScenarioDef[] = [
  { id: 'turbineTrip', base: 'hfp', delay: 20, minTime: 300, difficulty: 1, events: [{ at: 0, malf: { id: 'turbineTrip' } }] },
  {
    id: 'loop',
    base: 'hfp',
    delay: 20,
    minTime: 600,
    difficulty: 1,
    events: [
      { at: 0, malf: { id: 'grid', value: 0 } },
      { at: 0, malf: { id: 'turbineTrip' } },
    ],
  },
  { id: 'rcpTrip', base: 'hfp', delay: 20, minTime: 300, difficulty: 1, events: [{ at: 0, malf: { id: 'rcpTrip', idx: 1 } }] },
  { id: 'fwLoss', base: 'hfp', delay: 20, minTime: 900, difficulty: 2, events: [{ at: 0, malf: { id: 'fwLoss' } }] },
  { id: 'rodWithdrawal', base: 'hzp', delay: 20, minTime: 300, difficulty: 2, events: [{ at: 0, malf: { id: 'rodRunaway', value: 1 } }] },
  { id: 'sbloca', base: 'hfp', delay: 20, minTime: 1800, difficulty: 2, events: [{ at: 0, malf: { id: 'loca', idx: 0, value: BREAK.SMALL } }] },
  { id: 'porvStuck', base: 'hfp', delay: 20, minTime: 1200, difficulty: 3, events: [{ at: 0, malf: { id: 'porvStuck', value: 1 } }] },
  { id: 'sgtr', base: 'hfp', delay: 20, minTime: 1800, difficulty: 3, events: [{ at: 0, malf: { id: 'sgtr', idx: 0, value: BREAK.TUBE } }] },
  { id: 'lbloca', base: 'hfp', delay: 20, minTime: 900, difficulty: 2, events: [{ at: 0, malf: { id: 'loca', idx: 0, value: BREAK.LARGE } }] },
  {
    id: 'sbo',
    base: 'hfp',
    delay: 20,
    minTime: 3600,
    difficulty: 3,
    events: [
      { at: 0, malf: { id: 'dieselFail', idx: -1, value: 1 } },
      { at: 0, malf: { id: 'efwDieselFail', idx: -1, value: 1 } },
      { at: 0, malf: { id: 'grid', value: 0 } },
      { at: 0, malf: { id: 'turbineTrip' } },
    ],
  },
];

export const scenarioById = (id: string): ScenarioDef | undefined => SCENARIOS.find((s) => s.id === id);

/** Reparaturzeit eines ausgefallenen Notstromdiesels (s, Annahme) */
export const DIESEL_REPAIR_S = 1800;

const each = (idx: number | undefined, fn: (k: number) => void): void => {
  if (idx === undefined || idx < 0) for (let k = 0; k < 4; k++) fn(k);
  else if (idx < 4) fn(idx);
};

/** Störung anwenden (auch frei im Übungsbetrieb über den Befehl `malf`) */
export function applyMalf(st: PlantState, m: Malf, events: SimEvent[]): void {
  const on = (m.value ?? 1) !== 0;
  const r = st.rcs;
  switch (m.id) {
    case 'loca':
      r.breakArea = Math.max(0, m.value ?? BREAK.SMALL);
      r.breakNode = loopNode(0, m.idx === 1 ? L_HL : L_CL);
      break;
    case 'sgtr':
      each(m.idx ?? 0, (k) => (st.sg[k].tubeLeakArea = Math.max(0, m.value ?? BREAK.TUBE)));
      break;
    case 'grid':
      st.elec.gridOk = on;
      st.elec.reserveOk = on;
      if (!on) st.sec.breaker = false;
      break;
    case 'dieselFail':
      each(m.idx, (k) => (st.elec.dieselFail[k] = on ? 1 : 0));
      if (on) st.scenario.flags.dieselFailT = st.t;
      break;
    case 'efwDieselFail':
      each(m.idx, (k) => (st.elec.efwDieselFail[k] = on ? 1 : 0));
      break;
    case 'hpFail':
      each(m.idx, (k) => (st.eccs.hpFail[k] = on ? 1 : 0));
      break;
    case 'lpFail':
      each(m.idx, (k) => (st.eccs.lpFail[k] = on ? 1 : 0));
      break;
    case 'fwLoss':
      st.sec.fwPumps.fill(0);
      st.sec.startupPump = false;
      st.scenario.flags.fwBlocked = on ? 1 : 0;
      break;
    case 'rcpTrip':
      each(m.idx ?? 0, (k) => (r.pumpOn[k] = 0));
      break;
    case 'rodRunaway':
      st.scenario.flags.rodRunaway = on ? 1 : 0;
      break;
    case 'rodDrop':
      if (m.idx !== undefined && st.core.rodDrop[m.idx] < 0) st.core.rodDrop[m.idx] = 0;
      break;
    case 'porvStuck':
      st.scenario.flags.porvStuck = on ? 1 : 0;
      if (on) r.pzr.relief = 1;
      break;
    case 'turbineTrip':
      turbineTrip(st, 'scenario', events);
      break;
    case 'fwPumpTrip':
      st.sec.fwPumps[Math.max(0, Math.min(2, m.idx ?? 0))] = 0;
      break;
    case 'cwPumpTrip':
      st.sec.cwPumps = Math.max(0, st.sec.cwPumps - (m.value ?? 1));
      break;
  }
  events.push({ t: st.t, code: 'malf', sev: 2, detail: m.id });
}

/** fällige Störungen des laufenden Szenarios anwenden */
export function scenarioStep(st: PlantState, events: SimEvent[]): void {
  const sc = st.scenario;
  if (sc.t0 < 0) return;
  const def = scenarioById(sc.id);
  if (!def) return;
  while (sc.done < def.events.length && st.t >= sc.t0 + def.events[sc.done].at) {
    if (sc.done === 0) events.push({ t: st.t, code: 'scn.start', sev: 1, detail: sc.id });
    applyMalf(st, def.events[sc.done].malf, events);
    sc.done++;
  }
  // Steuerstab-Fehlfahrt: D-Bank fährt unbeeinflussbar aus, bis RESA kommt
  if (st.scenario.flags.rodRunaway === 1) {
    const ct = st.ctrl;
    ct.rodAuto = false;
    ct.rodBank = 'D';
    ct.rodDir = -1;
    if (st.prot.reactorTrip) {
      st.scenario.flags.rodRunaway = 0;
      ct.rodBank = 'none';
      ct.rodDir = 0;
    }
  }
}

/** Auswertungsgrößen nachführen (ab Störungsbeginn) */
export function updateMetrics(st: PlantState, dt: number): void {
  const sc = st.scenario;
  if (sc.t0 < 0 || st.t < sc.t0) return;
  const m = sc.metrics;
  const c = st.core;
  const r = st.rcs;
  m.tCladMax = Math.max(m.tCladMax, c.tCladMax);
  if (c.n > 0.05) m.mdnbrMin = Math.min(m.mdnbrMin, c.mdnbr);
  m.pMax = Math.max(m.pMax, r.p * 10);
  m.subcoolMin = Math.min(m.subcoolMin, r.subcool);
  m.contPMax = Math.max(m.contPMax, st.cont.p * 10);
  m.h2Max = Math.max(m.h2Max, st.cont.h2Pct);
  m.released = st.cont.released;
  let a = 0;
  for (let j = 0; j < NZ; j++) a += r.alpha[CORE0 + j];
  if (a / NZ > 0.9) m.uncovered += dt;
  if (st.prot.reactorTrip && m.tTrip < 0) m.tTrip = st.t - sc.t0;
  if (st.prot.si && m.tSi < 0) m.tSi = st.t - sc.t0;
  let tube = 0;
  for (let k = 0; k < N_LOOPS; k++) {
    tube += st.sg[k].tubeLeakW;
  }
  if (st.sg.some((g) => g.safety > 0)) m.msSafetyS += dt;
  m.massLost += (r.breakW + tube + r.pzr.reliefW) * dt;
}
