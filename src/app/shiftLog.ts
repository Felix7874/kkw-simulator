import type { Command } from '../sim/commands';
import type { SimEvent } from '../sim/safety/protection';
import { t, tr, fmt } from './i18n';
import { PROCEDURE_TEXT } from './procedureText';

/**
 * Schichtbuch: protokolliert Bedienhandlungen, Ereignisse und eigene Notizen mit Simulationszeit.
 * Einträge werden sprachneutral gespeichert (Schlüssel + Parameter) und erst bei der Anzeige übersetzt.
 */
export interface LogEntry {
  t: number;
  kind: 'cmd' | 'event' | 'note';
  /** Textschlüssel und Parameter (cmd/event) oder Freitext (note) */
  key: string;
  params?: Record<string, string | number>;
  sev?: number;
}

type Listener = (e: LogEntry) => void;

export class ShiftLog {
  readonly entries: LogEntry[] = [];
  private listeners: Listener[] = [];

  onAdd(l: Listener): void {
    this.listeners.push(l);
  }

  private add(e: LogEntry): void {
    this.entries.push(e);
    if (this.entries.length > 5000) this.entries.splice(0, this.entries.length - 5000);
    for (const l of this.listeners) l(e);
  }

  command(time: number, c: Command): void {
    const d = describeCommand(c);
    if (d) this.add({ t: time, kind: 'cmd', key: d.key, params: d.params });
  }

  event(e: SimEvent): void {
    if (e.code.startsWith('alarm.')) return;
    this.add({ t: e.t, kind: 'event', key: `ev.${e.code}`, params: e.detail ? { d: e.detail } : undefined, sev: e.sev });
  }

  note(time: number, text: string): void {
    this.add({ t: time, kind: 'note', key: text });
  }

  clear(): void {
    this.entries.length = 0;
  }

  /** Einträge eines geladenen Spielstands übernehmen */
  restore(entries: LogEntry[]): void {
    for (const e of entries) this.add({ ...e, params: e.params ? { ...e.params } : undefined });
  }

  /** Eintrag als Text in der aktuellen Sprache */
  static text(e: LogEntry): string {
    if (e.kind === 'note') return e.key;
    const p: Record<string, string | number> = { ...(e.params ?? {}) };
    if (e.kind === 'event' && typeof p.d === 'string') {
      if (e.key === 'ev.proc.step') {
        // Checklisten-Schritt „prozedur.schritt“ → Schritttitel
        const [pid, sid] = p.d.split('.');
        const st = PROCEDURE_TEXT[pid]?.steps[sid];
        if (st) p.d = tr(st.title);
      } else {
        const c = t(`cause.${p.d}`);
        if (c !== `cause.${p.d}`) p.d = c;
      }
    }
    return t(e.key, p);
  }
}

const onOff = (b: boolean): string => (b ? 'ls.on' : 'ls.off');

