import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { COMPONENT_DEFS, type ComponentDef, type LayerId } from '../../app/componentDefs';
import type { MaterialLibrary } from '../materials/library';
import type { CollisionWorld } from '../cameras/collision';
import type { QualityProfile } from '../quality';
import { tr } from '../../app/i18n';

export type FlowKind = 'hot' | 'cold' | 'core' | 'sgtube' | 'steam' | 'feed' | 'cw' | 'surge' | 'eccs' | 'spray';

export interface FlowPath {
  id: string;
  kind: FlowKind;
  loop?: number;
  curve: THREE.Curve<THREE.Vector3>;
  radius: number;
  length: number;
}

export class PlantComponent {
  readonly bbox = new THREE.Box3();
  readonly center = new THREE.Vector3();
  radius = 1;
  readonly basePos = new THREE.Vector3();
  label: CSS2DObject | null = null;
  labelEl: HTMLDivElement | null = null;
  liveEl: HTMLSpanElement | null = null;
  layerVisible = true;

  constructor(
    readonly def: ComponentDef,
    readonly group: THREE.Group,
    readonly explode: THREE.Vector3,
    readonly labelOffset: THREE.Vector3,
  ) {
    this.basePos.copy(group.position);
  }

  get layer(): LayerId {
    return this.def.layer;
  }
}

/**
 * Registry aller 3D-Komponenten: Picking, Ebenen, X-Ray, Explosion, Labels und Infopanel greifen hierauf zu.
 */
export class PlantModel {
  readonly root = new THREE.Group();
  readonly components = new Map<string, PlantComponent>();
  readonly flowPaths: FlowPath[] = [];
  /** Instanzierte BE (für Heatmap) */
  coreInstances: THREE.InstancedMesh | null = null;
  /** Instanzierte Steuerstab-Antriebsstangen (Position aus Simulation) */
  rodInstances: THREE.InstancedMesh | null = null;
  /** Beleuchtungs-Materialien, die nachts heller werden */
  readonly nightLights: THREE.MeshStandardMaterial[] = [];
  /** Animierte Teile (Turbinenwellen etc.) */
  readonly animated: { obj: THREE.Object3D; kind: string; index?: number }[] = [];
  /** Wasserflächen / Effekte mit eigener Logik */
  readonly fx: Record<string, THREE.Object3D> = {};

  constructor(
    readonly mats: MaterialLibrary,
    readonly collision: CollisionWorld,
    readonly quality: QualityProfile,
  ) {
    this.root.name = 'plant';
  }

  /** Detailfaktor für Segmentzahlen */
  seg(n: number): number {
    return Math.max(6, Math.round(n * this.quality.geometryDetail));
  }

  add(id: string, group: THREE.Group, opts: { explode?: THREE.Vector3; labelOffset?: THREE.Vector3; parent?: THREE.Object3D } = {}): PlantComponent {
    const def = COMPONENT_DEFS[id];
    if (!def) throw new Error(`Unknown component ${id}`);
    group.name = id;
    group.userData.componentId = id;
    group.traverse((o) => {
      o.userData.componentId ??= id;
    });
    (opts.parent ?? this.root).add(group);
    const c = new PlantComponent(def, group, opts.explode ?? new THREE.Vector3(), opts.labelOffset ?? new THREE.Vector3());
    this.components.set(id, c);
    return c;
  }

  addFlow(f: Omit<FlowPath, 'length'>): void {
    this.flowPaths.push({ ...f, length: f.curve.getLength() });
  }

  /** Bounding-Boxen berechnen und Labels anlegen (nach dem Aufbau aufrufen). */
  finalize(): void {
    this.root.updateMatrixWorld(true);
    for (const c of this.components.values()) {
      c.bbox.setFromObject(c.group, true);
      if (c.bbox.isEmpty()) c.bbox.setFromCenterAndSize(c.group.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(1, 1, 1));
      c.bbox.getCenter(c.center);
      c.radius = c.bbox.getSize(new THREE.Vector3()).length() / 2;
      c.basePos.copy(c.group.position);
      const el = document.createElement('div');
      el.className = 'label3d';
      const k = document.createElement('span');
      k.className = 'k';
      k.textContent = c.def.kks;
      const n = document.createElement('span');
      n.className = 'n';
      n.textContent = tr(c.def.name);
      const live = document.createElement('span');
      live.className = 'live';
      el.append(k, n, live);
      const label = new CSS2DObject(el);
      // Label oberhalb der Box, im lokalen Raum der Gruppe
      const top = new THREE.Vector3(c.center.x, c.bbox.max.y, c.center.z).add(c.labelOffset);
      c.group.worldToLocal(top);
      label.position.copy(top);
      label.visible = false;
      c.group.add(label);
      c.label = label;
      c.labelEl = el;
      c.liveEl = live;
    }
  }

  relabel(): void {
    for (const c of this.components.values()) {
      const n = c.labelEl?.querySelector('.n');
      if (n) n.textContent = tr(c.def.name);
    }
  }
}
