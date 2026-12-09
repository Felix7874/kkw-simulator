import * as THREE from 'three';

/**
 * Farbskalen für Datendarstellungen (Kern-Heatmap, Leitungstemperatur).
 * Regeln: Größen (Temperatur, Void) einfarbig hell→dunkel; Abweichungen von einem Bezugswert
 * (Leistung rel. zum Mittel, Xenon rel. zum Gleichgewicht) zweifarbig blau↔rot mit grauer Mitte.
 * Keine Regenbogen-Skalen (nicht farbfehlsichtigkeits-tauglich, Helligkeit nicht monoton).
 */
export interface ColorScale {
  stops: string[];
  /** Wertebereich [min, max]; bei zweifarbigen Skalen zusätzlich der Bezugswert (Mitte) */
  min: number;
  max: number;
  mid?: number;
}

/** einfarbig orange (Temperaturen) – hell = niedrig, dunkel = hoch */
export const SEQ_ORANGE = ['#fde6d4', '#f9b88f', '#f47230', '#c2501a', '#7a2a06'];
/** einfarbig blau (Dampfgehalt) */
export const SEQ_BLUE = ['#cce3fd', '#84b9f3', '#338ced', '#1b64be', '#0e3d7e'];
/** zweifarbig blau ↔ grau ↔ rot */
export const DIV_BLUE_RED = ['#1b64be', '#84b9f3', '#e6e6e6', '#f0a3a3', '#c62a2b'];

const cache = new Map<string, THREE.Color[]>();
function parsed(stops: string[]): THREE.Color[] {
  const key = stops.join();
  let c = cache.get(key);
  if (!c) {
    c = stops.map((s) => new THREE.Color(s));
    cache.set(key, c);
  }
  return c;
}

/** Wert → Farbe (lineare Interpolation zwischen den Stützstellen, sRGB-Raum) */
export function sampleScale(s: ColorScale, v: number, out: THREE.Color): THREE.Color {
  let u: number;
  if (s.mid !== undefined) {
    // je Arm eigene Spanne, damit der Bezugswert genau auf der grauen Mitte liegt
    u = v <= s.mid ? 0.5 * ((v - s.min) / (s.mid - s.min)) : 0.5 + 0.5 * ((v - s.mid) / (s.max - s.mid));
  } else u = (v - s.min) / (s.max - s.min);
  u = Math.min(1, Math.max(0, Number.isFinite(u) ? u : 0));
  const cols = parsed(s.stops);
  const x = u * (cols.length - 1);
  const i = Math.min(cols.length - 2, Math.floor(x));
  return out.copy(cols[i]).lerp(cols[i + 1], x - i);
}

/** CSS-Verlauf für die Legende */
export function cssGradient(s: ColorScale): string {
  return `linear-gradient(90deg, ${s.stops.join(', ')})`;
}
