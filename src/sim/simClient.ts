import type { Command } from './commands';
import type { SimFrame, TrendPoint } from './frame';
import type { FromWorker, StartOptions, ToWorker } from './protocol';
import type { SimEvent } from './safety/protection';
import type { PlantState } from './state';

type Listener<T> = (v: T) => void;

/**
 * UI-seitige Schnittstelle zum Simulations-Worker. Hält den letzten Frame und den Trendverlauf.
 */
export class SimClient {
  private worker: Worker;
  frame: SimFrame | null = null;
  actualRate = 0;
  paused = false;
  readonly trend: TrendPoint[] = [];
  /** verdichteter Verlauf (alle 30 s Simulationszeit, 24 h) für lange Zeitfenster */
  readonly trendLong: TrendPoint[] = [];
  private frameL: Listener<SimFrame>[] = [];
  private eventL: Listener<SimEvent>[] = [];
  private readyL: Listener<string>[] = [];
  private savedResolve: ((s: PlantState) => void)[] = [];

  constructor() {
    this.worker = new Worker(new URL('./worker/sim.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev: MessageEvent<FromWorker>) => this.onMessage(ev.data);
    this.worker.onerror = (e) => console.error('Simulations-Worker:', e.message);
  }

  private send(m: ToWorker): void {
    this.worker.postMessage(m);
  }

  private onMessage(m: FromWorker): void {
    switch (m.kind) {
      case 'frame':
        this.frame = m.frame;
        this.actualRate = m.actualRate;
        this.paused = m.paused;
        if (m.trend.length) {
          // nach Zurückspulen: Verlauf ab Sprungpunkt ersetzen
          const t0 = m.trend[0].t;
          this.truncate(t0 - 1e-6);
          this.trend.push(...m.trend);
          if (this.trend.length > 3600) this.trend.splice(0, this.trend.length - 3600);
          for (const p of m.trend) {
            const last = this.trendLong[this.trendLong.length - 1];
            if (!last || p.t - last.t >= 30 - 1e-6) this.trendLong.push(p);
          }
          if (this.trendLong.length > 2880) this.trendLong.splice(0, this.trendLong.length - 2880);
        } else if (this.trend.length && this.trend[this.trend.length - 1].t > m.frame.time + 1) {
          this.truncate(m.frame.time);
        }
        for (const e of m.events) for (const l of this.eventL) l(e);
        for (const l of this.frameL) l(m.frame);
        break;
      case 'ready':
        this.trend.length = 0;
        this.trendLong.length = 0;
        for (const l of this.readyL) l(m.scenario);
        break;
      case 'saved': {
        const rs = this.savedResolve.splice(0);
        for (const r of rs) r(m.state);
        break;
      }
      case 'error':
        console.error('Simulation:', m.message);
        break;
      case 'snapshots':
        break;
    }
  }

  /** Verlauf nach Zeitpunkt t verwerfen (Zurückspulen) */
  private truncate(t: number): void {
    while (this.trend.length && this.trend[this.trend.length - 1].t > t) this.trend.pop();
    while (this.trendLong.length && this.trendLong[this.trendLong.length - 1].t > t) this.trendLong.pop();
  }

  onFrame(l: Listener<SimFrame>): void {
    this.frameL.push(l);
  }
  onEvent(l: Listener<SimEvent>): void {
    this.eventL.push(l);
  }
  onReady(l: Listener<string>): void {
    this.readyL.push(l);
  }

  start(scenario: string, opts?: StartOptions): void {
    this.send({ kind: 'init', scenario, opts });
  }
  load(state: PlantState): void {
    this.send({ kind: 'load', state });
  }
  command(cmd: Command): void {
    this.send({ kind: 'cmd', cmd });
  }
  setRate(rate: number): void {
    this.send({ kind: 'rate', rate });
  }
  setPaused(p: boolean): void {
    this.send({ kind: 'pause', paused: p });
  }
  step(seconds = 1): void {
    this.send({ kind: 'step', seconds });
  }
  rewind(seconds: number): void {
    this.send({ kind: 'rewind', seconds });
  }
  save(): Promise<PlantState> {
    return new Promise((res) => {
      this.savedResolve.push(res);
      this.send({ kind: 'save' });
    });
  }
}
