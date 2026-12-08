import { describe, expect, it } from 'vitest';
import { buildSteadyState } from '../src/sim/init';
import { Plant } from '../src/sim/plant';
import { PLANT } from '../src/sim/core/constants';
import { satP } from '../src/sim/water/props';
import { fwEnthalpy } from '../src/sim/secondary/secondary';

function runFor(p: Plant, seconds: number, dt = 0.1, cb?: (p: Plant) => void): void {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    p.step(dt);
    cb?.(p);
  }
}

describe('Anlage stationär (Volllast, Zyklusanfang)', () => {
  const st = buildSteadyState({ power: 1 });

  it('Referenzwerte der Initialisierung', () => {
    expect(st.core.n).toBeCloseTo(1, 6);
    expect(st.rcs.p * 10).toBeCloseTo(158, 3);
    expect(st.rcs.tAvg).toBeCloseTo(309, 1);
    expect(st.sg[0].p * 10).toBeCloseTo(64, 1);
    expect(st.sec.pEl / 1e6).toBeGreaterThan(1400);
    expect(st.sec.pEl / 1e6).toBeLessThan(1420);
    expect(Math.abs(st.core.rho)).toBeLessThan(0.5);
    // kritische Borkonzentration am Zyklusanfang ≈ 1300 ppm
    expect(Math.abs(st.core.boron - 1300)).toBeLessThan(5);
    // Xe-GG ≈ −2700 pcm
    expect(st.core.rhoXe).toBeLessThan(-2400);
    expect(st.core.rhoXe).toBeGreaterThan(-3000);
    // Formfaktoren plausibel
    expect(st.core.fq).toBeGreaterThan(1.6);
    expect(st.core.fq).toBeLessThan(2.6);
  });

  it('Energiebilanz: Kern + Pumpen = DE-Wärme = Dampf·(h_g − h_SW) (je < 1 %)', () => {
    const p = new Plant(structuredClone(st));
    runFor(p, 120);
    const s = p.st;
    const qCore = s.core.pTh;
    const qSg = s.sg.reduce((a, g) => a + g.Q, 0);
    expect(Math.abs(qCore + s.rcs.pumpHeat - qSg) / qSg).toBeLessThan(0.01);
    let qSteam = 0;
    for (const g of s.sg) {
      const hg = satP(g.p).hg;
      qSteam += (g.wSteam * hg - g.wFw * fwEnthalpy(g.p, g.tFw)) * 1e3;
    }
    expect(Math.abs(qSteam - qSg) / qSg).toBeLessThan(0.01);
    // Wirkungsgrad brutto ≈ 36–37 %
    const eta = s.sec.pEl / qCore;
    expect(eta).toBeGreaterThan(0.35);
    expect(eta).toBeLessThan(0.38);
  });

  it('bleibt über 10 min stationär (Leistung ±1 %, T_mittel ±0,7 K, Druck ±1 bar)', () => {
    const p = new Plant(structuredClone(st));
    let nMin = 9;
    let nMax = 0;
    let tMin = 999;
    let tMax = 0;
    let pMin = 99;
    let pMax = 0;
    runFor(p, 600, 0.25, (pp) => {
      const s = pp.st;
      nMin = Math.min(nMin, s.core.n);
      nMax = Math.max(nMax, s.core.n);
      tMin = Math.min(tMin, s.rcs.tAvg);
      tMax = Math.max(tMax, s.rcs.tAvg);
      pMin = Math.min(pMin, s.rcs.p);
      pMax = Math.max(pMax, s.rcs.p);
    });
    expect(nMax - 1).toBeLessThan(0.01);
    expect(1 - nMin).toBeLessThan(0.01);
    expect(tMax - PLANT.TAVG_100).toBeLessThan(0.7);
    expect(PLANT.TAVG_100 - tMin).toBeLessThan(0.7);
    expect((pMax - pMin) * 10).toBeLessThan(2);
    expect(p.st.prot.reactorTrip).toBe(false);
  });

  it('ist deterministisch (zwei Läufe → identischer Zustand)', () => {
    const a = new Plant(structuredClone(st));
    const b = new Plant(structuredClone(st));
    a.command({ type: 'loadTarget', mw: 1000, rateMWmin: 100 });
    b.command({ type: 'loadTarget', mw: 1000, rateMWmin: 100 });
    runFor(a, 60);
    runFor(b, 60);
    expect(a.st.core.n).toBe(b.st.core.n);
    expect(a.st.rcs.p).toBe(b.st.rcs.p);
    expect(Array.from(a.st.rcs.h)).toEqual(Array.from(b.st.rcs.h));
  });
});

