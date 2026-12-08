/**
 * IAPWS-IF97 – Industrie-Formulierung 1997 für die thermodynamischen Eigenschaften von Wasser und Dampf.
 * Quelle: IAPWS, „Revised Release on the IAPWS Industrial Formulation 1997 …“ (2007).
 *
 * Implementiert: Region 1 (Flüssigkeit, Fundamentalgleichung g(p,T) + Rückwärtsgleichung T(p,h)),
 * Region 2 (Dampf, g(p,T)), Region 4 (Sättigungslinie p_s(T), T_s(p)).
 * Nicht implementiert: Region 3 (nahe kritischem Punkt) und Region 5 (> 1073 K).
 *
 * Einheiten: p in MPa, T in K, h/u in kJ/kg, s/cp in kJ/(kg·K), v in m³/kg, w in m/s.
 */

export const R_SPEC = 0.461526; // kJ/(kg·K), spezifische Gaskonstante Wasser
export const T_CRIT = 647.096; // K
export const P_CRIT = 22.064; // MPa

export interface Props {
  v: number;
  h: number;
  u: number;
  s: number;
  cp: number;
  w: number;
}

// ---------------- Region 1 ----------------
const R1_I = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 8, 8, 21, 23, 29, 30, 31, 32];
const R1_J = [-2, -1, 0, 1, 2, 3, 4, 5, -9, -7, -1, 0, 1, 3, -3, 0, 1, 3, 17, -4, 0, 6, -5, -2, 10, -8, -11, -6, -29, -31, -38, -39, -40, -41];
const R1_N = [
  0.14632971213167, -0.84548187169114, -0.3756360367204e1, 0.33855169168385e1, -0.95791963387872, 0.15772038513228, -0.16616417199501e-1, 0.81214629983568e-3,
  0.28319080123804e-3, -0.60706301565874e-3, -0.18990068218419e-1, -0.32529748770505e-1, -0.21841717175414e-1, -0.5283835796993e-4, -0.47184321073267e-3,
  -0.30001780793026e-3, 0.47661393906987e-4, -0.44141845330846e-5, -0.72694996297594e-15, -0.31679644845054e-4, -0.28270797985312e-5, -0.85205128120103e-9,
  -0.22425281908e-5, -0.65171222895601e-6, -0.14341729937924e-12, -0.40516996860117e-6, -0.12734301741641e-8, -0.17424871230634e-9, -0.68762131295531e-18,
  0.14478307828521e-19, 0.26335781662795e-22, -0.11947622640071e-22, 0.18228094581404e-23, -0.93537087292458e-25,
];

/** Region 1: Eigenschaften aus g(p,T). */
export function region1(p: number, T: number): Props {
  const pi = p / 16.53;
  const tau = 1386 / T;
  const a = 7.1 - pi;
  const b = tau - 1.222;
  let g = 0;
  let gp = 0;
  let gpp = 0;
  let gt = 0;
  let gtt = 0;
  let gpt = 0;
  for (let i = 0; i < 34; i++) {
    const I = R1_I[i];
    const J = R1_J[i];
    const n = R1_N[i];
    const aI = Math.pow(a, I);
    const bJ = Math.pow(b, J);
    g += n * aI * bJ;
    const aI1 = I > 0 ? Math.pow(a, I - 1) : 0;
    const bJ1 = Math.pow(b, J - 1);
    gp += -n * I * aI1 * bJ;
    gpp += I > 1 ? n * I * (I - 1) * Math.pow(a, I - 2) * bJ : 0;
    gt += n * aI * J * bJ1;
    gtt += n * aI * J * (J - 1) * Math.pow(b, J - 2);
    gpt += -n * I * aI1 * J * bJ1;
  }
  const RT = R_SPEC * T;
  const v = ((pi * gp * RT) / p) * 1e-3;
  const h = RT * tau * gt;
  const u = RT * (tau * gt - pi * gp);
  const s = R_SPEC * (tau * gt - g);
  const cp = -R_SPEC * tau * tau * gtt;
  const w2 = (RT * 1e3 * gp * gp) / ((gp - tau * gpt) ** 2 / (tau * tau * gtt) - gpp);
  return { v, h, u, s, cp, w: Math.sqrt(Math.max(0, w2)) };
}

