import * as THREE from 'three';

/**
 * Prozedurale Texturen (keine externen Assets → keine Lizenzfragen).
 * Jede Funktion erzeugt Höhen-/Farbfelder in Float32Arrays und daraus
 * Albedo-, Normal- und Roughness-Texturen.
 */

// ---------- Rauschen ----------
function hash2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** Kachelbares Value-Noise (Periode = period Zellen). */
function valueNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Fraktales Rauschen (fBm), kachelbar. */
function fbm(x: number, y: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(x * f, y * f, p, seed + o * 17);
    norm += amp;
    amp *= 0.5;
    f *= 2;
    p *= 2;
  }
  return sum / norm;
}

interface Field {
  size: number;
  height: Float32Array; // 0..1
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
  rough: Float32Array;
  alpha?: Float32Array;
}

function newField(size: number): Field {
  const n = size * size;
  return {
    size,
    height: new Float32Array(n),
    r: new Float32Array(n),
    g: new Float32Array(n),
    b: new Float32Array(n),
    rough: new Float32Array(n),
  };
}

function toCanvasTexture(size: number, fill: (data: Uint8ClampedArray) => void, srgb: boolean): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  fill(img.data);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export interface PbrSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  alphaMap?: THREE.Texture;
}

function fieldToPbr(f: Field, normalStrength: number): PbrSet {
  const s = f.size;
  const map = toCanvasTexture(
    s,
    (d) => {
      for (let i = 0; i < s * s; i++) {
        d[i * 4] = f.r[i] * 255;
        d[i * 4 + 1] = f.g[i] * 255;
        d[i * 4 + 2] = f.b[i] * 255;
        d[i * 4 + 3] = 255;
      }
    },
    true,
  );
  const normalMap = toCanvasTexture(
    s,
    (d) => {
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const i = y * s + x;
          const l = f.height[y * s + ((x - 1 + s) % s)];
          const r = f.height[y * s + ((x + 1) % s)];
          const u = f.height[((y - 1 + s) % s) * s + x];
          const dn = f.height[((y + 1) % s) * s + x];
          let nx = (l - r) * normalStrength;
          let ny = (dn - u) * normalStrength;
          let nz = 1;
          const len = Math.hypot(nx, ny, nz);
          nx /= len;
          ny /= len;
          nz /= len;
          d[i * 4] = (nx * 0.5 + 0.5) * 255;
          d[i * 4 + 1] = (ny * 0.5 + 0.5) * 255;
          d[i * 4 + 2] = (nz * 0.5 + 0.5) * 255;
          d[i * 4 + 3] = 255;
        }
      }
    },
    false,
  );
  const roughnessMap = toCanvasTexture(
    s,
    (d) => {
      for (let i = 0; i < s * s; i++) {
        const v = f.rough[i] * 255;
        // three.js liest Rauheit aus dem G-Kanal
        d[i * 4] = v;
        d[i * 4 + 1] = v;
        d[i * 4 + 2] = v;
        d[i * 4 + 3] = 255;
      }
    },
    false,
  );
  const set: PbrSet = { map, normalMap, roughnessMap };
  if (f.alpha) {
    const a = f.alpha;
    set.alphaMap = toCanvasTexture(
      s,
      (d) => {
        for (let i = 0; i < s * s; i++) {
          const v = a[i] * 255;
          d[i * 4] = v;
          d[i * 4 + 1] = v;
          d[i * 4 + 2] = v;
          d[i * 4 + 3] = 255;
        }
      },
      false,
    );
  }
  return set;
}

// ---------- Konkrete Muster ----------

