import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { Engine } from '../engine';
import type { Weather } from '../../app/settings';
import { grassTexture, waterNormalTexture, puffTexture } from '../materials/textures';
import { SITE } from '../plant/layout';

/**
 * Umgebung: Himmel (Preetham), Sonnenstand nach Tageszeit, Nacht mit Sternen,
 * Wetter (Wolken, Regen, Nebel), Gelände mit Hügeln, Fluss mit animierter Wasseroberfläche, Bäume.
 */
export class Environment {
  readonly group = new THREE.Group();
  private sky: Sky;
  private skyScene = new THREE.Scene();
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private stars: THREE.Points;
  private water: THREE.Mesh;
  private waterNormal: THREE.Texture;
  private rain: THREE.LineSegments;
  private rainPos: Float32Array;
  private clouds: THREE.Group;
  private lastEnvSun = new THREE.Vector3(9, 9, 9);
  private lastEnvWeather: Weather | null = null;
  hour = 15.5;
  weather: Weather = 'clear';
  /** 0 = Tag, 1 = tiefe Nacht – für Lampen/Fenster */
  nightFactor = 0;
  /**
   * Kamera in einem geschlossenen Innenraum (3D-Warte)? Dann werden Sonne, Himmelslicht und Umgebungs-
   * spiegelung (IBL) ausgeblendet und durch neutrales Raumlicht ersetzt – sonst wirkt das Außenlicht
   * ungehindert durch die Wände (es gibt keine globale Verdeckung des Ambientlichts).
   */
  interior = false;
  private interiorF = 0;
  /** Außenwerte der Beleuchtung (aus Sonnenstand/Wetter), auf die der Innenraumfaktor angewendet wird */
  private out = { sun: 2.5, hemi: 0.7, exposure: 0.85, envI: 1, bloom: 0.28, hemiSky: new THREE.Color(), hemiGround: new THREE.Color() };
  readonly sunDir = new THREE.Vector3();

  constructor(private engine: Engine) {
    this.group.name = 'environment';
    engine.scene.add(this.group);
    this.pmrem = new THREE.PMREMGenerator(engine.renderer);

    // Himmel
    this.sky = new Sky();
    this.sky.scale.setScalar(8000);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 4;
    u.rayleigh.value = 1.4;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.82;
    // Himmel-Helligkeit skalieren, damit Bloom/Tonemapping nicht überstrahlen
    this.sky.material.uniforms.uSkyScale = { value: 0.42 };
    this.sky.material.onBeforeCompile = (sh) => {
      sh.uniforms.uSkyScale = this.sky.material.uniforms.uSkyScale;
      sh.fragmentShader = sh.fragmentShader
        .replace('void main()', 'uniform float uSkyScale;\nvoid main()')
        .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * uSkyScale, 1.0 );');
    };
    this.group.add(this.sky);

