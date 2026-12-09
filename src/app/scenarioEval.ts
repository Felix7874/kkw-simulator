import type { SimFrame } from '../sim/frame';
import type { ScenarioMetrics } from '../sim/state';
import { fmt, type Bilingual } from './i18n';
import { CONT } from '../sim/safety/containment';

/** wissenschaftliche Schreibweise „2,2·10⁻⁷“ (lokalisiert über fmt) */
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
function sci(v: number): string {
  if (!(v > 0)) return '0';
  const e = Math.floor(Math.log10(v));
  const m = v / 10 ** e;
  return `${fmt(m, 1)}·10${String(e).replace(/./g, (c) => SUP[c] ?? c)}`;
}

/**
 * Bewertungskriterien der Störfall-Szenarien (M6). Jedes Kriterium liefert Messwert, Grenzwert und
 * „erfüllt“. Grenzwerte orientieren sich an üblichen Akzeptanzkriterien (z. B. Hüllrohr ≤ 1 200 °C,
 * DNBR ≥ 1,3, SB-Auslegungsdruck) – im Simulator vereinfacht und rein didaktisch.
 */
export interface CriterionResult {
  key: string;
  label: Bilingual;
  value: Txt;
  limit: Txt;
  ok: boolean;
}

/** Text: sprachneutral (Zahl mit Einheit) oder zweisprachig */
export type Txt = string | Bilingual;

interface CriterionDef {
  label: Bilingual;
  eval(m: ScenarioMetrics, f: SimFrame): { value: Txt; limit: Txt; ok: boolean };
}

const n = (x: number, d = 0): string => fmt(x, d);
const b = (de: string, en: string): Bilingual => ({ de, en });

const DEFS: Record<string, CriterionDef> = {
  clad: {
    label: b('Kernkühlung: max. Hüllrohrtemperatur', 'Core cooling: peak cladding temperature'),
    eval: (m) => ({ value: `${n(m.tCladMax)} °C`, limit: '≤ 1 200 °C', ok: m.tCladMax <= 1200 }),
  },
  dnb: {
    label: b('Siedekrise vermieden: min. DNBR', 'Boiling crisis avoided: min. DNBR'),
    eval: (m) => ({ value: m.mdnbrMin >= 98 ? '–' : n(m.mdnbrMin, 2), limit: '≥ 1,30', ok: m.mdnbrMin >= 1.3 }),
  },
  pMax: {
    label: b('Primärdruck unter Auslegungsdruck', 'Primary pressure below design pressure'),
    eval: (m) => ({ value: `${n(m.pMax, 1)} bar`, limit: '≤ 175 bar', ok: m.pMax <= 175 }),
  },
  cont: {
    label: b('Sicherheitsbehälter unter Auslegungsdruck', 'Containment below design pressure'),
    eval: (m) => ({ value: `${n(m.contPMax, 2)} bar`, limit: `≤ ${n(CONT.P_DESIGN * 10, 1)} bar abs.`, ok: m.contPMax <= CONT.P_DESIGN * 10 }),
  },
  h2: {
    label: b('Wasserstoff unter Zündgrenze', 'Hydrogen below flammability limit'),
    eval: (m) => ({ value: `${n(m.h2Max, 2)} %`, limit: '< 4 %', ok: m.h2Max < 4 }),
  },
  release: {
    label: b('Keine nennenswerte Freisetzung', 'No significant release'),
    eval: (m) => ({ value: sci(m.released), limit: '< 1·10⁻⁴ (rel.)', ok: m.released < 1e-4 }),
  },
  msSafety: {
    label: b('FD-Sicherheitsventile nicht dauerhaft offen', 'Steam safety valves not stuck open'),
    eval: (m) => ({ value: `${n(m.msSafetyS)} s`, limit: '< 120 s', ok: m.msSafetyS < 120 }),
  },
  noTrip: {
    label: b('Reaktor bleibt am Netz (kein RESA)', 'Reactor stays online (no trip)'),
    eval: (m) => ({ value: m.tTrip < 0 ? b('kein RESA', 'no trip') : b(`RESA nach ${n(m.tTrip)} s`, `trip after ${n(m.tTrip)} s`), limit: '–', ok: m.tTrip < 0 }),
  },
  tripAuto: {
    label: b('Reaktorschutz hat ausgelöst', 'Reactor protection actuated'),
    eval: (m) => ({ value: m.tTrip >= 0 ? `${n(m.tTrip, 1)} s` : '–', limit: b('RESA', 'trip'), ok: m.tTrip >= 0 }),
  },
  sgLevel: {
    label: b('Wärmesenke erhalten: DE-Füllstände', 'Heat sink kept: SG levels'),
    eval: (_m, f) => {
      const lo = Math.min(...f.sg.map((g) => g.levelNR));
      return { value: `${n(lo)} %`, limit: '≥ 20 %', ok: lo >= 20 };
    },
  },
  sgIso: {
    label: b('Betroffener DE 1 abgesperrt', 'Affected SG 1 isolated'),
    eval: (_m, f) => ({ value: f.sg[0].msiv ? b('offen', 'open') : b('zu', 'closed'), limit: b('zu', 'closed'), ok: !f.sg[0].msiv }),
  },
  stable: {
    label: b('Endzustand stabil (unterkühlt, RDB gefüllt)', 'Final state stable (subcooled, vessel full)'),
    eval: (_m, f) => {
      const ok = f.rcs.subcool > 10 && f.rcs.vesselLevel > 90 && f.reactor.tCladMax < 400;
      return { value: `ΔT_U ${n(f.rcs.subcool)} K · RDB ${n(f.rcs.vesselLevel)} %`, limit: '> 10 K · > 90 %', ok };
    },
  },
  heatSink: {
    label: b('Nachwärmeabfuhr wiederhergestellt', 'Decay heat removal restored'),
    eval: (_m, f) => {
      const ok = f.reactor.tCladMax < 400 && f.rcs.vesselLevel > 80;
      return { value: `${n(f.reactor.tCladMax)} °C · RDB ${n(f.rcs.vesselLevel)} %`, limit: '< 400 °C · > 80 %', ok };
    },
  },
};

export function evaluate(keys: string[], m: ScenarioMetrics, f: SimFrame): CriterionResult[] {
  return keys
    .filter((k) => DEFS[k])
    .map((k) => {
      const r = DEFS[k].eval(m, f);
      return { key: k, label: DEFS[k].label, ...r };
    });
}
