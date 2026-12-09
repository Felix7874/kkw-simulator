import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Engine } from '../engine';
import { CollisionWorld } from './collision';
import { Emitter } from '../../app/events';

export type CamMode = 'orbit' | 'fly' | 'walk';

export interface TourStop {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  /** Dauer der Fahrt zu diesem Punkt (s) */
  travel: number;
  /** Verweildauer (s) */
  hold: number;
  caption?: { de: string; en: string };
  /** optional: beim Erreichen bzw. beim Aufbruch zu diesem Halt (z. B. Ansichtszustand setzen) */
  onArrive?: () => void;
  onDepart?: () => void;
}

interface Flight {
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toPos: THREE.Vector3;
  toTarget: THREE.Vector3;
  t: number;
  dur: number;
  arc: number;
  done?: () => void;
}

/**
 * Kamerasteuerung: Orbit (OrbitControls), freie Flugkamera, First-Person-Rundgang mit Kollision,
 * weiche Fokusfahrten und Touren.
 */
export class CameraRig extends Emitter<{ mode: CamMode; tourCaption: { de: string; en: string } | null; tourEnd: void }> {
  readonly orbit: OrbitControls;
  readonly collision = new CollisionWorld();
  mode: CamMode = 'orbit';
  private keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private flySpeed = 25;
  private velY = 0;
  private onGround = false;
  private flight: Flight | null = null;
  private tour: { stops: TourStop[]; i: number; holdLeft: number } | null = null;
  private lookDrag = false;
  private walkEye = 1.7;
  private walkRadius = 0.35;
  sensitivity = 1;
  /** Zusätzliche Begrenzung für Orbit (nicht unter Gelände) */
  minHeight = 0.6;
  /** Bewegung reduzieren: Kamerafahrten springen ohne Flug ans Ziel */
  reducedMotion = false;

  constructor(
    private engine: Engine,
    dom: HTMLElement,
  ) {
    super();
    this.orbit = new OrbitControls(engine.camera, dom);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.maxPolarAngle = Math.PI * 0.495;
    this.orbit.minDistance = 0.4;
    this.orbit.maxDistance = 2500;
    this.orbit.zoomSpeed = 1.2;
    this.orbit.screenSpacePanning = true;
    this.orbit.target.set(-40, 20, -20);
    this.orbit.update();

    window.addEventListener('keydown', (e) => {
      if (!this.inputEnabled) return;
      // keine Kamerasteuerung beim Tippen oder in offenen Dialogen
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select, [role="dialog"]')) return;
      this.keys.add(e.code);
      if (e.code === 'Space' && this.mode === 'walk' && this.onGround) {
        this.velY = 4.2;
        this.onGround = false;
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    dom.addEventListener('mousedown', (e) => {
      if (this.mode === 'fly' && (e.button === 2 || e.button === 0)) this.lookDrag = true;
      if (this.mode === 'walk' && document.pointerLockElement !== dom) dom.requestPointerLock?.();
    });
    window.addEventListener('mouseup', () => (this.lookDrag = false));
    dom.addEventListener('contextmenu', (e) => {
      if (this.mode !== 'orbit') e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      const s = 0.0022 * this.sensitivity;
      if ((this.mode === 'fly' && this.lookDrag) || (this.mode === 'walk' && document.pointerLockElement === dom)) {
        this.yaw -= e.movementX * s;
        this.pitch -= e.movementY * s;
        this.pitch = THREE.MathUtils.clamp(this.pitch, -1.5, 1.5);
      }
    });
    dom.addEventListener(
      'wheel',
      (e) => {
        if (this.mode === 'fly') {
          this.flySpeed = THREE.MathUtils.clamp(this.flySpeed * (e.deltaY > 0 ? 0.85 : 1.18), 1, 400);
          e.preventDefault();
        }
      },
      { passive: false },
    );
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== dom && this.mode === 'walk') {
        /* Esc gibt nur die Maus frei – Moduswechsel per UI */
      }
    });
  }

  /** Tastatursteuerung der Kamera (aus, solange z. B. der 2D-Leitstand offen ist) */
  inputEnabled = true;
  setInputEnabled(on: boolean): void {
    this.inputEnabled = on;
    this.keys.clear();
    if (!on && document.pointerLockElement) document.exitPointerLock();
  }

