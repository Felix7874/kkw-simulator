import { describe, expect, it } from 'vitest';
import { BANK_RODS } from '../src/sim/core/coreLayout';
import { Plant } from '../src/sim/plant';
import { SCENARIO_STATES } from '../src/sim/init';
import { startSession, computeScore, procedureById } from '../src/sim/session';
import { newSession } from '../src/sim/state';

/**
 * M7: Anfahren aus „heiß unterkritisch“ mit Checkliste, Zusatzstörung (Grad 2) und Bewertung.
 * Ein einfacher Automat bedient die Anlage wie in der geführten Übung beschrieben.
 */
function startupPlant(difficulty: 1 | 2 | 3): Plant {
  const st = SCENARIO_STATES.hsb();
  startSession(st, { mode: 'guided', difficulty, proc: 'startup' });
  return new Plant(st);
}

describe('Anfahren (M7)', () => {
  it('Ausgangszustand hsb ist tief unterkritisch, Folgesteuerung zieht S1–S4 und L nacheinander', () => {
    const p = startupPlant(1);
    const st = p.st;
    expect(st.core.rho).toBeLessThan(-5000);
    expect(st.core.n).toBeLessThan(1e-7);
    p.command({ type: 'rodSeq', on: true });
    const order: string[] = [];
    for (let i = 0; i < 12000 && (st.ctrl.rodSeq || i === 0); i++) {
      p.step(0.1);
      const b = st.ctrl.rodBank;
      if (b !== 'none' && b !== 'rod' && order[order.length - 1] !== b) order.push(b);
    }
    expect(order).toEqual(['S1', 'S2', 'S3', 'S4', 'L']);
    for (const b of ['S1', 'S2', 'S3', 'S4', 'L'] as const) expect(Math.max(...BANK_RODS[b].map((r) => st.core.rods[r]))).toBe(0);
    expect(st.core.rods[BANK_RODS.D[0]]).toBe(1);
    // nach S- und L-Bank weiterhin unterkritisch, Checkliste Schritt 1 und 2 erledigt
    expect(st.core.rho).toBeLessThan(-300);
    expect(st.session.step).toBe(2);
    expect(st.session.stepT[0]).toBeGreaterThan(0);
  });

  it('Ausfahrsperre: Dauer-Ausfahren der D-Bank führt nicht zum RESA (Periode bleibt > 10 s)', () => {
    const p = startupPlant(1);
    const st = p.st;
    p.command({ type: 'rodSeq', on: true });
    p.step(0.1);
    while (st.ctrl.rodSeq) p.step(0.1);
    p.command({ type: 'rodMove', bank: 'D', dir: -1 });
    let minPeriod = 1e9;
    let blocked = false;
    for (let i = 0; i < 6000; i++) {
      p.step(0.1);
      if (st.core.period > 0) minPeriod = Math.min(minPeriod, st.core.period);
      blocked ||= st.ctrl.rodBlock;
    }
    expect(blocked).toBe(true);
    expect(st.prot.reactorTrip).toBe(false);
    expect(minPeriod).toBeGreaterThan(10);
    expect(st.session.step).toBeGreaterThanOrEqual(3); // kritisch
  });

  it('geführtes Anfahren bis Volllast gelingt (Grad 2 mit Speisepumpen-Ausfall), Bewertung plausibel', () => {
    const p = startupPlant(2);
    const st = p.st;
    const run = (s: number): void => {
      for (let i = 0; i < Math.round(s / 0.1); i++) p.step(0.1);
    };
    p.command({ type: 'rodSeq', on: true });
    p.step(0.1);
    while (st.ctrl.rodSeq) p.step(0.1);
    // D-Bank bis knapp überkritisch, dann Leistung über die Doppler-Rückwirkung kommen lassen
    p.command({ type: 'rodMove', bank: 'D', dir: -1 });
    while (st.core.rho < 40) p.step(0.1);
    p.command({ type: 'rodMove', bank: 'none', dir: 0 });
    while (st.core.n < 0.025) p.step(0.1);
    // Leistung auf ≈ 7 % (Periode > 40 s), dann ρ ≈ 0 einstellen
    while (st.core.n < 0.07) {
      p.command(st.core.period > 0 && st.core.period < 40 ? { type: 'rodMove', bank: 'none', dir: 0 } : { type: 'rodMove', bank: 'D', dir: -1 });
      p.step(0.1);
    }
    p.command({ type: 'rodMove', bank: 'D', dir: 1 });
    while (st.core.rho > 0) p.step(0.1);
    p.command({ type: 'rodMove', bank: 'none', dir: 0 });
    run(120);
    expect(st.session.step).toBe(4);
    // Turbine hochfahren und synchronisieren
    p.command({ type: 'speedTarget', value: 1 });
    p.command({ type: 'autoSync', on: true });
    while (!st.sec.breaker && st.t < 9000) p.step(0.1);
    expect(st.sec.breaker).toBe(true);
    p.command({ type: 'loadTarget', mw: 80, rateMWmin: 20 });
    run(300);
    p.command({ type: 'rodAuto', on: true });
    p.command({ type: 'loadTarget', mw: 250, rateMWmin: 20 });
    run(300);
    p.command({ type: 'fwPump', idx: 0, on: true });
    p.command({ type: 'fwPump', idx: 1, on: true });
    run(300);
    p.command({ type: 'boron', mode: 'dilute', rate: 10, target: 1610 });
    p.command({ type: 'loadTarget', mw: 1410, rateMWmin: 30 });
    let pumpTripSeen = false;
    for (let i = 0; i < 36000 && st.session.done < 0; i++) {
      p.step(0.1);
      if (st.session.disturb & 1 && !pumpTripSeen) {
        pumpTripSeen = true;
        p.command({ type: 'fwPump', idx: 2, on: true });
      }
    }
    const ses = st.session;
    expect(pumpTripSeen).toBe(true);
    expect(st.prot.reactorTrip).toBe(false);
    expect(ses.done).toBeGreaterThan(0);
    expect(ses.step).toBe(procedureById('startup')!.steps.length);
    expect(ses.stepT.every((x) => x > 0)).toBe(true);
    expect(st.core.n).toBeGreaterThan(0.95);
    expect(Math.abs(st.rcs.tAvg - st.ctrl.tRef)).toBeLessThan(1.5);
    const r = computeScore(ses, { kind: 'startup', now: st.t });
    expect(ses.score.trips).toBe(0);
    expect(r.safety).toBeGreaterThan(60);
    expect(r.stability).toBeGreaterThan(60);
    expect(r.efficiency).toBeGreaterThan(80);
    expect(r.factor).toBe(1.25);
  });
});