/** Sichtbeton mit Schalungsfugen, Ankerlöchern, Flecken. */
export function concreteTexture(size: number, tint = [0.62, 0.61, 0.58], seed = 1): PbrSet {
  const f = newField(size);
  const panelX = 4; // Schalungstafeln pro Kachel
  const panelY = 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size;
      const v = y / size;
      const n = fbm(u * 8, v * 8, 8, 5, seed);
      const fine = valueNoise(u * 128, v * 128, 128, seed + 99);
      const stain = fbm(u * 3, v * 3, 3, 3, seed + 7);
      // Schalungsfugen
      const px = (u * panelX) % 1;
      const py = (v * panelY) % 1;
      const joint = px < 0.004 || px > 0.996 || py < 0.006 || py > 0.994 ? 1 : 0;
      // Ankerlöcher
      const hx = (u * panelX * 3) % 1;
      const hy = (v * panelY * 2) % 1;
      const hole = Math.hypot(hx - 0.5, hy - 0.5) < 0.025 ? 1 : 0;
      // Laufspuren (vertikal)
      const streak = Math.max(0, valueNoise(u * 64, v * 2, 64, seed + 3) - 0.6) * (0.5 + 0.5 * stain);
      let c = 0.92 + (n - 0.5) * 0.18 + (fine - 0.5) * 0.06 - stain * 0.12 - streak * 0.35 - joint * 0.25 - hole * 0.35;
      c = Math.max(0.2, Math.min(1.1, c));
      f.r[i] = Math.min(1, tint[0] * c);
      f.g[i] = Math.min(1, tint[1] * c);
      f.b[i] = Math.min(1, tint[2] * c);
      f.height[i] = n * 0.6 + fine * 0.4 - joint * 0.6 - hole * 0.8;
      f.rough[i] = 0.82 + (fine - 0.5) * 0.1 + joint * 0.1;
    }
  }
  return fieldToPbr(f, 2.2);
}

/** Gebürstetes / gewalztes Metall mit leichten Kratzern. */
export function metalTexture(size: number, base = [0.6, 0.62, 0.64], roughBase = 0.35, seed = 2): PbrSet {
  const f = newField(size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size;
      const v = y / size;
      const brush = valueNoise(u * 4, v * 256, 4, seed) * 0.5 + valueNoise(u * 8, v * 512, 8, seed + 1) * 0.5;
      const blotch = fbm(u * 4, v * 4, 4, 4, seed + 5);
      const scratch = Math.max(0, valueNoise(u * 256, v * 6, 256, seed + 9) - 0.93) * 8;
      const c = 0.9 + (brush - 0.5) * 0.12 + (blotch - 0.5) * 0.15 + scratch * 0.2;
      f.r[i] = base[0] * c;
      f.g[i] = base[1] * c;
      f.b[i] = base[2] * c;
      f.height[i] = brush * 0.3 + scratch * 0.2;
      f.rough[i] = Math.max(0.05, Math.min(1, roughBase + (blotch - 0.5) * 0.25 + (brush - 0.5) * 0.1 - scratch * 0.1));
    }
  }
  return fieldToPbr(f, 0.8);
}

/** Lackiertes Metall (Behälter, Rohrleitungen) mit Gebrauchsspuren. */
export function paintTexture(size: number, base: number[], seed = 3, wear = 0.5): PbrSet {
  const f = newField(size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size;
      const v = y / size;
      const n = fbm(u * 6, v * 6, 6, 5, seed);
      const orange = valueNoise(u * 160, v * 160, 160, seed + 4); // Orangenhaut
      const chip = fbm(u * 16, v * 16, 16, 4, seed + 11);
      const worn = chip > 1 - wear * 0.12 ? 1 : 0;
      const dirt = Math.max(0, fbm(u * 2, v * 2, 2, 3, seed + 6) - 0.55) * 1.5;
      const c = 0.95 + (n - 0.5) * 0.1 - dirt * 0.25;
      f.r[i] = worn ? 0.35 : base[0] * c;
      f.g[i] = worn ? 0.33 : base[1] * c;
      f.b[i] = worn ? 0.32 : base[2] * c;
      f.height[i] = orange * 0.15 + (worn ? -0.4 : 0);
      f.rough[i] = worn ? 0.6 : 0.42 + (n - 0.5) * 0.15 + dirt * 0.3;
    }
  }
  return fieldToPbr(f, 1.2);
}

