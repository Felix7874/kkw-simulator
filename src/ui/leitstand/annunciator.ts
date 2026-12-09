import { h, setClass } from '../dom';
import { t } from '../../app/i18n';
import { ALARMS, ALARM_GROUPS, ALARM_BY_KEY, type AlarmDef } from '../../sim/alarms/alarmDefs';
import type { SimEvent } from '../../sim/safety/protection';

/**
 * Gefahrmeldeanlage mit Quittierfolge (angelehnt an ISA-18.1, Folge „R“ mit Rückmeldung):
 *
 *   Ruhe ──kommt──► NEU (schnelles Blinken, Hupe)
 *   NEU ──quittieren──► QUITTIERT (Dauerlicht)        NEU ──geht──► GEGANGEN_UNQ (schnelles Blinken)
 *   QUITTIERT ──geht──► RÜCKMELDUNG (langsames Blinken)
 *   GEGANGEN_UNQ ──quittieren──► RÜCKMELDUNG
 *   RÜCKMELDUNG ──rücksetzen──► Ruhe          RÜCKMELDUNG ──kommt──► NEU
 *
 * Der Quittierzustand ist reine Bedienoberfläche (kein Simulationszustand).
 */

export const enum AState {
  Off = 0,
  New = 1,
  Ack = 2,
  GoneUnack = 3,
  Ringback = 4,
}

export interface AlarmLogEntry {
  t: number;
  key: string;
  prio: number;
  /** true = kommt, false = geht */
  on: boolean;
}

type Listener = () => void;

export class AnnunciatorModel {
  readonly state: Record<string, AState> = {};
  readonly since: Record<string, number> = {};
  readonly log: AlarmLogEntry[] = [];
  private active: Record<string, boolean> = {};
  private listeners: Listener[] = [];
  private initialized = false;

  constructor() {
    for (const a of ALARMS) this.state[a.key] = AState.Off;
  }

  onChange(l: Listener): void {
    this.listeners.push(l);
  }
  private changed(): void {
    for (const l of this.listeners) l();
  }

  /** kommende Meldungen aus den Simulationsereignissen (auch wenn sie zwischen zwei Frames schon wieder gingen) */
  onEvents(events: SimEvent[]): void {
    let ch = false;
    for (const e of events) {
      if (!e.code.startsWith('alarm.')) continue;
      const key = e.code.slice(6);
      if (!ALARM_BY_KEY[key]) continue;
      ch = this.raise(key, e.t) || ch;
    }
    if (ch) this.changed();
  }

  private raise(key: string, t: number): boolean {
    const s = this.state[key];
    if (s === AState.Off || s === AState.Ringback) {
      this.state[key] = AState.New;
      this.since[key] = t;
      this.log.push({ t, key, prio: ALARM_BY_KEY[key].prio, on: true });
      if (this.log.length > 2000) this.log.splice(0, this.log.length - 2000);
      return true;
    }
    return false;
  }

  /** Abgleich mit dem aktuellen Meldezustand der Simulation */
  update(alarms: Record<string, boolean>, time: number): void {
    let ch = false;
    if (!this.initialized) {
      // beim Start anstehende Meldungen gelten als quittiert
      this.initialized = true;
      for (const a of ALARMS) if (alarms[a.key]) {
        this.state[a.key] = AState.Ack;
        this.since[a.key] = time;
      }
      this.active = { ...alarms };
      this.changed();
      return;
    }
    for (const a of ALARMS) {
      const on = !!alarms[a.key];
      const was = !!this.active[a.key];
      const s = this.state[a.key];
      if (on && !was) ch = this.raise(a.key, time) || ch;
      if (!on && was) {
        this.log.push({ t: time, key: a.key, prio: a.prio, on: false });
        ch = true;
      }
      if (!on) {
        if (s === AState.New) {
          this.state[a.key] = AState.GoneUnack;
          ch = true;
        } else if (s === AState.Ack) {
          this.state[a.key] = AState.Ringback;
          ch = true;
        }
      }
    }
    this.active = { ...alarms };
    if (ch) this.changed();
  }