  setMode(mode: CamMode): void {
    if (mode === this.mode) return;
    this.stopTour();
    this.flight = null;
    const cam = this.engine.camera;
    if (document.pointerLockElement) document.exitPointerLock();
    this.mode = mode;
    this.orbit.enabled = mode === 'orbit';
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    this.yaw = Math.atan2(-dir.x, -dir.z);
    this.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
    if (mode === 'walk') {
      // Auf den Boden setzen
      const floor = this.collision.floorAt(cam.position.x, cam.position.z, cam.position.y, this.walkRadius);
      if (cam.position.y - floor > 30) {
        // Aus großer Höhe: am Haupttor/Weg absetzen
        cam.position.set(95, 0, 150);
        this.yaw = Math.PI * 0.82;
        this.pitch = 0;
      }
      cam.position.y = this.collision.floorAt(cam.position.x, cam.position.z, cam.position.y + 1, this.walkRadius) + this.walkEye;
      this.velY = 0;
    }
    if (mode === 'orbit') {
      const target = cam.position.clone().addScaledVector(dir, Math.max(10, Math.min(80, cam.position.y * 1.5)));
      this.orbit.target.copy(target);
      this.orbit.update();
    }
    this.emit('mode', mode);
  }

  /** Im Rundgangmodus an eine Position (Fußpunkt) setzen und auf lookAt blicken. */
  teleportWalk(feet: THREE.Vector3, lookAt: THREE.Vector3): void {
    const cam = this.engine.camera;
    this.stopTour();
    this.flight = null;
    cam.position.set(feet.x, feet.y + this.walkEye, feet.z);
    cam.lookAt(lookAt);
    if (this.mode !== 'walk') {
      this.setMode('walk');
    } else {
      const dir = new THREE.Vector3();
      cam.getWorldDirection(dir);
      this.yaw = Math.atan2(-dir.x, -dir.z);
      this.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
    }
  }

  /** Weiche Kamerafahrt auf einen Punkt mit gegebenem Radius (Bounding-Sphere). */
  focusOn(center: THREE.Vector3, radius: number, opts: { dir?: THREE.Vector3; dur?: number; done?: () => void } = {}): void {
    if (this.mode !== 'orbit') this.setMode('orbit');
    const cam = this.engine.camera;
    const fov = THREE.MathUtils.degToRad(cam.fov);
    const dist = Math.max(radius / Math.sin(fov / 2), 1.2) * 1.05;
    const dir = opts.dir?.clone().normalize() ?? cam.position.clone().sub(this.orbit.target).normalize();
    if (dir.y < 0.15) dir.y = 0.15;
    dir.normalize();
    const toPos = center.clone().addScaledVector(dir, dist);
    toPos.y = Math.max(toPos.y, center.y + 0.5, this.minHeight + 1);
    this.flyTo(toPos, center.clone(), opts.dur ?? 1.6, opts.done);
  }

  flyTo(pos: THREE.Vector3, target: THREE.Vector3, dur = 1.6, done?: () => void): void {
    if (this.mode !== 'orbit') this.setMode('orbit');
    const cam = this.engine.camera;
    const d = cam.position.distanceTo(pos);
    this.flight = {
      fromPos: cam.position.clone(),
      fromTarget: this.orbit.target.clone(),
      toPos: pos.clone(),
      toTarget: target.clone(),
      t: 0,
      dur: this.reducedMotion ? 0.01 : Math.max(0.3, dur),
      arc: this.reducedMotion ? 0 : Math.min(60, d * 0.15),
      done,
    };
  }

  playTour(stops: TourStop[]): void {
    if (!stops.length) return;
    this.setMode('orbit');
    this.tour = { stops, i: 0, holdLeft: 0 };
    const s = stops[0];
    s.onDepart?.();
    this.flyTo(s.pos, s.target, s.travel, () => this.arriveTour());
  }

  stopTour(): void {
    if (this.tour) {
      this.tour = null;
      this.emit('tourCaption', null);
      this.emit('tourEnd', undefined);
    }
  }

  get touring(): boolean {
    return this.tour !== null;
  }

  /** [aktueller Halt (1-basiert), Anzahl] */
  get tourProgress(): [number, number] {
    return this.tour ? [this.tour.i + 1, this.tour.stops.length] : [0, 0];
  }

  private arriveTour(): void {
    if (!this.tour) return;
    const s = this.tour.stops[this.tour.i];
    s.onArrive?.();
    this.emit('tourCaption', s.caption ?? null);
    this.tour.holdLeft = s.hold;
  }

