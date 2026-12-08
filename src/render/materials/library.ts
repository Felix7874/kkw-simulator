import * as THREE from 'three';
import {
  asphaltTexture,
  claddingTexture,
  concreteTexture,
  gratingTexture,
  gravelTexture,
  grassTexture,
  metalTexture,
  paintTexture,
  type PbrSet,
} from './textures';

/**
 * Global geteilte Shader-Uniforms für alle Anlagen-Materialien.
 * X-Ray und Schnitt wirken über diese Uniforms ohne Neukompilierung.
 */
export const sharedUniforms = {
  uXray: { value: 0 },
  uXrayColor: { value: new THREE.Color(0x46c8ff) },
  uCutColor: { value: new THREE.Color(0xd9433b) },
  uClipActive: { value: 0 },
  uTime: { value: 0 },
};

/**
 * Drei globale Schnittebenen (X, Y, Z). Inaktive Ebenen werden weit weg gelegt, damit
 * sich die Anzahl der Clipping-Planes (und damit das Shader-Programm) nie ändert.
 */
export const clipPlanes: THREE.Plane[] = [
  new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e6),
  new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6),
  new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6),
];

export type PlantMatKind = 'structure' | 'component' | 'glass' | 'fx';

export interface PlantMaterialUserData {
  kind: PlantMatKind;
  baseOpacity: number;
  baseTransparent: boolean;
  baseDepthWrite: boolean;
  uKind: { value: number };
  uHighlight: { value: number };
}

/**
 * Erweitert ein MeshStandardMaterial um:
 *  - X-Ray: Fresnel-Rand-Leuchten (Hologramm) für Komponenten, Ausblenden für Bauwerke
 *  - Schnittflächen: Rückseiten (sichtbar durch Clipping) werden flächig mit Schraffur gefärbt
 *  - Hervorhebung (Auswahl/Hover) als pulsierendes Emissive
 */
