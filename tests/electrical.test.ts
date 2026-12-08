import { describe, expect, it } from 'vitest';
import { buildSteadyState } from '../src/sim/init';
import { Plant } from '../src/sim/plant';
import { ALARMS } from '../src/sim/alarms/alarmDefs';
import { BANK_RODS } from '../src/sim/core/coreLayout';

function runFor(p: Plant, seconds: number, dt = 0.1): void {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) p.step(dt);
}

describe('Elektrische Versorgung', () => {
  const base = buildSteadyState({ power: 1 });

  it('Notstromfall (Netz + Reservenetz weg, TUSA): HKMP fallen aus, Diesel übernehmen nach ≈ 10 s', () => {
    const p = new Plant(structuredClone(base));
    runFor(p, 2);
    p.command({ type: 'reserveGrid', ok: false });
    p.command({ type: 'grid', ok: false });
    p.command({ type: 'turbineTrip' });
    runFor(p, 1);
    const s = p.st;
    expect(s.elec.normalBus).toBe(false);
    expect(Array.from(s.rcs.pumpOn)).toEqual([0, 0, 0, 0]);
    expect(s.sec.fwPumps[0] + s.sec.fwPumps[1] + s.sec.fwPumps[2]).toBe(0);
    expect(s.elec.ebus[0]).toBe(0);
    expect(Array.from(s.elec.diesel)).toEqual([1, 1, 1, 1]);
    // Pumpenauslauf → RESA über Durchsatz
    runFor(p, 12);
    expect(s.prot.reactorTrip).toBe(true);
    expect(Array.from(s.elec.diesel)).toEqual([2, 2, 2, 2]);
    expect(Array.from(s.elec.ebus)).toEqual([1, 1, 1, 1]);
    expect(s.prot.alarms.normalBusLoss).toBe(true);
    expect(s.prot.alarms.dieselRunning).toBe(true);
    // Batterie wurde während der Startphase kaum entladen
    expect(s.elec.battery[0]).toBeGreaterThan(0.99);
  });

  it('Lastabwurf auf Eigenbedarf (nur 380-kV-Netz weg): Inselbetrieb ohne RESA', () => {
    const p = new Plant(structuredClone(base));
    runFor(p, 2);
    p.command({ type: 'reserveGrid', ok: false });
    p.command({ type: 'grid', ok: false });
    let maxSpeed = 0;
    for (let i = 0; i < 600; i++) {
      p.step(0.1);
      maxSpeed = Math.max(maxSpeed, p.st.sec.speed);
    }
    const s = p.st;
    expect(s.sec.breaker).toBe(false);
    expect(maxSpeed).toBeLessThan(1.1);
    expect(s.sec.tTrip).toBe(false);
    expect(s.elec.island).toBe(true);
    expect(s.elec.normalBus).toBe(true);
    expect(s.prot.reactorTrip).toBe(false);
    // Generator trägt nur den Eigenbedarf (≈ 75 MW), die Umleitstation übernimmt den Rest
    expect(s.sec.pEl / 1e6).toBeGreaterThan(40);
    expect(s.sec.pEl / 1e6).toBeLessThan(90);
    expect(s.sec.bypass).toBeGreaterThan(0.1);
  });
});

describe('Bedienung und Meldungen', () => {
  const base = buildSteadyState({ power: 1 });

  it('Einzelstab fahren: nur der gewählte Stab bewegt sich, Abweichungsmeldung kommt', () => {
    const p = new Plant(structuredClone(base));
    const rod = BANK_RODS.S1[0];
    const before = Array.from(p.st.core.rods);
    p.command({ type: 'rodMove', bank: 'rod', rod, dir: 1 });
    runFor(p, 20);
    p.command({ type: 'rodMove', bank: 'none', dir: 0 });
    runFor(p, 1);
    const after = p.st.core.rods;
    let moved = 0;
    for (let i = 0; i < after.length; i++) if (Math.abs(after[i] - before[i]) > 1e-6) moved++;
    expect(after[rod] - before[rod]).toBeGreaterThan(0.06);
    // Automatik ist durch Handfahren abgeschaltet, also bewegt sich sonst nichts
    expect(moved).toBe(1);
    expect(p.st.prot.alarms.rodDeviation).toBe(true);
  });

  it('Volllast stationär: keine Gefahr- und Störmeldungen', () => {
    const p = new Plant(structuredClone(base));
    runFor(p, 60);
    const active = ALARMS.filter((a) => a.prio <= 2 && p.st.prot.alarms[a.key]).map((a) => a.key);
    expect(active).toEqual([]);
  });
});

describe('Turbine anfahren und synchronisieren (heiß, Nulllast)', () => {
  it('Hochlauf auf Nenndrehzahl und automatische Synchronisierung', () => {
    const p = new Plant(buildSteadyState({ power: 0 }));
    p.command({ type: 'speedTarget', value: 1 });
    p.command({ type: 'autoSync', on: true });
    let syncT = -1;
    let maxSpeed = 0;
    for (let i = 0; i < 6000 && syncT < 0; i++) {
      p.step(0.1);
      maxSpeed = Math.max(maxSpeed, p.st.sec.speed);
      if (p.st.sec.breaker) syncT = p.st.t;
    }
    expect(syncT).toBeGreaterThan(150);
    expect(syncT).toBeLessThan(600);
    // kleines Überschwingen am Rampenende ist zulässig (Überdrehzahlschutz erst bei 110 %)
    expect(maxSpeed).toBeLessThan(1.02);
    expect(p.st.sec.tTrip).toBe(false);
  });
});
