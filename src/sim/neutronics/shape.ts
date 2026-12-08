import { ASSEMBLIES, NEIGHBORS, N_ASSEMBLIES, RODS } from '../core/coreLayout';

/**
 * Leistungsform per Synthese aus axialer 1D- und radialer 2D-Ein-Gruppen-Diffusion (quasistatisch):
 *
 *   −D·∇²φ + Σ_a·φ = (1/k)·νΣ_f·(1 + δρ_lokal)·φ
 *
 * Lokale Reaktivitätsstörungen δρ (Stäbe, Xenon, Moderator, Doppler, Abbrand) verformen die Verteilung.
 * Potenziteration mit Warmstart (die Form wird zeitlich glatt nachgeführt). Ergebnis: Leistung je Knoten
 * bzw. Brennelement, normiert auf Mittelwert 1. Die Amplitude kommt aus der Punktkinetik.
 */

// ---------- axial ----------
const AX_D = 1.3; // cm
const AX_SIGA = 0.02; // cm⁻¹  (Migrationsfläche M² = D/Σ_a ≈ 65 cm²)
const AX_EXTRAP = 12; // cm   Extrapolationslänge inkl. Reflektorersparnis

let axN = 0;
let axA = new Float64Array(0);
let axB = axA;
let axC = axA;
let axD = axA;
let axX = axA;
let axCp = axA;
let axDp = axA;
function ensureAx(n: number): void {
  if (axN === n) return;
  axN = n;
  axA = new Float64Array(n);
  axB = new Float64Array(n);
  axC = new Float64Array(n);
  axD = new Float64Array(n);
  axX = new Float64Array(n);
  axCp = new Float64Array(n);
  axDp = new Float64Array(n);
}

/**
 * Axiale Formfunktion. phi: Warmstart/Ergebnis (Fluss), power: Leistung je Knoten (Mittel 1),
 * drho: lokale Störung je Knoten (unten → oben). Gibt den Eigenwert k zurück (k0: Startwert).
 */
export function solveAxial(phi: Float64Array, power: Float64Array, drho: Float64Array, heightCm: number, k0: number, iterations: number): number {
  const n = phi.length;
  ensureAx(n);
  const h = heightCm / n;
  const dh2 = AX_D / (h * h);
  const bnd = AX_D / (h * (h / 2 + AX_EXTRAP));
  for (let j = 0; j < n; j++) {
    axA[j] = j > 0 ? -dh2 : 0;
    axC[j] = j < n - 1 ? -dh2 : 0;
    axB[j] = AX_SIGA + (j > 0 ? dh2 : bnd) + (j < n - 1 ? dh2 : bnd);
  }
  const nuSf = AX_SIGA;
  let k = k0;
  for (let it = 0; it < iterations; it++) {
    let fOld = 0;
    for (let j = 0; j < n; j++) {
      const f = nuSf * (1 + drho[j]) * phi[j];
      axD[j] = f / k;
      fOld += f;
    }
    axCp[0] = axC[0] / axB[0];
    axDp[0] = axD[0] / axB[0];
    for (let j = 1; j < n; j++) {
      const m = axB[j] - axA[j] * axCp[j - 1];
      axCp[j] = axC[j] / m;
      axDp[j] = (axD[j] - axA[j] * axDp[j - 1]) / m;
    }
    axX[n - 1] = axDp[n - 1];
    for (let j = n - 2; j >= 0; j--) axX[j] = axDp[j] - axCp[j] * axX[j + 1];
    let fNew = 0;
    let m = 0;
    for (let j = 0; j < n; j++) {
      fNew += nuSf * (1 + drho[j]) * axX[j];
      m = Math.max(m, axX[j]);
    }
    k *= fNew / fOld;
    for (let j = 0; j < n; j++) phi[j] = axX[j] / m;
  }
  for (let j = 0; j < n; j++) power[j] = (1 + drho[j]) * phi[j];
  normalize(power);
  return k;
}

// ---------- radial ----------
const RAD_D = 1.3;
const RAD_SIGA = 0.02;
const RAD_H = 23; // cm (BE-Teilung)
const RAD_EXTRAP = 14; // cm (Reflektor)
const RAD_DIAG = new Float64Array(N_ASSEMBLIES);
(() => {
  const dh2 = RAD_D / (RAD_H * RAD_H);
  const bnd = RAD_D / (RAD_H * (RAD_H / 2 + RAD_EXTRAP));
  for (let i = 0; i < N_ASSEMBLIES; i++) {
    let d = RAD_SIGA;
    for (let q = 0; q < 4; q++) d += NEIGHBORS[i * 4 + q] >= 0 ? dh2 : bnd;
    RAD_DIAG[i] = d;
  }
})();
const radSrc = new Float64Array(N_ASSEMBLIES);

