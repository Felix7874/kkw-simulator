import type { PlantState, SessionMode, SessionState } from './state';
import { newScore } from './state';
import { BANK_RODS, type BankId } from './core/coreLayout';
import { ALARMS } from './alarms/alarmDefs';
import { PLANT } from './core/constants';
import type { BaseState } from './scenarios';
import type { SimEvent } from './safety/protection';

/**
 * Übungssitzungen (M7): geführte Prozeduren mit automatisch abgehakten Schritten, Zusatzstörungen je
 * Schwierigkeitsgrad und Bewertungskennwerte. Alles liegt im Anlagenzustand (`st.session`), damit
 * Zurückspulen und Spielstände den Fortschritt mitnehmen. Texte und Hinweise liegen in der UI
 * (src/app/procedureText.ts).
 */

export interface ProcStep {
  id: string;
  /** Bedingung muss so lange ununterbrochen erfüllt sein (s) */
  hold?: number;
  cond(st: PlantState): boolean;
}

export interface ProcedureDef {
  id: string;
  base: BaseState;
  /** Richtzeit bis zum Ziel (s Simulationszeit) für die Effizienzbewertung */
  refTime: number;
  steps: ProcStep[];
}

const bankOut = (st: PlantState, b: BankId): boolean => BANK_RODS[b].every((r) => st.core.rods[r] <= 0.01);
const fwPumps = (st: PlantState): number => st.sec.fwPumps[0] + st.sec.fwPumps[1] + st.sec.fwPumps[2];
/** Empfohlene Ziel-Borkonzentration für Volllast ohne Xenon (ppm; D-Bank dann ≈ 10–20 % eingefahren) */
export const STARTUP_BORON_TARGET = 1610;

export const PROCEDURES: ProcedureDef[] = [
  {
    id: 'startup',
    base: 'hsb',
    refTime: 7800,
    steps: [
      { id: 'sBanks', cond: (st) => (['S1', 'S2', 'S3', 'S4'] as const).every((b) => bankOut(st, b)) },
      { id: 'lBank', cond: (st) => bankOut(st, 'L') },
      // kritisch: Leistung verlässt den Quellbereich (> 10⁻³ %) mit positiver Periode
      { id: 'critical', cond: (st) => st.core.n > 1e-5 && st.core.period > 0 },
      { id: 'power5', hold: 60, cond: (st) => st.core.n >= 0.03 && st.core.n <= 0.15 },
      { id: 'turbine', cond: (st) => st.sec.speed > 0.97 },
      { id: 'sync', cond: (st) => st.sec.breaker },
      { id: 'rodAuto', cond: (st) => st.ctrl.rodAuto },
      { id: 'load150', cond: (st) => st.sec.breaker && st.sec.pEl >= 140e6 },
      { id: 'fwPumps', cond: (st) => fwPumps(st) >= 2 },
      { id: 'dilute', cond: (st) => st.core.boron <= STARTUP_BORON_TARGET + 10 },
      { id: 'load100', cond: (st) => st.sec.breaker && st.sec.pEl >= 1390e6 },
      {
        id: 'stable',
        hold: 300,
        cond: (st) =>
          st.sec.breaker &&
          st.sec.pEl >= 1370e6 &&
          Math.abs(st.rcs.tAvg - st.ctrl.tRef) < 1.5 &&
          Math.abs(st.rcs.p - st.ctrl.pzrPSp) < 0.3 &&
          st.sg.every((g) => Math.abs(g.levelNR - st.ctrl.sgLSp) < 5),
      },
    ],
  },
];

export const procedureById = (id: string): ProcedureDef | undefined => PROCEDURES.find((p) => p.id === id);

/** Sitzung beginnen (Worker beim Start einer Übung) */
export function startSession(st: PlantState, opt: { mode: SessionMode; difficulty: 1 | 2 | 3; proc?: string; t0?: number }): void {
  const proc = opt.proc ? procedureById(opt.proc) : undefined;
  const s: SessionState = {
    mode: opt.mode,
    difficulty: opt.difficulty,
    t0: opt.t0 ?? st.t,
    proc: proc?.id ?? '',
    step: 0,
    hold: 0,
    stepT: proc ? proc.steps.map(() => -1) : [],
    done: -1,
    disturb: 0,
    score: newScore(),
  };
  st.session = s;
}

const P1 = ALARMS.filter((a) => a.prio === 1).map((a) => a.key);

