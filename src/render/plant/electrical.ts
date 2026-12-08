import * as THREE from 'three';
import type { PlantModel } from './plantModel';
import { MeshBuilder, box, cyl, cylBetween } from './geom';
import { SITE } from './layout';
import { terrainHeight } from '../environment/environment';

/**
 * Elektrische Anlagen: Maschinentransformatoren (3 Einphaseneinheiten), Eigenbedarfs-/Reservetrafos,
 * 380-kV-Freiluftschaltanlage und abgehende Freileitung (Donaumasten).
 */

/** Isolator-Säule (Porzellan mit Schirmen) entlang +y */
function insulator(mb: MeshBuilder, base: THREE.Vector3, h: number, r: number, mat: THREE.Material, sheds = 10): void {
  mb.add(cylBetween(base, base.clone().setY(base.y + h), r * 0.45, 8), mat);
  const shed = cyl(r, r, 0.06, 10);
  for (let i = 0; i < sheds; i++) mb.addAt(shed, mat, base.clone().setY(base.y + ((i + 0.5) / sheds) * h));
}

/** Fachwerkmast (Gittermast) als dünne Stäbe zwischen 4 Eckstielen */
function lattice(mb: MeshBuilder, base: THREE.Vector3, h: number, w0: number, w1: number, mat: THREE.Material, panels = 8): void {
  const corner = (y: number, sx: number, sz: number): THREE.Vector3 => {
    const t = y / h;
    const w = (w0 + (w1 - w0) * t) / 2;
    return new THREE.Vector3(base.x + sx * w, base.y + y, base.z + sz * w);
  };
  const cs: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of cs) mb.add(cylBetween(corner(0, sx, sz), corner(h, sx, sz), 0.12, 5), mat);
  for (let p = 0; p < panels; p++) {
    const ya = (p / panels) * h;
    const yb = ((p + 1) / panels) * h;
    for (let i = 0; i < 4; i++) {
      const [ax, az] = cs[i];
      const [bx, bz] = cs[(i + 1) % 4];
      mb.add(cylBetween(corner(ya, ax, az), corner(yb, bx, bz), 0.05, 4), mat);
      mb.add(cylBetween(corner(yb, ax, az), corner(yb, bx, bz), 0.05, 4), mat);
    }
  }
}

function transformerUnit(mb: MeshBuilder, model: PlantModel, c: THREE.Vector3, size: THREE.Vector3, bushings: number, hv: boolean): void {
  const M = model.mats;
  const tg = M.get('transformerGrey');
  // Kessel
  mb.addAt(box(size.x, size.y, size.z), tg, c.clone().setY(c.y + size.y / 2 + 0.6));
  mb.addAt(box(size.x + 0.4, 0.3, size.z + 0.4), tg, c.clone().setY(c.y + size.y + 0.75));
  // Radiatoren (Kühlerbatterien) an beiden Längsseiten
  const nr = Math.floor(size.x / 0.9);
  for (const s of [-1, 1]) {
    for (let i = 0; i < nr; i++) {
      mb.addAt(box(0.12, size.y * 0.85, 1.4), tg, new THREE.Vector3(c.x - size.x / 2 + 0.45 + i * 0.9, c.y + 0.6 + size.y * 0.5, c.z + s * (size.z / 2 + 0.9)));
    }
    mb.addAt(box(size.x - 0.4, 0.2, 0.3), tg, new THREE.Vector3(c.x, c.y + size.y * 0.9, c.z + s * (size.z / 2 + 0.3)));
  }
  // Ausdehnungsgefäß
  const cons = cyl(0.55, 0.55, size.x * 0.6, 16);
  cons.rotateZ(Math.PI / 2);
  mb.addAt(cons, tg, new THREE.Vector3(c.x - size.x * 0.1, c.y + size.y + 2.2, c.z - size.z / 2 + 0.6));
  mb.add(cylBetween(new THREE.Vector3(c.x - size.x * 0.3, c.y + size.y + 0.9, c.z - size.z / 2 + 0.6), new THREE.Vector3(c.x - size.x * 0.3, c.y + size.y + 1.7, c.z - size.z / 2 + 0.6), 0.08, 6), tg);
  // Durchführungen
  for (let i = 0; i < bushings; i++) {
    const p = new THREE.Vector3(c.x + (i - (bushings - 1) / 2) * 1.6, c.y + size.y + 0.9, c.z + 0.6);
    insulator(mb, p, hv && i === 0 ? 5.5 : 2.2, hv && i === 0 ? 0.42 : 0.3, M.get('porcelain'), hv && i === 0 ? 18 : 7);
  }
  // Fundament mit Ölauffangwanne (Schotter)
  mb.addAt(box(size.x + 5, 0.6, size.z + 6), M.get('concreteDark'), c.clone().setY(c.y + 0.3));
}

