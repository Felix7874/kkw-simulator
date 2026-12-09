import { createEmptyState, type PlantState, type SessionMode } from '../sim/state';
import { BANK_IDS } from '../sim/core/coreLayout';
import { procedureById } from '../sim/session';
import type { LogEntry } from './shiftLog';

/**
 * Spielstände (M7): vollständiger Anlagenzustand + Metadaten + Schichtbuch.
 *  - Ablage im Browser (IndexedDB „kkw-sim“, Stores „meta“ und „data“), keine Übertragung.
 *  - Datei-Export/-Import als JSON (*.kkwsave.json) mit Versionsfeld. TypedArrays werden als
 *    {"$ta":"f64","d":[…]} geschrieben, nicht endliche Zahlen (Periode ∞) als {"$n":"Infinity"}.
 *  - Beim Import wird die Struktur streng gegen einen leeren Zustand geprüft (Typen, Feldlängen);
 *    unbekannte Felder werden verworfen, fehlende (ältere Stände) mit Vorgabewerten ergänzt.
 */

export const SAVE_VERSION = 1;
export const SAVE_KIND = 'kkw-sim-save';
const MAX_FILE_BYTES = 30 * 1024 * 1024;
const TURBINE_MODES = ['off', 'speed', 'load'] as const;

export interface SaveMeta {
  id: string;
  name: string;
  /** Erstellungszeit (ISO) */
  created: string;
  /** Simulationszeit (s) */
  simTime: number;
  scenario: string;
  proc: string;
  mode: SessionMode;
  difficulty: number;
  powerPct: number;
  genMW: number;
  version: number;
}

export interface SaveRecord {
  meta: SaveMeta;
  state: PlantState;
  log: LogEntry[];
}

/** Fehler mit Textschlüssel (für die UI) */
export class SaveError extends Error {
  constructor(
    readonly key: string,
    detail = '',
  ) {
    super(`${key}${detail ? `: ${detail}` : ''}`);
  }
}

export function newId(): string {
  const c = globalThis.crypto;
  if (c && 'randomUUID' in c) return c.randomUUID();
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** Metadaten aus dem Zustand ableiten */
export function makeMeta(st: PlantState, name: string): SaveMeta {
  return {
    id: newId(),
    name: name.trim().slice(0, 80) || 'Spielstand',
    created: new Date().toISOString(),
    simTime: st.t,
    scenario: st.scenario.id,
    proc: st.session.proc,
    mode: st.session.mode,
    difficulty: st.session.difficulty,
    powerPct: st.core.n * 100,
    genMW: st.sec.pEl / 1e6,
    version: SAVE_VERSION,
  };
}

/* ------------------------------------------------------------------------------------------------
 * JSON-(De-)Serialisierung
 * ---------------------------------------------------------------------------------------------- */

type TA = Float64Array | Float32Array | Uint8Array | Int32Array | Uint16Array | Int16Array | Uint32Array | Int8Array;
const TA_CODES: [string, new (n: number | ArrayLike<number>) => TA][] = [
  ['f64', Float64Array],
  ['f32', Float32Array],
  ['u8', Uint8Array],
  ['i8', Int8Array],
  ['u16', Uint16Array],
  ['i16', Int16Array],
  ['u32', Uint32Array],
  ['i32', Int32Array],
];

function replacer(this: unknown, _key: string, v: unknown): unknown {
  if (typeof v === 'number' && !Number.isFinite(v)) return { $n: String(v) };
  if (ArrayBuffer.isView(v) && !(v instanceof DataView)) {
    const code = TA_CODES.find(([, C]) => v instanceof C)?.[0];
    if (code) return { $ta: code, d: Array.from(v as TA, (x) => (Number.isFinite(x) ? x : 0)) };
  }
  return v;
}

function reviver(_key: string, v: unknown): unknown {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    if (typeof o.$n === 'string' && Object.keys(o).length === 1) {
      if (o.$n === 'Infinity') return Infinity;
      if (o.$n === '-Infinity') return -Infinity;
      return NaN;
    }
    if (typeof o.$ta === 'string' && Array.isArray(o.d) && Object.keys(o).length === 2) {
      const C = TA_CODES.find(([c]) => c === o.$ta)?.[1];
      if (!C) throw new SaveError('save.err.invalid', `TypedArray ${o.$ta}`);
      if (!o.d.every((x) => typeof x === 'number')) throw new SaveError('save.err.invalid', 'TypedArray-Daten');
      return new C(o.d as number[]);
    }
  }
  return v;
}

