import * as THREE from 'three';
import type { PlantModel, FlowPath } from '../plant/plantModel';
import type { SimFrame } from '../../sim/frame';
import { clipPlanes } from '../materials/library';
import { SEQ_ORANGE, sampleScale, type ColorScale } from './colormap';

/**
 * Strömungs-Overlay:
 *  - Partikel entlang aller Strömungspfade; Geschwindigkeit aus den Simulations-Durchsätzen
 *    (visuell verlangsamt: reale Geschwindigkeit in der HKM-Leitung ≈ 15 m/s), Farbe nach Temperatur
 *  - Leitungen nach Temperatur einfärben (Hüllrohre über den Rohrleitungen)
 *  - Drehbewegung von Turbinenwelle und Pumpen-Laufrädern (visuell verlangsamt, ∝ Drehzahl)
 *
 * Die Partikel werden als Overlay (ohne Tiefentest) gezeichnet, damit man den Kreislauf auch
 * durch Rohrwände und Gebäude verfolgen kann; Schnittebenen wirken trotzdem.
 */

export const PIPE_SCALE: ColorScale = { stops: SEQ_ORANGE, min: 10, max: 350 };

const SAMPLES = 128;

interface Track {
  path: FlowPath;
  /** gleichabständige Stützpunkte entlang der Bogenlänge */
  pts: Float32Array;
  first: number;
  count: number;
  u: Float32Array;
  /** fester Versatz im Rohrquerschnitt (je Partikel) */
  off: Float32Array;
  /** Richtung: +1 in Kurvenrichtung, −1 entgegen (Kühlwasser-Vorlauf) */
  dir: number;
  speed: number;
  alpha: number;
}

export class FlowViz {
  readonly points: THREE.Points;
  private tracks: Track[] = [];
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly alpha: Float32Array;
  private readonly tubes: { mesh: THREE.Mesh; path: FlowPath }[] = [];
  private readonly tubeGroup = new THREE.Group();
  private flowOn = false;
  private pipeOn = false;
  private colorT = 1;
  private readonly c = new THREE.Color();