const R1B_I = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2, 2, 3, 3, 4, 5, 6];
const R1B_J = [0, 1, 2, 6, 22, 32, 0, 1, 2, 3, 4, 10, 32, 10, 32, 10, 32, 32, 32, 32];
const R1B_N = [
  -0.23872489924521e3, 0.40421188637945e3, 0.11349746881718e3, -0.58457616048039e1, -0.1528548241314e-3, -0.10866707695377e-5, -0.13391744872602e2,
  0.43211039183559e2, -0.54010067170506e2, 0.30535892203916e2, -0.65964749423638e1, 0.93965400878363e-2, 0.1157364750534e-6, -0.25858641282073e-4,
  -0.40644363084799e-8, 0.66456186191635e-7, 0.80670734103027e-10, -0.93477771213947e-12, 0.58265442020601e-14, -0.15020185953503e-16,
];

/** Region 1 Rückwärtsgleichung T(p,h) (Genauigkeit ≈ 25 mK). */
export function region1_T_ph(p: number, h: number): number {
  const eta1 = h / 2500 + 1;
  let T = 0;
  for (let i = 0; i < 20; i++) T += R1B_N[i] * Math.pow(p, R1B_I[i]) * Math.pow(eta1, R1B_J[i]);
  return T;
}

/** Region 1: T(p,h) mit Newton-Nachiteration auf der Fundamentalgleichung (Rundungsgenauigkeit). */
export function region1_T_ph_exact(p: number, h: number): number {
  let T = region1_T_ph(p, h);
  for (let k = 0; k < 3; k++) {
    const r = region1(p, T);
    T -= (r.h - h) / r.cp;
  }
  return T;
}

// ---------------- Region 2 ----------------
const R2_J0 = [0, 1, -5, -4, -3, -2, -1, 2, 3];
const R2_N0 = [-0.96927686500217e1, 0.10086655968018e2, -0.5608791128302e-2, 0.71452738081455e-1, -0.40710498223928, 0.14240819171444e1, -0.4383951131945e1, -0.28408632460772, 0.21268463753307e-1];
const R2_I = [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 5, 6, 6, 6, 7, 7, 7, 8, 8, 9, 10, 10, 10, 16, 16, 18, 20, 20, 20, 21, 22, 23, 24, 24, 24];
const R2_J = [0, 1, 2, 3, 6, 1, 2, 4, 7, 36, 0, 1, 3, 6, 35, 1, 2, 3, 7, 3, 16, 35, 0, 11, 25, 8, 36, 13, 4, 10, 14, 29, 50, 57, 20, 35, 48, 21, 53, 39, 26, 40, 58];
const R2_N = [
  -0.17731742473213e-2, -0.17834862292358e-1, -0.45996013696365e-1, -0.57581259083432e-1, -0.5032527872793e-1, -0.33032641670203e-4, -0.18948987516315e-3,
  -0.39392777243355e-2, -0.43797295650573e-1, -0.26674547914087e-4, 0.20481737692309e-7, 0.43870667284435e-6, -0.3227767723857e-4, -0.15033924542148e-2,
  -0.40668253562649e-1, -0.78847309559367e-9, 0.12790717852285e-7, 0.48225372718507e-6, 0.22922076337661e-5, -0.16714766451061e-10, -0.21171472321355e-2,
  -0.23895741934104e2, -0.5905956432427e-17, -0.12621808899101e-5, -0.38946842435739e-1, 0.11256211360459e-10, -0.82311340897998e1, 0.19809712802088e-7,
  0.10406965210174e-18, -0.10234747095929e-12, -0.10018179379511e-8, -0.80882908646985e-10, 0.10693031879409, -0.33662250574171, 0.89185845355421e-24,
  0.30629316876232e-12, -0.42002467698208e-5, -0.59056029685639e-25, 0.37826947613457e-5, -0.12768608934681e-14, 0.73087610595061e-28, 0.55414715350778e-16,
  -0.9436970724121e-6,
];

