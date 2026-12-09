import { region1, region1_T_ph, region2, region2_T_ph, psat, tsat } from './if97';

/**
 * Stoffwerte zur Laufzeit: aus IF97 vorberechnete Tabellen mit (bi)linearer Interpolation.
 *
 * Einheiten (Simulation): p in MPa, h/u in kJ/kg, T in °C, v in m³/kg, ρ in kg/m³.
 * Zweiphasengebiet: homogenes Gleichgewicht, Hebelregel auf der Sättigungslinie.
 * Oberhalb 16,5 MPa werden Region 1/2 in Richtung Region 3 extrapoliert (siehe docs/SOURCES.md).
 */

export const K0 = 273.15;
export const P_MIN = 0.00062; // MPa (knapp über Tripelpunkt)
export const P_MAX = 21.5; // MPa (Tabellengrenze)

// ---------------- Sättigungstabelle (äquidistant in ln p) ----------------
const NS = 700;
const LNP0 = Math.log(P_MIN);
const LNP1 = Math.log(P_MAX);
const DLNP = (LNP1 - LNP0) / (NS - 1);
const S_T = new Float64Array(NS);
const S_HF = new Float64Array(NS);
const S_HG = new Float64Array(NS);
const S_VF = new Float64Array(NS);
const S_VG = new Float64Array(NS);
const S_UF = new Float64Array(NS);
const S_UG = new Float64Array(NS);

// ---------------- Flüssigkeitstabelle (p, h) ----------------
const LP0 = 0.1;
const LP1 = 22.0;
const NLP = 45;
const DLP = (LP1 - LP0) / (NLP - 1);
const LH0 = 0;
const LH1 = 1900;
const NLH = 191;
const DLH = (LH1 - LH0) / (NLH - 1);
const L_T = new Float64Array(NLP * NLH);
const L_V = new Float64Array(NLP * NLH);
const L_CP = new Float64Array(NLP * NLH);

// ---------------- Dampftabelle (ln p, h − h_g) ----------------
const NVP = 70;
const VLP0 = Math.log(0.001);
const VLP1 = Math.log(P_MAX);
const DVLP = (VLP1 - VLP0) / (NVP - 1);
const NVH = 61;
const DVH = 25; // kJ/kg
const V_T = new Float64Array(NVP * NVH);
const V_V = new Float64Array(NVP * NVH);

let built = false;

/** Tabellen einmalig aufbauen (≈ 50–150 ms). Wird beim ersten Zugriff automatisch aufgerufen. */
export function buildTables(): void {
  if (built) return;
  built = true;
  for (let i = 0; i < NS; i++) {
    const p = Math.exp(LNP0 + i * DLNP);
    const T = tsat(p);
    const l = region1(p, T);
    const g = region2(p, T);
    S_T[i] = T - K0;
    S_HF[i] = l.h;
    S_HG[i] = g.h;
    S_VF[i] = l.v;
    S_VG[i] = g.v;
    S_UF[i] = l.u;
    S_UG[i] = g.u;
  }
  for (let i = 0; i < NLP; i++) {
    const p = LP0 + i * DLP;
    for (let j = 0; j < NLH; j++) {
      const h = LH0 + j * DLH;
      // Rückwärtsgleichung, begrenzt auf den sinnvollen Bereich der Fundamentalgleichung
      const T = Math.min(Math.max(region1_T_ph(p, Math.max(h, 1)), 273.16), 660);
      const r = region1(p, T);
      const k = i * NLH + j;
      L_T[k] = T - K0;
      L_V[k] = r.v;
      L_CP[k] = Math.min(Math.max(r.cp, 3.5), 60);
    }
  }
  for (let i = 0; i < NVP; i++) {
    const p = Math.exp(VLP0 + i * DVLP);
    const s = satP(p);
    let T = s.T + K0 + 0.01;
    for (let j = 0; j < NVH; j++) {
      const h = s.hg + j * DVH;
      T = region2_T_ph(p, h, T + 1);
      const k = i * NVH + j;
      V_T[k] = T - K0;
      V_V[k] = region2(p, T).v;
    }
  }
}

export interface SatProps {
  p: number;
  T: number;
  hf: number;
  hg: number;
  vf: number;
  vg: number;
  uf: number;
  ug: number;
}

const _sat: SatProps = { p: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0, uf: 0, ug: 0 };

/** Sättigungseigenschaften bei Druck p (MPa). Optional in ein bestehendes Objekt schreiben. */
export function satP(p: number, out: SatProps = { ..._sat }): SatProps {
  if (!built) buildTables();
  const pc = Math.min(Math.max(p, P_MIN), P_MAX);
  const x = (Math.log(pc) - LNP0) / DLNP;
  const i = Math.min(NS - 2, Math.max(0, Math.floor(x)));
  const f = x - i;
  const g = 1 - f;
  out.p = p;
  out.T = S_T[i] * g + S_T[i + 1] * f;
  out.hf = S_HF[i] * g + S_HF[i + 1] * f;
  out.hg = S_HG[i] * g + S_HG[i + 1] * f;
  out.vf = S_VF[i] * g + S_VF[i + 1] * f;
  out.vg = S_VG[i] * g + S_VG[i + 1] * f;
  out.uf = S_UF[i] * g + S_UF[i + 1] * f;
  out.ug = S_UG[i] * g + S_UG[i + 1] * f;
  return out;
}

/** Sättigungstemperatur (°C) bei p (MPa) – exakt (Region 4) */
export function tSatC(p: number): number {
  return tsat(Math.min(Math.max(p, P_MIN), 22.06)) - K0;
}
/** Sättigungsdruck (MPa) bei T (°C) – exakt (Region 4) */
export function pSatMPa(T: number): number {
  return psat(Math.min(Math.max(T + K0, 273.16), 647.09));
}

