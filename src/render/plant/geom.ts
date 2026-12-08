import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Geometrie-Baukasten für prozedurale Anlagenteile.
 * MeshBuilder sammelt Teilgeometrien je Material und führt sie zu einem Mesh pro Material zusammen
 * (wenige Draw-Calls trotz hohem Detailgrad).
 */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

function ensureIndexed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.index) {
    const n = g.attributes.position.count;
    const idx = new (n > 65535 ? Uint32Array : Uint16Array)(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  // Einheitliche Attributmenge: position, normal, uv
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const n = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  g.morphAttributes = {};
  return g;
}

export class MeshBuilder {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  /** Fügt eine Geometrie (wird kopiert/transformiert) hinzu. */
  add(geo: THREE.BufferGeometry, mat: THREE.Material, matrix?: THREE.Matrix4): this {
    const g = ensureIndexed(geo.clone());
    if (matrix) g.applyMatrix4(matrix);
    let list = this.parts.get(mat);
    if (!list) {
      list = [];
      this.parts.set(mat, list);
    }
    list.push(g);
    return this;
  }

  /** Bequem: Position, Rotation (Euler) und Skalierung */
  addAt(geo: THREE.BufferGeometry, mat: THREE.Material, pos: THREE.Vector3Like, rot?: THREE.Euler, scale?: THREE.Vector3Like): this {
    _q.setFromEuler(rot ?? new THREE.Euler());
    _s.set(scale?.x ?? 1, scale?.y ?? 1, scale?.z ?? 1);
    _m.compose(new THREE.Vector3(pos.x, pos.y, pos.z), _q, _s);
    return this.add(geo, mat, _m);
  }

  isEmpty(): boolean {
    return this.parts.size === 0;
  }

  build(opts: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.Group {
    const group = new THREE.Group();
    for (const [mat, geos] of this.parts) {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = opts.castShadow ?? true;
      mesh.receiveShadow = opts.receiveShadow ?? true;
      group.add(mesh);
      for (const g of geos) if (g !== merged) g.dispose();
    }
    this.parts.clear();
    return group;
  }
}

// ---------- Grundformen ----------

export function box(sx: number, sy: number, sz: number, uvScale = 0.25): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  scaleBoxUV(g, sx, sy, sz, uvScale);
  return g;
}

/** Box-UVs in Metern skalieren, damit Texturen weltmaßstäblich erscheinen. */
function scaleBoxUV(g: THREE.BoxGeometry, sx: number, sy: number, sz: number, k: number): void {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // Reihenfolge der Seiten in BoxGeometry: +x, -x, +y, -y, +z, -z (je 4 Vertices)
  const dims: [number, number][] = [
    [sz, sy],
    [sz, sy],
    [sx, sz],
    [sx, sz],
    [sx, sy],
    [sx, sy],
  ];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * dims[f][0] * k, uv.getY(i) * dims[f][1] * k);
    }
  }
}

export function cyl(rTop: number, rBot: number, h: number, seg = 24, open = false, uvScale = 0.25): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const circ = 2 * Math.PI * Math.max(rTop, rBot);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ * uvScale, uv.getY(i) * h * uvScale);
  return g;
}

/** Rohr/Zylinder zwischen zwei Punkten. */
export function cylBetween(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 16, open = false): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = cyl(r, r, len, seg, open);
  const dir = b.clone().sub(a).normalize();
  _q.setFromUnitVectors(UP, dir);
  _m.compose(a.clone().add(b).multiplyScalar(0.5), _q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(_m);
  return g;
}

/** Rotationskörper aus Profil (r, y)-Punkten. */
export function lathe(profile: [number, number][], seg = 32, uvScale = 0.25): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
  const g = new THREE.LatheGeometry(pts, seg);
  // uv.y entlang des Profils in Metern
  let acc = 0;
  const lens = [0];
  for (let i = 1; i < pts.length; i++) {
    acc += pts[i].distanceTo(pts[i - 1]);
    lens.push(acc);
  }
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const rMax = Math.max(...profile.map((p) => p[0]));
  for (let i = 0; i < uv.count; i++) {
    const pi = i % pts.length;
    uv.setXY(i, uv.getX(i) * 2 * Math.PI * rMax * uvScale, lens[pi] * uvScale);
  }
  return g;
}