  update(dt: number): void {
    const cam = this.engine.camera;
    if (this.flight) {
      const f = this.flight;
      f.t += dt / f.dur;
      const k = f.t >= 1 ? 1 : easeInOut(f.t);
      cam.position.lerpVectors(f.fromPos, f.toPos, k);
      cam.position.y += Math.sin(Math.PI * k) * f.arc;
      this.orbit.target.lerpVectors(f.fromTarget, f.toTarget, k);
      cam.lookAt(this.orbit.target);
      if (f.t >= 1) {
        this.flight = null;
        this.orbit.update();
        f.done?.();
      }
    } else if (this.tour) {
      this.tour.holdLeft -= dt;
      // sanftes Kreisen während des Verweilens
      const off = cam.position.clone().sub(this.orbit.target);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.05);
      cam.position.copy(this.orbit.target).add(off);
      cam.lookAt(this.orbit.target);
      if (this.tour.holdLeft <= 0) {
        this.tour.i++;
        if (this.tour.i >= this.tour.stops.length) {
          this.stopTour();
        } else {
          const s = this.tour.stops[this.tour.i];
          this.emit('tourCaption', null);
          s.onDepart?.();
          this.flyTo(s.pos, s.target, s.travel, () => this.arriveTour());
        }
      }
    } else if (this.mode === 'orbit') {
      this.orbitKeys(dt);
      this.orbit.update();
      if (cam.position.y < this.minHeight) cam.position.y = this.minHeight;
    } else if (this.mode === 'fly') {
      this.updateFly(dt);
    } else if (this.mode === 'walk') {
      this.updateWalk(dt);
    }
    this.engine.shadowFocus.copy(this.mode === 'orbit' ? this.orbit.target : cam.position);
  }

  /**
   * Tastatur-Orbit (Barrierefreiheit): Pfeiltasten drehen um das Ziel (≈ 60 °/s), +/− bzw. Bild↑/↓ zoomen.
   * WASD bleibt bewusst unbelegt, damit Strg+S u. Ä. die Ansicht nicht verstellen.
   */
  private orbitKeys(dt: number): void {
    const k = this.keys;
    const az = (k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0);
    const po = (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0);
    const zm = (k.has('Minus') || k.has('NumpadSubtract') || k.has('PageDown') ? 1 : 0) - (k.has('Equal') || k.has('BracketRight') || k.has('NumpadAdd') || k.has('PageUp') ? 1 : 0);
    if (!az && !po && !zm) return;
    const cam = this.engine.camera;
    const tgt = this.orbit.target;
    const sph = new THREE.Spherical().setFromVector3(cam.position.clone().sub(tgt));
    const rate = (Math.PI / 3) * dt;
    sph.theta += az * rate;
    sph.phi = THREE.MathUtils.clamp(sph.phi + po * rate, 0.05, this.orbit.maxPolarAngle);
    sph.radius = THREE.MathUtils.clamp(sph.radius * Math.exp(zm * 1.2 * dt), this.orbit.minDistance, this.orbit.maxDistance);
    cam.position.copy(tgt).add(new THREE.Vector3().setFromSpherical(sph));
    cam.lookAt(tgt);
  }

  private moveInput(): THREE.Vector3 {
    const v = new THREE.Vector3();
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) v.z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) v.z += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) v.x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) v.x += 1;
    return v;
  }

  private updateFly(dt: number): void {
    const cam = this.engine.camera;
    cam.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    const input = this.moveInput();
    if (this.keys.has('KeyE')) input.y += 1;
    if (this.keys.has('KeyQ')) input.y -= 1;
    if (input.lengthSq() === 0) return;
    input.normalize();
    const speed = this.flySpeed * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 4 : 1);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    cam.position.addScaledVector(fwd, -input.z * speed * dt);
    cam.position.addScaledVector(right, input.x * speed * dt);
    cam.position.y += input.y * speed * dt;
    if (cam.position.y < this.minHeight) cam.position.y = this.minHeight;
  }

  private updateWalk(dt: number): void {
    const cam = this.engine.camera;
    cam.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    const input = this.moveInput();
    const run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = run ? 6.5 : 2.6;
    const pos = cam.position.clone();
    pos.y -= this.walkEye; // Füße
    if (input.lengthSq() > 0) {
      input.normalize();
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const sub = Math.ceil((speed * dt) / 0.2);
      for (let i = 0; i < sub; i++) {
        pos.addScaledVector(fwd, (-input.z * speed * dt) / sub);
        pos.addScaledVector(right, (input.x * speed * dt) / sub);
        this.collision.resolve(pos, this.walkRadius, pos.y, pos.y + this.walkEye + 0.15, 0.45);
      }
    }
    // Schwerkraft
    const floor = this.collision.floorAt(pos.x, pos.z, pos.y + 0.46, this.walkRadius);
    this.velY -= 9.81 * dt;
    pos.y += this.velY * dt;
    if (pos.y <= floor) {
      // kleine Stufen weich hochsteigen
      pos.y = pos.y < floor - 0.05 && this.onGround ? THREE.MathUtils.lerp(pos.y, floor, Math.min(1, dt * 18)) : floor;
      if (Math.abs(pos.y - floor) < 0.02) pos.y = floor;
      this.velY = 0;
      this.onGround = true;
    } else if (pos.y - floor > 0.05) {
      this.onGround = false;
    }
    // Kopfwackeln beim Gehen
    const bob = this.onGround && input.lengthSq() > 0 ? Math.sin(performance.now() * (run ? 0.016 : 0.01)) * (run ? 0.05 : 0.025) : 0;
    cam.position.set(pos.x, pos.y + this.walkEye + bob, pos.z);
  }
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
