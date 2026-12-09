import * as THREE from 'three';
import type { PlantModel, PlantComponent } from '../plant/plantModel';
import type { ViewController } from './viewController';
import { clipPlanes } from '../materials/library';

/**
 * Auswahl von Anlagenkomponenten per Strahl (Maus bzw. Bildmitte).
 *
 * Kosten begrenzen: zuerst nur Strahl gegen die Bounding-Boxen aller Komponenten (billig), dann
 * präzise Dreiecks-Tests nur für die Kandidaten in Entfernungsreihenfolge – abgebrochen, sobald
 * kein näherer Kandidat mehr möglich ist. Unsichtbare Ebenen, weggeschnittene Bereiche und – bei
 * starkem Röntgen – Bauwerke werden übersprungen, damit man „durch“ Gebäude klicken kann.
 */
export class Picker {
  hover: PlantComponent | null = null;
  /** Treffer der letzten Abfrage (z. B. für Instanz-Index der Kern-Heatmap) */
  lastHit: THREE.Intersection | null = null;
  selected: PlantComponent | null = null;
  private readonly ray = new THREE.Raycaster();
  private readonly hoverBox = new THREE.Box3();
  private readonly selBox = new THREE.Box3();
  private readonly hoverHelper: THREE.Box3Helper;
  private readonly selHelper: THREE.Box3Helper;
  private readonly tmpBox = new THREE.Box3();
  private readonly tmpV = new THREE.Vector3();

  constructor(
    private model: PlantModel,
    private view: ViewController,
    scene: THREE.Scene,
  ) {
    const mk = (box: THREE.Box3, color: number, opacity: number): THREE.Box3Helper => {
      const hlp = new THREE.Box3Helper(box, color);
      const m = hlp.material as THREE.LineBasicMaterial;
      m.depthTest = false;
      m.transparent = true;
      m.opacity = opacity;
      m.toneMapped = false;
      hlp.renderOrder = 999;
      hlp.visible = false;
      hlp.raycast = () => {};
      scene.add(hlp);
      return hlp;
    };
    this.hoverHelper = mk(this.hoverBox, 0xffc040, 0.55);
    this.selHelper = mk(this.selBox, 0x46c8ff, 0.9);
    this.ray.far = 3000;
  }

  /** Weltachsen-Box einer Komponente inkl. aktueller Explosionsverschiebung */
  worldBox(c: PlantComponent, out: THREE.Box3): THREE.Box3 {
    out.copy(c.bbox);
    const e = this.view.explodeFactor;
    if (e > 0) out.translate(this.tmpV.copy(c.explode).multiplyScalar(e));
    return out;
  }

  /** Komponente unter dem Punkt ndc (−1..1) oder null */
  pick(ndc: THREE.Vector2, camera: THREE.Camera): PlantComponent | null {
    this.ray.setFromCamera(ndc, camera);
    const xr = this.view.state.xray > 0.45;
    const clip = this.view.clipActive;
    const cands: { c: PlantComponent; d: number }[] = [];
    const p = this.tmpV;
    for (const c of this.model.components.values()) {
      if (c.layer === 'environment' || !this.view.visible(c) || !c.group.visible) continue;
      if (xr && c.layer === 'structure') continue;
      const box = this.worldBox(c, this.tmpBox);
      if (box.containsPoint(this.ray.ray.origin)) {
        // Kamera steht in der Box (z. B. im Gebäude): Gebäudehüllen nicht wählen, Inhalte schon
        if (c.layer === 'structure') continue;
        cands.push({ c, d: 0 });
        continue;
      }
      if (!this.ray.ray.intersectBox(box, p)) continue;
      cands.push({ c, d: p.distanceTo(this.ray.ray.origin) });
    }
    cands.sort((a, b) => a.d - b.d);
    let best: { c: PlantComponent; d: number } | null = null;
    this.lastHit = null;
    for (const cand of cands) {
      if (best && cand.d > best.d) break;
      const hits = this.ray.intersectObject(cand.c.group, true);
      for (const hit of hits) {
        if (best && hit.distance >= best.d) break;
        if (!visibleChain(hit.object)) continue;
        if (clip && clipped(hit.point)) continue;
        const id = hit.object.userData.componentId as string | undefined;
        const comp = (id && this.model.components.get(id)) || cand.c;
        if (xr && comp.layer === 'structure') continue;
        best = { c: comp, d: hit.distance };
        this.lastHit = hit;
        break;
      }
    }
    return best?.c ?? null;
  }

  setHover(c: PlantComponent | null): void {
    if (c === this.hover) return;
    const old = this.hover;
    if (old?.labelEl) old.labelEl.classList.remove('hover');
    if (old?.label && !this.view.state.labels) old.label.visible = false;
    this.hover = c;
    this.view.pinned = c;
    if (c?.labelEl) c.labelEl.classList.add('hover');
    if (c?.label) c.label.visible = true;
    this.syncHelpers();
  }

  setSelected(c: PlantComponent | null): void {
    this.selected = c;
    this.syncHelpers();
  }

  /** Hilfsboxen der Explosionsanimation nachführen */
  syncHelpers(): void {
    const hov = this.hover && this.hover !== this.selected ? this.hover : null;
    this.hoverHelper.visible = !!hov;
    if (hov) this.worldBox(hov, this.hoverBox);
    this.selHelper.visible = !!this.selected;
    if (this.selected) this.worldBox(this.selected, this.selBox);
  }
}

function visibleChain(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/** Punkt von einer aktiven Schnittebene entfernt? (inaktive Ebenen haben constant = 1e6) */
function clipped(p: THREE.Vector3): boolean {
  for (const pl of clipPlanes) if (pl.distanceToPoint(p) < 0) return true;
  return false;
}
