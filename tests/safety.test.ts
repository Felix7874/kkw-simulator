import { describe, expect, it } from 'vitest';
import { buildSteadyState, SCENARIO_STATES } from '../src/sim/init';
import { Plant } from '../src/sim/plant';
import { scenarioById, SCENARIOS } from '../src/sim/scenarios';
import { vesselLevel } from '../src/sim/frame';
import { ECCS } from '../src/sim/safety/eccs';
import { CONT, containmentEquilibrium, initContainment } from '../src/sim/safety/containment';
import { breakFlux } from '../src/sim/safety/breaks';
import type { PlantState } from '../src/sim/state';

/** Szenario ab Störungsbeginn (t0 = 0) aufsetzen */
function scenario(id: string): Plant {
  const def = scenarioById(id)!;
  const st = (SCENARIO_STATES as Record<string, () => PlantState>)[def.base]();
  st.scenario.id = id;
  st.scenario.t0 = 0;
  return new Plant(st);
}

function run(p: Plant, seconds: number, dt = 0.25, cb?: (p: Plant) => void): void {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    p.step(dt);
    cb?.(p);
  }
}

describe('Leckausströmung und Sicherheitsbehälter (Einzelmodelle)', () => {
  it('kritische Massenstromdichte in plausibler Größenordnung', () => {
    // unterkühlt 158 bar / 292 °C: 50 000 … 100 000 kg/(m²·s)
    const gSub = breakFlux(15.8, 292, 740, 0, 0.1);
    expect(gSub).toBeGreaterThan(5e4);
    expect(gSub).toBeLessThan(1e5);
    // gesättigt 70 bar: 10 000 … 25 000 kg/(m²·s)
    const gSat = breakFlux(7, 285.8, 740, 0.001, 0.1);
    expect(gSat).toBeGreaterThan(1e4);
    expect(gSat).toBeLessThan(2.5e4);
    // kein Fluss ohne Druckdifferenz
    expect(breakFlux(0.2, 100, 960, 0, 0.2)).toBe(0);
  });

  it('Containment: Anfangszustand 1 bar / 30 °C, 100 t Dampf ⇒ ≈ 4,6 bar (Handrechnung: Luft 1,5 bar + Dampf 3,1 bar bei ≈ 190 °C, ohne Wärmesenken)', () => {
    const st = buildSteadyState({ power: 1 });
    initContainment(st);
    expect(st.cont.p * 10).toBeCloseTo(1.0, 2);
    expect(st.cont.T).toBeCloseTo(30, 1);
    st.cont.mW += 1e5;
    st.cont.U += 1e5 * 2780;
    containmentEquilibrium(st);
    expect(st.cont.p * 10).toBeGreaterThan(4.2);
    expect(st.cont.p * 10).toBeLessThan(5.2);
    expect(st.cont.T).toBeGreaterThan(170);
    expect(st.cont.T).toBeLessThan(215);
  });
});

