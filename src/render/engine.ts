import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { QUALITY_PROFILES, type QualityProfile } from './quality';
import type { QualityLevel } from '../app/settings';

export type FrameCallback = (dt: number, time: number) => void;

/**
 * Zentrale Render-Engine: Renderer, Szene, Kamera, Post-Processing, Render-Loop.
 * Kennt keine Physik – andere Module registrieren Frame-Callbacks.
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly labelRenderer: CSS2DRenderer;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  quality: QualityProfile;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  aoPass: GTAOPass | null = null;
  private callbacks: FrameCallback[] = [];
  private lateCallbacks: FrameCallback[] = [];
  private timer = new THREE.Timer();
  private running = false;
  private time = 0;
  /** Schatten-Frustum folgt diesem Punkt (z. B. Orbit-Ziel). */
  shadowFocus = new THREE.Vector3();
  shadowExtent = 220;
  /** Bloom-Stärke wird je nach Szene (Nacht, Tscherenkow) angepasst */
  bloomStrength = 0.55;
  labelsVisible = true;
  paused = false;

  constructor(
    readonly canvas: HTMLCanvasElement,
    labelsEl: HTMLElement,
    level: QualityLevel,
  ) {
    this.quality = QUALITY_PROFILES[level];
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // MSAA erfolgt im Composer-Renderziel bzw. im Low-Modus gar nicht
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: false,
      logarithmicDepthBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 9000);
    this.camera.position.set(-260, 160, 320);

    this.labelRenderer = new CSS2DRenderer({ element: labelsEl });

    // Licht: Sonne + Himmel/Boden-Ambiente (Werte werden von Environment gesetzt)
    this.sun = new THREE.DirectionalLight(0xfff2e0, 3.2);
    this.sun.position.set(200, 300, 100);
    this.sun.target.position.set(0, 0, 0);
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a5546, 0.9);
    this.scene.add(this.hemi);

    this.applyQuality(level);
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  get gl(): WebGL2RenderingContext {
    return this.renderer.getContext() as WebGL2RenderingContext;
  }

  onFrame(cb: FrameCallback): () => void {
    this.callbacks.push(cb);
    return () => {
      this.callbacks = this.callbacks.filter((c) => c !== cb);
    };
  }

  /** Callbacks, die nach allen anderen (aber vor dem Rendern) laufen, z. B. Labels. */
  onLateFrame(cb: FrameCallback): void {
    this.lateCallbacks.push(cb);
  }

  applyQuality(level: QualityLevel): void {
    const q = QUALITY_PROFILES[level];
    this.quality = q;
    const r = this.renderer;
    r.shadowMap.enabled = q.shadows;
    this.sun.castShadow = q.shadows;
    if (q.shadows) {
      this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.6;
      this.sun.shadow.camera.near = 1;
      this.sun.shadow.camera.far = 1600;
    }
    // Materialien müssen bei Schattenwechsel neu kompiliert werden
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      (Array.isArray(m) ? m : [m]).forEach((mm) => (mm.needsUpdate = true));
    });
    this.buildComposer();
    this.resize();
  }

  private buildComposer(): void {
    this.composer?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.aoPass = null;
    const q = this.quality;
    if (!q.bloom && !q.ao && q.msaa === 0) return; // Low: direkt rendern

    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
      type: THREE.HalfFloatType,
      samples: q.msaa,
    });
    const composer = new EffectComposer(this.renderer, rt);
    composer.addPass(new RenderPass(this.scene, this.camera));
    if (q.ao) {
      const ao = new GTAOPass(this.scene, this.camera, size.x, size.y);
      ao.output = GTAOPass.OUTPUT.Default;
      ao.blendIntensity = 0.85;
      ao.updateGtaoMaterial({ radius: 1.2, distanceExponent: 1.4, thickness: 2.0, scale: 1.0, samples: q.level === 'ultra' ? 16 : 10 });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: q.level === 'ultra' ? 16 : 8 });
      composer.addPass(ao);
      this.aoPass = ao;
    }
    if (q.bloom) {
      // Schwellwert deutlich über sonnenbeschienenem Beton (≈ 1.0–1.4), damit nur emissive Quellen (Lampen, Tscherenkow) blühen
      const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), this.bloomStrength, 0.45, 2.2);
      composer.addPass(bloom);
      this.bloomPass = bloom;
    }
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio) * this.quality.resolutionScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.labelRenderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer.connect(document);
    const loop = (ts: number): void => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      this.timer.update(ts);
      this.frame();
    };
    requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
  }

  /** Mindestabstand zwischen zwei gerenderten Bildern (s); 0 = jedes Bild. Spart GPU-Last, wenn die 3D-Ansicht verdeckt ist. */
  renderInterval = 0;
  private lastRender = -1;

  private frame(): void {
    const dt = Math.min(0.1, this.timer.getDelta());
    this.time += dt;
    for (const cb of this.callbacks) cb(dt, this.time);
    for (const cb of this.lateCallbacks) cb(dt, this.time);
    this.updateShadowFrustum();
    if (this.renderInterval > 0 && this.time - this.lastRender < this.renderInterval) return;
    this.lastRender = this.time;
    if (this.bloomPass) this.bloomPass.strength = this.bloomStrength;
    this.render();
  }

  render(): void {
    // Statistik über alle Passes eines Frames summieren (sonst zählt nur der letzte Composer-Pass)
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    if (this.labelsVisible) this.labelRenderer.render(this.scene, this.camera);
  }

  /** Orthografisches Schattenfrustum um den Fokuspunkt, Größe abhängig vom Kameraabstand. */
  private updateShadowFrustum(): void {
    if (!this.quality.shadows) return;
    const cam = this.sun.shadow.camera;
    const dist = this.camera.position.distanceTo(this.shadowFocus);
    const ext = THREE.MathUtils.clamp(dist * 0.9, 25, this.shadowExtent * 1.6);
    // Auf Texelraster einrasten verhindert Flimmern beim Bewegen
    const texel = (2 * ext) / this.sun.shadow.mapSize.x;
    const fx = Math.round(this.shadowFocus.x / texel) * texel;
    const fz = Math.round(this.shadowFocus.z / texel) * texel;
    const dir = this.sun.position.clone().sub(this.sun.target.position).normalize();
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.copy(this.sun.target.position).addScaledVector(dir, 800);
    if (cam.right !== ext) {
      cam.left = -ext;
      cam.right = ext;
      cam.top = ext;
      cam.bottom = -ext;
      cam.updateProjectionMatrix();
    }
    this.sun.target.updateMatrixWorld();
  }

  /** Bildschirmfoto in gewünschter Auflösung (Foto-Modus). */
  capture(scale = 1): string {
    const prevPr = this.renderer.getPixelRatio();
    if (scale !== 1) {
      this.renderer.setPixelRatio(prevPr * scale);
      this.composer?.setPixelRatio(prevPr * scale);
      this.resizeComposerOnly();
    }
    this.render();
    const url = this.canvas.toDataURL('image/png');
    if (scale !== 1) {
      this.renderer.setPixelRatio(prevPr);
      this.composer?.setPixelRatio(prevPr);
      this.resize();
    }
    return url;
  }

  private resizeComposerOnly(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
  }

  /** Statistik für das FPS/Debug-Overlay */
  stats(): { calls: number; triangles: number; geometries: number; textures: number } {
    const i = this.renderer.info;
    return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures };
  }
}