  constructor(
    private model: PlantModel,
    scene: THREE.Scene,
    density = 1,
  ) {
    // Partikelzahl je Pfad aus Länge und Rohrdurchmesser
    let total = 0;
    const plan: { path: FlowPath; n: number }[] = [];
    for (const p of model.flowPaths) {
      const spacing = Math.max(0.35, p.radius * 1.3) / density;
      const n = Math.max(4, Math.min(320, Math.round(p.length / spacing)));
      plan.push({ path: p, n });
      total += n;
    }
    this.pos = new Float32Array(total * 3);
    this.col = new Float32Array(total * 3);
    this.alpha = new Float32Array(total);
    const size = new Float32Array(total);
    let first = 0;
    for (const { path, n } of plan) {
      const pts = new Float32Array(SAMPLES * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < SAMPLES; i++) {
        path.curve.getPointAt(i / (SAMPLES - 1), v);
        pts.set([v.x, v.y, v.z], i * 3);
      }
      const u = new Float32Array(n);
      const off = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        u[i] = (i + Math.random() * 0.6) / n;
        const r = path.radius * 0.5 * Math.sqrt(Math.random());
        const a = Math.random() * Math.PI * 2;
        const b = Math.random() * Math.PI * 2;
        off.set([Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r, Math.sin(a) * Math.cos(b) * r], i * 3);
        size[first + i] = THREE.MathUtils.clamp(path.radius * 0.55, 0.09, 0.7);
      }
      this.tracks.push({ path, pts, first, count: n, u, off, dir: path.id === 'cw-supply' ? -1 : 1, speed: 0, alpha: 0 });
      first += n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5000);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 800 } },
      vertexShader: /* glsl */ `
        attribute float alpha; attribute float size; attribute vec3 color;
        uniform float uScale;
        varying vec3 vC; varying float vA;
        #include <clipping_planes_pars_vertex>
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(size * uScale / -mvPosition.z, 3.0, 18.0);
          vC = color; vA = alpha;
          #include <clipping_planes_vertex>
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA;
        #include <clipping_planes_pars_fragment>
        void main() {
          #include <clipping_planes_fragment>
          if (vA < 0.01) discard;
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          // Kern in Temperaturfarbe, heller Innenring, dunkler Außenring → auf jedem Hintergrund lesbar
          vec3 c = d < 0.62 ? vC : (d < 0.8 ? vec3(0.95) : vec3(0.04, 0.06, 0.09));
          gl_FragColor = vec4(c, vA * (1.0 - smoothstep(0.9, 1.0, d)));
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      clipping: true,
    });
    mat.clippingPlanes = clipPlanes;
    this.points = new THREE.Points(g, mat);
    this.points.renderOrder = 20;
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.raycast = () => {};
    scene.add(this.points);

    // Temperatur-Hüllrohre für die sichtbaren Rohrleitungen (nicht für Pfade im Inneren von Behältern)
    for (const p of model.flowPaths) {
      if (p.kind === 'core' || p.kind === 'sgtube') continue;
      const segs = Math.max(8, Math.min(240, Math.round(p.length / 1.5)));
      const tg = new THREE.TubeGeometry(p.curve as THREE.Curve<THREE.Vector3>, segs, p.radius * 1.12 + 0.02, 12, false);
      const m = new THREE.MeshBasicMaterial({ color: 0x888888, toneMapped: false });
      m.clippingPlanes = clipPlanes;
      const mesh = new THREE.Mesh(tg, m);
      mesh.raycast = () => {};
      this.tubes.push({ mesh, path: p });
      this.tubeGroup.add(mesh);
    }
    this.tubeGroup.visible = false;
    scene.add(this.tubeGroup);
  }

  setFlow(on: boolean): void {
    this.flowOn = on;
    this.points.visible = on;
    this.colorT = 1;
  }

  setPipeTemp(on: boolean): void {
    this.pipeOn = on;
    this.tubeGroup.visible = on;
    this.colorT = 1;
  }

  update(dt: number, f: SimFrame | null, camera: THREE.PerspectiveCamera, viewportH: number): void {
    if (!f) return;
    this.animate(dt, f);
    if (!this.flowOn && !this.pipeOn) return;
    this.colorT += dt;
    const recolor = this.colorT > 0.3;
    if (recolor) this.colorT = 0;
    if (this.flowOn) {
      (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = viewportH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      this.stepParticles(dt, f, recolor);
    }
    if (this.pipeOn && recolor) {
      for (const t of this.tubes) (t.mesh.material as THREE.MeshBasicMaterial).color.copy(sampleScale(PIPE_SCALE, temperature(t.path, f, 0.5), this.c));
    }
  }

  private stepParticles(dt: number, f: SimFrame, recolor: boolean): void {
    const pos = this.pos;
    const v = new THREE.Vector3();
    for (const t of this.tracks) {
      t.speed = speedOf(t.path, f) * t.dir;
      const target = Math.abs(t.speed) > 0.03 ? 1 : 0;
      t.alpha += (target - t.alpha) * Math.min(1, dt * 3);
      const du = (t.speed * dt) / Math.max(0.1, t.path.length);
      for (let i = 0; i < t.count; i++) {
        let u = t.u[i] + du;
        u -= Math.floor(u);
        t.u[i] = u;
        // Position durch lineare Interpolation zwischen den Stützpunkten
        const x = u * (SAMPLES - 1);
        const k = Math.min(SAMPLES - 2, Math.floor(x));
        const w = x - k;
        const a = k * 3;
        const b = a + 3;
        const j = (t.first + i) * 3;
        pos[j] = t.pts[a] + (t.pts[b] - t.pts[a]) * w + t.off[i * 3];
        pos[j + 1] = t.pts[a + 1] + (t.pts[b + 1] - t.pts[a + 1]) * w + t.off[i * 3 + 1];
        pos[j + 2] = t.pts[a + 2] + (t.pts[b + 2] - t.pts[a + 2]) * w + t.off[i * 3 + 2];
        this.alpha[t.first + i] = t.alpha * Math.min(1, Math.min(u, 1 - u) * 12); // an den Enden ein-/ausblenden
        if (recolor) {
          sampleScale(PIPE_SCALE, temperature(t.path, f, u), this.c);
          this.col[j] = this.c.r;
          this.col[j + 1] = this.c.g;
          this.col[j + 2] = this.c.b;
        }
      }
    }
    void v;
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.alpha.needsUpdate = true;
    if (recolor) g.attributes.color.needsUpdate = true;
  }

  /** Turbinenwelle und Pumpen drehen sich ∝ Drehzahl (visuell verlangsamt gegen Stroboskop-Effekt) */
  private animate(dt: number, f: SimFrame): void {
    for (const a of this.model.animated) {
      if (a.kind === 'shaft') a.obj.rotation.x += Math.PI * 2 * 0.8 * (f.turbine.rpm / 1500) * dt;
      else if (a.kind === 'pump') a.obj.rotation.y += Math.PI * 2 * 1.2 * (f.rcs.pumpSpeed[a.index ?? 0] ?? 0) * dt;
    }
  }
}

/** Visuelle Strömungsgeschwindigkeit (m/s) eines Pfads aus den Simulationsgrößen */
function speedOf(p: FlowPath, f: SimFrame): number {
  const k = p.loop ?? 0;
  switch (p.kind) {
    case 'hot':
    case 'cold':
    case 'sgtube':
      return 4 * (f.rcs.loopFlowPct[k] / 100);
    case 'core':
      return 3 * (f.rcs.coreFlowPct / 100);
    case 'steam':
      return 8 * (f.sg[k].steam / 525);
    case 'feed':
      return 2.2 * ((f.sg[k].fw + f.sg[k].efw) / 525);
    case 'cw':
      return 2.5 * (f.secondary.cwPumps / 4);
    case 'surge':
      return THREE.MathUtils.clamp(f.rcs.surge / 40, -1, 1) * 2;
    case 'spray':
      return 2 * f.rcs.spray;
    case 'eccs': {
      // je Einspeiseleitung: Anteil der Pumpen-Einspeisung (8 Leitungen) plus eigener Druckspeicher (heiß/kalt je ½)
      const w = Math.max(0, f.rcs.siFlow - f.eccs.accFlow.reduce((a, b) => a + b, 0)) / 8 + f.eccs.accFlow[k] / 2;
      return w > 0.5 ? 0.5 + 2.5 * Math.min(1, w / 150) : 0;
    }
    default:
      return 0;
  }
}

/** Temperatur (°C) an der Stelle u (0..1) eines Pfads */
function temperature(p: FlowPath, f: SimFrame, u: number): number {
  const k = p.loop ?? 0;
  const r = f.rcs;
  switch (p.kind) {
    case 'hot':
      return r.tHot[k];
    case 'cold':
    case 'spray':
      return r.tCold[k];
    case 'sgtube':
      return r.tHot[k] + (r.tCold[k] - r.tHot[k]) * u;
    case 'core': {
      // erst Ringraum (kalt), dann Aufwärmung im Kern, dann oberes Plenum (heiß)
      const w = THREE.MathUtils.clamp((u - 0.55) / 0.3, 0, 1);
      return r.tCold[k] + (r.tHot[k] - r.tCold[k]) * w;
    }
    case 'steam':
      return f.sg[k].T;
    case 'feed':
      return f.secondary.tFw;
    case 'cw': {
      if (p.id === 'cw-supply') return f.secondary.tCwIn;
      // Rücklauf: Aufwärmspanne ∝ abgeführter Wärme / Kühlwasserdurchsatz (≈ 11 K bei Volllast, 4 Pumpen)
      const q = Math.max(0, f.reactor.thermalMW - f.turbine.genPowerMW) / 2440;
      return f.secondary.tCwIn + (11 * q * 4) / Math.max(1, f.secondary.cwPumps);
    }
    case 'surge':
      return (r.pzrT + r.tHot[1]) / 2;
    case 'eccs':
      return 35;
    default:
      return 20;
  }
}