export function buildElectrical(model: PlantModel): void {
  const M = model.mats;
  const T = SITE.transformers;
  // ---------- Maschinentransformatoren (3 × 1-phasig, ~ 560 MVA je Einheit (A)) ----------
  {
    const mb = new MeshBuilder();
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Vector3(T.x, 0, T.z + i * 14);
      transformerUnit(mb, model, c, new THREE.Vector3(9, 6.5, 4.4), 2, true);
      // Brandschutzwände zwischen den Einheiten
      if (i < 2) mb.addAt(box(12, 11, 0.6), M.get('concrete'), new THREE.Vector3(T.x, 5.5, T.z + i * 14 + 7));
      model.collision.addBoxCS(c.x, 4, c.z, 12, 8, 7, false);
    }
    // Abspannportal Richtung Schaltanlage
    const gx = T.x - 16;
    for (const z of [T.z - 4, T.z + 32]) lattice(mb, new THREE.Vector3(gx, 0, z), 24, 1.6, 1.0, M.get('steel'), 6);
    mb.addAt(box(1.2, 1.2, 36), M.get('steel'), new THREE.Vector3(gx, 24, T.z + 14));
    model.add('mainTrafo', mb.build(), { explode: new THREE.Vector3(-6, 6, 0) });
  }
  // ---------- Eigenbedarfs- und Reservetransformatoren ----------
  {
    const mb = new MeshBuilder();
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Vector3(T.x + 2, 0, T.z - 22 - i * 11);
      transformerUnit(mb, model, c, new THREE.Vector3(6, 4.6, 3.4), 3, false);
      if (i < 2) mb.addAt(box(9, 8, 0.5), M.get('concrete'), new THREE.Vector3(T.x + 2, 4, T.z - 27.5 - i * 11));
      model.collision.addBoxCS(c.x, 3, c.z, 9, 6, 5.5, false);
    }
    model.add('auxTrafo', mb.build(), { explode: new THREE.Vector3(-6, 6, 0) });
  }
  // ---------- 380-kV-Schaltanlage ----------
  {
    const mb = new MeshBuilder();
    const sy = SITE.switchyard;
    const x0 = sy.x - sy.w / 2;
    const z0 = sy.z - sy.d / 2;
    // Schotterfläche
    const gr = new THREE.PlaneGeometry(sy.w, sy.d).rotateX(-Math.PI / 2);
    const uv = gr.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sy.w * 0.15, uv.getY(i) * sy.d * 0.15);
    mb.addAt(gr, M.get('ground'), new THREE.Vector3(sy.x, 0.03, sy.z));
    // Sammelschienen-Portale (2 Sammelschienen) in Querrichtung
    const bays = 6;
    const bayW = sy.w / bays;
    for (const zb of [z0 + 18, z0 + 34]) {
      for (let b = 0; b <= bays; b++) lattice(mb, new THREE.Vector3(x0 + b * bayW, 0, zb), 18, 1.4, 0.9, M.get('steel'), 5);
      mb.addAt(box(sy.w, 1.0, 1.0), M.get('steel'), new THREE.Vector3(sy.x, 18, zb));
      for (const dz of [-1.5, 0, 1.5]) mb.add(cylBetween(new THREE.Vector3(x0, 16.5, zb + dz), new THREE.Vector3(x0 + sy.w, 16.5, zb + dz), 0.12, 6), M.get('steel'));
    }
    // Feldgeräte je Abzweig: Leistungsschalter, Trenner, Wandler (3 Phasen)
    for (let b = 0; b < bays; b++) {
      const xb = x0 + (b + 0.5) * bayW;
      for (let ph = 0; ph < 3; ph++) {
        const x = xb + (ph - 1) * 4;
        for (const [zz, kind] of [
          [z0 + 46, 'breaker'],
          [z0 + 54, 'ct'],
          [z0 + 62, 'disc'],
          [z0 + 26, 'disc'],
        ] as [number, string][]) {
          const base = new THREE.Vector3(x, 0, zz);
          mb.addAt(box(0.8, 3.2, 0.8), M.get('steel'), base.clone().setY(1.6));
          if (kind === 'breaker') {
            insulator(mb, base.clone().setY(3.2), 4.5, 0.38, M.get('porcelain'), 12);
            mb.addAt(box(1.2, 1.4, 0.8), M.get('paintGrey'), base.clone().setY(2.4).add(new THREE.Vector3(0, 0, 0.9)));
          } else if (kind === 'ct') {
            insulator(mb, base.clone().setY(3.2), 3.8, 0.42, M.get('porcelain'), 10);
            mb.addAt(cyl(0.6, 0.6, 1.0, 12), M.get('transformerGrey'), base.clone().setY(7.5));
          } else {
            insulator(mb, base.clone().setY(3.2), 3.6, 0.3, M.get('porcelain'), 9);
            insulator(mb, base.clone().setY(3.2).add(new THREE.Vector3(0, 0, 2.4)), 3.6, 0.3, M.get('porcelain'), 9);
            mb.add(cylBetween(base.clone().setY(6.9), base.clone().setY(6.9).add(new THREE.Vector3(0, 0, 2.4)), 0.06, 6), M.get('steel'));
          }
        }
        // Leiterseile Feld → Sammelschiene
        mb.add(cylBetween(new THREE.Vector3(x, 8.5, z0 + 46), new THREE.Vector3(x, 16.4, z0 + 34), 0.04, 4), M.get('steel'));
        mb.add(cylBetween(new THREE.Vector3(x, 7.5, z0 + 62), new THREE.Vector3(x, 8.5, z0 + 46), 0.04, 4), M.get('steel'));
      }
      // Abgangsportal Freileitung
      lattice(mb, new THREE.Vector3(xb - 7, 0, z0 + sy.d - 12), 22, 1.4, 0.9, M.get('steel'), 6);
      lattice(mb, new THREE.Vector3(xb + 7, 0, z0 + sy.d - 12), 22, 1.4, 0.9, M.get('steel'), 6);
      mb.addAt(box(15, 0.9, 0.9), M.get('steel'), new THREE.Vector3(xb, 22, z0 + sy.d - 12));
    }
    // Relaishaus
    mb.addAt(box(24, 6, 10), M.get('concreteLight'), new THREE.Vector3(x0 + 16, 3, z0 + 6));
    mb.addAt(box(24.4, 0.4, 10.4), M.get('roofGravel'), new THREE.Vector3(x0 + 16, 6.2, z0 + 6));
    // Zaun
    const fenceMat = M.get('grating');
    for (const [a, b] of [
      [new THREE.Vector3(x0 - 3, 0, z0 - 3), new THREE.Vector3(x0 + sy.w + 3, 0, z0 - 3)],
      [new THREE.Vector3(x0 - 3, 0, z0 + sy.d + 3), new THREE.Vector3(x0 + sy.w + 3, 0, z0 + sy.d + 3)],
      [new THREE.Vector3(x0 - 3, 0, z0 - 3), new THREE.Vector3(x0 - 3, 0, z0 + sy.d + 3)],
      [new THREE.Vector3(x0 + sy.w + 3, 0, z0 - 3), new THREE.Vector3(x0 + sy.w + 3, 0, z0 + sy.d + 3)],
    ] as [THREE.Vector3, THREE.Vector3][]) {
      const len = a.distanceTo(b);
      const g = new THREE.PlaneGeometry(len, 2.4);
      const fuv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * len * 0.8, fuv.getY(i) * 2);
      const rot = Math.atan2(-(b.z - a.z), b.x - a.x);
      mb.addAt(g, fenceMat, a.clone().lerp(b, 0.5).setY(1.2), new THREE.Euler(0, rot, 0));
    }
    model.add('switchyard', mb.build(), { explode: new THREE.Vector3(0, 8, 0) });
    model.collision.addBoxCS(x0 + 16, 3, z0 + 6, 24, 6, 10, false);
  }
  // ---------- Verbindung Trafo → Schaltanlage und Freileitung nach Westen ----------
  {
    const mb = new MeshBuilder();
    const sy = SITE.switchyard;
    const wire = M.get('steel');
    // Donaumast (2 Traversen, 6 Leiterseile + Erdseil)
    const tower = new MeshBuilder();
    lattice(tower, new THREE.Vector3(0, 0, 0), 46, 8, 2.2, M.get('steel'), 10);
    lattice(tower, new THREE.Vector3(0, 46, 0), 12, 2.2, 0.8, M.get('steel'), 3);
    for (const [y, w] of [
      [36, 22],
      [48, 14],
    ]) {
      tower.add(cylBetween(new THREE.Vector3(-w / 2, y, -1), new THREE.Vector3(w / 2, y, -1), 0.1, 4), M.get('steel'));
      tower.add(cylBetween(new THREE.Vector3(-w / 2, y, 1), new THREE.Vector3(w / 2, y, 1), 0.1, 4), M.get('steel'));
      tower.add(cylBetween(new THREE.Vector3(-w / 2, y - 2, 0), new THREE.Vector3(-1, y - 0.2, 0), 0.08, 4), M.get('steel'));
      tower.add(cylBetween(new THREE.Vector3(w / 2, y - 2, 0), new THREE.Vector3(1, y - 0.2, 0), 0.08, 4), M.get('steel'));
      for (const s of [-1, 1]) for (const xo of [w / 2 - 0.5, w / 4]) insulatorString(tower, new THREE.Vector3(s * xo, y, 0), M.get('porcelain'));
    }
    const towerGeo = tower.build();
    const towerXs = [-420, -760, -1100, -1440, -1780];
    const z = SITE.powerLine.z;
    const heads: THREE.Vector3[][] = [];
    const towers: THREE.Object3D[] = [];
    for (const x of towerXs) {
      const t = towerGeo.clone();
      t.position.set(x, groundAt(x, z), z);
      t.rotation.y = Math.PI / 2;
      mb.addAt(box(10, 1.2, 10), M.get('concreteDark'), new THREE.Vector3(x, groundAt(x, z) + 0.2, z));
      heads.push(attachPoints(x, groundAt(x, z), z));
      towers.push(t);
    }
    // Anfangspunkte am Abgangsportal der Schaltanlage
    const startX = sy.x - sy.w / 2;
    const gantry: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) gantry.push(new THREE.Vector3(startX - 2, 20, sy.z + sy.d / 2 - 12 - 18 + i * 6));
    // Seile als Kettenlinien
    const chain = [gantry, ...heads];
    for (let s = 0; s < chain.length - 1; s++) {
      for (let i = 0; i < 6; i++) catenary(mb, chain[s][i], chain[s + 1][i], s === 0 ? 3 : 9, wire);
    }
    // Trafo → Schaltanlage (Seilverbindung über Portale)
    const T = SITE.transformers;
    for (let i = 0; i < 3; i++) {
      const a = new THREE.Vector3(T.x - 16, 23.4, T.z + 6 + i * 8);
      const b = new THREE.Vector3(sy.x + sy.w / 2 - 6, 17.8, sy.z - sy.d / 2 + 34 + (i - 1) * 1.5);
      catenary(mb, a, b, 4, wire);
      catenary(mb, new THREE.Vector3(T.x, 7.6 + 5, T.z + i * 14), a, 1, wire);
    }
    const g = mb.build();
    for (const t of towers) g.add(t);
    model.add('powerLine', g, { explode: new THREE.Vector3(0, 10, 0) });
  }
}