/** Gitterrost (Pressrost) mit Alpha-Maske. */
export function gratingTexture(size: number): PbrSet {
  const f = newField(size);
  f.alpha = new Float32Array(size * size);
  const bars = 16; // Tragstäbe pro Kachel
  const cross = 8;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = (x / size) * bars;
      const v = (y / size) * cross;
      const bu = u % 1;
      const bv = v % 1;
      const onBar = bu < 0.14;
      const onCross = bv < 0.08;
      const solid = onBar || onCross;
      const n = valueNoise((x / size) * 64, (y / size) * 64, 64, 21);
      const c = 0.45 + n * 0.12;
      f.r[i] = c;
      f.g[i] = c * 0.98;
      f.b[i] = c * 0.92;
      f.height[i] = onBar ? 1 : onCross ? 0.7 : 0;
      f.rough[i] = 0.55 + n * 0.2;
      f.alpha[i] = solid ? 1 : 0;
    }
  }
  return fieldToPbr(f, 3);
}

/** Trapezblech-Fassade (Maschinenhaus). */
export function claddingTexture(size: number, base: number[], seed = 4): PbrSet {
  const f = newField(size);
  const ribs = 16;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size;
      const v = y / size;
      const rib = (u * ribs) % 1;
      const profile = rib < 0.3 ? 1 : rib < 0.4 ? 1 - (rib - 0.3) * 10 : rib < 0.8 ? 0 : rib < 0.9 ? (rib - 0.8) * 10 : 1;
      const n = fbm(u * 4, v * 4, 4, 4, seed);
      const streak = Math.max(0, valueNoise(u * 32, v * 1.5, 32, seed + 2) - 0.55);
      const c = 0.92 + profile * 0.06 + (n - 0.5) * 0.1 - streak * 0.3;
      f.r[i] = base[0] * c;
      f.g[i] = base[1] * c;
      f.b[i] = base[2] * c;
      f.height[i] = profile;
      f.rough[i] = 0.45 + (n - 0.5) * 0.2 + streak * 0.2;
    }
  }
  return fieldToPbr(f, 4);
}

/** Wiese mit Variation. */
export function grassTexture(size: number, seed = 5): PbrSet {
  const f = newField(size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size;
      const v = y / size;
      const n = fbm(u * 16, v * 16, 16, 5, seed);
      const blades = valueNoise(u * 256, v * 256, 256, seed + 1);
      const patch = fbm(u * 4, v * 4, 4, 3, seed + 2) * 0.6 + 0.2;
      const dry = Math.max(0, patch - 0.55) * 2;
      f.r[i] = 0.17 + n * 0.06 + dry * 0.14 + blades * 0.05;
      f.g[i] = 0.27 + n * 0.08 + dry * 0.07 + blades * 0.07;
      f.b[i] = 0.1 + n * 0.03 + blades * 0.03;
      f.height[i] = blades * 0.6 + n * 0.4;
      f.rough[i] = 0.92;
    }
  }
  return fieldToPbr(f, 1.5);
}

/** Asphalt / Betonpflaster. */
export function asphaltTexture(size: number, seed = 6): PbrSet {
  const f = newField(size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size;
      const v = y / size;
      const grit = valueNoise(u * 300, v * 300, 300, seed);
      const n = fbm(u * 6, v * 6, 6, 5, seed + 1);
      const crack = Math.abs(fbm(u * 5, v * 5, 5, 4, seed + 3) - 0.5) < 0.006 ? 1 : 0;
      const c = 0.26 + grit * 0.08 + (n - 0.5) * 0.08 - crack * 0.1;
      f.r[i] = c;
      f.g[i] = c;
      f.b[i] = c * 1.02;
      f.height[i] = grit * 0.7 - crack;
      f.rough[i] = 0.9 - grit * 0.1;
    }
  }
  return fieldToPbr(f, 1.8);
}

