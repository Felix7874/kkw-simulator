import { describe, it, expect } from 'vitest';
import { region1, region1_T_ph, region2, psat, tsat } from '../src/sim/water/if97';

/** Relativer Fehler */
const rel = (a: number, b: number): number => Math.abs(a - b) / Math.abs(b);

// Verifikationswerte aus IAPWS-IF97 (Revised Release 2007), Tabellen 5, 7, 15, 35, 36
describe('IAPWS-IF97 Region 1', () => {
  const cases: [number, number, number, number, number, number, number][] = [
    // T [K], p [MPa], v, h, u, s, cp
    [300, 3, 0.100215168e-2, 0.115331273e3, 0.112324818e3, 0.392294792, 0.417301218e1],
    [300, 80, 0.971180894e-3, 0.184142828e3, 0.106448356e3, 0.368563852, 0.401008987e1],
    [500, 3, 0.1202418e-2, 0.975542239e3, 0.971934985e3, 0.258041912e1, 0.465580682e1],
  ];
  it.each(cases)('T=%d K, p=%d MPa', (T, p, v, h, u, s, cp) => {
    const r = region1(p, T);
    expect(rel(r.v, v)).toBeLessThan(1e-8);
    expect(rel(r.h, h)).toBeLessThan(1e-8);
    expect(rel(r.u, u)).toBeLessThan(1e-8);
    expect(rel(r.s, s)).toBeLessThan(1e-8);
    expect(rel(r.cp, cp)).toBeLessThan(1e-8);
  });
  it('Schallgeschwindigkeit', () => {
    expect(rel(region1(3, 300).w, 0.150773921e4)).toBeLessThan(1e-8);
  });
  it('Rückwärtsgleichung T(p,h)', () => {
    expect(region1_T_ph(3, 500)).toBeCloseTo(0.391798509e3, 5);
    expect(region1_T_ph(80, 500)).toBeCloseTo(0.378108626e3, 5);
    expect(region1_T_ph(80, 1500)).toBeCloseTo(0.611041229e3, 5);
  });
});

describe('IAPWS-IF97 Region 2', () => {
  const cases: [number, number, number, number, number, number, number][] = [
    [300, 0.0035, 0.394913866e2, 0.254991145e4, 0.24116916e4, 0.852238967e1, 0.1913001620e1],
    [700, 0.0035, 0.923015898e2, 0.333568375e4, 0.301262819e4, 0.101749996e2, 0.208141274e1],
    [700, 30, 0.542946619e-2, 0.263149474e4, 0.246861076e4, 0.517540298e1, 0.103505092e2],
  ];
  it.each(cases)('T=%d K, p=%d MPa', (T, p, v, h, u, s, cp) => {
    const r = region2(p, T);
    expect(rel(r.v, v)).toBeLessThan(1e-8);
    expect(rel(r.h, h)).toBeLessThan(1e-8);
    expect(rel(r.u, u)).toBeLessThan(1e-8);
    expect(rel(r.s, s)).toBeLessThan(1e-8);
    expect(rel(r.cp, cp)).toBeLessThan(1e-8);
  });
  it('Schallgeschwindigkeit', () => {
    expect(rel(region2(0.0035, 300).w, 0.427920172e3)).toBeLessThan(1e-8);
  });
});

describe('IAPWS-IF97 Region 4', () => {
  it('Sättigungsdruck', () => {
    expect(rel(psat(300), 0.353658941e-2)).toBeLessThan(1e-8);
    expect(rel(psat(500), 0.263889776e1)).toBeLessThan(1e-8);
    expect(rel(psat(600), 0.123443146e2)).toBeLessThan(1e-8);
  });
  it('Sättigungstemperatur', () => {
    expect(rel(tsat(0.1), 0.372755919e3)).toBeLessThan(1e-8);
    expect(rel(tsat(1), 0.453035632e3)).toBeLessThan(1e-8);
    expect(rel(tsat(10), 0.584149488e3)).toBeLessThan(1e-8);
  });
});
