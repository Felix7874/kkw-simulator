/**
 * Numerische Hilfsfunktionen (allokationsfrei, deterministisch).
 */

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

/** Erste Ordnung, exakt diskretisiert: y → y + (u − y)·(1 − e^(−dt/τ)) */
export function lag(y: number, u: number, tau: number, dt: number): number {
  if (tau <= 0) return u;
  return u + (y - u) * Math.exp(-dt / tau);
}

/** Ratenbegrenzung: y bewegt sich höchstens mit rate (Einheit/s) auf u zu */
export function rateLimit(y: number, u: number, rate: number, dt: number): number {
  const d = u - y;
  const m = rate * dt;
  return d > m ? y + m : d < -m ? y - m : u;
}

/**
 * Nullstelle einer monoton fallenden Funktion f im Intervall [lo, hi].
 * Klammerung ausgehend von x0 mit wachsender Schrittweite, danach Illinois-Regula-falsi.
 * Liegt keine Nullstelle im Intervall, wird der passende Rand zurückgegeben.
 */
export function rootDecreasing(f: (x: number) => number, x0: number, step: number, lo: number, hi: number, tol: number, maxIt = 80): number {
  let a = clamp(x0, lo, hi);
  let fa = f(a);
  if (fa === 0) return a;
  let b: number;
  let fb: number;
  let s = step;
  if (fa > 0) {
    // Nullstelle oberhalb von a
    for (;;) {
      b = Math.min(a + s, hi);
      fb = f(b);
      if (fb <= 0) break;
      if (b >= hi) return hi;
      a = b;
      fa = fb;
      s *= 2;
    }
  } else {
    // Nullstelle unterhalb: a wird oberer Rand
    b = a;
    fb = fa;
    for (;;) {
      a = Math.max(b - s, lo);
      fa = f(a);
      if (fa >= 0) break;
      if (a <= lo) return lo;
      b = a;
      fb = fa;
      s *= 2;
    }
  }
  // fa ≥ 0 ≥ fb, a < b
  let side = 0;
  let x = a;
  for (let it = 0; it < maxIt; it++) {
    x = (a * fb - b * fa) / (fb - fa);
    if (!(x > a && x < b)) x = 0.5 * (a + b);
    const fx = f(x);
    if (Math.abs(b - a) < tol || fx === 0) break;
    if (fx > 0) {
      a = x;
      fa = fx;
      if (side === 1) fb *= 0.5;
      side = 1;
    } else {
      b = x;
      fb = fx;
      if (side === -1) fa *= 0.5;
      side = -1;
    }
  }
  return x;
}

/** Deterministischer Pseudozufall (Mulberry32) – für Rauschen in Messwerten und Szenarien */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
