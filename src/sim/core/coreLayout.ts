/**
 * Kernraster: 193 Brennelemente in einem 15×15-Quadratgitter ohne Ecken.
 * Zeilenbreiten 7, 11, 13, 13, 15×7, 13, 13, 11, 7 (Summe 193).
 * Positionen in Gitterkoordinaten (dx, dy) relativ zur Kernmitte, −7 … +7.
 *
 * 61 Steuerelement-Positionen mit 8-facher Symmetrie (fiktive, aber plausible Anordnung).
 */

export const ROW_WIDTHS = [7, 11, 13, 13, 15, 15, 15, 15, 15, 15, 15, 13, 13, 11, 7] as const;
export const N_ASSEMBLIES = 193;
/** BE-Rastermaß (m) – 18×18-BE */
export const ASSEMBLY_PITCH = 0.23;

export interface AssemblyPos {
  index: number;
  dx: number;
  dy: number;
  /** Quadrant 0..3 (für Schieflast-Anzeige) */
  quadrant: number;
  /** radialer Abstand in Rastereinheiten */
  r: number;
}

export const ASSEMBLIES: AssemblyPos[] = (() => {
  const list: AssemblyPos[] = [];
  let index = 0;
  for (let row = 0; row < 15; row++) {
    const w = ROW_WIDTHS[row];
    const dy = row - 7;
    for (let c = 0; c < w; c++) {
      const dx = c - (w - 1) / 2;
      const quadrant = dx >= 0 ? (dy < 0 ? 0 : 3) : dy < 0 ? 1 : 2;
      list.push({ index: index++, dx, dy, quadrant, r: Math.hypot(dx, dy) });
    }
  }
  return list;
})();

/** Schnellzugriff: Index aus (dx, dy), −1 wenn außerhalb */
const GRID: Int16Array = (() => {
  const g = new Int16Array(15 * 15).fill(-1);
  for (const a of ASSEMBLIES) g[(a.dy + 7) * 15 + (a.dx + 7)] = a.index;
  return g;
})();
export function assemblyAt(dx: number, dy: number): number {
  if (dx < -7 || dx > 7 || dy < -7 || dy > 7) return -1;
  return GRID[(dy + 7) * 15 + (dx + 7)];
}

/** Nachbarn (N, S, W, O); −1 = Reflektor */
export const NEIGHBORS: Int16Array = (() => {
  const n = new Int16Array(N_ASSEMBLIES * 4);
  for (const a of ASSEMBLIES) {
    n[a.index * 4] = assemblyAt(a.dx, a.dy - 1);
    n[a.index * 4 + 1] = assemblyAt(a.dx, a.dy + 1);
    n[a.index * 4 + 2] = assemblyAt(a.dx - 1, a.dy);
    n[a.index * 4 + 3] = assemblyAt(a.dx + 1, a.dy);
  }
  return n;
})();

export type BankId = 'D' | 'L' | 'S1' | 'S2' | 'S3' | 'S4';
export const BANK_IDS: BankId[] = ['D', 'L', 'S1', 'S2', 'S3', 'S4'];

/** Symmetrie-Orbits → Bank. Siehe docs/SOURCES.md: Bankeinteilung fiktiv. */
const ORBITS: { seed: [number, number]; bank: BankId }[] = [
  { seed: [0, 0], bank: 'D' },
  { seed: [2, 2], bank: 'D' },
  { seed: [4, 0], bank: 'D' },
  { seed: [2, 0], bank: 'L' },
  { seed: [4, 4], bank: 'L' },
  { seed: [2, 4], bank: 'S1' },
  { seed: [3, 3], bank: 'S1' },
  { seed: [2, 6], bank: 'S2' },
  { seed: [7, 0], bank: 'S2' },
  { seed: [4, 6], bank: 'S3' },
  { seed: [6, 0], bank: 'S3' },
  { seed: [1, 5], bank: 'S4' },
];

export interface RodPos {
  /** Index des Steuerelements 0..60 */
  rod: number;
  /** BE-Index, in dem das Steuerelement sitzt */
  assembly: number;
  dx: number;
  dy: number;
  bank: BankId;
  /** Gruppe innerhalb der Bank (für Einzel-/Gruppenfahrt): Quadrant */
  group: number;
  /** Bezeichnung wie „D-03“ */
  name: string;
}

export const RODS: RodPos[] = (() => {
  const seen = new Set<string>();
  const list: RodPos[] = [];
  const bankCount: Record<string, number> = {};
  for (const o of ORBITS) {
    const [a, b] = o.seed;
    const cand: [number, number][] = [];
    for (const [x, y] of [
      [a, b],
      [b, a],
      [-a, b],
      [-b, a],
      [a, -b],
      [b, -a],
      [-a, -b],
      [-b, -a],
    ] as [number, number][]) {
      const key = `${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      cand.push([x, y]);
    }
    for (const [x, y] of cand) {
      const asm = assemblyAt(x, y);
      if (asm < 0) throw new Error(`rod outside core ${x},${y}`);
      bankCount[o.bank] = (bankCount[o.bank] ?? 0) + 1;
      const quadrant = x >= 0 ? (y < 0 ? 0 : 3) : y < 0 ? 1 : 2;
      list.push({
        rod: list.length,
        assembly: asm,
        dx: x,
        dy: y,
        bank: o.bank,
        group: x === 0 && y === 0 ? 0 : quadrant,
        name: `${o.bank}-${String(bankCount[o.bank]).padStart(2, '0')}`,
      });
    }
  }
  if (list.length !== 61) throw new Error(`expected 61 rods, got ${list.length}`);
  return list;
})();

/** Für jedes BE: Index des Steuerelements oder −1 */
export const ROD_OF_ASSEMBLY: Int16Array = (() => {
  const a = new Int16Array(N_ASSEMBLIES).fill(-1);
  for (const r of RODS) a[r.assembly] = r.rod;
  return a;
})();

export const BANK_RODS: Record<BankId, number[]> = (() => {
  const m = { D: [], L: [], S1: [], S2: [], S3: [], S4: [] } as Record<BankId, number[]>;
  for (const r of RODS) m[r.bank].push(r.rod);
  return m;
})();