export function toJson(rec: SaveRecord): string {
  const file = { kind: SAVE_KIND, version: SAVE_VERSION, app: 'KKW Auenfeld Simulator', meta: rec.meta, state: rec.state, log: rec.log };
  return JSON.stringify(file, replacer);
}

/** Datei-Inhalt prüfen und in einen Spielstand umwandeln (neue ID) */
export function fromJson(text: string): SaveRecord {
  if (text.length > MAX_FILE_BYTES) throw new SaveError('save.err.size');
  let raw: unknown;
  try {
    raw = JSON.parse(text, reviver);
  } catch (e) {
    if (e instanceof SaveError) throw e;
    throw new SaveError('save.err.json');
  }
  if (!raw || typeof raw !== 'object') throw new SaveError('save.err.json');
  const f = raw as Record<string, unknown>;
  if (f.kind !== SAVE_KIND) throw new SaveError('save.err.kind');
  if (typeof f.version !== 'number' || f.version > SAVE_VERSION) throw new SaveError('save.err.version', String(f.version));
  const state = sanitizeState(f.state);
  const m = (f.meta && typeof f.meta === 'object' ? f.meta : {}) as Partial<SaveMeta>;
  const meta = makeMeta(state, typeof m.name === 'string' ? m.name : 'Import');
  if (typeof m.created === 'string' && !Number.isNaN(Date.parse(m.created))) meta.created = new Date(m.created).toISOString();
  return { meta, state, log: sanitizeLog(f.log) };
}

/** Zustand strukturell gegen einen leeren Zustand prüfen (wirft SaveError) */
export function sanitizeState(v: unknown): PlantState {
  const st = sanitize(createEmptyState(), v, 'state') as PlantState;
  // Aufzählungswerte prüfen (eine freie Zeichenkette würde sonst in der Regelung nachschlagen)
  const oneOf = (x: string, allowed: readonly string[], path: string): void => {
    if (!allowed.includes(x)) throw new SaveError('save.err.invalid', path);
  };
  oneOf(st.ctrl.rodBank, [...BANK_IDS, 'none', 'rod'], 'ctrl.rodBank');
  oneOf(st.ctrl.boronMode, ['auto', 'borate', 'dilute'], 'ctrl.boronMode');
  oneOf(st.ctrl.turbineMode, TURBINE_MODES, 'ctrl.turbineMode');
  oneOf(st.session.mode, ['free', 'guided', 'expert'], 'session.mode');
  if (![1, 2, 3].includes(st.session.difficulty)) throw new SaveError('save.err.invalid', 'session.difficulty');
  if (st.session.proc && !procedureById(st.session.proc)) throw new SaveError('save.err.invalid', 'session.proc');
  if (st.session.proc && st.session.stepT.length !== procedureById(st.session.proc)!.steps.length) throw new SaveError('save.err.invalid', 'session.stepT');
  if (!Number.isFinite(st.t) || st.t < 0) throw new SaveError('save.err.invalid', 't');
  return st;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v);
}

