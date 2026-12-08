import { describe, expect, it } from 'vitest';
import { decayHeatEquilibrium, decayHeatStep, decayHeatTotal, wayWigner } from '../src/sim/neutronics/decayHeat';
import { DECAY_HEAT_FRACTION } from '../src/sim/core/constants';

describe('Nachzerfallswärme (11 Gruppen)', () => {
  it('Gleichgewichtsanteil bei Volllast liegt bei 6–8 %', () => {
    expect(DECAY_HEAT_FRACTION).toBeGreaterThan(0.06);
    expect(DECAY_HEAT_FRACTION).toBeLessThan(0.08);
  });

  it('folgt nach Abschaltung der Way-Wigner-Kurve (< 5 % Abweichung, 1 s … 10⁶ s)', () => {
    const H = new Float64Array(11);
    decayHeatEquilibrium(H, 1);
    let t = 0;
    const checkpoints = [1, 10, 100, 1000, 1e4, 1e5, 1e6];
    let ci = 0;
    while (ci < checkpoints.length) {
      const target = checkpoints[ci];
      const dt = Math.min(target - t, Math.max(0.01, t * 0.05));
      decayHeatStep(H, 0, dt);
      t += dt;
      if (Math.abs(t - target) < 1e-9) {
        const ww = wayWigner(t, 365 * 86400);
        const sim = decayHeatTotal(H);
        expect(Math.abs(sim - ww) / ww).toBeLessThan(0.05);
        ci++;
      }
    }
  });

  it('exakte Integration: Ergebnis unabhängig von der Schrittweite', () => {
    const a = new Float64Array(11);
    const b = new Float64Array(11);
    decayHeatEquilibrium(a, 1);
    decayHeatEquilibrium(b, 1);
    decayHeatStep(a, 0, 3600);
    for (let i = 0; i < 3600; i++) decayHeatStep(b, 0, 1);
    expect(Math.abs(decayHeatTotal(a) - decayHeatTotal(b))).toBeLessThan(1e-12);
  });
});
