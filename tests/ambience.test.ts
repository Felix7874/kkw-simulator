import { describe, expect, it } from 'vitest';
import { SCENARIO_STATES } from '../src/sim/init';
import { buildFrame } from '../src/sim/frame';
import { SITE } from '../src/render/plant/layout';
import { ambienceLevels, distanceGain, zoneGain, type Listener } from '../src/audio/ambience';

// Hörorte: neben dem Maschinenhaus (draußen), im Maschinenhaus, in der Warte, im Sicherheitsbehälter
const nearHall: Listener = { x: SITE.turbineHall.x + 70, y: 2, z: 0, zone: 'outdoor' };
const inHall: Listener = { x: SITE.turbineHall.x, y: 15, z: 0, zone: 'turbineHall' };
const inCr: Listener = { x: 0, y: 13, z: SITE.controlBuilding.z, zone: 'controlRoom' };
const inCont: Listener = { x: 0, y: 20, z: 10, zone: 'containment' };

describe('Umgebungsgeräusche (Pegellogik)', () => {
  it('Abstands- und Gebäudedämpfung', () => {
    expect(distanceGain({ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, 20)).toBe(1);
    expect(distanceGain({ x: 0, y: 0, z: 0 }, { x: 80, y: 0, z: 0 }, 20)).toBeCloseTo(0.25, 6);
    expect(zoneGain('outdoor', 'outdoor')).toBe(1);
    expect(zoneGain('controlRoom', 'outdoor')).toBeLessThan(0.05);
    expect(zoneGain('controlRoom', 'turbineHall')).toBeLessThan(zoneGain('outdoor', 'turbineHall'));
  });

  it('Volllast: Turbosatz laut im Maschinenhaus, leise in der Warte; HKMP nur im Sicherheitsbehälter', () => {
    const f = buildFrame(SCENARIO_STATES.hfp());
    const hall = ambienceLevels(f, inHall, 'clear');
    const out = ambienceLevels(f, nearHall, 'clear');
    const cr = ambienceLevels(f, inCr, 'clear');
    const cont = ambienceLevels(f, inCont, 'clear');
    expect(hall.gen).toBeGreaterThan(0.15);
    expect(hall.flow).toBeGreaterThan(0.2);
    expect(out.gen).toBeLessThan(hall.gen * 0.2);
    expect(cr.gen).toBeLessThan(hall.gen * 0.01);
    expect(cr.hvac).toBeGreaterThan(0);
    expect(out.water).toBeGreaterThan(0); // Kühlturm ~270 m entfernt: leise, aber hörbar
    expect(out.water).toBeLessThan(0.15);
    expect(cont.rcp).toBeGreaterThan(0.3);
    expect(out.rcp).toBeLessThan(0.02);
    expect(hall.steam).toBe(0); // keine Ventile offen
    for (const lv of [hall, out, cr, cont]) for (const v of Object.values(lv)) expect(Number.isFinite(v) && v >= 0).toBe(true);
  });

  it('Heiß unterkritisch: Turbine steht → kein Turbosatzgeräusch; offene Abblaseventile zischen draußen', () => {
    const f = buildFrame(SCENARIO_STATES.hsb());
    const hall = ambienceLevels(f, inHall, 'clear');
    expect(hall.gen).toBeLessThan(1e-3);
    expect(hall.whine).toBeLessThan(1e-3);
    f.sg[0].relief = 1;
    f.sg[1].safety = true;
    const near: Listener = { x: -49, y: 45, z: 20, zone: 'outdoor' };
    const s = ambienceLevels(f, near, 'clear');
    expect(s.steam).toBeGreaterThan(0.8);
    expect(ambienceLevels(f, inCr, 'clear').steam).toBeLessThan(s.steam * 0.05);
  });

  it('Wetter: Regen nur draußen deutlich hörbar', () => {
    const f = buildFrame(SCENARIO_STATES.hfp());
    expect(ambienceLevels(f, nearHall, 'rain').rain).toBeGreaterThan(0.15);
    expect(ambienceLevels(f, inCr, 'rain').rain).toBeLessThan(0.02);
    expect(ambienceLevels(f, nearHall, 'clear').rain).toBe(0);
  });
});