/** Radiale Form auf den 193 BE (Gauß-Seidel-Potenziteration) */
export function solveRadial(phi: Float64Array, power: Float64Array, drho: Float64Array, k0: number, outer: number, inner = 3): number {
  const dh2 = RAD_D / (RAD_H * RAD_H);
  const nuSf = RAD_SIGA;
  let k = k0;
  for (let it = 0; it < outer; it++) {
    let fOld = 0;
    for (let i = 0; i < N_ASSEMBLIES; i++) {
      const f = nuSf * (1 + drho[i]) * phi[i];
      radSrc[i] = f / k;
      fOld += f;
    }
    for (let s = 0; s < inner; s++) {
      for (let i = 0; i < N_ASSEMBLIES; i++) {
        let sum = radSrc[i];
        for (let q = 0; q < 4; q++) {
          const nb = NEIGHBORS[i * 4 + q];
          if (nb >= 0) sum += dh2 * phi[nb];
        }
        phi[i] = sum / RAD_DIAG[i];
      }
    }
    let fNew = 0;
    let m = 0;
    for (let i = 0; i < N_ASSEMBLIES; i++) {
      fNew += nuSf * (1 + drho[i]) * phi[i];
      m = Math.max(m, phi[i]);
    }
    k *= fNew / fOld;
    for (let i = 0; i < N_ASSEMBLIES; i++) phi[i] /= m;
  }
  for (let i = 0; i < N_ASSEMBLIES; i++) power[i] = (1 + drho[i]) * phi[i];
  normalize(power);
  return k;
}

export function initRadialPhi(phi: Float64Array): void {
  for (const a of ASSEMBLIES) phi[a.index] = Math.cos(Math.min(a.r / 8.6, 1) * (Math.PI / 2)) + 0.05;
}
export function initAxialPhi(phi: Float64Array): void {
  const n = phi.length;
  for (let j = 0; j < n; j++) phi[j] = Math.sin((Math.PI * (j + 0.5)) / n) + 0.05;
}

export function normalize(a: Float64Array): void {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  const f = s > 0 ? a.length / s : 1;
  for (let i = 0; i < a.length; i++) a[i] *= f;
}

/**
 * Anfangs-Abbrandverteilung (MWd/tSM) für ein Low-Leakage-Beladeschema (fiktiv):
 * Rand: zweifach abgebrannte BE; innen Schachbrett aus frischen und einfach abgebrannten BE.
 */
export function initialAssemblyBurnup(out: Float64Array): void {
  for (const a of ASSEMBLIES) {
    if (a.r > 6.1) out[a.index] = 36000;
    else if ((Math.abs(a.dx) + Math.abs(a.dy)) % 2 === 0) out[a.index] = a.r < 1 ? 30000 : 0;
    else out[a.index] = 19000;
  }
}

/**
 * Lokale Multiplikations-Störung eines BE aus seinem Abbrand (absolut, Bezug ≈ 18.000 MWd/t).
 * Frische BE enthalten abbrennbare Absorber (Gd), daher geringerer Überschuss als ohne.
 */
export function burnupDrho(bMWdT: number): number {
  return 0.05 - 0.0028 * (bMWdT / 1000);
}

/** Anteil des axialen Knotens j (0 = unten), der von einem Stab mit Einfahrgrad z bedeckt ist */
export function nodeCover(z: number, j: number, nz: number): number {
  const covered = z * nz;
  const fromTop = nz - 1 - j;
  return Math.min(Math.max(covered - fromTop, 0), 1);
}

/** Effektiver (axial leistungsgewichteter) Stab-Einfahrgrad je BE, 0 ohne Steuerelement */
export function assemblyRodFraction(insertion: Float64Array, axialPower: Float64Array, out: Float64Array): void {
  const nz = axialPower.length;
  let tot = 0;
  for (let j = 0; j < nz; j++) tot += axialPower[j];
  out.fill(0);
  for (const r of RODS) {
    let w = 0;
    for (let j = 0; j < nz; j++) w += nodeCover(insertion[r.rod], j, nz) * axialPower[j];
    out[r.assembly] = w / tot;
  }
}