    // Sterne
    const starGeo = new THREE.BufferGeometry();
    const n = 2500;
    const pos = new Float32Array(n * 3);
    let seed = 12345;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const th = rnd() * Math.PI * 2;
      const ph = Math.acos(rnd() * 0.95);
      pos[i * 3] = 6000 * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = 6000 * Math.cos(ph);
      pos[i * 3 + 2] = 6000 * Math.sin(ph) * Math.sin(th);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    );
    this.group.add(this.stars);

    this.buildTerrain();
    this.waterNormal = waterNormalTexture(512);
    this.waterNormal.repeat.set(30, 4);
    this.water = this.buildRiver();
    this.buildTrees();
    this.clouds = this.buildClouds();

    // Regen
    const rn = Math.floor(6000 * engine.quality.particleScale) + 500;
    this.rainPos = new Float32Array(rn * 6);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.35, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.group.add(this.rain);
    for (let i = 0; i < rn; i++) this.respawnDrop(i, true);

    engine.scene.fog = new THREE.FogExp2(0xc8d4e0, 0.00025);
    this.setTime(this.hour);
  }

  private buildTerrain(): void {
    const q = this.engine.quality;
    const grass = grassTexture(q.textureSize >= 1024 ? 512 : 256);
    grass.map.repeat.set(220, 220);
    grass.normalMap.repeat.set(220, 220);
    grass.roughnessMap.repeat.set(220, 220);
    const size = 7000;
    const seg = 160;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      p.setY(i, terrainHeight(x, z));
      // großräumige Farbvariation bricht die Texturkachelung auf
      const n = 0.5 + 0.25 * Math.sin(x * 0.004 + Math.cos(z * 0.003) * 2.0) + 0.25 * Math.sin(z * 0.0061 + x * 0.0013);
      const field = (Math.floor(x / 240) * 31 + Math.floor(z / 180) * 17) % 5;
      const k = 0.72 + n * 0.22 + field * 0.025;
      colors[i * 3] = k * (0.95 + field * 0.02);
      colors[i * 3 + 1] = k;
      colors[i * 3 + 2] = k * 0.9;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      map: grass.map,
      normalMap: grass.normalMap,
      roughnessMap: grass.roughnessMap,
      roughness: 1,
      metalness: 0,
      vertexColors: true,
      color: 0xb8c2a8,
      normalScale: new THREE.Vector2(0.6, 0.6),
    });
    const ground = new THREE.Mesh(geo, mat);
    ground.receiveShadow = true;
    ground.name = 'terrain';
    ground.userData.noPick = true;
    this.group.add(ground);
  }

  private buildRiver(): THREE.Mesh {
    const r = SITE.river;
    const geo = new THREE.PlaneGeometry(7000, r.width, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x2b4f5e,
      roughness: 0.06,
      metalness: 0.0,
      normalMap: this.waterNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      envMapIntensity: 1.2,
      transparent: true,
      opacity: 0.94,
    });
    const water = new THREE.Mesh(geo, mat);
    water.position.set(0, r.level, r.z);
    water.receiveShadow = true;
    water.name = 'river';
    water.userData.noPick = true;
    this.group.add(water);
    // Flussbett (dunkel)
    const bed = new THREE.Mesh(
      new THREE.PlaneGeometry(7000, r.width + 20).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x3d3a2c, roughness: 1 }),
    );
    bed.position.set(0, r.level - 3, r.z);
    bed.userData.noPick = true;
    this.group.add(bed);
    return water;
  }

  private buildTrees(): void {
    const q = this.engine.quality;
    const count = Math.floor(1400 * Math.max(0.4, q.particleScale));
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 4, 5);
    trunkGeo.translate(0, 2, 0);
    const crownGeo = new THREE.IcosahedronGeometry(3.2, 1);
    crownGeo.scale(1, 1.4, 1);
    crownGeo.translate(0, 7, 0);
    const coniferGeo = new THREE.ConeGeometry(2.6, 9, 7);
    coniferGeo.translate(0, 7.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f6a33, roughness: 0.95, flatShading: true });
    const conMat = new THREE.MeshStandardMaterial({ color: 0x2d4f2c, roughness: 0.95, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const crowns = new THREE.InstancedMesh(crownGeo, leafMat, Math.ceil(count / 2));
    const cons = new THREE.InstancedMesh(coniferGeo, conMat, Math.ceil(count / 2));
    const m = new THREE.Matrix4();
    const qn = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const col = new THREE.Color();
    let seed = 777;
    const rnd = (): number => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    let ci = 0;
    let ki = 0;
    let placed = 0;
    for (let tries = 0; placed < count && tries < count * 8; tries++) {
      // Waldgürtel um das Gelände (Cluster-Verteilung)
      const ang = rnd() * Math.PI * 2;
      const rad = 420 + rnd() * 1500;
      const x = Math.cos(ang) * rad + (rnd() - 0.5) * 200;
      const z = Math.sin(ang) * rad * 0.8 - 100 + (rnd() - 0.5) * 200;
      if (Math.abs(z - SITE.river.z) < SITE.river.width / 2 + 25) continue;
      if (x > SITE.fence.minX - 40 && x < SITE.fence.maxX + 40 && z > SITE.fence.minZ - 40 && z < SITE.fence.maxZ + 40) continue;
      // Freileitungs-Trasse freihalten
      if (Math.abs(z - SITE.powerLine.z) < 40 && x < SITE.fence.minX) continue;
      if (fbmCluster(x, z) < 0.45) continue;
      const y = terrainHeight(x, z);
      const sc = 0.8 + rnd() * 0.7;
      qn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
      s.set(sc, sc * (0.85 + rnd() * 0.4), sc);
      m.compose(new THREE.Vector3(x, y, z), qn, s);
      trunks.setMatrixAt(placed, m);
      if (rnd() < 0.5 && ci < crowns.count) {
        crowns.setMatrixAt(ci, m);
        col.setHSL(0.24 + rnd() * 0.06, 0.4 + rnd() * 0.2, 0.25 + rnd() * 0.1);
        crowns.setColorAt(ci++, col);
      } else if (ki < cons.count) {
        cons.setMatrixAt(ki, m);
        col.setHSL(0.3 + rnd() * 0.05, 0.35, 0.2 + rnd() * 0.08);
        cons.setColorAt(ki++, col);
      }
      placed++;
    }
    trunks.count = placed;
    crowns.count = ci;
    cons.count = ki;
    for (const im of [trunks, crowns, cons]) {
      im.castShadow = this.engine.quality.shadows;
      im.receiveShadow = false;
      im.userData.noPick = true;
      im.frustumCulled = false;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      this.group.add(im);
    }
  }

  private buildClouds(): THREE.Group {
    const g = new THREE.Group();
    const tex = puffTexture(128, 31);
    let seed = 99;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
      const sp = new THREE.Sprite(mat);
      const ang = rnd() * Math.PI * 2;
      const r = 900 + rnd() * 2600;
      sp.position.set(Math.cos(ang) * r, 600 + rnd() * 500, Math.sin(ang) * r);
      const sc = 500 + rnd() * 900;
      sp.scale.set(sc * 1.8, sc * 0.6, 1);
      sp.userData.baseOpacity = 0.5 + rnd() * 0.4;
      sp.userData.noPick = true;
      g.add(sp);
    }
    this.group.add(g);
    return g;
  }

  private respawnDrop(i: number, initial: boolean): void {
    const c = this.engine.camera.position;
    const x = c.x + (Math.random() - 0.5) * 160;
    const z = c.z + (Math.random() - 0.5) * 160;
    const y = initial ? c.y + Math.random() * 80 - 20 : c.y + 60 + Math.random() * 20;
    const p = this.rainPos;
    p[i * 6] = x;
    p[i * 6 + 1] = y;
    p[i * 6 + 2] = z;
    p[i * 6 + 3] = x + 0.15;
    p[i * 6 + 4] = y - 1.2;
    p[i * 6 + 5] = z + 0.1;
  }

  setWeather(w: Weather): void {
    this.weather = w;
    this.setTime(this.hour);
  }

  /** Sonnenstand für ≈ 50° N Mitte Mai (Deklination +19°), Sonnenmittag 13:20 (Sommerzeit). */
  setTime(hour: number): void {
    this.hour = ((hour % 24) + 24) % 24;
    const lat = THREE.MathUtils.degToRad(50);
    const decl = THREE.MathUtils.degToRad(19);
    const H = THREE.MathUtils.degToRad((this.hour - 13.33) * 15);
    const sinEl = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(H);
    const el = Math.asin(sinEl);
    const cosAz = (Math.sin(decl) - Math.sin(el) * Math.sin(lat)) / (Math.cos(el) * Math.cos(lat));
    let az = Math.acos(THREE.MathUtils.clamp(cosAz, -1, 1)); // von Nord
    if (H > 0) az = 2 * Math.PI - az;
    // Weltkoordinaten: x = Ost, z = Süd, y = oben
    this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();

    const elevDeg = THREE.MathUtils.radToDeg(el);
    const day = THREE.MathUtils.smoothstep(elevDeg, -6, 8);
    this.nightFactor = 1 - THREE.MathUtils.smoothstep(elevDeg, -10, 2);
    const w = this.weather;
    const overcast = w === 'cloudy' ? 0.6 : w === 'rain' ? 0.85 : w === 'fog' ? 0.7 : 0;

    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir);
    u.turbidity.value = 3 + overcast * 12;
    u.rayleigh.value = 1.2 + overcast * 1.5 + (1 - day) * 1.5;
    u.mieCoefficient.value = 0.004 + overcast * 0.02;
    u.cloudCoverage.value = w === 'clear' ? 0.18 : w === 'cloudy' ? 0.62 : w === 'rain' ? 0.88 : 0.5;
    u.cloudDensity.value = w === 'clear' ? 0.35 : 0.55 + overcast * 0.4;
    u.uSkyScale.value = 0.42 * (1 - overcast * 0.35);

    // Sonne: wärmer bei tiefem Stand
    const warm = 1 - THREE.MathUtils.smoothstep(elevDeg, 2, 30);
    const sunColor = new THREE.Color().setRGB(1, 0.93 - warm * 0.25, 0.85 - warm * 0.45);
    const e = this.engine;
    e.sun.color.copy(sunColor);
    const o = this.out;
    o.sun = Math.max(0, day * (2.5 - overcast * 1.8));
    e.sun.position.copy(e.sun.target.position).addScaledVector(this.sunDir.y > -0.05 ? this.sunDir : new THREE.Vector3(0.3, 0.8, 0.2), 800);
    o.hemi = 0.12 + day * (0.62 - overcast * 0.1) + this.nightFactor * 0.08;
    o.hemiSky.setRGB(0.72 + day * 0.03, 0.82, 1).lerp(new THREE.Color(0x30406a), this.nightFactor);
    o.hemiGround.setRGB(0.35, 0.33, 0.28).multiplyScalar(0.3 + 0.7 * day);
    o.exposure = 0.85 + this.nightFactor * 0.45 - overcast * 0.05;
    o.envI = 0.35 + 0.65 * (1 - this.nightFactor);

    (this.stars.material as THREE.PointsMaterial).opacity = this.nightFactor * (1 - overcast);
    const fog = e.scene.fog as THREE.FogExp2 | null;
    if (fog) {
      const base = w === 'fog' ? 0.0042 : w === 'rain' ? 0.0010 : w === 'cloudy' ? 0.00035 : 0.00013;
      fog.density = base;
      const dayFog = new THREE.Color(0x9fb3c6).lerp(new THREE.Color(0x8a939b), overcast);
      fog.color.copy(dayFog).lerp(new THREE.Color(0x0a0f18), this.nightFactor);
    }
    this.clouds.visible = false; // eingebaute Himmelswolken genügen
    this.rain.visible = w === 'rain';
    o.bloom = 0.28 + this.nightFactor * 0.45;
    this.maybeUpdateEnvMap();
    this.applyLighting();
  }

  private maybeUpdateEnvMap(): void {
    if (this.lastEnvSun.distanceTo(this.sunDir) < 0.04 && this.lastEnvWeather === this.weather && this.envRT) return;
    this.lastEnvSun.copy(this.sunDir);
    this.lastEnvWeather = this.weather;
    // Himmel kurz in eigene Szene verschieben und PMREM daraus erzeugen
    this.group.remove(this.sky);
    this.skyScene.add(this.sky);
    const rt = this.pmrem.fromScene(this.skyScene as unknown as THREE.Scene, 0, 1, 20000);
    this.skyScene.remove(this.sky);
    this.group.add(this.sky);
    this.envRT?.dispose();
    this.envRT = rt;
    this.engine.scene.environment = rt.texture;
    this.applyLighting();
  }

  /** Außenbeleuchtung mit dem Innenraumfaktor überblenden (Raumlicht: neutral-warm, ≈ 500 lx Wartenbeleuchtung) */
  private applyLighting(): void {
    const e = this.engine;
    const o = this.out;
    const f = this.interiorF;
    const L = THREE.MathUtils.lerp;
    e.sun.intensity = o.sun * (1 - f);
    e.hemi.intensity = L(o.hemi, 0.62, f);
    e.hemi.color.copy(o.hemiSky).lerp(INDOOR_SKY, f);
    e.hemi.groundColor.copy(o.hemiGround).lerp(INDOOR_GROUND, f);
    e.renderer.toneMappingExposure = L(o.exposure, 0.9, f);
    e.scene.environmentIntensity = L(o.envI, 0.1, f);
    e.bloomStrength = L(o.bloom, 0.1, f);
  }

  update(dt: number, time: number): void {
    // Innenraum-Überblendung (≈ 0,3 s, wie die Augenadaption beim Betreten nur angedeutet)
    const tgt = this.interior ? 1 : 0;
    if (this.interiorF !== tgt) {
      const step = Math.min(1, dt * 4);
      this.interiorF = Math.abs(tgt - this.interiorF) < 0.01 ? tgt : this.interiorF + (tgt - this.interiorF) * step;
      this.applyLighting();
    }
    // Wasser fließt in +x
    this.waterNormal.offset.x = (time * 0.012) % 1;
    this.waterNormal.offset.y = Math.sin(time * 0.05) * 0.02;
    if (this.rain.visible) {
      const p = this.rainPos;
      const n = p.length / 6;
      const fall = 28 * dt;
      const camY = this.engine.camera.position.y;
      for (let i = 0; i < n; i++) {
        p[i * 6 + 1] -= fall;
        p[i * 6 + 4] -= fall;
        if (p[i * 6 + 4] < camY - 40 || p[i * 6 + 4] < -1) this.respawnDrop(i, false);
      }
      (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    this.sky.material.uniforms.time.value = time;
    this.sky.position.copy(this.engine.camera.position);
    this.stars.position.copy(this.engine.camera.position);
  }

  get waterMesh(): THREE.Mesh {
    return this.water;
  }
}

const INDOOR_SKY = new THREE.Color(0xfff4e6);
const INDOOR_GROUND = new THREE.Color(0x77736a);

/** Geländehöhe: flaches Anlagenplateau, Flussniederung, sanfte Hügel in der Ferne. */
export function terrainHeight(x: number, z: number): number {
  const r = SITE.river;
  // Flussbett
  const dz = Math.abs(z - r.z);
  if (dz < r.width / 2 + 4) return r.level - 2.5;
  // Uferböschung
  if (dz < r.width / 2 + 30) {
    const t = (dz - r.width / 2 - 4) / 26;
    return THREE.MathUtils.lerp(r.level - 1, 0, THREE.MathUtils.smoothstep(t, 0, 1));
  }
  const fx = Math.max(0, SITE.fence.minX - 80 - x, x - SITE.fence.maxX - 80);
  const fz = Math.max(0, SITE.fence.minZ - 80 - z, z - SITE.fence.maxZ - 80);
  const d = Math.hypot(fx, fz);
  if (d <= 0) return 0;
  const hills = (Math.sin(x * 0.0021) * Math.cos(z * 0.0017) + 0.5 * Math.sin(x * 0.0047 + 1.3) * Math.sin(z * 0.0039 + 0.7)) * 28 + 12;
  const blend = THREE.MathUtils.smoothstep(d, 0, 900);
  // Auf der Flussseite flacher halten
  const riverSide = z > r.z ? 0.6 : 1;
  return Math.max(0, hills) * blend * riverSide;
}

function fbmCluster(x: number, z: number): number {
  return 0.5 + 0.35 * Math.sin(x * 0.011 + Math.cos(z * 0.007) * 2) * Math.cos(z * 0.013 + Math.sin(x * 0.005));
}