/** Druckbehälter: Zylinder mit gewölbten Böden (Klöpperboden-Näherung). */
export function vessel(r: number, h: number, headRatio = 0.5, seg = 32, bottomHead = true, topHead = true): THREE.BufferGeometry {
  const prof: [number, number][] = [];
  const hh = r * headRatio;
  const n = 8;
  if (bottomHead) {
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * (Math.PI / 2);
      prof.push([Math.sin(a) * r, -h / 2 - Math.cos(a) * hh]);
    }
  } else {
    prof.push([0, -h / 2], [r, -h / 2]);
  }
  if (topHead) {
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * (Math.PI / 2);
      prof.push([Math.cos(a) * r, h / 2 + Math.sin(a) * hh]);
    }
  } else {
    prof.push([r, h / 2], [0, h / 2]);
  }
  return lathe(prof, seg);
}

/** Halbkugel / Kuppel */
export function dome(r: number, seg = 48, rings = 16, thetaLen = Math.PI / 2): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, seg, rings, 0, Math.PI * 2, 0, thetaLen);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * r * 0.25, uv.getY(i) * Math.PI * r * 0.25);
  return g;
}

/** Ring (Schweißnaht, Flansch-Wulst) um die y-Achse */
export function ring(r: number, tube: number, seg = 32): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, 6, seg);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Flansch: flacher Zylinder mit Schraubenkranz */
export function flange(r: number, thick: number, bolts = 16, seg = 24): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [ensureIndexed(cyl(r, r, thick, seg))];
  const boltGeo = cyl(thick * 0.35, thick * 0.35, thick * 1.8, 6);
  for (let i = 0; i < bolts; i++) {
    const a = (i / bolts) * Math.PI * 2;
    const g = boltGeo.clone();
    g.translate(Math.cos(a) * r * 0.86, 0, Math.sin(a) * r * 0.86);
    parts.push(ensureIndexed(g));
  }
  return mergeGeometries(parts)!;
}

/** Ausrichtungsmatrix: lokale +y-Achse → dir, Ursprung → pos */
export function alignY(pos: THREE.Vector3, dir: THREE.Vector3): THREE.Matrix4 {
  _q.setFromUnitVectors(UP, dir.clone().normalize());
  return new THREE.Matrix4().compose(pos, _q, new THREE.Vector3(1, 1, 1));
}

// ---------- Rohrleitungen ----------

export interface PipeResult {
  curve: THREE.CurvePath<THREE.Vector3>;
  length: number;
}

/**
 * Rohrleitung entlang eines Polygonzugs mit Krümmern (Biegeradius bendR) an den Ecken.
 * Fügt Rohr (+ optional Isolierung), Flansche an Enden und Schweißnähte hinzu.
 */
export function pipeRun(
  mb: MeshBuilder,
  pts: THREE.Vector3[],
  r: number,
  mat: THREE.Material,
  opts: { bendR?: number; flangeMat?: THREE.Material; flanges?: boolean; welds?: boolean; weldMat?: THREE.Material; seg?: number; detail?: number } = {},
): PipeResult {
  const bendR = opts.bendR ?? r * 2.5;
  const path = new THREE.CurvePath<THREE.Vector3>();
  let cur = pts[0].clone();
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (i < pts.length - 1) {
      const next = pts[i + 1];
      const d1 = p.clone().sub(cur);
      const d2 = next.clone().sub(p);
      const l1 = d1.length();
      const l2 = d2.length();
      const br = Math.min(bendR, l1 * 0.45, l2 * 0.45);
      const a = p.clone().addScaledVector(d1.normalize(), -br);
      const b = p.clone().addScaledVector(d2.normalize(), br);
      if (a.distanceTo(cur) > 1e-3) path.add(new THREE.LineCurve3(cur.clone(), a));
      path.add(new THREE.QuadraticBezierCurve3(a, p.clone(), b));
      cur = b;
    } else {
      path.add(new THREE.LineCurve3(cur.clone(), p.clone()));
    }
  }
  const length = path.getLength();
  const det = opts.detail ?? 1;
  const segs = Math.max(8, Math.ceil(length * 3 * det + pts.length * 8 * det));
  const radial = opts.seg ?? Math.max(8, Math.round(16 * det));
  const tube = new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, segs, r, radial, false);
  const uv = tube.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length * 0.25, uv.getY(i) * 2 * Math.PI * r * 0.25);
  mb.add(tube, mat);
  if (opts.flanges !== false && opts.flangeMat) {
    for (const [p, q] of [
      [pts[0], pts[1]],
      [pts[pts.length - 1], pts[pts.length - 2]],
    ]) {
      const dir = q.clone().sub(p).normalize();
      mb.add(flange(r * 1.45, r * 0.35, 12), opts.flangeMat, alignY(p.clone().addScaledVector(dir, r * 0.2), dir));
    }
  }
  if (opts.welds !== false && opts.weldMat) {
    // Rundnähte in regelmäßigen Abständen
    const n = Math.floor(length / 6);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      const p = path.getPointAt(t);
      const tan = path.getTangentAt(t);
      mb.add(ring(r * 1.01, r * 0.06, 20), opts.weldMat, alignY(p, tan));
    }
  }
  return { curve: path, length };
}