describe('Bewertung (M7)', () => {
  it('Abzüge und Gewichtung sind nachvollziehbar', () => {
    const s = newSession();
    s.proc = 'startup';
    s.difficulty = 1;
    s.mode = 'guided';
    s.stepT = procedureById('startup')!.steps.map(() => -1);
    // ohne Leistungsbetrieb: keine Stabilitätsnote, Effizienz nach Fortschritt
    let r = computeScore(s, { kind: 'startup', now: 100 });
    expect(r.safety).toBe(100);
    expect(r.stability).toBeNull();
    expect(r.efficiency).toBe(0);
    expect(r.total).toBeCloseTo((100 * 0.5) / 0.75, 6);
    // ein RESA und 3 Prio-1-Meldungen: −35 −12
    s.score.trips = 1;
    s.score.p1Alarms = 3;
    s.score.tPower = 600;
    s.score.tavgDev = 600; // 1 K im Mittel → −15 (Einsteiger: Toleranz ×1,5 → −10)
    s.step = 6;
    r = computeScore(s, { kind: 'startup', now: 1000 });
    expect(r.safety).toBe(53);
    expect(r.stability).toBeCloseTo(90, 6);
    expect(r.efficiency).toBeCloseTo(30, 6);
    expect(r.deductions.map((d) => d.key)).toEqual(['trips', 'p1Alarms']);
    // Experte (Grad 3, Experten-Modus): Faktor 1,5 × 1,2, engere Toleranz
    s.difficulty = 3;
    s.mode = 'expert';
    r = computeScore(s, { kind: 'startup', now: 1000 });
    expect(r.factor).toBeCloseTo(1.8, 6);
    expect(r.stability).toBeCloseTo(100 - 15 / 0.7, 6);
    // Szenario: Sicherheit = Anteil erfüllter Kriterien
    const sc = newSession();
    r = computeScore(sc, { kind: 'scenario', now: 600, criteria: { ok: 3, n: 4 } });
    expect(r.safety).toBe(75);
    expect(r.efficiency).toBeNull();
  });

  it('Sitzung beginnt nach RESA von vorn (Anfahren)', () => {
    const p = startupPlant(1);
    const st = p.st;
    p.command({ type: 'rodSeq', on: true });
    p.step(0.1);
    while (st.ctrl.rodSeq) p.step(0.1);
    expect(st.session.step).toBe(2);
    p.command({ type: 'trip' });
    p.step(0.1);
    p.step(0.1);
    expect(st.session.step).toBe(0);
    expect(st.session.stepT.every((x) => x < 0)).toBe(true);
    expect(st.session.score.trips).toBe(1);
  });
});