/** Zusatzstörungen beim Anfahren: Grad 2 Speisepumpen-Ausfall ab 40 %, Grad 3 zusätzlich 2 KW-Pumpen ab 70 % */
function disturbances(st: PlantState, events: SimEvent[]): void {
  const s = st.session;
  if (s.proc !== 'startup' || s.difficulty < 2 || st.prot.reactorTrip) return;
  if (!(s.disturb & 1) && st.core.n > 0.4 && fwPumps(st) >= 2) {
    s.disturb |= 1;
    const i = st.sec.fwPumps.findIndex((v) => v === 1);
    st.sec.fwPumps[i] = 0;
    events.push({ t: st.t, code: 'malf', sev: 2, detail: 'fwPumpTrip' });
  }
  if (s.difficulty >= 3 && !(s.disturb & 2) && st.core.n > 0.7) {
    s.disturb |= 2;
    st.sec.cwPumps = Math.max(0, st.sec.cwPumps - 2);
    events.push({ t: st.t, code: 'malf', sev: 2, detail: 'cwPumpTrip' });
  }
}

/** pro Zeitschritt: Kennwerte integrieren, Prozedurschritte prüfen, Zusatzstörungen */
export function sessionStep(st: PlantState, dt: number, events: SimEvent[]): void {
  const s = st.session;
  if (st.t < s.t0) return;
  const m = s.score;
  const c = st.core;
  const trip = st.prot.reactorTrip ? 1 : 0;
  m.t += dt;
  // Flanken: RESA, Turbinenschnellschluss (nicht als Folge des RESA), Prio-1-Meldungen
  if (trip && !m.prevTrip) m.trips++;
  const tt = st.sec.tTrip ? 1 : 0;
  if (tt && !m.prevTurbTrip && !trip) m.turbineTrips++;
  for (const k of P1) {
    if (!st.prot.alarms[k]) continue;
    const last = m.p1Last[k];
    if (last === undefined || st.t - last > 30) m.p1Alarms++;
    m.p1Last[k] = st.t;
  }
  m.prevTurbTrip = tt;
  if (st.rcs.pzr.safety > 0 || st.sg.some((g) => g.safety > 0)) m.safetyValveS += dt;
  if (st.ctrl.rodBlock) m.rodBlockS += dt;
  if (c.n > 1.05) m.overPowerS += dt;
  if (c.n > 1e-9 && c.period > 0 && Number.isFinite(c.period)) m.periodMin = Math.min(m.periodMin, c.period);
  m.tFuelMax = Math.max(m.tFuelMax, c.tFuelMax);
  if (c.n > 0.05) m.mdnbrMin = Math.min(m.mdnbrMin, c.mdnbr);
  if (st.sec.breaker && st.sec.pEl > 0) m.energyMWh += (st.sec.pEl / 1e6) * (dt / 3600);
  if (st.sec.breaker && c.n > 0.05 && !trip) {
    m.tPower += dt;
    m.tavgDev += Math.abs(st.rcs.tAvg - st.ctrl.tRef) * dt;
    m.pDev += Math.abs(st.rcs.p - st.ctrl.pzrPSp) * 10 * dt;
    let lv = 0;
    for (const g of st.sg) lv += Math.abs(g.levelNR - st.ctrl.sgLSp);
    m.sgDev += (lv / st.sg.length) * dt;
  }
  // Prozedur
  const proc = s.proc ? procedureById(s.proc) : undefined;
  if (proc) {
    if (trip && !m.prevTrip && s.done < 0) {
      // nach RESA beginnt das Anfahren von vorn (alle Stäbe eingefallen)
      s.step = 0;
      s.hold = 0;
      s.stepT.fill(-1);
    }
    // mehrere bereits erfüllte Schritte dürfen im selben Zeitschritt abgehakt werden; solange RESA
    // ansteht, ruht die Checkliste (erst Schnellabschaltung zurücksetzen)
    for (let guard = 0; !trip && guard < proc.steps.length && s.step < proc.steps.length; guard++) {
      const step = proc.steps[s.step];
      if (!step.cond(st)) {
        s.hold = 0;
        break;
      }
      s.hold += dt;
      if (s.hold + 1e-9 < (step.hold ?? 0)) break;
      s.stepT[s.step] = st.t;
      s.step++;
      s.hold = 0;
      events.push({ t: st.t, code: 'proc.step', sev: 0, detail: `${proc.id}.${step.id}` });
      if (s.step >= proc.steps.length) {
        s.done = st.t;
        events.push({ t: st.t, code: 'proc.done', sev: 0, detail: proc.id });
      }
    }
    disturbances(st, events);
  }
  m.prevTrip = trip;
}