function liqIdx(p: number, h: number): { k: number; fp: number; fh: number } {
  const xp = (Math.min(Math.max(p, LP0), LP1) - LP0) / DLP;
  const xh = (Math.min(Math.max(h, LH0), LH1) - LH0) / DLH;
  const i = Math.min(NLP - 2, Math.floor(xp));
  const j = Math.min(NLH - 2, Math.floor(xh));
  return { k: i * NLH + j, fp: xp - i, fh: xh - j };
}

function bilin(arr: Float64Array, k: number, fp: number, fh: number, stride: number): number {
  return (arr[k] * (1 - fh) + arr[k + 1] * fh) * (1 - fp) + (arr[k + stride] * (1 - fh) + arr[k + stride + 1] * fh) * fp;
}

/** Flüssigkeit (unterkühlt, auch leicht metastabil): T (°C) aus p, h */
export function liquidT(p: number, h: number): number {
  if (!built) buildTables();
  const { k, fp, fh } = liqIdx(p, h);
  return bilin(L_T, k, fp, fh, NLH);
}
/** Flüssigkeit: spezifisches Volumen aus p, h */
export function liquidV(p: number, h: number): number {
  if (!built) buildTables();
  const { k, fp, fh } = liqIdx(p, h);
  return bilin(L_V, k, fp, fh, NLH);
}
/** Flüssigkeit: c_p (kJ/kg/K) aus p, h */
export function liquidCp(p: number, h: number): number {
  if (!built) buildTables();
  const { k, fp, fh } = liqIdx(p, h);
  return bilin(L_CP, k, fp, fh, NLH);
}

/** Flüssigkeit: h (kJ/kg) aus p (MPa), T (°C) – exakt (Region 1, für Initialisierung) */
export function hLiquid(p: number, T: number): number {
  return region1(Math.max(p, psat(T + K0) + 1e-6), T + K0).h;
}

function vapIdx(p: number, dh: number): { k: number; fp: number; fh: number } {
  const xp = (Math.log(Math.min(Math.max(p, 0.001), P_MAX)) - VLP0) / DVLP;
  const xh = Math.min(Math.max(dh, 0), (NVH - 1) * DVH) / DVH;
  const i = Math.min(NVP - 2, Math.floor(xp));
  const j = Math.min(NVH - 2, Math.floor(xh));
  return { k: i * NVH + j, fp: xp - i, fh: xh - j };
}

export interface WaterState {
  /** Temperatur °C */
  T: number;
  /** spezifisches Volumen m³/kg */
  v: number;
  /** Dichte kg/m³ */
  rho: number;
  /** Gleichgewichts-Dampfgehalt (kann < 0 bzw. > 1 sein: unterkühlt / überhitzt) */
  xe: number;
  /** Dampfvolumenanteil 0..1 (homogen) */
  alpha: number;
}

const _s = { ..._sat };

/** Zustand aus (p, h) im homogenen Gleichgewicht. */
export function state(p: number, h: number, out: WaterState = { T: 0, v: 0, rho: 0, xe: 0, alpha: 0 }): WaterState {
  const s = satP(p, _s);
  const hfg = s.hg - s.hf;
  const xe = (h - s.hf) / hfg;
  out.xe = xe;
  if (xe <= 0) {
    out.T = Math.min(liquidT(p, h), s.T);
    out.v = liquidV(p, h);
    out.alpha = 0;
  } else if (xe < 1) {
    out.T = s.T;
    out.v = s.vf + xe * (s.vg - s.vf);
    out.alpha = (xe * s.vg) / out.v;
  } else {
    if (!built) buildTables();
    const dh = h - s.hg;
    const { k, fp, fh } = vapIdx(p, dh);
    out.T = Math.max(s.T, bilin(V_T, k, fp, fh, NVH));
    out.v = bilin(V_V, k, fp, fh, NVH);
    out.alpha = 1;
    // jenseits der Tabelle (≈ 1 500 kJ/kg Überhitzung, z. B. freigelegter Kern): ideales Gas, c_p ≈ 2,4 kJ/(kg·K)
    const over = dh - (NVH - 1) * DVH;
    if (over > 0) {
      const t1 = out.T + over / 2.4;
      out.v *= (t1 + K0) / (out.T + K0);
      out.T = t1;
    }
  }
  out.rho = 1 / out.v;
  return out;
}

// ---------------- Transportgrößen (einfache Fits, ausreichend für Wärmeübergang) ----------------

/** dynamische Viskosität Flüssigkeit (Pa·s), Vogel-Ansatz, ±10 % bis 340 °C */
export function muLiquid(T: number): number {
  return 2.414e-5 * Math.pow(10, 247.8 / (Math.max(T, 1) + K0 - 140));
}
const KT = [0, 50, 100, 150, 200, 250, 300, 320, 340, 360, 380];
const KL = [0.561, 0.643, 0.679, 0.684, 0.665, 0.62, 0.56, 0.525, 0.475, 0.41, 0.3];
/** Wärmeleitfähigkeit Flüssigkeit (W/m/K), Hochdruck-Näherung (Tabelle) */
export function kLiquid(T: number): number {
  const t = Math.min(Math.max(T, 0), 380);
  let i = 0;
  while (i < KT.length - 2 && t > KT[i + 1]) i++;
  const f = (t - KT[i]) / (KT[i + 1] - KT[i]);
  return KL[i] + (KL[i + 1] - KL[i]) * f;
}
/** Dampf: Viskosität (Pa·s) und Wärmeleitfähigkeit (W/m/K), grobe Näherung */
export function muSteam(T: number): number {
  return 1.0e-5 + 3.6e-8 * T;
}
export function kSteam(T: number): number {
  return 0.025 + 1.4e-4 * T;
}
