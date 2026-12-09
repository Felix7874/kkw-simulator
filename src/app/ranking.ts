import type { SessionMode } from '../sim/state';

/**
 * Lokale Rangliste (M7): nur im Browser (localStorage), keine Übertragung. Je Übung werden die
 * besten 20 Ergebnisse gehalten, sortiert nach Ranglistenpunkten (Gesamt × Faktor).
 */
export interface RankEntry {
  /** Übung/Szenario-ID */
  id: string;
  name: string;
  mode: SessionMode;
  difficulty: 1 | 2 | 3;
  points: number;
  total: number;
  safety: number;
  stability: number | null;
  efficiency: number | null;
  /** Simulationszeit der Übung (s) */
  simTime: number;
  /** Datum (ISO) */
  date: string;
}

const KEY = 'kkw-sim.ranking.v1';
const NAME_KEY = 'kkw-sim.playerName';
const MAX_PER_ID = 20;

function read(): RankEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(v) ? (v as RankEntry[]).filter((e) => e && typeof e.id === 'string' && typeof e.points === 'number') : [];
  } catch {
    return [];
  }
}

function write(list: RankEntry[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* Speicher voll oder deaktiviert */
  }
}

export const ranking = {
  all(): RankEntry[] {
    return read().sort((a, b) => b.points - a.points);
  },
  forId(id: string): RankEntry[] {
    return this.all().filter((e) => e.id === id);
  },
  /** Eintrag hinzufügen; liefert den Rang (1-basiert) innerhalb der Übung oder 0, wenn nicht unter den besten 20 */
  add(e: RankEntry): number {
    const list = read();
    list.push(e);
    const same = list.filter((x) => x.id === e.id).sort((a, b) => b.points - a.points);
    const keep = new Set(same.slice(0, MAX_PER_ID));
    const out = list.filter((x) => x.id !== e.id || keep.has(x));
    write(out);
    const idx = same.indexOf(e);
    return idx >= 0 && idx < MAX_PER_ID ? idx + 1 : 0;
  },
  clear(): void {
    write([]);
  },
  get playerName(): string {
    try {
      return localStorage.getItem(NAME_KEY) ?? '';
    } catch {
      return '';
    }
  },
  set playerName(v: string) {
    try {
      localStorage.setItem(NAME_KEY, v.slice(0, 24));
    } catch {
      /* ignorieren */
    }
  },
};