describe('Störfälle (M6)', () => {
  it('Szenario-Katalog: 10 Szenarien mit eindeutigen Kennungen', () => {
    expect(SCENARIOS.length).toBe(10);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(10);
  });

  it('kleines Leck 25 cm²: Notkühlsignal < 60 s, HD-Einspeisung, Kern bleibt gekühlt, Primärdruck < 100 bar nach 10 min', () => {
    const p = scenario('sbloca');
    let hpMax = 0;
    run(p, 600, 0.25, (q) => (hpMax = Math.max(hpMax, q.st.eccs.hpW)));
    const s = p.st;
    expect(s.prot.si).toBe(true);
    expect(s.scenario.metrics.tSi).toBeGreaterThan(0);
    expect(s.scenario.metrics.tSi).toBeLessThan(60);
    expect(s.prot.reactorTrip).toBe(true);
    expect(hpMax).toBeGreaterThan(40);
    expect(s.rcs.p * 10).toBeLessThan(100);
    expect(s.scenario.metrics.tCladMax).toBeLessThan(450);
    expect(s.cont.p * 10).toBeLessThan(1.6);
    expect(s.cont.isolated).toBe(true);
  });

  it('großes Leck (2F): Druckabbau < 25 bar in 30 s, Druckspeicher und ND speisen ein, Kern wieder geflutet, SB-Druck unter Auslegung', () => {
    const p = scenario('lbloca');
    let pAt30 = 0;
    let lpMax = 0;
    let contMax = 0;
    run(p, 180, 0.1, (q) => {
      if (Math.abs(q.st.t - 30) < 0.05) pAt30 = q.st.rcs.p * 10;
      lpMax = Math.max(lpMax, q.st.eccs.lpW);
      contMax = Math.max(contMax, q.st.cont.p);
    });
    const s = p.st;
    expect(pAt30).toBeLessThan(25);
    expect(s.eccs.accM.every((m) => m < ECCS.ACC_M0 * 0.9)).toBe(true);
    expect(lpMax).toBeGreaterThan(300);
    expect(vesselLevel(s)).toBeGreaterThan(80);
    expect(contMax * 10).toBeGreaterThan(2.5);
    expect(contMax).toBeLessThan(CONT.P_DESIGN);
    expect(s.scenario.metrics.tCladMax).toBeLessThan(1200);
    expect(s.core.damage).toBe(0);
  });

  it('Heizrohrleck: 20–60 kg/s primär → sekundär, Aktivität im Frischdampf, RESA innerhalb 20 min', () => {
    const p = scenario('sgtr');
    run(p, 60);
    expect(p.st.sg[0].tubeLeakW).toBeGreaterThan(20);
    expect(p.st.sg[0].tubeLeakW).toBeLessThan(60);
    expect(p.st.sg[0].activity).toBeGreaterThan(0);
    expect(p.st.sg[1].activity).toBe(0);
    run(p, 1140);
    expect(p.st.prot.reactorTrip).toBe(true);
  });

  it('Station Blackout: keine Diesel, keine Notspeisung, Naturumlauf; DE-Füllstand fällt', () => {
    const p = scenario('sbo');
    run(p, 1200, 0.5);
    const s = p.st;
    expect(s.elec.ebus.every((b) => b === 0)).toBe(true);
    expect(s.sg.every((g) => g.wEfw === 0)).toBe(true);
    expect(s.prot.reactorTrip).toBe(true);
    const flow = s.rcs.Wc / 19642;
    expect(flow).toBeGreaterThan(0.01);
    expect(flow).toBeLessThan(0.15);
    expect(s.sg[0].levelNR).toBeLessThan(30);
    expect(s.elec.battery[0]).toBeLessThan(1);
  });

  it('Speisewasserverlust: RESA über DE-Füllstand, Notspeisung hält den Füllstand bei 30–70 %', () => {
    const p = scenario('fwLoss');
    run(p, 1800, 0.5);
    const s = p.st;
    expect(s.prot.tripCause).toBe('sgLevelLow');
    for (const g of s.sg) {
      expect(g.levelNR).toBeGreaterThan(30);
      expect(g.levelNR).toBeLessThan(70);
    }
  });

  it('Steuerstab-Fehlfahrt aus Nulllast: RESA über Reaktorperiode innerhalb 60 s', () => {
    const p = scenario('rodWithdrawal');
    run(p, 60, 0.1);
    expect(p.st.prot.reactorTrip).toBe(true);
    expect(['periodShort', 'fluxHigh']).toContain(p.st.prot.tripCause);
  });

  it('Turbinenschnellschluss als Szenario: kein RESA (STEW + Umleitstation)', () => {
    const p = scenario('turbineTrip');
    run(p, 120, 0.1);
    expect(p.st.prot.stew).toBe(true);
    expect(p.st.prot.reactorTrip).toBe(false);
    expect(p.st.scenario.metrics.tTrip).toBe(-1);
  });

  it('deterministisch auch mit Leck und Notkühlung', () => {
    const a = scenario('sbloca');
    const b = scenario('sbloca');
    run(a, 120);
    run(b, 120);
    expect(a.st.rcs.p).toBe(b.st.rcs.p);
    expect(a.st.cont.p).toBe(b.st.cont.p);
    expect(a.st.eccs.fwst).toBe(b.st.eccs.fwst);
  });
});