/** Geländehöhe am Maststandort (minus etwas, damit das Fundament einbindet) */
function groundAt(x: number, z: number): number {
  return terrainHeight(x, z) - 0.3;
}

/** Aufhängepunkte der 6 Leiterseile eines (um 90° gedrehten) Donaumasts, z aufsteigend */
function attachPoints(x: number, y0: number, z: number): THREE.Vector3[] {
  const order: [number, number][] = [
    [36, -10.5],
    [36, -5.5],
    [48, -6.5],
    [48, 6.5],
    [36, 5.5],
    [36, 10.5],
  ];
  return order.map(([y, dz]) => new THREE.Vector3(x, y0 + y - 3.2, z + dz));
}

function insulatorString(mb: MeshBuilder, top: THREE.Vector3, mat: THREE.Material): void {
  mb.add(cylBetween(top, top.clone().setY(top.y - 3.2), 0.05, 4), mat);
  const disc = cyl(0.16, 0.16, 0.05, 8);
  for (let i = 0; i < 8; i++) mb.addAt(disc, mat, top.clone().setY(top.y - 0.3 - i * 0.36));
}

/** Kettenlinie (Parabel-Näherung) mit Durchhang sag (m) als dünne Röhre */
function catenary(mb: MeshBuilder, a: THREE.Vector3, b: THREE.Vector3, sag: number, mat: THREE.Material): void {
  const n = 16;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= 4 * sag * t * (1 - t);
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  mb.add(new THREE.TubeGeometry(curve, n * 2, 0.04, 3, false), mat);
}