/* ------------------------------------------------------------------------------------------------
 * Bewertung (rein rechnerisch aus den Kennwerten): Sicherheit, Stabilität, Effizienz je 0…100,
 * Gesamt = gewichtetes Mittel (50/25/25 %, fehlende Teilnoten werden herausgerechnet),
 * Ranglistenpunkte = Gesamt × Faktor (Schwierigkeit 1,0/1,25/1,5; Experten-Modus × 1,2).
 * ---------------------------------------------------------------------------------------------- */

export interface ScoreInput {
  kind: 'startup' | 'scenario' | 'free';
  /** bestandene/alle Kriterien (Szenario) */
  criteria?: { ok: number; n: number };
  /** Simulationszeit jetzt (s) */
  now: number;
}

export interface ScoreResult {
  safety: number;
  stability: number | null;
  efficiency: number | null;
  total: number;
  factor: number;
  points: number;
  /** Abzüge mit Schlüssel und Punkten (für die Erklärung in der UI) */
  deductions: { key: string; pts: number }[];
}

const clamp01 = (v: number): number => Math.max(0, Math.min(100, v));

export function computeScore(s: SessionState, inp: ScoreInput): ScoreResult {
  const m = s.score;
  const tol = [1.5, 1, 0.7][s.difficulty - 1] ?? 1;
  const ded: { key: string; pts: number }[] = [];
  const take = (key: string, pts: number): void => {
    if (pts > 0.05) ded.push({ key, pts: Math.round(pts) });
  };
  let safety: number;
  if (inp.kind === 'scenario' && inp.criteria && inp.criteria.n > 0) {
    safety = (100 * inp.criteria.ok) / inp.criteria.n;
    take('criteria', 100 - safety);
  } else {
    take('trips', 35 * m.trips);
    take('turbineTrips', 10 * m.turbineTrips);
    take('p1Alarms', Math.min(30, 4 * m.p1Alarms));
    take('safetyValves', Math.min(20, m.safetyValveS / 6));
    take('period', m.periodMin < 12 ? 20 : m.periodMin < 20 ? 10 : 0);
    take('rodBlock', Math.min(15, m.rodBlockS / 4));
    take('overPower', Math.min(15, m.overPowerS / 4));
    take('dnbr', m.mdnbrMin < 1.5 ? 10 : 0);
    take('fuelTemp', m.tFuelMax > 1800 ? 10 : 0);
    safety = 100 - ded.reduce((a, d) => a + d.pts, 0);
  }
  safety = clamp01(safety);
  let stability: number | null = null;
  if (m.tPower >= 60) {
    const aT = m.tavgDev / m.tPower;
    const aP = m.pDev / m.tPower;
    const aS = m.sgDev / m.tPower;
    stability = clamp01(100 - (15 * aT + 4 * aP + 2 * aS) / tol);
  }
  let efficiency: number | null = null;
  const elapsed = Math.max(0, inp.now - s.t0);
  const proc = s.proc ? procedureById(s.proc) : undefined;
  if (inp.kind === 'startup' && proc) {
    if (s.done >= 0) {
      const tGoal = s.done - s.t0;
      efficiency = tGoal <= proc.refTime ? 100 : clamp01(100 * (1 - (tGoal - proc.refTime) / (2 * proc.refTime)));
    } else efficiency = (60 * s.step) / proc.steps.length;
  } else if (inp.kind === 'free' && elapsed >= 60) {
    efficiency = clamp01((100 * m.energyMWh) / ((PLANT.P_EL_NOM / 1e6) * (elapsed / 3600)));
  }
  const parts: [number | null, number][] = [
    [safety, 0.5],
    [stability, 0.25],
    [efficiency, 0.25],
  ];
  let wSum = 0;
  let sum = 0;
  for (const [v, w] of parts)
    if (v !== null) {
      sum += v * w;
      wSum += w;
    }
  const total = wSum > 0 ? sum / wSum : 0;
  const factor = ([1, 1.25, 1.5][s.difficulty - 1] ?? 1) * (s.mode === 'expert' ? 1.2 : 1);
  return { safety, stability, efficiency, total, factor, points: Math.round(total * factor), deductions: ded };
}
