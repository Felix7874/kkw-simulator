/// <reference lib="webworker" />
import { buildSteadyState, SCENARIO_STATES } from '../init';
import { scenarioById } from '../scenarios';
import { procedureById, startSession } from '../session';
import { Plant } from '../plant';
import { buildFrame, trendPoint, type TrendPoint } from '../frame';
import type { FromWorker, StartOptions, ToWorker } from '../protocol';
import type { PlantState } from '../state';
import type { SimEvent } from '../safety/protection';

/**
 * Simulations-Worker: führt die Anlage mit festem Zeitschritt aus, unabhängig vom Rendering.
 *
 * Zeitraffer: pro Tick (≈ 20 ms Echtzeit) wird rate × Echtzeit an Simulationszeit gerechnet, in festen
 * Schritten dt (0,1 s bis ×10, 0,25 s bis ×100, 0,5 s darüber). Reicht die Rechenzeit nicht (Budget 12 ms
 * je Tick), läuft die Simulation langsamer; die tatsächliche Rate wird gemeldet.
 * Replay: alle 5 s Simulationszeit ein Snapshot (structuredClone) in einem Ringpuffer (720 = 1 h).
 */

declare const self: DedicatedWorkerGlobalScope;

const SNAP_EVERY = 5;
const SNAP_MAX = 720;
const TREND_MAX = 3600;

let plant: Plant | null = null;
let rate = 1;
let paused = false;
let lastTick = performance.now();
let simAccum = 0;
let lastSnap = -1e9;
let lastTrend = -1e9;
let measuredRate = 1;
let rateWindowSim = 0;
let rateWindowReal = 0;
const snaps: PlantState[] = [];
let trend: TrendPoint[] = [];
let trendSent = 0;
let pendingEvents: SimEvent[] = [];
let lastFrameSent = 0;

function post(msg: FromWorker): void {
  self.postMessage(msg);
}

function dtFor(r: number): number {
  return r <= 10 ? 0.1 : r <= 100 ? 0.25 : 0.5;
}

function startScenario(id: string, opts: StartOptions = {}): void {
  const states = SCENARIO_STATES as Record<string, () => PlantState>;
  const def = scenarioById(id);
  const proc = procedureById(id);
  const make = def ? states[def.base] : proc ? states[proc.base] : states[id];
  const st = make ? make() : buildSteadyState({ power: 1 });
  st.scenario.id = id;
  // Störfall-Szenario: Störungsbeginn nach einer kurzen Phase Normalbetrieb
  if (def) st.scenario.t0 = st.t + def.delay;
  // Übungssitzung: Bewertung ab Störungsbeginn bzw. sofort; freier Betrieb ohne Prozedur
  const mode = def || proc ? (opts.mode === 'expert' ? 'expert' : 'guided') : 'free';
  startSession(st, { mode, difficulty: opts.difficulty ?? 1, proc: proc?.id, t0: def ? st.scenario.t0 : st.t });
  setPlant(st);
  post({ kind: 'ready', scenario: id });
}

function setPlant(st: PlantState): void {
  plant = new Plant(st);
  snaps.length = 0;
  trend = [];
  trendSent = 0;
  lastSnap = -1e9;
  lastTrend = -1e9;
  simAccum = 0;
  record();
  sendFrame(true);
}

function record(): void {
  if (!plant) return;
  const st = plant.st;
  if (st.t - lastSnap >= SNAP_EVERY - 1e-9) {
    snaps.push(structuredClone(st));
    if (snaps.length > SNAP_MAX) snaps.shift();
    lastSnap = st.t;
  }
  if (st.t - lastTrend >= 1 - 1e-9) {
    trend.push(trendPoint(st));
    if (trend.length > TREND_MAX) {
      trend.shift();
      trendSent = Math.max(0, trendSent - 1);
    }
    lastTrend = st.t;
  }
}