describe('Transienten', () => {
  const st = buildSteadyState({ power: 1 });

  it('RESA: Neutronenleistung < 3 % nach 10 s, Nachzerfallsleistung 4–8 % nach 10 s, Stäbe unten', () => {
    const p = new Plant(structuredClone(st));
    p.command({ type: 'trip' });
    runFor(p, 10);
    const s = p.st;
    expect(s.prot.reactorTrip).toBe(true);
    expect(s.core.n).toBeLessThan(0.03);
    expect(s.core.pTh / PLANT.P_TH_NOM).toBeGreaterThan(0.04);
    expect(s.core.pTh / PLANT.P_TH_NOM).toBeLessThan(0.08);
    expect(Math.min(...Array.from(s.core.rods))).toBeGreaterThan(0.99);
    runFor(p, 120);
    // Primärkreis stabilisiert auf Nulllasttemperatur, unterkühlt
    expect(p.st.rcs.tAvg).toBeGreaterThan(288);
    expect(p.st.rcs.tAvg).toBeLessThan(297);
    expect(p.st.rcs.subcool).toBeGreaterThan(20);
  });

  it('Turbinenschnellschluss aus Volllast: STEW statt RESA, kein Ansprechen der FD-Sicherheitsventile', () => {
    const p = new Plant(structuredClone(st));
    p.command({ type: 'turbineTrip' });
    let maxPsg = 0;
    let maxP = 0;
    runFor(p, 120, 0.1, (pp) => {
      maxPsg = Math.max(maxPsg, ...pp.st.sg.map((g) => g.p));
      maxP = Math.max(maxP, pp.st.rcs.p);
    });
    expect(p.st.prot.stew).toBe(true);
    expect(p.st.prot.reactorTrip).toBe(false);
    expect(maxPsg).toBeLessThan(8.7);
    expect(maxP).toBeLessThan(17.0);
    expect(p.st.sec.bypass).toBeGreaterThan(0);
  });

  it('Lastabsenkung 100 → 50 % mit 10 %/min: Reaktor folgt (± 4 %), T_mittel folgt dem Programm (± 1,5 K)', () => {
    const p = new Plant(structuredClone(st));
    p.command({ type: 'loadTarget', mw: 705, rateMWmin: 141 });
    runFor(p, 600, 0.25);
    const s = p.st;
    expect(Math.abs(s.sec.pEl / 1e6 - 705)).toBeLessThan(10);
    expect(Math.abs(s.core.n - 0.51)).toBeLessThan(0.04);
    expect(Math.abs(s.rcs.tAvg - s.ctrl.tRef)).toBeLessThan(1.5);
    expect(s.prot.reactorTrip).toBe(false);
  });

  it('Ausfall einer HKMP aus Volllast führt zu RESA durch Durchsatz-Kriterium und Rückströmung im Strang', () => {
    const p = new Plant(structuredClone(st));
    p.command({ type: 'pump', loop: 0, on: false });
    runFor(p, 60);
    expect(p.st.prot.reactorTrip).toBe(true);
    expect(p.st.prot.tripCause).toBe('flowLow');
    expect(p.st.rcs.W[0]).toBeLessThan(0);
  });

  it('Naturumlauf nach Ausfall aller HKMP nach RESA (2–10 % Kerndurchsatz)', () => {
    const p = new Plant(structuredClone(st));
    p.command({ type: 'trip' });
    for (let k = 0; k < 4; k++) p.command({ type: 'pump', loop: k, on: false });
    runFor(p, 600, 0.25);
    const frac = p.st.rcs.Wc / PLANT.W_CORE_NOM;
    expect(frac).toBeGreaterThan(0.02);
    expect(frac).toBeLessThan(0.1);
    expect(p.st.rcs.subcool).toBeGreaterThan(5);
  });
});