export function patchPlantMaterial(mat: THREE.MeshStandardMaterial, kind: PlantMatKind): THREE.MeshStandardMaterial {
  const ud: PlantMaterialUserData = {
    kind,
    baseOpacity: mat.opacity,
    baseTransparent: mat.transparent,
    baseDepthWrite: mat.depthWrite,
    uKind: { value: kind === 'structure' ? 0 : kind === 'component' ? 1 : 2 },
    uHighlight: { value: 0 },
  };
  mat.userData.plant = ud;
  mat.clippingPlanes = clipPlanes;
  mat.clipShadows = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uXray = sharedUniforms.uXray;
    shader.uniforms.uXrayColor = sharedUniforms.uXrayColor;
    shader.uniforms.uCutColor = sharedUniforms.uCutColor;
    shader.uniforms.uClipActive = sharedUniforms.uClipActive;
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uKind = ud.uKind;
    shader.uniforms.uHighlight = ud.uHighlight;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uXray;
uniform vec3 uXrayColor;
uniform vec3 uCutColor;
uniform float uClipActive;
uniform float uTime;
uniform float uKind;
uniform float uHighlight;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
{
  // Fresnel-Term aus Blickrichtung und Normale (View-Space)
  vec3 nV = normalize(normal);
  float fres = pow(1.0 - abs(dot(nV, normalize(vViewPosition))), 2.2);
  if (uXray > 0.001) {
    float isComp = step(0.5, uKind) * (1.0 - step(1.5, uKind));
    vec3 holo = uXrayColor * (0.25 + 1.6 * fres);
    float scan = 0.85 + 0.15 * sin(gl_FragCoord.y * 0.6 + uTime * 3.0);
    vec3 compCol = mix(gl_FragColor.rgb, holo * scan + gl_FragColor.rgb * 0.35, uXray * 0.85);
    vec3 structCol = mix(gl_FragColor.rgb, uXrayColor * fres * 0.6, uXray);
    gl_FragColor.rgb = mix(structCol, compCol, isComp);
  }
  if (uHighlight > 0.001) {
    float pulse = 0.6 + 0.4 * sin(uTime * 5.0);
    gl_FragColor.rgb += vec3(1.0, 0.75, 0.2) * (0.25 + fres) * uHighlight * pulse;
  }
  if (uClipActive > 0.5 && !gl_FrontFacing) {
    float hatch = step(3.0, mod(gl_FragCoord.x + gl_FragCoord.y, 9.0));
    gl_FragColor = vec4(uCutColor * (0.65 + 0.35 * hatch), 1.0);
  }
}`,
      );
  };
  // Eigener Cache-Key, damit three.js die Variante korrekt zwischenspeichert
  mat.customProgramCacheKey = () => `plant-${kind}`;
  return mat;
}

export type MatName =
  | 'concrete'
  | 'concreteDark'
  | 'concreteLight'
  | 'steelContainment'
  | 'steel'
  | 'stainless'
  | 'rpvSteel'
  | 'insulation'
  | 'paintGreen'
  | 'paintBlue'
  | 'paintRed'
  | 'paintYellow'
  | 'paintGrey'
  | 'paintWhite'
  | 'paintOrange'
  | 'paintBlack'
  | 'copper'
  | 'grating'
  | 'cladding'
  | 'claddingBlue'
  | 'claddingWhite'
  | 'roofGravel'
  | 'asphalt'
  | 'grass'
  | 'glass'
  | 'rubber'
  | 'fuel'
  | 'zircaloy'
  | 'absorber'
  | 'water'
  | 'lampWarm'
  | 'lampCool'
  | 'screen'
  | 'transformerGrey'
  | 'porcelain'
  | 'leadGrey'
  | 'ground'
  | 'window';

interface MatSpec {
  kind: PlantMatKind;
  build: (size: number) => THREE.MeshStandardMaterial;
}

function pbr(set: PbrSet, params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    ...params,
  });
}

const SPECS: Record<MatName, MatSpec> = {
  concrete: { kind: 'structure', build: (s) => pbr(concreteTexture(s, [0.56, 0.55, 0.52]), { roughness: 1, metalness: 0 }) },
  concreteDark: { kind: 'structure', build: (s) => pbr(concreteTexture(s, [0.48, 0.47, 0.45], 11), { roughness: 1, metalness: 0 }) },
  concreteLight: { kind: 'structure', build: (s) => pbr(concreteTexture(s, [0.66, 0.65, 0.61], 12), { roughness: 1, metalness: 0 }) },
  steelContainment: { kind: 'structure', build: (s) => pbr(paintTexture(s, [0.72, 0.74, 0.7], 31, 0.2), { roughness: 1, metalness: 0.55 }) },
  steel: { kind: 'component', build: (s) => pbr(metalTexture(s, [0.56, 0.57, 0.58], 0.42), { roughness: 1, metalness: 0.9 }) },
  stainless: { kind: 'component', build: (s) => pbr(metalTexture(s, [0.75, 0.76, 0.77], 0.35, 13), { roughness: 1, metalness: 0.95 }) },
  rpvSteel: { kind: 'component', build: (s) => pbr(metalTexture(s, [0.42, 0.43, 0.45], 0.5, 14), { roughness: 1, metalness: 0.85 }) },
  // Blechummantelung der Wärmedämmung: eher matt (Hammerschlag/oxidiert), sonst Glanzlichter + Bloom
  insulation: { kind: 'component', build: (s) => pbr(metalTexture(s, [0.8, 0.81, 0.82], 0.55, 15), { roughness: 1, metalness: 0.6 }) },
  paintGreen: { kind: 'component', build: (s) => pbr(paintTexture(s, [0.18, 0.42, 0.3], 32), { roughness: 1, metalness: 0.1 }) },
  paintBlue: { kind: 'component', build: (s) => pbr(paintTexture(s, [0.14, 0.3, 0.55], 33), { roughness: 1, metalness: 0.1 }) },
  paintRed: { kind: 'component', build: (s) => pbr(paintTexture(s, [0.62, 0.12, 0.1], 34), { roughness: 1, metalness: 0.1 }) },
  paintYellow: { kind: 'component', build: (s) => pbr(paintTexture(s, [0.85, 0.66, 0.1], 35), { roughness: 1, metalness: 0.1 }) },
  paintGrey: { kind: 'component', build: (s) => pbr(paintTexture(s, [0.5, 0.52, 0.53], 36), { roughness: 1, metalness: 0.15 }) },
  paintWhite: { kind: 'component', build: (s) => pbr(paintTexture(s, [0.86, 0.86, 0.84], 37), { roughness: 1, metalness: 0.05 }) },
  paintOrange: { kind: 'component', build: (s) => pbr(paintTexture(s, [0.85, 0.38, 0.08], 38), { roughness: 1, metalness: 0.1 }) },
  paintBlack: { kind: 'component', build: (s) => pbr(paintTexture(s, [0.08, 0.08, 0.09], 39), { roughness: 1, metalness: 0.2 }) },
  copper: { kind: 'component', build: (s) => pbr(metalTexture(s, [0.72, 0.42, 0.25], 0.35, 16), { roughness: 1, metalness: 1 }) },
  grating: {
    kind: 'structure',
    build: (s) => {
      const set = gratingTexture(Math.min(512, s));
      return new THREE.MeshStandardMaterial({
        map: set.map,
        normalMap: set.normalMap,
        roughnessMap: set.roughnessMap,
        alphaMap: set.alphaMap,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        metalness: 0.7,
        roughness: 1,
      });
    },
  },
  cladding: { kind: 'structure', build: (s) => pbr(claddingTexture(s, [0.62, 0.64, 0.64]), { roughness: 1, metalness: 0.5 }) },
  claddingBlue: { kind: 'structure', build: (s) => pbr(claddingTexture(s, [0.22, 0.36, 0.55], 41), { roughness: 1, metalness: 0.4 }) },
  claddingWhite: { kind: 'structure', build: (s) => pbr(claddingTexture(s, [0.85, 0.86, 0.85], 42), { roughness: 1, metalness: 0.3 }) },
  roofGravel: { kind: 'structure', build: (s) => pbr(gravelTexture(s), { roughness: 1, metalness: 0 }) },
  asphalt: { kind: 'structure', build: (s) => pbr(asphaltTexture(s), { roughness: 1, metalness: 0 }) },
  grass: { kind: 'structure', build: (s) => pbr(grassTexture(s), { roughness: 1, metalness: 0 }) },
  ground: { kind: 'structure', build: (s) => pbr(gravelTexture(s, 17), { roughness: 1, metalness: 0, color: 0xb8b0a0 }) },
  glass: {
    kind: 'glass',
    build: () =>
      new THREE.MeshStandardMaterial({ color: 0x6f8fa8, metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.55, envMapIntensity: 1.6 }),
  },
  /** Opake Fassadenfenster; emissiveIntensity wird nachts hochgeregelt (beleuchtete Räume) */
  window: {
    kind: 'structure',
    build: () => new THREE.MeshStandardMaterial({ color: 0x2c3c4a, metalness: 0.7, roughness: 0.12, emissive: 0xffd49a, emissiveIntensity: 0, envMapIntensity: 1.4 }),
  },
  rubber: { kind: 'component', build: () => new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.9, metalness: 0 }) },
  fuel: { kind: 'component', build: () => new THREE.MeshStandardMaterial({ color: 0x3a3532, roughness: 0.7, metalness: 0.2 }) },
  zircaloy: { kind: 'component', build: (s) => pbr(metalTexture(s, [0.66, 0.66, 0.64], 0.3, 18), { roughness: 1, metalness: 0.9 }) },
  absorber: { kind: 'component', build: () => new THREE.MeshStandardMaterial({ color: 0x5d5a52, roughness: 0.4, metalness: 0.9 }) },
  water: {
    kind: 'fx',
    build: () =>
      new THREE.MeshStandardMaterial({ color: 0x1d6fa0, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.55, depthWrite: false }),
  },
  lampWarm: { kind: 'fx', build: () => new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd9a0, emissiveIntensity: 4 }) },
  lampCool: { kind: 'fx', build: () => new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xdfefff, emissiveIntensity: 3 }) },
  screen: { kind: 'fx', build: () => new THREE.MeshStandardMaterial({ color: 0x050a10, emissive: 0x2a5a80, emissiveIntensity: 0.8, roughness: 0.2 }) },
  transformerGrey: { kind: 'component', build: (s) => pbr(paintTexture(s, [0.38, 0.42, 0.42], 51), { roughness: 1, metalness: 0.3 }) },
  porcelain: { kind: 'component', build: () => new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.25, metalness: 0 }) },
  leadGrey: { kind: 'component', build: (s) => pbr(metalTexture(s, [0.35, 0.36, 0.38], 0.6, 19), { roughness: 1, metalness: 0.6 }) },
};

/**
 * Materialbibliothek: erzeugt Materialien lazy, teilt sie zwischen allen Meshes
 * (wichtig für Draw-Call-/Shader-Effizienz).
 */
export class MaterialLibrary {
  private cache = new Map<string, THREE.MeshStandardMaterial>();

  constructor(
    private textureSize: number,
    private anisotropy: number,
  ) {}

  get(name: MatName): THREE.MeshStandardMaterial {
    let m = this.cache.get(name);
    if (!m) {
      const spec = SPECS[name];
      m = spec.build(this.textureSize);
      for (const t of [m.map, m.normalMap, m.roughnessMap, m.alphaMap]) if (t) t.anisotropy = this.anisotropy;
      patchPlantMaterial(m, spec.kind);
      m.name = name;
      this.cache.set(name, m);
    }
    return m;
  }

  /** Variante mit eigener Farbe (z. B. Heatmap pro Rohr) – eigenes Material, gleiche Texturen. */
  variant(name: MatName, key: string, mod: (m: THREE.MeshStandardMaterial) => void): THREE.MeshStandardMaterial {
    const k = `${name}#${key}`;
    let m = this.cache.get(k);
    if (!m) {
      const base = this.get(name);
      m = base.clone();
      mod(m);
      patchPlantMaterial(m, (base.userData.plant as PlantMaterialUserData).kind);
      m.name = k;
      this.cache.set(k, m);
    }
    return m;
  }

  /** Einfaches (untexturiertes) Komponentenmaterial in beliebiger Farbe */
  color(hex: number, kind: PlantMatKind = 'component', metalness = 0.3, roughness = 0.6): THREE.MeshStandardMaterial {
    const k = `c#${hex}#${kind}#${metalness}#${roughness}`;
    let m = this.cache.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: hex, metalness, roughness });
      patchPlantMaterial(m, kind);
      this.cache.set(k, m);
    }
    return m;
  }

  all(): THREE.MeshStandardMaterial[] {
    return [...this.cache.values()];
  }

  /** Alle Plant-Materialien auf DoubleSide schalten (nötig, damit Schnittflächen sichtbar werden). */
  setDoubleSided(on: boolean): void {
    for (const m of this.cache.values()) {
      const ud = m.userData.plant as PlantMaterialUserData | undefined;
      if (!ud || ud.kind === 'fx') continue;
      if (m.name === 'grating') continue;
      const side = on ? THREE.DoubleSide : THREE.FrontSide;
      if (m.side !== side) {
        m.side = side;
        m.needsUpdate = true;
      }
    }
  }
}