function sanitize(tpl: unknown, v: unknown, path: string): unknown {
  const bad = (): never => {
    throw new SaveError('save.err.invalid', path);
  };
  if (v === undefined) return tpl; // fehlendes Feld (älterer Stand): Vorgabe
  if (ArrayBuffer.isView(tpl)) {
    const T = tpl as TA;
    if (!ArrayBuffer.isView(v) || (v as TA).constructor !== T.constructor || (v as TA).length !== T.length) bad();
    return v;
  }
  switch (typeof tpl) {
    case 'number':
      return typeof v === 'number' ? v : bad();
    case 'boolean':
      return typeof v === 'boolean' ? v : bad();
    case 'string':
      return typeof v === 'string' && v.length < 200 ? v : bad();
  }
  if (Array.isArray(tpl)) {
    if (!Array.isArray(v)) bad();
    const a = v as unknown[];
    if (tpl.length === 0) {
      // freie Zahlenliste (z. B. Abschlusszeiten der Checkliste)
      if (a.length > 1000 || !a.every((x) => typeof x === 'number')) bad();
      return a.slice();
    }
    if (a.length !== tpl.length) bad();
    return tpl.map((t, i) => sanitize(t, a[i], `${path}[${i}]`));
  }
  if (isPlainObject(tpl)) {
    if (!isPlainObject(v)) bad();
    const o = v as Record<string, unknown>;
    const keys = Object.keys(tpl);
    if (keys.length === 0) {
      // freie Zuordnung (Merker, Meldungen): nur einfache Werte, begrenzte Größe
      const out: Record<string, unknown> = {};
      const entries = Object.entries(o);
      if (entries.length > 2000) bad();
      for (const [k, x] of entries) {
        if (k.length > 64 || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        if (typeof x === 'number' || typeof x === 'boolean' || typeof x === 'string') out[k] = x;
        else bad();
      }
      return out;
    }
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = sanitize(tpl[k], o[k], `${path}.${k}`);
    return out;
  }
  if (tpl === null) return v === null ? null : bad();
  return bad();
}

function sanitizeLog(v: unknown): LogEntry[] {
  if (!Array.isArray(v)) return [];
  const out: LogEntry[] = [];
  for (const e of v.slice(-5000)) {
    if (!isPlainObject(e)) continue;
    if (typeof e.t !== 'number' || typeof e.key !== 'string' || !['cmd', 'event', 'note'].includes(e.kind as string)) continue;
    const entry: LogEntry = { t: e.t, kind: e.kind as LogEntry['kind'], key: e.key.slice(0, 500) };
    if (typeof e.sev === 'number') entry.sev = e.sev;
    if (isPlainObject(e.params)) {
      const p: Record<string, string | number> = {};
      for (const [k, x] of Object.entries(e.params)) if ((typeof x === 'string' || typeof x === 'number') && k.length < 32) p[k] = typeof x === 'string' ? x.slice(0, 200) : x;
      entry.params = p;
    }
    out.push(entry);
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------
 * IndexedDB
 * ---------------------------------------------------------------------------------------------- */

const DB_NAME = 'kkw-sim';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

/** Verbindung einmal öffnen und wiederverwenden */
function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((res, rej) => {
    if (typeof indexedDB === 'undefined') {
      rej(new SaveError('save.err.idb'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('data')) db.createObjectStore('data', { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      // andere Registerkarte aktualisiert die Datenbank: Verbindung freigeben
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      res(db);
    };
    req.onerror = () => rej(new SaveError('save.err.idb', req.error?.message ?? ''));
    req.onblocked = () => rej(new SaveError('save.err.idb', 'blocked'));
  });
  dbPromise.catch(() => (dbPromise = null));
  return dbPromise;
}

/** Transaktion über mehrere Stores; fn liefert die Anfragen, deren Ergebnisse zurückgegeben werden */
function tx<T extends unknown[]>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => { [K in keyof T]: IDBRequest<T[K]> } | void): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((res, rej) => {
        const t = db.transaction(stores, mode);
        const reqs = fn(t) as IDBRequest[] | undefined;
        t.oncomplete = () => res((reqs ?? []).map((r) => r.result) as T);
        const fail = (): void => rej(new SaveError(t.error?.name === 'QuotaExceededError' ? 'save.err.quota' : 'save.err.idb', t.error?.message ?? ''));
        t.onerror = fail;
        t.onabort = fail;
      }),
  );
}

type DataRec = { id: string; state: PlantState; log: LogEntry[] };

export const saveStore = {
  async list(): Promise<SaveMeta[]> {
    const [all] = await tx<[SaveMeta[]]>(['meta'], 'readonly', (t) => [t.objectStore('meta').getAll()]);
    return (all ?? []).sort((a, b) => b.created.localeCompare(a.created));
  },
  async put(rec: SaveRecord): Promise<void> {
    await tx<[]>(['meta', 'data'], 'readwrite', (t) => {
      t.objectStore('meta').put(rec.meta);
      t.objectStore('data').put({ id: rec.meta.id, state: rec.state, log: rec.log });
    });
  },
  async get(id: string): Promise<SaveRecord | null> {
    const [meta, data] = await tx<[SaveMeta | undefined, DataRec | undefined]>(['meta', 'data'], 'readonly', (t) => [t.objectStore('meta').get(id), t.objectStore('data').get(id)]);
    if (!meta || !data) return null;
    // auch eigene Stände prüfen (Versionswechsel, ergänzte Felder)
    return { meta, state: sanitizeState(data.state), log: sanitizeLog(data.log) };
  },
  async remove(id: string): Promise<void> {
    await tx<[]>(['meta', 'data'], 'readwrite', (t) => {
      t.objectStore('meta').delete(id);
      t.objectStore('data').delete(id);
    });
  },
};

/** Dateiname für den Export */
export function exportFileName(meta: SaveMeta): string {
  const safe = meta.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) || 'spielstand';
  return `${safe}.kkwsave.json`;
}
