import type { Command } from './commands';
import type { SimFrame, TrendPoint } from './frame';
import type { SimEvent } from './safety/protection';
import type { PlantState, SessionMode } from './state';

/** Übungsoptionen beim Start (M7) */
export interface StartOptions {
  mode?: SessionMode;
  difficulty?: 1 | 2 | 3;
}

/** Nachrichten UI → Worker */
export type ToWorker =
  | { kind: 'init'; scenario: string; opts?: StartOptions }
  | { kind: 'load'; state: PlantState }
  | { kind: 'cmd'; cmd: Command }
  | { kind: 'rate'; rate: number }
  | { kind: 'pause'; paused: boolean }
  | { kind: 'step'; seconds: number }
  | { kind: 'rewind'; seconds: number }
  | { kind: 'seek'; index: number }
  | { kind: 'save' }
  | { kind: 'snapshots' };

/** Nachrichten Worker → UI */
export type FromWorker =
  | { kind: 'ready'; scenario: string }
  | { kind: 'frame'; frame: SimFrame; actualRate: number; paused: boolean; events: SimEvent[]; trend: TrendPoint[] }
  | { kind: 'saved'; state: PlantState }
  | { kind: 'snapshots'; times: number[] }
  | { kind: 'error'; message: string };