/** Region 2: Eigenschaften aus g(p,T) (auch metastabil unterhalb der Sättigung verwendbar). */
export function region2(p: number, T: number): Props {
  const pi = p;
  const tau = 540 / T;
  // Idealgasanteil
  let g0 = Math.log(pi);
  let g0t = 0;
  let g0tt = 0;
  for (let i = 0; i < 9; i++) {
    const J = R2_J0[i];
    const n = R2_N0[i];
    g0 += n * Math.pow(tau, J);
    g0t += n * J * Math.pow(tau, J - 1);
    g0tt += n * J * (J - 1) * Math.pow(tau, J - 2);
  }
  const g0p = 1 / pi;
  // Realanteil
  const b = tau - 0.5;
  let gr = 0;
  let grp = 0;
  let grpp = 0;
  let grt = 0;
  let grtt = 0;
  let grpt = 0;
  for (let i = 0; i < 43; i++) {
    const I = R2_I[i];
    const J = R2_J[i];
    const n = R2_N[i];
    const pI = Math.pow(pi, I);
    const pI1 = Math.pow(pi, I - 1);
    const bJ = Math.pow(b, J);
    const bJ1 = J > 0 ? Math.pow(b, J - 1) : 0;
    gr += n * pI * bJ;
    grp += n * I * pI1 * bJ;
    grpp += n * I * (I - 1) * Math.pow(pi, I - 2) * bJ;
    grt += n * pI * J * bJ1;
    grtt += J > 1 ? n * pI * J * (J - 1) * Math.pow(b, J - 2) : 0;
    grpt += n * I * pI1 * J * bJ1;
  }
  const RT = R_SPEC * T;
  const gp = g0p + grp;
  const v = ((pi * gp * RT) / p) * 1e-3;
  const h = RT * tau * (g0t + grt);
  const u = RT * (tau * (g0t + grt) - pi * gp);
  const s = R_SPEC * (tau * (g0t + grt) - (g0 + gr));
  const cp = -R_SPEC * tau * tau * (g0tt + grtt);
  const num = 1 + 2 * pi * grp + pi * pi * grp * grp;
  const den = 1 - pi * pi * grpp + (1 + pi * grp - tau * pi * grpt) ** 2 / (tau * tau * (g0tt + grtt));
  const w2 = (RT * 1e3 * num) / den;
  return { v, h, u, s, cp, w: Math.sqrt(Math.max(0, w2)) };
}

/** Region 2: T(p,h) per Newton (nur für Tabellenaufbau). */
export function region2_T_ph(p: number, h: number, Tguess = 600): number {
  let T = Tguess;
  for (let k = 0; k < 30; k++) {
    const r = region2(p, T);
    const dT = (r.h - h) / r.cp;
    T -= dT;
    if (Math.abs(dT) < 1e-7) break;
  }
  return T;
}

// ---------------- Region 4 ----------------
const R4 = [
  0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.1202082470247e5, -0.32325550322333e7, 0.1491510861353e2, -0.48232657361591e4, 0.40511340542057e6,
  -0.23855557567849, 0.65017534844798e3,
];

/** Sättigungsdruck p_s(T) in MPa, 273.15 K ≤ T ≤ 647.096 K. */
export function psat(T: number): number {
  const th = T + R4[8] / (T - R4[9]);
  const A = th * th + R4[0] * th + R4[1];
  const B = R4[2] * th * th + R4[3] * th + R4[4];
  const C = R4[5] * th * th + R4[6] * th + R4[7];
  return Math.pow((2 * C) / (-B + Math.sqrt(B * B - 4 * A * C)), 4);
}

/** Sättigungstemperatur T_s(p) in K, 611.213 Pa ≤ p ≤ 22.064 MPa. */
export function tsat(p: number): number {
  const beta = Math.pow(p, 0.25);
  const E = beta * beta + R4[2] * beta + R4[5];
  const F = R4[0] * beta * beta + R4[3] * beta + R4[6];
  const G = R4[1] * beta * beta + R4[4] * beta + R4[7];
  const D = (2 * G) / (-F - Math.sqrt(F * F - 4 * E * G));
  return (R4[9] + D - Math.sqrt((R4[9] + D) ** 2 - 4 * (R4[8] + R4[9] * D))) / 2;
}
