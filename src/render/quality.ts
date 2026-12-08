import type { QualityLevel } from '../app/settings';

/** Qualitätsprofil – steuert alle teuren Render-Features zentral. */
export interface QualityProfile {
  level: QualityLevel;
  /** Obergrenze für devicePixelRatio */
  maxPixelRatio: number;
  /** Faktor auf die Pixelratio (Low rendert unter nativer Auflösung) */
  resolutionScale: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Ambient Occlusion (GTAO) */
  ao: boolean;
  bloom: boolean;
  /** MSAA-Samples des Composer-Renderziels (0 = aus) */
  msaa: number;
  /** Skalierung für Partikelanzahlen (Dampf, Strömung, Regen) */
  particleScale: number;
  /** Detailstufe der prozeduralen Geometrie (Rohrsegmente etc.) */
  geometryDetail: number;
  /** Anisotrope Filterung */
  anisotropy: number;
  /** Auflösung prozeduraler Texturen */
  textureSize: number;
  /** Volumetrischer Dampf (mehr Lagen) */
  volumetricSteam: boolean;
  /** Spiegelungen Wasser (Planar-Reflektor) */
  waterReflections: boolean;
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  low: {
    level: 'low',
    maxPixelRatio: 1,
    resolutionScale: 0.8,
    shadows: false,
    shadowMapSize: 1024,
    ao: false,
    bloom: false,
    msaa: 0,
    particleScale: 0.3,
    geometryDetail: 0.5,
    anisotropy: 1,
    textureSize: 256,
    volumetricSteam: false,
    waterReflections: false,
  },
  medium: {
    level: 'medium',
    maxPixelRatio: 1.25,
    resolutionScale: 1,
    shadows: true,
    shadowMapSize: 1024,
    ao: false,
    bloom: true,
    msaa: 2,
    particleScale: 0.6,
    geometryDetail: 0.75,
    anisotropy: 4,
    textureSize: 512,
    volumetricSteam: false,
    waterReflections: false,
  },
  high: {
    level: 'high',
    maxPixelRatio: 1.5,
    resolutionScale: 1,
    shadows: true,
    shadowMapSize: 2048,
    ao: true,
    bloom: true,
    msaa: 4,
    particleScale: 1,
    geometryDetail: 1,
    anisotropy: 8,
    textureSize: 1024,
    volumetricSteam: true,
    waterReflections: false,
  },
  ultra: {
    level: 'ultra',
    maxPixelRatio: 2,
    resolutionScale: 1,
    shadows: true,
    shadowMapSize: 4096,
    ao: true,
    bloom: true,
    msaa: 4,
    particleScale: 1.5,
    geometryDetail: 1.25,
    anisotropy: 16,
    textureSize: 1024,
    volumetricSteam: true,
    waterReflections: true,
  },
};

export const QUALITY_ORDER: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];

export interface GpuInfo {
  vendor: string;
  renderer: string;
  tier: QualityLevel;
  reason: string;
}

/**
 * Heuristische GPU-Erkennung über WEBGL_debug_renderer_info.
 * Die eigentliche Absicherung ist der FPS-Wächter (FpsGovernor), der bei Bedarf herabstuft.
 */
export function detectGpu(gl: WebGL2RenderingContext): GpuInfo {
  let vendor = 'unknown';
  let renderer = 'unknown';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      vendor = String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL));
      renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
    } else {
      renderer = String(gl.getParameter(gl.RENDERER));
    }
  } catch {
    /* ignore */
  }
  const r = renderer.toLowerCase();
  const isMobile = /android|iphone|ipad|mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;

  let tier: QualityLevel = 'medium';
  let reason = 'default';
  if (/swiftshader|llvmpipe|software|basic render|microsoft basic/.test(r)) {
    tier = 'low';
    reason = 'software renderer';
  } else if (isMobile || /mali|adreno|powervr|apple gpu/.test(r)) {
    tier = 'low';
    reason = 'mobile gpu';
  } else if (/rtx\s*[2-9]0|rtx\s*a\d|radeon rx\s*[67]\d|radeon pro w|rx\s*9\d|arc a7/.test(r)) {
    tier = 'ultra';
    reason = 'high-end discrete gpu';
  } else if (/rtx|gtx\s*1[06-9]|gtx\s*16|radeon rx|apple m\d (pro|max|ultra)|arc/.test(r)) {
    tier = 'high';
    reason = 'discrete gpu';
  } else if (/apple m\d/.test(r)) {
    tier = 'high';
    reason = 'apple silicon';
  } else if (/intel|uhd|iris|radeon\(tm\) graphics|radeon graphics|vega/.test(r)) {
    tier = 'medium';
    reason = 'integrated gpu';
  }
  if (tier !== 'low' && (cores <= 2 || maxTex < 8192)) {
    tier = 'low';
    reason += ', limited hardware';
  }
  return { vendor, renderer, tier, reason };
}

/**
 * Misst die Bildrate fortlaufend. Liegt der Mittelwert über ein Fenster deutlich unter dem Ziel,
 * wird eine Herabstufung vorgeschlagen (max. zweimal pro Sitzung, mit Wartezeit nach Wechsel).
 */
export class FpsGovernor {
  private frames = 0;
  private acc = 0;
  private lowWindows = 0;
  private cooldown = 6; // Sekunden nach Start/Wechsel ignorieren
  private downgrades = 0;
  fps = 60;

  constructor(
    private readonly onDowngrade: (fps: number) => void,
    private readonly window = 3,
  ) {}

  reset(): void {
    this.frames = 0;
    this.acc = 0;
    this.lowWindows = 0;
    this.cooldown = 6;
  }

  tick(dt: number, enabled: boolean): void {
    this.frames++;
    this.acc += dt;
    if (this.acc < 0.5) return;
    this.fps = this.frames / this.acc;
    const windowFps = this.fps;
    this.frames = 0;
    const elapsed = this.acc;
    this.acc = 0;
    if (this.cooldown > 0) {
      this.cooldown -= elapsed;
      return;
    }
    if (!enabled || this.downgrades >= 2 || document.hidden) return;
    if (windowFps < 38) this.lowWindows += elapsed;
    else this.lowWindows = Math.max(0, this.lowWindows - elapsed);
    if (this.lowWindows > this.window) {
      this.downgrades++;
      this.lowWindows = 0;
      this.cooldown = 8;
      this.onDowngrade(windowFps);
    }
  }
}