/** Kies (Dachflächen, Gleisbett). */
export function gravelTexture(size: number, seed = 7): PbrSet {
  const f = newField(size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size;
      const v = y / size;
      const stones = valueNoise(u * 96, v * 96, 96, seed);
      const s2 = valueNoise(u * 48, v * 48, 48, seed + 4);
      const n = fbm(u * 4, v * 4, 4, 3, seed + 1);
      const c = 0.45 + stones * 0.25 + s2 * 0.1 + (n - 0.5) * 0.1;
      f.r[i] = c;
      f.g[i] = c * 0.97;
      f.b[i] = c * 0.92;
      f.height[i] = stones * 0.7 + s2 * 0.3;
      f.rough[i] = 0.95;
    }
  }
  return fieldToPbr(f, 2.5);
}

/** Wasser-Normalmap (kachelbar, für Fluss und Becken). */
export function waterNormalTexture(size: number, seed = 8): THREE.Texture {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      h[y * size + x] = fbm(u * 8, v * 8, 8, 5, seed) * 0.7 + valueNoise(u * 32, v * 32, 32, seed + 3) * 0.3;
    }
  }
  return toCanvasTexture(
    size,
    (d) => {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = y * size + x;
          const l = h[y * size + ((x - 1 + size) % size)];
          const r = h[y * size + ((x + 1) % size)];
          const u = h[((y - 1 + size) % size) * size + x];
          const dn = h[((y + 1) % size) * size + x];
          let nx = (l - r) * 6;
          let ny = (dn - u) * 6;
          const len = Math.hypot(nx, ny, 1);
          nx /= len;
          ny /= len;
          d[i * 4] = (nx * 0.5 + 0.5) * 255;
          d[i * 4 + 1] = (ny * 0.5 + 0.5) * 255;
          d[i * 4 + 2] = (1 / len) * 0.5 * 255 + 127;
          d[i * 4 + 3] = 255;
        }
      }
    },
    false,
  );
}

/** Weiche runde Partikeltextur (Dampf, Rauch) mit Rauschen. */
export function puffTexture(size = 128, seed = 9): THREE.Texture {
  return toCanvasTexture(
    size,
    (d) => {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = y * size + x;
          const u = x / size - 0.5;
          const v = y / size - 0.5;
          const r = Math.hypot(u, v) * 2;
          const n = fbm(x / size * 4, y / size * 4, 4, 4, seed);
          const a = Math.max(0, 1 - r) ** 1.6 * (0.55 + 0.6 * n);
          d[i * 4] = 255;
          d[i * 4 + 1] = 255;
          d[i * 4 + 2] = 255;
          d[i * 4 + 3] = Math.min(255, a * 255);
        }
      }
    },
    false,
  );
}

/** Weicher Glanzpunkt (Lampen, Partikel). */
export function glowTexture(size = 64): THREE.Texture {
  return toCanvasTexture(
    size,
    (d) => {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = y * size + x;
          const r = Math.hypot(x / size - 0.5, y / size - 0.5) * 2;
          const a = Math.max(0, 1 - r) ** 2;
          d[i * 4] = 255;
          d[i * 4 + 1] = 255;
          d[i * 4 + 2] = 255;
          d[i * 4 + 3] = a * 255;
        }
      }
    },
    false,
  );
}

/** Beschriftungs-Textur (KKS-Schild, Warnhinweis) */
export function labelTexture(text: string, opts: { bg?: string; fg?: string; w?: number; h?: number; font?: string } = {}): THREE.Texture {
  const w = opts.w ?? 512;
  const h = opts.h ?? 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = opts.bg ?? '#f2f2ea';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.fillStyle = opts.fg ?? '#111';
  ctx.font = opts.font ?? `bold ${Math.floor(h * 0.5)}px "DejaVu Sans Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
