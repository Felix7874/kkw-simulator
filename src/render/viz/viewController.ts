import * as THREE from 'three';
import type { PlantModel, PlantComponent } from '../plant/plantModel';
import { clipPlanes, sharedUniforms, type PlantMaterialUserData } from '../materials/library';
import { LAYERS, type LayerId } from '../../app/componentDefs';

/**
 * Ansichtszustand der 3D-Anlage: X-Ray (stufenlos), drei Schnittebenen, Explosionsansicht, Ebenen und
 * Beschriftungen. Arbeitet ausschließlich über die Komponenten-Registry (PlantModel) und die globalen
 * Shader-Uniforms der Anlagen-Materialien – keine Neukompilierung beim Schieben der Regler.
 */

export type Axis = 'x' | 'y' | 'z';
export interface ClipAxis {
  on: boolean;
  /** Position der Ebene (m, Weltkoordinaten) */
  pos: number;
  /** false: Teil mit größerer Koordinate wird weggeschnitten, true: umgekehrt */
  flip: boolean;
}

/** Darstellungsgröße der Kern-Heatmap (aus = normale BE-Darstellung) */
export type CoreMode = 'off' | 'power' | 'fuelT' | 'coolT' | 'xenon' | 'void';
export const CORE_MODES: CoreMode[] = ['off', 'power', 'fuelT', 'coolT', 'xenon', 'void'];

export interface ViewState {
  xray: number;
  clip: Record<Axis, ClipAxis>;
  explode: number;
  layers: Record<LayerId, boolean>;
  labels: boolean;
  /** Kern-Heatmap */
  core: CoreMode;
  /** Strömungspartikel in den Leitungen */
  flow: boolean;
  /** Leitungen nach Temperatur einfärben */
  pipeTemp: boolean;
  /** Brennelement-/Brennstab-Detail einblenden */
  fuelDetail: boolean;
}

export type VizOption = 'core' | 'flow' | 'pipeTemp' | 'fuelDetail';

const AXIS_INDEX: Record<Axis, number> = { x: 0, y: 1, z: 2 };
const AXIS_VEC: Record<Axis, THREE.Vector3> = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };

export function defaultViewState(): ViewState {
  const layers = {} as Record<LayerId, boolean>;
  for (const l of LAYERS) layers[l] = true;
  return {
    xray: 0,
    clip: { x: { on: false, pos: 0, flip: false }, y: { on: false, pos: 20, flip: false }, z: { on: false, pos: 0, flip: false } },
    explode: 0,
    layers,
    labels: false,
    core: 'off',
    flow: false,
    pipeTemp: false,
    fuelDetail: false,
  };
}

export class ViewController {
  readonly state: ViewState = defaultViewState();
  /** Wertebereiche der Schnittebenen (aus der Anlagen-Bounding-Box) */
  readonly range: Record<Axis, [number, number]>;
  private mats: THREE.MeshStandardMaterial[] = [];
  private explodeCur = 0;
  private labelTimer = 0;
  private listeners: (() => void)[] = [];
  /** Beschriftung, die unabhängig von Entfernung/Schalter sichtbar bleibt (Hover/Auswahl) */
  pinned: PlantComponent | null = null;

