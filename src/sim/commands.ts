import type { BankId } from './core/coreLayout';
import type { BoronMode, TurbineMode } from './state';
import type { Malf } from './scenarios';

/**
 * Bedienbefehle (UI → Simulation). Alle Werte in Anzeige-Einheiten (bar, MW, %, ppm), die Umrechnung
 * erfolgt in plant.ts. Befehle werden zu Beginn des nächsten Zeitschritts angewendet (deterministisch).
 */
export type Command =
  | { type: 'trip' }
  | { type: 'resetTrip' }
  | { type: 'rodAuto'; on: boolean }
  | { type: 'lAuto'; on: boolean }
  | { type: 'rodMove'; bank: BankId | 'none' | 'rod'; dir: number; rod?: number }
  | { type: 'rodSeq'; on: boolean }
  | { type: 'boron'; mode: BoronMode; rate?: number; target?: number }
  | { type: 'pzrPressAuto'; on: boolean }
  | { type: 'pzrPressSp'; bar: number }
  | { type: 'heater'; value: number }
  | { type: 'spray'; value: number }
  | { type: 'porv'; open: boolean }
  | { type: 'pzrLevelAuto'; on: boolean }
  | { type: 'charging'; value: number }
  | { type: 'letdown'; value: number }
  | { type: 'pump'; loop: number; on: boolean }
  | { type: 'turbineMode'; mode: TurbineMode }
  | { type: 'speedTarget'; value: number }
  | { type: 'loadTarget'; mw: number; rateMWmin?: number }
  | { type: 'breaker'; close: boolean }
  | { type: 'autoSync'; on: boolean }
  | { type: 'turbineTrip' }
  | { type: 'turbineReset' }
  | { type: 'bypassAuto'; on: boolean }
  | { type: 'bypassSp'; bar: number }
  | { type: 'bypassManual'; value: number }
  | { type: 'sgLevelAuto'; sg: number; on: boolean }
  | { type: 'sgLevelSp'; value: number }
  | { type: 'fwValve'; sg: number; value: number }
  | { type: 'fwPump'; idx: number; on: boolean }
  | { type: 'startupPump'; on: boolean }
  | { type: 'efw'; train: number; on: boolean }
  | { type: 'msiv'; sg: number; open: boolean }
  | { type: 'reliefAuto'; on: boolean }
  | { type: 'reliefManual'; sg: number; value: number }
  | { type: 'cwPumps'; n: number }
  | { type: 'vacuum'; on: boolean }
  | { type: 'grid'; ok: boolean }
  | { type: 'reserveGrid'; ok: boolean }
  | { type: 'diesel'; train: number; action: 'start' | 'stop' | 'auto' | 'manual' }
  | { type: 'lowPowerBypass'; on: boolean }
  | { type: 'flag'; key: string; value: number }
  | { type: 'rodStuck'; rod: number; on: boolean }
  | { type: 'rodDrop'; rod: number }
  | { type: 'tilt'; quadrant: number; value: number }
  // M6: Sicherheitssysteme
  | { type: 'siReset' }
  | { type: 'eccsPump'; kind: 'hp' | 'lp'; train: number; mode: 0 | 1 | 2 }
  | { type: 'accIso'; loop: number; iso: boolean }
  | { type: 'vent'; value: number }
  | { type: 'cooldown'; on: boolean }
  | { type: 'mobileFeed'; on: boolean }
  | { type: 'dieselRepair'; train: number }
  | { type: 'malf'; malf: Malf };
