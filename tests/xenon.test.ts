import { describe, expect, it } from 'vitest';
import { createPoisons, poisonRho, poisonsEquilibrium, poisonsStep } from '../src/sim/neutronics/poisons';

const NZ = 10;
const flat = new Float64Array(NZ).fill(1);
const w = new Float64Array(NZ).fill(1 / NZ);

describe('Xenon/Samarium', () => {
  it('Xe-Gleichgewicht bei 100 % ≈ −2.700 pcm (±10 %)', () => {
    const s = createPoisons(NZ);
    poisonsEquilibrium(s, 1, flat);
    const rho = poisonRho(s.Xe, w);
    expect(rho).toBeLessThan(-2430);
    expect(rho).toBeGreaterThan(-2970);
  });

  it('Xe-Gleichgewicht steigt unterproportional mit der Leistung (50 % → 70–85 % des Volllastwerts)', () => {
    const a = createPoisons(NZ);
    const b = createPoisons(NZ);
    poisonsEquilibrium(a, 1, flat);
    poisonsEquilibrium(b, 0.5, flat);
    const r = poisonRho(b.Xe, w) / poisonRho(a.Xe, w);
    expect(r).toBeGreaterThan(0.7);
    expect(r).toBeLessThan(0.85);
  });

  it('Xenon-Vergiftungsmaximum nach Abschaltung aus Volllast nach 8–12 h, deutlich über Gleichgewicht', () => {
    const s = createPoisons(NZ);
    poisonsEquilibrium(s, 1, flat);
    const eq = poisonRho(s.Xe, w);
    let peak = eq;
    let tPeak = 0;
    const dt = 60;
    for (let t = dt; t <= 48 * 3600; t += dt) {
      poisonsStep(s, 0, flat, dt);
      const r = poisonRho(s.Xe, w);
      if (r < peak) {
        peak = r;
        tPeak = t;
      }
    }
    expect(tPeak / 3600).toBeGreaterThan(8);
    expect(tPeak / 3600).toBeLessThan(12);
    expect(peak / eq).toBeGreaterThan(1.4);
    // nach 48 h deutlich unter Gleichgewicht abgeklungen
    expect(poisonRho(s.Xe, w) / eq).toBeLessThan(0.5);
  });

  it('Samarium baut sich nach Abschaltung auf (Pm-Zerfall) und bleibt erhalten', () => {
    const s = createPoisons(NZ);
    poisonsEquilibrium(s, 1, flat);
    const eq = poisonRho(s.Sm, w);
    for (let t = 0; t < 30 * 86400; t += 600) poisonsStep(s, 0, flat, 600);
    const after = poisonRho(s.Sm, w);
    expect(after).toBeLessThan(eq * 1.1);
    expect(after).toBeLessThan(0);
  });
});