// ---------- Stahlbau, Treppen, Geländer ----------

/** I-Träger (Doppel-T) entlang der lokalen x-Achse. */
export function iBeam(len: number, h = 0.4, w = 0.2, t = 0.02): THREE.BufferGeometry {
  const parts = [ensureIndexed(box(len, t, w)), ensureIndexed(box(len, t, w)), ensureIndexed(box(len, h - 2 * t, t))];
  parts[0].translate(0, h / 2 - t / 2, 0);
  parts[1].translate(0, -h / 2 + t / 2, 0);
  return mergeGeometries(parts)!;
}

/** Geländer entlang eines Polygonzugs (Pfosten + 2 Handläufe + Fußleiste). */
export function railing(mb: MeshBuilder, pts: THREE.Vector3[], mat: THREE.Material, height = 1.1): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = a.distanceTo(b);
    const n = Math.max(1, Math.ceil(len / 1.8));
    for (let k = 0; k <= n; k++) {
      if (k === n && i < pts.length - 2) continue;
      const p = a.clone().lerp(b, k / n);
      mb.add(cylBetween(p, p.clone().setY(p.y + height), 0.025, 6), mat);
    }
    mb.add(cylBetween(a.clone().setY(a.y + height), b.clone().setY(b.y + height), 0.025, 6), mat);
    mb.add(cylBetween(a.clone().setY(a.y + height * 0.5), b.clone().setY(b.y + height * 0.5), 0.018, 5), mat);
    mb.add(cylBetween(a.clone().setY(a.y + 0.05), b.clone().setY(b.y + 0.05), 0.012, 4), mat);
  }
}

/** Treppe von a (unten) nach b (oben), Breite w; Stufen als Boxen; gibt Stufen für Kollision zurück. */
export function stairs(
  mb: MeshBuilder,
  a: THREE.Vector3,
  b: THREE.Vector3,
  w: number,
  stepMat: THREE.Material,
  railMat?: THREE.Material,
): { center: THREE.Vector3; size: THREE.Vector3; rotY: number }[] {
  const rise = b.y - a.y;
  const n = Math.max(2, Math.round(rise / 0.18));
  const horiz = new THREE.Vector3(b.x - a.x, 0, b.z - a.z);
  const run = horiz.length();
  const dir = horiz.clone().normalize();
  const rotY = Math.atan2(-dir.z, dir.x);
  const steps: { center: THREE.Vector3; size: THREE.Vector3; rotY: number }[] = [];
  const stepGeo = box(run / n + 0.02, 0.05, w);
  for (let i = 0; i < n; i++) {
    const c = new THREE.Vector3(a.x + dir.x * (run * (i + 0.5)) / n, a.y + (rise * (i + 1)) / n, a.z + dir.z * (run * (i + 0.5)) / n);
    mb.addAt(stepGeo, stepMat, c, new THREE.Euler(0, rotY, 0));
    steps.push({ center: c, size: new THREE.Vector3(run / n, 0.05, w), rotY });
  }
  // Wangen
  const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(w / 2);
  const sl = Math.hypot(run, rise);
  const ang = Math.atan2(rise, run);
  for (const s of [1, -1]) {
    const mid = a.clone().add(b).multiplyScalar(0.5).addScaledVector(side, s);
    mb.addAt(box(sl, 0.25, 0.04), stepMat, mid, new THREE.Euler(0, rotY, ang, 'YXZ'));
    if (railMat) {
      const ra = a.clone().addScaledVector(side, s);
      const rb = b.clone().addScaledVector(side, s);
      railing(mb, [ra, rb], railMat, 1.0);
    }
  }
  return steps;
}

