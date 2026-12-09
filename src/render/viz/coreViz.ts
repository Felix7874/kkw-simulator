import * as THREE from 'three';
import type { PlantModel } from '../plant/plantModel';
import type { SimFrame } from '../../sim/frame';
import type { CoreMode } from './viewController';
import { ASSEMBLIES, ASSEMBLY_PITCH, RODS } from '../../sim/core/coreLayout';
import { POISONS } from '../../sim/core/constants';
import { RPV } from '../plant/reactorBuilding';
import { clipPlanes, sharedUniforms } from '../materials/library';
import { DIV_BLUE_RED, SEQ_BLUE, SEQ_ORANGE, sampleScale, type ColorScale } from './colormap';

/**
 * Kern-Visualisierung:
 *  - 3D-Heatmap: 193 BE × NZ axiale Schichten als instanzierte Quader, eingefärbt nach
 *    Leistungsdichte, Brennstoff- und Kühlmitteltemperatur, Xenon oder Dampfgehalt
 *  - Steuerelement-Positionen aus der Simulation (Einfahrgrad je Stab)
 *  - Tscherenkow-Leuchten im Kern, Helligkeit ∝ Leistung (inkl. Nachzerfall)
 *  - Brennelement-Detail: Mittelreihe als 18×18-Gitter (300 Brennstäbe + 24 Führungsrohre,
 *    Abstandshalter, Kopf/Fuß); in der Schnittansicht sind die UO₂-Tabletten sichtbar
 *
 * Lokale Werte werden aus den Simulationsgrößen zusammengesetzt (axial × radial); das ist eine
 * Darstellungsnäherung – die Simulation selbst rechnet axial 10 Knoten und radial je BE einen
 * Formfaktor (siehe Modellgrenzen).
 */

const NZ_DEFAULT = 10;
const P = ASSEMBLY_PITCH;
const CORE_H = RPV.coreTop - RPV.coreBottom;

export interface CoreScaleInfo {
  scale: ColorScale;
  unit: string;
  /** Faktor für die Anzeige (z. B. 100 für %) */
  disp: number;
  digits: number;
}

export const CORE_SCALES: Record<Exclude<CoreMode, 'off'>, CoreScaleInfo> = {
  power: { scale: { stops: DIV_BLUE_RED, min: 0, mid: 1, max: 2 }, unit: '', disp: 1, digits: 2 },
  xenon: { scale: { stops: DIV_BLUE_RED, min: 0, mid: 1, max: 2.5 }, unit: '', disp: 1, digits: 2 },
  fuelT: { scale: { stops: SEQ_ORANGE, min: 280, max: 900 }, unit: '°C', disp: 1, digits: 0 },
  coolT: { scale: { stops: SEQ_ORANGE, min: 285, max: 345 }, unit: '°C', disp: 1, digits: 1 },
  void: { scale: { stops: SEQ_BLUE, min: 0, max: 0.3 }, unit: '%', disp: 100, digits: 1 },
};

export class CoreViz {
  readonly heat: THREE.InstancedMesh;
  readonly nz: number;
  mode: CoreMode = 'off';
  private readonly values: Float32Array;
  private readonly glow: THREE.Mesh;
  private readonly glowU = { uI: { value: 0 } };
  private readonly detail: THREE.Group;
  private readonly detailRows: number[];
  private readonly col = new THREE.Color();
  private readonly m4 = new THREE.Matrix4();
  private rodSig = -1;
  private fuelDetail = false;
  private heatT = 1;
  private readonly glowMats: THREE.MeshStandardMaterial[] = [];