function advance(seconds: number, budgetMs: number): number {
  if (!plant) return 0;
  const dt = dtFor(rate);
  const t0 = performance.now();
  let done = 0;
  while (done + dt <= seconds + 1e-9) {
    plant.step(dt);
    done += dt;
    record();
    pendingEvents.push(...plant.takeEvents());
    if (performance.now() - t0 > budgetMs) break;
  }
  return done;
}

function sendFrame(force = false): void {
  if (!plant) return;
  const now = performance.now();
  if (!force && now - lastFrameSent < 66) return;
  lastFrameSent = now;
  const newTrend = trend.slice(trendSent);
  trendSent = trend.length;
  post({ kind: 'frame', frame: buildFrame(plant.st), actualRate: paused ? 0 : measuredRate, paused, events: pendingEvents, trend: newTrend });
  pendingEvents = [];
}

function tick(): void {
  const now = performance.now();
  const realDt = Math.min((now - lastTick) / 1000, 0.25);
  lastTick = now;
  if (plant && !paused) {
    simAccum += realDt * rate;
    const dt = dtFor(rate);
    const want = Math.floor(simAccum / dt) * dt;
    const done = advance(want, 12);
    simAccum -= done;
    // nicht unbegrenzt Rückstand aufbauen
    if (simAccum > rate * 0.5) simAccum = rate * 0.5;
    rateWindowSim += done;
    rateWindowReal += realDt;
    if (rateWindowReal > 0.5) {
      measuredRate = rateWindowSim / rateWindowReal;
      rateWindowSim = 0;
      rateWindowReal = 0;
    }
  }
  sendFrame();
}

self.onmessage = (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  try {
    switch (m.kind) {
      case 'init':
        startScenario(m.scenario, m.opts);
        break;
      case 'load':
        setPlant(m.state);
        post({ kind: 'ready', scenario: m.state.scenario.id });
        break;
      case 'cmd':
        plant?.command(m.cmd);
        // im Pausenmodus sofort anwenden, damit die Anzeige reagiert
        if (paused && plant) {
          plant.flushCommands();
          pendingEvents.push(...plant.takeEvents());
          sendFrame(true);
        }
        break;
      case 'rate':
        rate = Math.max(0.1, Math.min(1000, m.rate));
        simAccum = 0;
        break;
      case 'pause':
        paused = m.paused;
        sendFrame(true);
        break;
      case 'step':
        if (plant) {
          const dt = dtFor(Math.min(rate, 10));
          const n = Math.max(1, Math.round(m.seconds / dt));
          for (let i = 0; i < n; i++) {
            plant.step(dt);
            record();
            pendingEvents.push(...plant.takeEvents());
          }
          sendFrame(true);
        }
        break;
      case 'rewind':
      case 'seek': {
        if (!plant || snaps.length === 0) break;
        let idx: number;
        if (m.kind === 'seek') idx = Math.max(0, Math.min(snaps.length - 1, m.index));
        else {
          const target = plant.st.t - m.seconds;
          idx = 0;
          for (let i = snaps.length - 1; i >= 0; i--)
            if (snaps[i].t <= target + 1e-6) {
              idx = i;
              break;
            }
        }
        const st = structuredClone(snaps[idx]);
        // Verlauf ab dem Sprungpunkt verwerfen (die Zukunft wird neu gerechnet)
        snaps.length = idx + 1;
        while (trend.length && trend[trend.length - 1].t > st.t) trend.pop();
        trendSent = Math.min(trendSent, trend.length);
        plant = new Plant(st);
        lastSnap = st.t;
        lastTrend = trend.length ? trend[trend.length - 1].t : -1e9;
        paused = true;
        pendingEvents.push({ t: st.t, code: 'sim.rewind', sev: 0 });
        sendFrame(true);
        break;
      }
      case 'save':
        if (plant) post({ kind: 'saved', state: structuredClone(plant.st) });
        break;
      case 'snapshots':
        post({ kind: 'snapshots', times: snaps.map((s) => s.t) });
        break;
    }
  } catch (e) {
    post({ kind: 'error', message: e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e) });
  }
};

setInterval(tick, 20);