/** Bühne aus Gitterrost mit Rahmen und optionalem Geländer. */
export function platform(
  mb: MeshBuilder,
  center: THREE.Vector3,
  sx: number,
  sz: number,
  gratingMat: THREE.Material,
  frameMat: THREE.Material,
  railMat?: THREE.Material,
  openSide?: 'n' | 's' | 'e' | 'w',
): void {
  const g = new THREE.PlaneGeometry(sx, sz);
  g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx * 0.5, uv.getY(i) * sz * 0.5);
  mb.addAt(g, gratingMat, center);
  for (const [px, pz, lx, lz] of [
    [0, sz / 2, sx, 0.12],
    [0, -sz / 2, sx, 0.12],
    [sx / 2, 0, 0.12, sz],
    [-sx / 2, 0, 0.12, sz],
  ]) {
    mb.addAt(box(lx, 0.16, lz), frameMat, new THREE.Vector3(center.x + px, center.y - 0.08, center.z + pz));
  }
  if (railMat) {
    const y = center.y;
    const c = [
      new THREE.Vector3(center.x - sx / 2, y, center.z - sz / 2),
      new THREE.Vector3(center.x + sx / 2, y, center.z - sz / 2),
      new THREE.Vector3(center.x + sx / 2, y, center.z + sz / 2),
      new THREE.Vector3(center.x - sx / 2, y, center.z + sz / 2),
    ];
    const sides: Record<string, [number, number]> = { n: [0, 1], e: [1, 2], s: [2, 3], w: [3, 0] };
    for (const [k, [i, j]] of Object.entries(sides)) if (k !== openSide) railing(mb, [c[i], c[j]], railMat);
  }
}

/** Ventil (Gehäuse + Haube + Antrieb/Handrad) an Position, Rohrachse dir. */
export function valve(mb: MeshBuilder, pos: THREE.Vector3, dir: THREE.Vector3, r: number, bodyMat: THREE.Material, actMat: THREE.Material, motor = true): void {
  const m = alignY(pos, dir);
  mb.add(new THREE.SphereGeometry(r * 1.35, 16, 12), bodyMat, m);
  mb.add(cyl(r * 1.2, r * 1.2, r * 0.6, 16), bodyMat, alignY(pos.clone().addScaledVector(dir, r * 1.2), dir));
  mb.add(cyl(r * 1.2, r * 1.2, r * 0.6, 16), bodyMat, alignY(pos.clone().addScaledVector(dir, -r * 1.2), dir));
  // Haube senkrecht zur Rohrachse (nach oben bzw. seitlich)
  const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const top = pos.clone().addScaledVector(up, r * 1.3);
  mb.add(cylBetween(pos, top.clone().addScaledVector(up, r * 1.2), r * 0.45, 10), bodyMat);
  if (motor) {
    mb.add(cyl(r * 0.8, r * 0.8, r * 1.6, 14), actMat, alignY(top.clone().addScaledVector(up, r * 2.0), up));
    mb.add(box(r * 1.4, r * 0.8, r * 0.8), actMat, alignY(top.clone().addScaledVector(up, r * 2.2).add(new THREE.Vector3(r * 0.9, 0, 0)), up));
  } else {
    const wheel = new THREE.TorusGeometry(r * 0.9, r * 0.08, 6, 20);
    wheel.rotateX(Math.PI / 2);
    mb.add(wheel, actMat, alignY(top.clone().addScaledVector(up, r * 1.6), up));
  }
}

/** Fensterband (emissive bei Nacht) als dünne Box auf einer Fassade. */
export function windowBand(mb: MeshBuilder, center: THREE.Vector3, w: number, h: number, normal: THREE.Vector3, mat: THREE.Material, mullions = 0, frameMat?: THREE.Material): void {
  const rotY = Math.atan2(normal.x, normal.z);
  mb.addAt(box(w, h, 0.08), mat, center.clone().addScaledVector(normal, 0.05), new THREE.Euler(0, rotY, 0));
  if (frameMat && mullions > 0) {
    const tangent = new THREE.Vector3(normal.z, 0, -normal.x);
    for (let i = 0; i <= mullions; i++) {
      const p = center.clone().addScaledVector(tangent, -w / 2 + (w * i) / mullions).addScaledVector(normal, 0.1);
      mb.addAt(box(0.08, h + 0.1, 0.08), frameMat, p, new THREE.Euler(0, rotY, 0));
    }
  }
}