  /** Neustart der Simulation (Szenario/Laden): alles zurücksetzen */
  reset(): void {
    for (const a of ALARMS) this.state[a.key] = AState.Off;
    this.active = {};
    this.initialized = false;
    this.log.length = 0;
    this.changed();
  }

  acknowledge(): void {
    let ch = false;
    for (const a of ALARMS) {
      const s = this.state[a.key];
      if (s === AState.New) {
        this.state[a.key] = AState.Ack;
        ch = true;
      } else if (s === AState.GoneUnack) {
        this.state[a.key] = AState.Ringback;
        ch = true;
      }
    }
    if (ch) this.changed();
  }

  resetRingback(): void {
    let ch = false;
    for (const a of ALARMS)
      if (this.state[a.key] === AState.Ringback) {
        this.state[a.key] = AState.Off;
        ch = true;
      }
    if (ch) this.changed();
  }

  /** Hupe: unquittierte Meldungen vorhanden; höchste unquittierte Priorität */
  unackedPrio(): number {
    let p = 9;
    for (const a of ALARMS) {
      const s = this.state[a.key];
      if (s === AState.New || s === AState.GoneUnack) p = Math.min(p, a.prio);
    }
    return p === 9 ? 0 : p;
  }

  isActive(key: string): boolean {
    return !!this.active[key];
  }
}

/** Meldetableau: ein Feld je Gruppe mit Leuchtmelder-Kacheln */
export class AnnunciatorView {
  readonly el: HTMLElement;
  private tiles = new Map<string, HTMLElement>();
  constructor(
    private model: AnnunciatorModel,
    opts: { compact?: boolean } = {},
  ) {
    this.el = h('div', { class: `annun ${opts.compact ? 'annun-c' : ''}`, role: 'region', 'aria-label': t('ls.annunciator') });
    for (const g of ALARM_GROUPS) {
      const defs = ALARMS.filter((a) => a.group === g);
      const grid = h('div', { class: 'an-grid' });
      for (const d of defs) grid.append(this.tile(d));
      const group = h('div', { class: 'an-group' }, h('div', { class: 'an-gt', 'data-i18n': `alarmGroup.${g}` }, t(`alarmGroup.${g}`)), grid);
      this.groups.push(group);
      this.counts.push(defs.length);
      this.el.append(group);
    }
    model.onChange(() => this.refresh());
    this.refresh();
    new ResizeObserver(() => this.layout()).observe(this.el);
  }
  private groups: HTMLElement[] = [];
  private counts: number[] = [];
  /**
   * Spaltenaufteilung: alle Gruppen nebeneinander mit gleicher Zeilenzahl; gewählt wird die kleinste
   * Zeilenzahl, bei der jede Kachel mindestens TILE px breit bleibt.
   */
  private layout(): void {
    const w = this.el.clientWidth - 16 - 6 * (this.groups.length - 1);
    if (w <= 0 || window.matchMedia('(max-width: 800px)').matches) return;
    const TILE = 86;
    let cols: number[] = [];
    for (let r = 2; r <= 30; r++) {
      cols = this.counts.map((n) => Math.ceil(n / r));
      if (cols.reduce((a, b) => a + b, 0) * TILE <= w) break;
    }
    this.el.style.setProperty('--an-cols', cols.map((c) => `minmax(0, ${c}fr)`).join(' '));
    this.groups.forEach((g, i) => g.style.setProperty('--an-c', String(cols[i])));
  }
  private tile(d: AlarmDef): HTMLElement {
    const el = h('div', { class: `an-tile p${d.prio}`, title: t(`alarm.${d.key}`) }, h('span', {}, t(`alarm.${d.key}`)));
    this.tiles.set(d.key, el);
    return el;
  }
  refresh(): void {
    for (const [k, el] of this.tiles) {
      const s = this.model.state[k];
      setClass(el, 'lit', s !== AState.Off);
      setClass(el, 'fast', s === AState.New || s === AState.GoneUnack);
      setClass(el, 'slow', s === AState.Ringback);
    }
  }
  relabel(): void {
    for (const [k, el] of this.tiles) {
      (el.firstChild as HTMLElement).textContent = t(`alarm.${k}`);
      el.title = t(`alarm.${k}`);
    }
  }
}
