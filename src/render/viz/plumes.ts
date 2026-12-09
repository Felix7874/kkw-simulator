import * as THREE from 'three';
import type { PlantModel } from '../plant/plantModel';
import type { SimFrame } from '../../sim/frame';
import { clipPlanes } from '../materials/library';

/**
 * Schwaden als weiche, zur Kamera gedrehte Billboards (eine InstancedMesh für alle Quellen):
 *  - Kühlturm-Schwaden: Menge ∝ abgeführter Wärme (therm. Leistung − el. Leistung)
 *  - Frischdampf-Abblasestationen auf dem Ventilhaus: wenn ein FD-Abblaseventil öffnet
 *  - Abgas der Notstromdiesel: solange der Diesel läuft
 *  - Leck (M6): Dampfstrahl an der Bruchstelle im kalten Strang von Loop 1 (im Sicherheitsbehälter,
 *    sichtbar mit Röntgen-/Schnittansicht); Stärke ∝ √(Leckmassenstrom)
 *  - Venting (M6): Schwaden am Fortluftkamin während der gefilterten Druckentlastung
 * Rein visuell; die Partikelzahl richtet sich nach der Qualitätsstufe.
 */

interface Emitter {
  anchor: THREE.Object3D;
  /** Puffs pro Sekunde bei Intensität 1 */
  rate: number;
  life: number;
  rise: number;
  size0: number;
  size1: number;
  color: THREE.Color;
  alpha: number;
  spread: number;
  /** Windeinfluss (0 im Gebäude) */
  wind?: number;
  /** Strahlgeschwindigkeit (m/s), horizontal radial nach außen; 0 = Schwaden */
  jet?: number;
  intensity: number;
  acc: number;
}

interface Puff {
  alive: boolean;
  e: Emitter;
  age: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: number;
}

export class Plumes {
  readonly mesh: THREE.InstancedMesh;
  private readonly puffs: Puff[] = [];
  private readonly emitters: Record<string, Emitter> = {};
  private readonly aAlpha: THREE.InstancedBufferAttribute;
  private readonly aRot: THREE.InstancedBufferAttribute;
  private readonly wind = new THREE.Vector3(2.6, 0, 0.8);
  private readonly m4 = new THREE.Matrix4();
  private readonly tmp = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  enabled = true;