  constructor(private model: PlantModel) {
    const set = new Set<THREE.MeshStandardMaterial>();
    model.root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mm of Array.isArray(m) ? m : [m]) if ((mm as THREE.Material).userData?.plant) set.add(mm as THREE.MeshStandardMaterial);
    });
    this.mats = [...set];
    // Schnittbereich: um den Reaktor bzw. das Maschinenhaus herum genügt; ganze Anlage als Grenze
    const box = new THREE.Box3();
    for (const c of model.components.values()) if (c.def.layer !== 'environment') box.union(c.bbox);
    this.range = { x: [box.min.x, box.max.x], y: [Math.max(-5, box.min.y), Math.min(80, box.max.y)], z: [box.min.z, box.max.z] };
  }

  onChange(l: () => void): void {
    this.listeners.push(l);
  }
  private changed(): void {
    for (const l of this.listeners) l();
  }

  // ───────── X-Ray ─────────
  setXray(v: number): void {
    v = THREE.MathUtils.clamp(v, 0, 1);
    const was = this.state.xray > 0.001;
    this.state.xray = v;
    sharedUniforms.uXray.value = v;
    const now = v > 0.001;
    for (const m of this.mats) {
      const ud = m.userData.plant as PlantMaterialUserData;
      if (ud.kind !== 'structure') continue;
      if (now) {
        // Bauwerke werden durchsichtig (Hologramm-Kanten bleiben über den Shader sichtbar)
        m.opacity = ud.baseOpacity * (1 - 0.93 * v);
        if (!was) {
          m.transparent = true;
          m.depthWrite = false;
          m.needsUpdate = true;
        }
      } else if (was) {
        m.opacity = ud.baseOpacity;
        m.transparent = ud.baseTransparent;
        m.depthWrite = ud.baseDepthWrite;
        m.needsUpdate = true;
      }
    }
    this.changed();
  }

  // ───────── Schnittebenen ─────────
  setClip(axis: Axis, patch: Partial<ClipAxis>): void {
    Object.assign(this.state.clip[axis], patch);
    this.applyClip();
    this.changed();
  }

  private applyClip(): void {
    let any = false;
    for (const a of ['x', 'y', 'z'] as Axis[]) {
      const c = this.state.clip[a];
      const pl = clipPlanes[AXIS_INDEX[a]];
      if (!c.on) {
        pl.normal.copy(AXIS_VEC[a]).negate();
        pl.constant = 1e6;
        continue;
      }
      any = true;
      // Behalten wird n·p + d ≥ 0: ohne flip x ≤ pos, mit flip x ≥ pos
      if (c.flip) {
        pl.normal.copy(AXIS_VEC[a]);
        pl.constant = -c.pos;
      } else {
        pl.normal.copy(AXIS_VEC[a]).negate();
        pl.constant = c.pos;
      }
    }
    sharedUniforms.uClipActive.value = any ? 1 : 0;
  }

  get clipActive(): boolean {
    return this.state.clip.x.on || this.state.clip.y.on || this.state.clip.z.on;
  }

  // ───────── Explosion ─────────
  setExplode(v: number): void {
    this.state.explode = THREE.MathUtils.clamp(v, 0, 1);
    this.changed();
  }

  // ───────── Ebenen ─────────
  setLayer(id: LayerId, on: boolean): void {
    this.state.layers[id] = on;
    for (const c of this.model.components.values()) if (c.layer === id) c.group.visible = on;
    this.changed();
  }

  setLabels(on: boolean): void {
    this.state.labels = on;
    if (!on) for (const c of this.model.components.values()) if (c.label) c.label.visible = c === this.pinned;
    this.labelTimer = 1;
    this.changed();
  }

  setOption<K extends VizOption>(k: K, v: ViewState[K]): void {
    this.state[k] = v;
    this.changed();
  }

  /** Vollständigen Zustand übernehmen (Touren, Spielstände) */
  apply(s: Partial<ViewState>): void {
    if (s.xray !== undefined) this.setXray(s.xray);
    if (s.clip) for (const a of ['x', 'y', 'z'] as Axis[]) if (s.clip[a]) Object.assign(this.state.clip[a], s.clip[a]);
    this.applyClip();
    if (s.explode !== undefined) this.state.explode = s.explode;
    if (s.layers) for (const l of LAYERS) if (s.layers[l] !== undefined) this.setLayer(l, s.layers[l]);
    if (s.labels !== undefined) this.setLabels(s.labels);
    for (const k of ['core', 'flow', 'pipeTemp', 'fuelDetail'] as const) if (s[k] !== undefined) (this.state as unknown as Record<string, unknown>)[k] = s[k];
    this.changed();
  }

  reset(): void {
    this.apply(defaultViewState());
  }

  /** Komponente sichtbar (Ebene an)? */
  visible(c: PlantComponent): boolean {
    return this.state.layers[c.layer];
  }

  /** pro Frame: Explosion animieren, Beschriftungen entzerren */
  update(dt: number, camera: THREE.PerspectiveCamera): void {
    const tgt = this.state.explode;
    if (Math.abs(this.explodeCur - tgt) > 1e-4) {
      this.explodeCur += (tgt - this.explodeCur) * Math.min(1, dt * 5);
      if (Math.abs(this.explodeCur - tgt) < 1e-3) this.explodeCur = tgt;
      const e = easeInOut(this.explodeCur);
      for (const c of this.model.components.values()) c.group.position.copy(c.basePos).addScaledVector(c.explode, e);
      this.labelTimer = 1;
    }
    if (!this.state.labels) return;
    this.labelTimer += dt;
    if (this.labelTimer < 0.2) return;
    this.labelTimer = 0;
    this.layoutLabels(camera);
  }

  /**
   * Beschriftungen auswählen und entzerren: Rangfolge nach scheinbarer Größe (Radius/Entfernung),
   * keine Überlappung auf dem Bildschirm, höchstens MAX_LABELS. Komponenten in einem geschlossenen,
   * sichtbaren Gebäude (Kamera außerhalb, kein Röntgen/Schnitt/Explosion) bleiben unbeschriftet –
   * CSS-Labels werden sonst nicht verdeckt.
   */
  private layoutLabels(camera: THREE.PerspectiveCamera): void {
    const MAX_LABELS = 14;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const camPos = camera.position;
    const e = easeInOut(this.explodeCur);
    const seeThrough = this.state.xray > 0.45 || this.clipActive || e > 0.3;
    const p = new THREE.Vector3();
    const tmpC = new THREE.Vector3();
    const box = new THREE.Box3();
    const cands: { c: PlantComponent; score: number; x: number; y: number }[] = [];
    for (const c of this.model.components.values()) {
      if (!c.label) continue;
      c.label.visible = false;
      if (c.layer === 'environment' || !this.state.layers[c.layer] || !c.group.visible) continue;
      box.copy(c.bbox).translate(p.copy(c.explode).multiplyScalar(e));
      if (box.containsPoint(camPos) && c !== this.pinned) continue; // man steht darin
      c.label.getWorldPosition(p);
      // weggeschnittene Komponenten nicht beschriften (Mitte der Box liegt hinter einer Schnittebene)
      if (c !== this.pinned && this.clipActive && clipPlanes.some((pl) => pl.distanceToPoint(box.getCenter(tmpC)) < 0)) continue;
      const d = Math.max(0.5, camPos.distanceTo(p));
      let score = c.radius / d;
      if (c === this.pinned) score = 1e9;
      else if (score < 0.035 || d > 600) continue;
      if (c !== this.pinned && !seeThrough && this.enclosed(c, camPos)) continue;
      p.project(camera);
      if (p.z > 1 || p.x < -1.02 || p.x > 1.02 || p.y < -1.02 || p.y > 1.02) continue;
      const sy = ((1 - p.y) / 2) * H;
      if (sy < 90 || sy > H - 50) continue; // nicht unter HUD-Leiste bzw. Hinweiszeile
      cands.push({ c, score, x: ((p.x + 1) / 2) * W, y: sy });
    }
    cands.sort((a, b) => b.score - a.score);
    const placed: [number, number, number, number][] = [];
    for (const k of cands) {
      if (placed.length >= MAX_LABELS) break;
      const el = k.c.labelEl!;
      const w = el.offsetWidth || 8 + 6.6 * (el.textContent?.length ?? 20);
      const r: [number, number, number, number] = [k.x - w / 2, k.y - 32, k.x + w / 2, k.y - 10];
      if (placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
      placed.push(r);
      k.c.label!.visible = true;
    }
  }

  /** Gebäude (Ebene „Bauwerke“), die eine Komponente vollständig umschließen – einmalig berechnet */
  private enclosure = new Map<PlantComponent, PlantComponent[]>();
  private enclosed(c: PlantComponent, camPos: THREE.Vector3): boolean {
    for (const s of this.enclosingStructures(c)) if (this.state.layers.structure && s.group.visible && !s.bbox.containsPoint(camPos)) return true;
    return false;
  }

  enclosingStructures(c: PlantComponent): PlantComponent[] {
    let list = this.enclosure.get(c);
    if (!list) {
      list = [];
      if (c.layer !== 'structure')
        for (const s of this.model.components.values())
          if (s !== c && s.layer === 'structure' && s.def.id !== 'site' && s.radius > c.radius * 1.2 && s.bbox.containsBox(c.bbox)) list.push(s);
      this.enclosure.set(c, list);
    }
    return list;
  }

  get explodeFactor(): number {
    return easeInOut(this.explodeCur);
  }
}

function easeInOut(x: number): number {
  return x * x * (3 - 2 * x);
}
