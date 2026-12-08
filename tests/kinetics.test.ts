import { describe, expect, it } from 'vitest';
import { PointKinetics, inhourPeriod, inhourRho } from '../src/sim/neutronics/kinetics';
import { KINETICS } from '../src/sim/core/constants';

describe('Punktkinetik (6 Gruppen)', () => {
  it('bleibt bei ρ = 0 kritisch (n konstant)', () => {
    const pk = new PointKinetics(1);
    pk.source = 0;
    for (let i = 0; i < 20000; i++) pk.step(0.05, 0);
    expect(Math.abs(pk.n - 1)).toBeLessThan(1e-9);
  });

  it('Inhour-Gleichung ist konsistent (ρ(T) und T(ρ) invers)', () => {
    for (const rho of [1e-4, 5e-4, 1e-3, 2e-3]) {
      const T = inhourPeriod(rho);
      expect(Math.abs(inhourRho(T) - rho) / rho).toBeLessThan(1e-6);
    }
  });

  it('stabile Periode nach Reaktivitätssprung entspricht der Inhour-Lösung (±3 %)', () => {
    for (const pcm of [50, 100, 200]) {
      const rho = pcm * 1e-5;
      const pk = new PointKinetics(1e-6);
      pk.source = 0;
      const h = 0.01;
      // Einschwingen der transienten Moden (≈ 5 × langsamste Zeitkonstante)
      const Tin = inhourPeriod(rho);
      const tSettle = Math.max(150, 2 * Tin);
      for (let t = 0; t < tSettle; t += h) pk.step(h, rho);
      const n1 = pk.n;
      const dtMeas = 10;
      for (let t = 0; t < dtMeas; t += h) pk.step(h, rho);
      const Tsim = dtMeas / Math.log(pk.n / n1);
      expect(Math.abs(Tsim - Tin) / Tin).toBeLessThan(0.03);
    }
  });

  it('prompter Sprung nach negativer Reaktivität ≈ β/(β − ρ)', () => {
    const rho = -0.01;
    const pk = new PointKinetics(1);
    pk.source = 0;
    for (let t = 0; t < 0.2; t += 0.001) pk.step(0.001, rho);
    const expected = KINETICS.BETA_EFF / (KINETICS.BETA_EFF - rho);
    expect(Math.abs(pk.n - expected) / expected).toBeLessThan(0.06);
  });

  it('überprompt-kritischer Sprung bleibt stabil und wächst mit ≈ (ρ − β)/Λ', () => {
    const rho = KINETICS.BETA_EFF * 1.2;
    const pk = new PointKinetics(1e-8);
    pk.source = 0;
    const h = 1e-5;
    for (let t = 0; t < 0.05; t += h) pk.step(h, rho);
    const n1 = pk.n;
    for (let t = 0; t < 0.005; t += h) pk.step(h, rho);
    const omega = Math.log(pk.n / n1) / 0.005;
    // exakte Lösung der Inhour-Gleichung (prompte Periode ≈ Λ/(ρ − β), leicht korrigiert durch die Vorläufer)
    const omegaInhour = 1 / inhourPeriod(rho);
    const omegaPrompt = (rho - KINETICS.BETA_EFF) / KINETICS.LAMBDA_PROMPT;
    expect(Number.isFinite(pk.n)).toBe(true);
    expect(omegaInhour / omegaPrompt).toBeGreaterThan(1);
    expect(Math.abs(omega - omegaInhour) / omegaInhour).toBeLessThan(0.05);
  });
});