  constructor(model: PlantModel, scene: THREE.Scene, maxPuffs = 400) {
    const tex = puffTexture();
    const geo = new THREE.PlaneGeometry(1, 1);
    this.aAlpha = new THREE.InstancedBufferAttribute(new Float32Array(maxPuffs), 1).setUsage(THREE.DynamicDrawUsage);
    this.aRot = new THREE.InstancedBufferAttribute(new Float32Array(maxPuffs), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAlpha', this.aAlpha);
    geo.setAttribute('aRot', this.aRot);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: tex }, uLight: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */ `
        attribute float aAlpha; attribute float aRot;
        varying vec2 vUv; varying float vA; varying vec3 vC;
        #include <clipping_planes_pars_vertex>
        void main() {
          // Billboard: Mittelpunkt aus der Instanzmatrix, Ecke in Kamera-Ebene, Größe aus der Skalierung
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sz = length(instanceMatrix[0].xyz);
          float cs = cos(aRot), sn = sin(aRot);
          vec2 p = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs) * sz;
          mvPosition.xy += p;
          gl_Position = projectionMatrix * mvPosition;
          vUv = uv; vA = aAlpha; vC = instanceColor;
          #include <clipping_planes_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform vec3 uLight;
        varying vec2 vUv; varying float vA; varying vec3 vC;
        #include <clipping_planes_pars_fragment>
        void main() {
          #include <clipping_planes_fragment>
          float t = texture2D(uTex, vUv).r;
          float a = t * vA;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vC * uLight * (0.82 + 0.18 * t), a);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      // Schnittebenen der Ansicht gelten auch für Schwaden (sonst stünde der Leckstrahl
      // in der weggeschnittenen Hälfte frei vor dem Bild)
      clipping: true,
    });
    mat.clippingPlanes = clipPlanes;
    this.mesh = new THREE.InstancedMesh(geo, mat, maxPuffs);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxPuffs * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.raycast = () => {};
    this.mesh.count = 0;
    scene.add(this.mesh);
    for (let i = 0; i < maxPuffs; i++) this.puffs.push({ alive: false, e: null as never, age: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: 0 });

    const white = new THREE.Color(0xf2f4f6);
    const add = (id: string, anchor: THREE.Object3D | undefined, o: Omit<Emitter, 'anchor' | 'intensity' | 'acc'>): void => {
      if (anchor) this.emitters[id] = { ...o, anchor, intensity: 0, acc: 0 };
    };
    add('tower', model.fx.towerTop, { rate: 2.2, life: 48, rise: 7, size0: 48, size1: 150, color: white, alpha: 0.62, spread: 46 });
    for (let k = 0; k < 4; k++) add(`relief${k}`, model.fx[`reliefStack${k}`], { rate: 6, life: 7, rise: 14, size0: 2, size1: 16, color: white, alpha: 0.7, spread: 0.6 });
    const smoke = new THREE.Color(0x55585c);
    const ids = ['dieselAExhaust0', 'dieselAExhaust1', 'dieselBExhaust0', 'dieselBExhaust1'];
    ids.forEach((id, i) => add(`diesel${i}`, model.fx[id], { rate: 4, life: 8, rise: 4, size0: 1.2, size1: 9, color: smoke, alpha: 0.45, spread: 0.3 }));
    add('break', model.fx.break0, { rate: 30, life: 1.8, rise: 1.0, size0: 0.4, size1: 3.6, color: white, alpha: 0.32, spread: 0.2, wind: 0, jet: 12 });
    add('vent', model.fx.stackTop, { rate: 3.5, life: 16, rise: 5, size0: 4, size1: 34, color: new THREE.Color(0xc9cdd2), alpha: 0.68, spread: 1.2 });
  }

  /** Lichtfarbe (Tag/Nacht) für die Schwaden */
  setLight(c: THREE.Color): void {
    ((this.mesh.material as THREE.ShaderMaterial).uniforms.uLight.value as THREE.Color).copy(c);
  }

  update(dt: number, f: SimFrame | null): void {
    if (f) {
      const heat = Math.max(0, f.reactor.thermalMW - f.turbine.genPowerMW);
      this.setI('tower', Math.min(1.2, heat / 2440) * (f.secondary.cwPumps > 0 ? 1 : 0.2));
      for (let k = 0; k < 4; k++) this.setI(`relief${k}`, Math.min(1, f.sg[k].relief * 1.5 + (f.sg[k].safety ? 1 : 0)));
      for (let i = 0; i < 4; i++) this.setI(`diesel${i}`, f.elec.diesel[i] === 2 ? 1 : f.elec.diesel[i] === 1 ? 1.6 : 0);
      const leak = f.rcs.breakFlow;
      this.setI('break', leak > 0.5 ? Math.min(1.5, 0.25 + Math.sqrt(leak / 300)) : 0);
      this.setI('vent', f.cont.ventFlow > 0.1 ? Math.min(1, 0.3 + f.cont.ventFlow / 10) : 0);
    }
    if (!this.enabled) {
      this.mesh.count = 0;
      return;
    }
    dt = Math.min(dt, 0.1);
    // Neue Puffs erzeugen
    for (const e of Object.values(this.emitters)) {
      if (e.intensity <= 0.01) continue;
      e.acc += e.rate * Math.min(1, e.intensity) * dt;
      while (e.acc >= 1) {
        e.acc -= 1;
        this.spawn(e);
      }
    }
    // Bewegen und in die InstancedMesh schreiben
    let n = 0;
    for (const p of this.puffs) {
      if (!p.alive) continue;
      p.age += dt;
      const e = p.e;
      const t = p.age / e.life;
      if (t >= 1) {
        p.alive = false;
        continue;
      }
      // Auftrieb lässt nach, Wind nimmt den Schwaden mit
      p.vel.y = e.rise * (1 - t) * (1 - t) + 0.3;
      if (e.jet) {
        // Strahl wird durch Einmischung der Umgebung rasch abgebremst
        const drag = Math.exp(-2.2 * dt);
        p.vel.x *= drag;
        p.vel.z *= drag;
      }
      p.pos.addScaledVector(p.vel, dt).addScaledVector(this.wind, dt * (0.4 + t) * (e.wind ?? 1));
      const size = e.size0 + (e.size1 - e.size0) * Math.sqrt(t);
      const a = e.alpha * Math.min(1, e.intensity) * Math.min(1, t * 8) * (1 - t) * (1 - t);
      this.m4.compose(p.pos, this.q, this.s.set(size, size, size));
      this.mesh.setMatrixAt(n, this.m4);
      this.mesh.setColorAt(n, e.color);
      this.aAlpha.array[n] = a;
      this.aRot.array[n] = p.rot + t * 0.6;
      n++;
    }
    this.mesh.count = n;
    if (n) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.needsUpdate = true;
      this.aAlpha.needsUpdate = true;
      this.aRot.needsUpdate = true;
    }
  }

  private setI(id: string, v: number): void {
    const e = this.emitters[id];
    if (e) e.intensity = v;
  }

  private spawn(e: Emitter): void {
    const p = this.puffs.find((x) => !x.alive);
    if (!p) return;
    p.alive = true;
    p.e = e;
    p.age = 0;
    e.anchor.getWorldPosition(this.tmp);
    p.pos.copy(this.tmp).add(new THREE.Vector3((Math.random() - 0.5) * e.spread, 0, (Math.random() - 0.5) * e.spread));
    p.vel.set((Math.random() - 0.5) * 0.6, e.rise, (Math.random() - 0.5) * 0.6);
    if (e.jet) {
      // radial vom Reaktormittelpunkt nach außen, leicht aufgefächert
      const r = Math.hypot(this.tmp.x, this.tmp.z) || 1;
      const v = e.jet * (0.7 + 0.6 * Math.random());
      p.vel.x += (this.tmp.x / r) * v + (Math.random() - 0.5) * v * 0.35;
      p.vel.z += (this.tmp.z / r) * v + (Math.random() - 0.5) * v * 0.35;
      p.vel.y += (Math.random() - 0.3) * v * 0.25;
    }
    p.rot = Math.random() * Math.PI * 2;
  }
}

/** Weiche Wolken-Textur (prozedural, mehrere überlagerte radiale Verläufe) */
function puffTexture(): THREE.CanvasTexture {
  const n = 128;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'lighter';
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14; i++) {
    const r = n * (0.18 + rnd() * 0.18);
    const x = n / 2 + (rnd() - 0.5) * n * 0.36;
    const y = n / 2 + (rnd() - 0.5) * n * 0.36;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.32)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, n, n);
  }
  // Rand sicher ausblenden
  g.globalCompositeOperation = 'destination-in';
  const edge = g.createRadialGradient(n / 2, n / 2, n * 0.3, n / 2, n / 2, n / 2);
  edge.addColorStop(0, 'rgba(0,0,0,1)');
  edge.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = edge;
  g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