  constructor(private model: PlantModel) {
    const core = model.components.get('core')!;
    this.nz = NZ_DEFAULT;
    const dz = CORE_H / this.nz;

    // ── Heatmap-Schichten ──
    const g = new THREE.BoxGeometry(P * 0.9, dz * 0.92, P * 0.9);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    mat.clippingPlanes = clipPlanes;
    const n = ASSEMBLIES.length * this.nz;
    this.heat = new THREE.InstancedMesh(g, mat, n);
    this.values = new Float32Array(n);
    for (const a of ASSEMBLIES)
      for (let j = 0; j < this.nz; j++) {
        this.m4.makeTranslation(a.dx * P, RPV.coreBottom + dz * (j + 0.5), a.dy * P);
        this.heat.setMatrixAt(a.index * this.nz + j, this.m4);
        this.heat.setColorAt(a.index * this.nz + j, this.col.set(0x888888));
      }
    this.heat.instanceMatrix.needsUpdate = true;
    this.heat.visible = false;
    this.heat.userData.componentId = 'core';
    this.heat.userData.heat = true;
    core.group.add(this.heat);

    // ── Tscherenkow-Leuchten: additive Hülle um den Kern ──
    const gg = new THREE.CylinderGeometry(1.85, 1.85, CORE_H + 0.3, 48, 1, true);
    const gm = new THREE.ShaderMaterial({
      uniforms: { uI: this.glowU.uI, uClipActive: sharedUniforms.uClipActive },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV;
        #include <clipping_planes_pars_vertex>
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = -mvPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
          #include <clipping_planes_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uI; varying vec3 vN; varying vec3 vV;
        #include <clipping_planes_pars_fragment>
        void main() {
          #include <clipping_planes_fragment>
          float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          float a = uI * (0.35 + 0.65 * (1.0 - f));
          gl_FragColor = vec4(vec3(0.25, 0.62, 1.0) * a * 1.6, a);
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      clipping: true,
    });
    gm.clippingPlanes = clipPlanes;
    this.glow = new THREE.Mesh(gg, gm);
    this.glow.position.set(0, RPV.coreBottom + CORE_H / 2, 0);
    this.glow.renderOrder = 5;
    this.glow.raycast = () => {};
    core.group.add(this.glow);

    // ── Brennelement-Detail (Mittelreihe dy = 0) ──
    this.detailRows = ASSEMBLIES.filter((a) => a.dy === 0).map((a) => a.index);
    this.detail = buildFuelDetail(this.detailRows.map((i) => ASSEMBLIES[i].dx));
    this.detail.visible = false;
    core.group.add(this.detail);
    if (model.coreInstances) this.glowMats.push(model.coreInstances.material as THREE.MeshStandardMaterial);
    this.glowMats.push(this.detail.userData.rodMat as THREE.MeshStandardMaterial);
  }

  setMode(mode: CoreMode): void {
    this.mode = mode;
    this.heat.visible = mode !== 'off';
    this.applyVisibility();
    this.heatT = 1;
  }

  setFuelDetail(on: boolean): void {
    this.fuelDetail = on;
    this.applyVisibility();
  }

  private applyVisibility(): void {
    const inst = this.model.coreInstances;
    const showDetail = this.fuelDetail && this.mode === 'off';
    this.detail.visible = showDetail;
    if (!inst) return;
    inst.visible = this.mode === 'off';
    // Mittelreihe ausblenden, solange das Detailmodell sie ersetzt
    const p = ASSEMBLY_PITCH;
    for (const i of this.detailRows) {
      const a = ASSEMBLIES[i];
      if (showDetail) this.m4.makeScale(0, 0, 0);
      else this.m4.makeTranslation(a.dx * p, RPV.coreBottom + 1.95, a.dy * p);
      inst.setMatrixAt(i, this.m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }

  /** Pro Frame mit dem aktuellen Sim-Datensatz */
  update(dt: number, f: SimFrame | null): void {
    if (!f) return;
    this.updateRods(f);
    // Tscherenkow-Licht folgt der Gesamtleistung (Spaltung + Nachzerfall), weich gefiltert
    const p = Math.max(0, f.reactor.thermalMW / 3850);
    const target = p > 0 ? Math.min(1, 0.12 + 0.88 * Math.sqrt(p)) : 0;
    this.glowU.uI.value += (target * 0.55 - this.glowU.uI.value) * Math.min(1, dt * 3);
    this.glow.visible = this.glowU.uI.value > 0.01;
    // Das Wasser zwischen den BE leuchtet: Brennelemente selbst bläulich emittierend
    const gi = this.glowU.uI.value;
    for (const m of this.glowMats) {
      // dezent halten, damit Struktur und Schatten der BE lesbar bleiben
      m.emissive.setRGB(0.22 * gi, 0.55 * gi, 1.0 * gi);
      m.emissiveIntensity = 0.42;
    }
    if (this.mode === 'off') return;
    this.heatT += dt;
    if (this.heatT < 0.25) return;
    this.heatT = 0;
    this.computeValues(f);
    const sc = CORE_SCALES[this.mode].scale;
    for (let i = 0; i < this.values.length; i++) this.heat.setColorAt(i, sampleScale(sc, this.values[i], this.col));
    this.heat.instanceColor!.needsUpdate = true;
  }

  /** Lokaler Wert einer Heatmap-Zelle (für den Hover-Tooltip) */
  cell(instanceId: number): { assembly: number; node: number; value: number } {
    return { assembly: Math.floor(instanceId / this.nz), node: instanceId % this.nz, value: this.values[instanceId] };
  }

  /**
   * Lokale Werte aus axialen Profilen × radialem Formfaktor:
   *  - Leistung: q(i,j) = F_rad(i) · F_ax(j) (Mittel 1)
   *  - Kühlmittel: Aufwärmspanne ∝ BE-Leistung bei gleichem Durchsatz je BE
   *  - Brennstoff: Temperaturhub über dem Kühlmittel ∝ lokale Leistung
   *  - Xenon: X(φ) ∝ φ/(λ + σφ) aus dem Gleichgewicht → radiale Gewichtung r(1+k)/(1+k·r), k = σφ/λ
   *  - Void: Knotenmittel × F_rad² (Blasen bilden sich zuerst in den heißesten Kanälen; heuristisch)
   */
  private computeValues(f: SimFrame): void {
    const re = f.reactor;
    const nz = Math.min(this.nz, re.axPower.length);
    const rad = re.radPower;
    const tIn = f.rcs.tCold.reduce((s, x) => s + x, 0) / f.rcs.tCold.length;
    const mode = this.mode;
    for (let i = 0; i < ASSEMBLIES.length; i++) {
      const r = rad[i];
      for (let j = 0; j < nz; j++) {
        let v = 0;
        const ax = re.axPower[j];
        const tc = f.rcs.coreT[j];
        if (mode === 'power') v = r * ax;
        else if (mode === 'coolT') v = tIn + (tc - tIn) * r;
        else if (mode === 'fuelT') {
          const tcl = tIn + (tc - tIn) * r;
          v = tcl + (re.axTFuel[j] - tc) * r;
        } else if (mode === 'xenon') {
          const k = (POISONS.SIGMA_XE * POISONS.PHI_100 * Math.max(0, re.powerPct / 100) * ax) / POISONS.LAMBDA_XE;
          v = re.axXe[j] * ((r * (1 + k)) / (1 + k * r));
        } else if (mode === 'void') v = Math.min(1, re.axVoid[j] * r * r);
        this.values[i * this.nz + j] = v;
      }
    }
  }

  /** Steuerelemente: Einfahrgrad 0 (gezogen) … 1 (eingefahren) → Höhe der Absorberbündel */
  private updateRods(f: SimFrame): void {
    const inst = this.model.rodInstances;
    if (!inst) return;
    let sig = 0;
    for (let i = 0; i < f.reactor.rods.length; i++) sig += f.reactor.rods[i] * (i + 1);
    if (Math.abs(sig - this.rodSig) < 1e-6) return;
    this.rodSig = sig;
    for (const r of RODS) {
      const ins = f.reactor.rods[r.rod] ?? 0;
      this.m4.makeTranslation(r.dx * P, RPV.coreBottom + 1.95 + 3.9 * (1 - ins), r.dy * P);
      inst.setMatrixAt(r.rod, this.m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }
}

/**
 * Detailmodell einer BE-Reihe: je BE 18×18 Positionen – 300 Brennstäbe (Zircaloy-Hülle, Ø 9,5 mm)
 * und 24 Führungsrohre (Ø 12,4 mm) für die Steuerstäbe, dazu 9 Abstandshalter, Kopf- und Fußstück.
 * Auf der Schnittfläche zeigen die Brennstäbe die UO₂-Tabletten (Höhe ≈ 11 mm).
 */
function buildFuelDetail(dxs: number[]): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'fuelDetail';
  const n = 18;
  const pitch = 0.0127; // Stabmittenabstand (m)
  // 24 Führungsrohrpositionen (symmetrisch, fiktiv aber typisch für 18×18-24)
  const guide = new Set<string>();
  const gp: [number, number][] = [
    [3, 3], [3, 6], [3, 11], [3, 14], [6, 3], [6, 14], [11, 3], [11, 14], [14, 3], [14, 6], [14, 11], [14, 14],
    [5, 8], [5, 9], [12, 8], [12, 9], [8, 5], [9, 5], [8, 12], [9, 12], [6, 6], [6, 11], [11, 6], [11, 11],
  ];
  for (const [a, b] of gp) guide.add(`${a},${b}`);
  const h = CORE_H;
  const yMid = RPV.coreBottom + h / 2;
  const rodGeo = new THREE.CylinderGeometry(0.00475, 0.00475, h, 8, 1, false);
  const gtGeo = new THREE.CylinderGeometry(0.0062, 0.0062, h + 0.12, 10, 1, false);
  const rodMat = fuelRodMaterial();
  const gtMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, metalness: 0.75, roughness: 0.35 });
  gtMat.clippingPlanes = clipPlanes;
  const gridMat = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide });
  gridMat.clippingPlanes = clipPlanes;
  const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.85, roughness: 0.4 });
  nozzleMat.clippingPlanes = clipPlanes;

  const nRods = dxs.length * 300;
  const nGt = dxs.length * 24;
  const rods = new THREE.InstancedMesh(rodGeo, rodMat, nRods);
  const gts = new THREE.InstancedMesh(gtGeo, gtMat, nGt);
  const m4 = new THREE.Matrix4();
  let ir = 0;
  let ig = 0;
  for (const dx of dxs) {
    const cx = dx * P;
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++) {
        const x = cx + (a - (n - 1) / 2) * pitch;
        const z = (b - (n - 1) / 2) * pitch;
        if (guide.has(`${a},${b}`)) {
          m4.makeTranslation(x, yMid + 0.03, z);
          gts.setMatrixAt(ig++, m4);
        } else {
          m4.makeTranslation(x, yMid, z);
          rods.setMatrixAt(ir++, m4);
        }
      }
  }
  rods.count = ir;
  gts.count = ig;
  rods.instanceMatrix.needsUpdate = true;
  gts.instanceMatrix.needsUpdate = true;
  grp.add(rods, gts);

  // Abstandshalter (9 Gitter, je ≈ 4 cm hoch) als Rahmen + Innenstege, Kopf- und Fußstück
  const w = n * pitch + 0.004;
  const gridGeo = new THREE.BoxGeometry(w, 0.04, w);
  const stripGeo = new THREE.BoxGeometry(w, 0.04, 0.0006);
  const grids = new THREE.InstancedMesh(gridGeo, gridMat, dxs.length * 9);
  const strips = new THREE.InstancedMesh(stripGeo, gridMat, dxs.length * 9 * (n - 1) * 2);
  const q = new THREE.Quaternion();
  const qr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();
  let is = 0;
  let k = 0;
  for (const dx of dxs) {
    const cx = dx * P;
    for (let s = 0; s < 9; s++) {
      const y = RPV.coreBottom + 0.12 + (s * (h - 0.24)) / 8;
      m4.makeScale(1, 1, 1).setPosition(cx, y, 0);
      grids.setMatrixAt(k++, m4);
      for (let i = 1; i < n; i++) {
        const off = (i - n / 2) * pitch;
        m4.compose(pos.set(cx, y, off), q, one);
        strips.setMatrixAt(is++, m4);
        m4.compose(pos.set(cx + off, y, 0), qr, one);
        strips.setMatrixAt(is++, m4);
      }
    }
  }
  grids.instanceMatrix.needsUpdate = true;
  strips.instanceMatrix.needsUpdate = true;
  // Rahmen sollen hohl wirken: nur die Kanten sichtbar → Gitterrahmen leicht transparent
  gridMat.transparent = true;
  gridMat.opacity = 0.85;
  grp.add(grids, strips);
  const nozGeo = new THREE.BoxGeometry(w, 0.1, w);
  const noz = new THREE.InstancedMesh(nozGeo, nozzleMat, dxs.length * 2);
  let iz = 0;
  for (const dx of dxs) {
    m4.makeTranslation(dx * P, RPV.coreBottom - 0.07, 0);
    noz.setMatrixAt(iz++, m4);
    m4.makeTranslation(dx * P, RPV.coreTop + 0.1, 0);
    noz.setMatrixAt(iz++, m4);
  }
  noz.instanceMatrix.needsUpdate = true;
  grp.add(noz);
  grp.userData.rodMat = rodMat;
  grp.traverse((o) => {
    o.userData.componentId = 'core';
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return grp;
}

/**
 * Brennstab-Material: außen Zircaloy (metallisch), auf der Schnittfläche (Rückseite sichtbar durch
 * die Schnittebene) dunkles UO₂ mit Tablettenfugen alle 11 mm und rötlichem Glühen bei Leistung.
 */
function fuelRodMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xaeb3b8, metalness: 0.7, roughness: 0.38, side: THREE.DoubleSide });
  m.clippingPlanes = clipPlanes;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vWy;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWy = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWy;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
if (!gl_FrontFacing) {
  float gap = smoothstep(0.0, 0.0012, abs(mod(vWy, 0.011) - 0.0055) - 0.0043);
  vec3 uo2 = vec3(0.16, 0.13, 0.11);
  gl_FragColor = vec4(mix(uo2, uo2 * 0.35, gap), 1.0);
}`,
      );
  };
  m.customProgramCacheKey = () => 'fuel-rod';
  return m;
}