/** Bedienbefehl → Schichtbuch-Text (Schlüssel + Parameter); unwichtige Befehle (Tippbetrieb-Ende) werden weggelassen */
export function describeCommand(c: Command): { key: string; params?: Record<string, string | number> } | null {
  switch (c.type) {
    case 'trip':
      return { key: 'log.trip' };
    case 'resetTrip':
      return { key: 'log.resetTrip' };
    case 'rodAuto':
      return { key: 'log.rodAuto', params: { v: t(c.on ? 'ls.auto' : 'ls.manual') } };
    case 'lAuto':
      return { key: 'log.lAuto', params: { v: t(c.on ? 'ls.auto' : 'ls.manual') } };
    case 'rodMove':
      if (c.dir === 0) return null;
      return { key: c.dir > 0 ? 'log.rodIn' : 'log.rodOut', params: { b: c.bank === 'rod' ? `#${(c.rod ?? 0) + 1}` : c.bank } };
    case 'boron':
      return { key: `log.boron.${c.mode}`, params: { r: fmt(c.rate ?? 0, 1), z: fmt(c.target ?? 0, 0) } };
    case 'pzrPressAuto':
      return { key: 'log.pzrPressAuto', params: { v: t(c.on ? 'ls.auto' : 'ls.manual') } };
    case 'pzrPressSp':
      return { key: 'log.pzrPressSp', params: { v: fmt(c.bar, 1) } };
    case 'heater':
      return { key: 'log.heater', params: { v: fmt(c.value * 100, 0) } };
    case 'spray':
      return { key: 'log.spray', params: { v: fmt(c.value * 100, 0) } };
    case 'porv':
      return { key: 'log.porv', params: { v: t(c.open ? 'ls.open' : 'ls.closed') } };
    case 'pzrLevelAuto':
      return { key: 'log.pzrLevelAuto', params: { v: t(c.on ? 'ls.auto' : 'ls.manual') } };
    case 'charging':
      return { key: 'log.charging', params: { v: fmt(c.value, 1) } };
    case 'letdown':
      return { key: 'log.letdown', params: { v: fmt(c.value, 1) } };
    case 'pump':
      return { key: 'log.pump', params: { n: c.loop + 1, v: t(onOff(c.on)) } };
    case 'turbineMode':
      return { key: 'log.turbineMode', params: { v: t(`ls.tmode.${c.mode}`) } };
    case 'speedTarget':
      return { key: 'log.speedTarget', params: { v: fmt(c.value * 1500, 0) } };
    case 'loadTarget':
      return { key: 'log.loadTarget', params: { v: fmt(c.mw, 0), r: fmt(c.rateMWmin ?? 0, 0) } };
    case 'breaker':
      return { key: c.close ? 'log.breakerClose' : 'log.breakerOpen' };
    case 'autoSync':
      return { key: 'log.autoSync', params: { v: t(onOff(c.on)) } };
    case 'turbineTrip':
      return { key: 'log.turbineTrip' };
    case 'turbineReset':
      return { key: 'log.turbineReset' };
    case 'bypassAuto':
      return { key: 'log.bypassAuto', params: { v: t(c.on ? 'ls.auto' : 'ls.manual') } };
    case 'bypassSp':
      return { key: 'log.bypassSp', params: { v: fmt(c.bar, 1) } };
    case 'bypassManual':
      return { key: 'log.bypassManual', params: { v: fmt(c.value * 100, 0) } };
    case 'sgLevelAuto':
      return { key: 'log.sgLevelAuto', params: { n: c.sg + 1, v: t(c.on ? 'ls.auto' : 'ls.manual') } };
    case 'sgLevelSp':
      return { key: 'log.sgLevelSp', params: { v: fmt(c.value, 0) } };
    case 'fwValve':
      return { key: 'log.fwValve', params: { n: c.sg + 1, v: fmt(c.value * 100, 0) } };
    case 'fwPump':
      return { key: 'log.fwPump', params: { n: c.idx + 1, v: t(onOff(c.on)) } };
    case 'startupPump':
      return { key: 'log.startupPump', params: { v: t(onOff(c.on)) } };
    case 'efw':
      return { key: 'log.efw', params: { n: c.train + 1, v: t(onOff(c.on)) } };
    case 'msiv':
      return { key: 'log.msiv', params: { n: c.sg + 1, v: t(c.open ? 'ls.open' : 'ls.closed') } };
    case 'reliefAuto':
      return { key: 'log.reliefAuto', params: { v: t(c.on ? 'ls.auto' : 'ls.manual') } };
    case 'reliefManual':
      return { key: 'log.reliefManual', params: { n: c.sg + 1, v: fmt(c.value * 100, 0) } };
    case 'cwPumps':
      return { key: 'log.cwPumps', params: { v: c.n } };
    case 'vacuum':
      return { key: 'log.vacuum', params: { v: t(onOff(c.on)) } };
    case 'grid':
      return { key: c.ok ? 'log.gridOn' : 'log.gridOff' };
    case 'reserveGrid':
      return { key: c.ok ? 'log.reserveOn' : 'log.reserveOff' };
    case 'diesel':
      return { key: `log.diesel.${c.action}`, params: { n: c.train + 1 } };
    case 'lowPowerBypass':
      return { key: 'log.lowPowerBypass', params: { v: t(onOff(c.on)) } };
    case 'siReset':
      return { key: 'log.siReset' };
    case 'eccsPump':
      return { key: 'log.eccsPump', params: { k: c.kind === 'hp' ? 'HD' : 'ND', n: c.train + 1, v: t(c.mode === 0 ? 'ls.auto' : c.mode === 1 ? 'ls.off' : 'ls.on') } };
    case 'accIso':
      return { key: 'log.accIso', params: { n: c.loop + 1, v: t(c.iso ? 'ls.closed' : 'ls.open') } };
    case 'vent':
      return { key: 'log.vent', params: { v: fmt(c.value * 100, 0) } };
    case 'cooldown':
      return { key: 'log.cooldown', params: { v: t(onOff(c.on)) } };
    case 'mobileFeed':
      return { key: 'log.mobileFeed', params: { v: t(onOff(c.on)) } };
    case 'dieselRepair':
      return { key: 'log.dieselRepair', params: { n: c.train + 1 } };
    case 'malf':
      return { key: 'log.malf', params: { v: t(`cause.${c.malf.id}`) } };
    default:
      return null;
  }
}
