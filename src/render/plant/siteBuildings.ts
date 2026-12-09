import * as THREE from 'three';
import type { PlantModel } from './plantModel';
import { MeshBuilder, box, cyl, cylBetween, ring, vessel, windowBand, stairs, platform, railing } from './geom';
import { SITE } from './layout';

/**
 * Nebengebäude und Gelände: Schaltanlagengebäude (mit Warte), Reaktorhilfsanlagengebäude, Fortluftkamin,
 * Notstromdiesel, Notspeisegebäude, Einlaufbauwerk, Bürogebäude, Straßen, Zaun, Beleuchtung.
 */

interface BuildingOpts {
  wall?: THREE.Material;
  roof?: THREE.Material;
  windowRows?: number[];
  windowMat?: THREE.Material;
  frame?: THREE.Material;
  parapet?: number;
  windowSides?: ('n' | 's' | 'e' | 'w')[];
}

/** Quaderförmiges Gebäude mit Attika, Kiesdach, optionalen Fensterbändern. Fügt eine Kollisionsbox hinzu. */
function building(model: PlantModel, mb: MeshBuilder, c: THREE.Vector3, w: number, d: number, h: number, o: BuildingOpts = {}, collide = true): void {
  const M = model.mats;
  const wall = o.wall ?? M.get('concreteLight');
  mb.addAt(box(w, h, d), wall, c.clone().setY(c.y + h / 2));
  mb.addAt(box(w - 0.6, 0.3, d - 0.6), o.roof ?? M.get('roofGravel'), c.clone().setY(c.y + h + 0.15));
  const p = o.parapet ?? 0.8;
  for (const [sx, sz, lx, lz] of [
    [0, d / 2, w + 0.2, 0.3],
    [0, -d / 2, w + 0.2, 0.3],
    [w / 2, 0, 0.3, d],
    [-w / 2, 0, 0.3, d],
  ]) {
    mb.addAt(box(lx, p, lz), M.get('concreteDark'), new THREE.Vector3(c.x + sx, c.y + h + p / 2, c.z + sz));
  }
  // Sockel
  mb.addAt(box(w + 0.3, 0.8, d + 0.3), M.get('concreteDark'), c.clone().setY(c.y + 0.4));
  if (o.windowRows) {
    const wm = o.windowMat ?? M.get('window');
    const sides = o.windowSides ?? ['n', 's', 'e', 'w'];
    for (const y of o.windowRows) {
      for (const s of sides) {
        const n = s === 'n' ? new THREE.Vector3(0, 0, -1) : s === 's' ? new THREE.Vector3(0, 0, 1) : s === 'e' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-1, 0, 0);
        const len = s === 'n' || s === 's' ? w : d;
        const off = s === 'n' || s === 's' ? d / 2 : w / 2;
        windowBand(mb, c.clone().setY(c.y + y).addScaledVector(n, off), len - 3, 1.5, n, wm, Math.round(len / 2.4), o.frame ?? M.get('steel'));
      }
    }
  }
  if (collide) model.collision.addBoxCS(c.x, c.y + h / 2, c.z, w, h, d, false);
}

function roofUnits(model: PlantModel, mb: MeshBuilder, c: THREE.Vector3, w: number, d: number, h: number, n: number, seed: number): void {
  const M = model.mats;
  let s = seed;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < n; i++) {
    const x = c.x + (rnd() - 0.5) * (w - 8);
    const z = c.z + (rnd() - 0.5) * (d - 8);
    const sx = 2 + rnd() * 4;
    const sz = 2 + rnd() * 3;
    mb.addAt(box(sx, 1.6, sz), M.get('paintGrey'), new THREE.Vector3(x, c.y + h + 1.1, z));
    if (rnd() > 0.5) mb.addAt(cyl(0.7, 0.7, 0.6, 14), M.get('steel'), new THREE.Vector3(x, c.y + h + 2.2, z));
  }
}

export function buildSiteBuildings(model: PlantModel): void {
  const M = model.mats;
  // ---------- Schaltanlagengebäude ----------
  {
    const mb = new MeshBuilder();
    const cb = SITE.controlBuilding;
    const c = new THREE.Vector3(cb.x, 0, cb.z);
    const t = 0.6;
    const wall = M.get('concreteLight');
    const x0 = cb.x - cb.w / 2;
    const x1 = cb.x + cb.w / 2;
    const z0 = cb.z - cb.d / 2;
    const z1 = cb.z + cb.d / 2;
    // Außenwände einzeln (begehbar, Tür an der Nordseite bei x = 22)
    const doorX = 22;
    mb.addAt(box(cb.w, cb.h, t), wall, new THREE.Vector3(cb.x, cb.h / 2, z1 - t / 2));
    mb.addAt(box(doorX - 1.5 - x0, cb.h, t), wall, new THREE.Vector3((x0 + doorX - 1.5) / 2, cb.h / 2, z0 + t / 2));
    mb.addAt(box(x1 - doorX - 1.5, cb.h, t), wall, new THREE.Vector3((x1 + doorX + 1.5) / 2, cb.h / 2, z0 + t / 2));
    mb.addAt(box(3, cb.h - 3, t), wall, new THREE.Vector3(doorX, 3 + (cb.h - 3) / 2, z0 + t / 2));
    mb.addAt(box(2.8, 2.8, 0.1), M.get('paintGrey'), new THREE.Vector3(doorX, 1.4, z0 - 0.05));
    mb.addAt(box(4, 0.2, 2), M.get('concreteDark'), new THREE.Vector3(doorX, 3.2, z0 - 1));
    for (const x of [x0, x1]) mb.addAt(box(t, cb.h, cb.d), wall, new THREE.Vector3(x + (x === x0 ? t / 2 : -t / 2), cb.h / 2, cb.z));
    mb.addAt(box(cb.w, 0.5, cb.d), M.get('concreteDark'), new THREE.Vector3(cb.x, cb.h + 0.25, cb.z));
    mb.addAt(box(cb.w - 0.6, 0.3, cb.d - 0.6), M.get('roofGravel'), new THREE.Vector3(cb.x, cb.h + 0.65, cb.z));
    roofUnits(model, mb, c, cb.w, cb.d, cb.h + 0.5, 6, 91);
    // Lisenen / Fassadengliederung (Bunkerartig, wenige Fenster: Büros im 3. OG)
    windowBand(mb, new THREE.Vector3(cb.x - 6, 24, z0), cb.w - 20, 1.4, new THREE.Vector3(0, 0, -1), M.get('window'), 14, M.get('steel'));
    windowBand(mb, new THREE.Vector3(cb.x, 24, z1), cb.w - 6, 1.4, new THREE.Vector3(0, 0, 1), M.get('window'), 18, M.get('steel'));
    for (let i = 0; i <= 8; i++) mb.addAt(box(0.4, cb.h, 0.3), M.get('concreteDark'), new THREE.Vector3(x0 + (i * cb.w) / 8, cb.h / 2, z0 - 0.15));
    // Decken (EG/ 1.OG / Warte / Lüftung)
    const cr = { x0: -14, x1: 14, z0: cb.z - 8, z1: cb.z + 8 };
    const stair = { x0: 18.5, x1: 25.5, z0: z0 + 0.6, z1: z0 + 16 };
    const slabY = SITE.controlBuilding.controlRoomY;
    const slab = (ax: number, bx: number, az: number, bz: number, y: number): void => {
      mb.addAt(box(bx - ax, 0.4, bz - az), M.get('concreteLight'), new THREE.Vector3((ax + bx) / 2, y - 0.2, (az + bz) / 2));
      model.collision.addBox(new THREE.Vector3(ax, y - 0.4, az), new THREE.Vector3(bx, y, bz));
    };
    for (const y of [slabY, 19]) {
      slab(x0 + t, stair.x0, z0 + t, z1 - t, y);
      slab(stair.x1, x1 - t, z0 + t, z1 - t, y);
      slab(stair.x0, stair.x1, stair.z1, z1 - t, y);
    }
    // Treppenhaus EG → Wartenebene
    const s1 = stairs(mb, new THREE.Vector3(20.2, 0, z0 + 1.5), new THREE.Vector3(20.2, slabY / 2, z0 + 12.5), 2.2, M.get('concreteLight'), M.get('steel'));
    platform(mb, new THREE.Vector3(22, slabY / 2, z0 + 14), 7, 3, M.get('concreteLight'), M.get('concreteDark'));
    model.collision.addBox(new THREE.Vector3(18.5, slabY / 2 - 0.3, z0 + 12.5), new THREE.Vector3(25.5, slabY / 2, z0 + 15.5));
    const s2 = stairs(mb, new THREE.Vector3(23.8, slabY / 2, z0 + 12.5), new THREE.Vector3(23.8, slabY, z0 + 1.5), 2.2, M.get('concreteLight'), M.get('steel'));
    platform(mb, new THREE.Vector3(22, slabY, z0 + 1.2), 7, 1.6, M.get('concreteLight'), M.get('concreteDark'));
    model.collision.addBox(new THREE.Vector3(18.5, slabY - 0.3, z0 + 0.6), new THREE.Vector3(25.5, slabY, z0 + 2));
    for (const st of [...s1, ...s2]) model.collision.addBoxCS(st.center.x, st.center.y - 0.1, st.center.z, 2.2, 0.2, st.size.x + 0.05);
    model.collision.addBoxCS(22, slabY / 2, z0 + 7, 0.3, slabY, 11, false); // Treppenauge
    railing(mb, [new THREE.Vector3(stair.x0, slabY, z0 + 2), new THREE.Vector3(stair.x0, slabY, stair.z1)], M.get('steel'));
    // Flur auf Wartenebene → Wartentür (Ostwand der Warte)
    mb.addAt(box(0.2, 2.6, 1.6), M.get('paintGrey'), new THREE.Vector3(cr.x1 + 0.05, slabY + 1.3, cb.z - 4));
    // Außenwand-Kollision (Tür frei lassen)
    const C = model.collision;
    C.addBoxCS(cb.x, cb.h / 2, z1, cb.w, cb.h, 0.8, false);
    C.addBoxCS((x0 + doorX - 1.5) / 2, cb.h / 2, z0, doorX - 1.5 - x0, cb.h, 0.8, false);
    C.addBoxCS((x1 + doorX + 1.5) / 2, cb.h / 2, z0, x1 - doorX - 1.5, cb.h, 0.8, false);
    C.addBoxCS(doorX, 3 + (cb.h - 3) / 2, z0, 3, cb.h - 3, 0.8, false);
    C.addBoxCS(x0, cb.h / 2, cb.z, 0.8, cb.h, cb.d, false);
    C.addBoxCS(x1, cb.h / 2, cb.z, 0.8, cb.h, cb.d, false);
    // EG: Schaltschrankreihen (Hindernisse) – Eindruck der Schaltanlagenräume
    for (let r = 0; r < 4; r++) {
      const z = z0 + 18 + r * 2.4;
      mb.addAt(box(30, 2.2, 0.8), M.get('paintGrey'), new THREE.Vector3(-6, 1.1, z));
      C.addBoxCS(-6, 1.1, z, 30, 2.2, 0.8, false);
    }
    model.add('controlBuilding', mb.build(), { explode: new THREE.Vector3(0, 40, -20) });
    model.fx.controlRoomCenter = new THREE.Object3D();
    model.fx.controlRoomCenter.position.set(0, slabY, cb.z);
  }
  // ---------- Reaktorhilfsanlagengebäude + Fortluftkamin ----------
  {
    const mb = new MeshBuilder();
    const ab = SITE.auxBuilding;
    const c = new THREE.Vector3(ab.x, 0, ab.z);
    building(model, mb, c, ab.w, ab.d, ab.h, { windowRows: [ab.h - 4], windowSides: ['s', 'e'] });
    roofUnits(model, mb, c, ab.w, ab.d, ab.h, 8, 17);
    // Rohrbrücke zum Reaktorgebäude
    mb.addAt(box(12, 3, 4), M.get('concreteLight'), new THREE.Vector3(ab.x - ab.w / 2 - 4, 18, ab.z - 10));
    // Abluftkanal zum Kamin
    mb.addAt(box(2.4, 2.4, 14), M.get('steel'), new THREE.Vector3(ab.x + 12, ab.h + 1.4, ab.z - ab.d / 2 - 2));
    model.add('auxBuilding', mb.build(), { explode: new THREE.Vector3(14, 20, 10) });
  }
  {
    const mb = new MeshBuilder();
    const ab = SITE.auxBuilding;
    const sx = ab.x + 12;
    const sz = ab.z - ab.d / 2 - 10;
    const H = 150; // (A) Fortluftkaminhöhe
    mb.addAt(cyl(2.0, 2.8, H, 32), M.get('steelContainment'), new THREE.Vector3(sx, H / 2, sz));
    // Gittergerüst (Stützkonstruktion) bis 2/3 Höhe
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const b0 = new THREE.Vector3(sx + Math.cos(a) * 9, 0, sz + Math.sin(a) * 9);
      const b1 = new THREE.Vector3(sx + Math.cos(a) * 2.6, H * 0.66, sz + Math.sin(a) * 2.6);
      mb.add(cylBetween(b0, b1, 0.35, 8), M.get('steel'));
      for (let k = 1; k < 8; k++) {
        const p = b0.clone().lerp(b1, k / 8);
        const a2 = ((i + 1) / 3) * Math.PI * 2;
        const q0 = new THREE.Vector3(sx + Math.cos(a2) * 9, 0, sz + Math.sin(a2) * 9);
        const q1 = new THREE.Vector3(sx + Math.cos(a2) * 2.6, H * 0.66, sz + Math.sin(a2) * 2.6);
        mb.add(cylBetween(p, q0.clone().lerp(q1, (k + 1) / 8), 0.12, 5), M.get('steel'));
      }
    }
    // rot-weiße Tageskennzeichnung am Kopf
    for (let k = 0; k < 5; k++) mb.addAt(cyl(2.03 + k * 0.01, 2.03 + k * 0.01, 6, 32, true), k % 2 ? M.get('paintWhite') : M.get('paintRed'), new THREE.Vector3(sx, H - 3 - k * 6, sz));
    const red = M.variant('lampWarm', 'red', (m) => m.emissive.set(0xff2a1a));
    for (const y of [H + 0.4, H * 0.5]) for (let i = 0; i < 4; i++) mb.addAt(box(0.4, 0.4, 0.4), red, new THREE.Vector3(sx + Math.cos((i * Math.PI) / 2) * 2.2, y, sz + Math.sin((i * Math.PI) / 2) * 2.2));
    if (!model.nightLights.includes(red)) model.nightLights.push(red);
    model.add('stack', mb.build(), { explode: new THREE.Vector3(10, 0, 0), labelOffset: new THREE.Vector3(0, 4, 0) });
    // Austritt der gefilterten Druckentlastung (Venting) über den Fortluftkamin
    model.fx.stackTop = new THREE.Object3D();
    model.fx.stackTop.position.set(sx, H + 1, sz);
    model.collision.addCylinder({ x: sx, z: sz, r: 3, y0: 0, y1: H });
  }
  // ---------- Notstromdieselgebäude ----------
  for (const [id, d, rot] of [
    ['dieselA', SITE.dieselA, 0],
    ['dieselB', SITE.dieselB, 0],
  ] as [string, { x: number; z: number; w: number; d: number; h: number }, number][]) {
    const mb = new MeshBuilder();
    const c = new THREE.Vector3(d.x, 0, d.z);
    void rot;
    building(model, mb, c, d.w, d.d, d.h, { wall: M.get('concrete') });
    // Lüftungsjalousien
    for (let i = 0; i < 4; i++) {
      const x = d.x - d.w / 2 + 5 + i * 10;
      mb.addAt(box(4, 3, 0.2), M.get('paintGrey'), new THREE.Vector3(x, d.h - 4, d.z + d.d / 2 + 0.1));
      for (let k = 0; k < 8; k++) mb.addAt(box(4, 0.06, 0.3), M.get('steel'), new THREE.Vector3(x, d.h - 5.4 + k * 0.38, d.z + d.d / 2 + 0.25));
    }
    // Abgasschornsteine (2 Diesel je Gebäude)
    for (let i = 0; i < 2; i++) {
      const p = new THREE.Vector3(d.x - d.w / 4 + i * (d.w / 2), d.h, d.z - 3);
      mb.addAt(cyl(0.7, 0.7, 10, 16), M.get('steel'), p.clone().setY(d.h + 5));
      mb.addAt(cyl(0.85, 0.85, 0.4, 16), M.get('steel'), p.clone().setY(d.h + 10));
      mb.addAt(box(3.2, 2.2, 3.2), M.get('paintGrey'), p.clone().setY(d.h + 1.1));
      const a = new THREE.Object3D();
      a.position.copy(p).setY(d.h + 10.3);
      model.fx[`${id}Exhaust${i}`] = a;
      // Motor + Generator innen (sichtbar im Röntgenmodus)
      const ic = new THREE.Vector3(p.x, 0, d.z + 1);
      mb.addAt(box(9, 3.2, 2.6), M.get('paintBlue'), ic.clone().setY(1.6 + 0.6));
      for (let k = 0; k < 8; k++) mb.addAt(box(0.8, 0.8, 1.0), M.get('paintBlue'), ic.clone().add(new THREE.Vector3(-3.5 + k, 4.2, 0)));
      const gen = cyl(1.3, 1.3, 3, 20);
      gen.rotateZ(Math.PI / 2);
      mb.addAt(gen, M.get('paintGreen'), ic.clone().add(new THREE.Vector3(6.2, 1.9, 0)));
      mb.addAt(box(16, 0.6, 4), M.get('concreteDark'), ic.clone().add(new THREE.Vector3(1.5, 0.3, 0)));
    }
    model.add(id, mb.build(), { explode: new THREE.Vector3(0, 18, 0) });
  }
  // ---------- Notspeisegebäude (mit D2-Dieseln und Deionatbecken) ----------
  {
    const mb = new MeshBuilder();
    const e = SITE.feedwaterEmergency;
    const c = new THREE.Vector3(e.x, 0, e.z);
    building(model, mb, c, e.w, e.d, e.h, { wall: M.get('concrete') });
    for (let i = 0; i < 4; i++) mb.addAt(cyl(0.5, 0.5, 6, 12), M.get('steel'), new THREE.Vector3(e.x - 9 + i * 6, e.h + 3, e.z + 4));
    // Deionatbecken (Vorratsbehälter) außen
    for (let i = 0; i < 2; i++) mb.addAt(vessel(4, 8, 0.25, 32, false, true), M.get('paintWhite'), new THREE.Vector3(e.x + e.w / 2 + 6, 4, e.z - 5 + i * 10));
    model.add('efw', mb.build(), { explode: new THREE.Vector3(0, 16, 6) });
  }
  // ---------- Einlaufbauwerk am Fluss ----------
  {
    const mb = new MeshBuilder();
    const ik = SITE.intake;
    const zb = 156;
    const ze = 194;
    const yb = -7;
    mb.addAt(box(30, 8 - yb, ze - zb), M.get('concrete'), new THREE.Vector3(ik.x, (8 + yb) / 2, (zb + ze) / 2));
    mb.addAt(box(30.4, 0.4, ze - zb + 0.4), M.get('roofGravel'), new THREE.Vector3(ik.x, 8.2, (zb + ze) / 2));
    // Einlaufkammern mit Rechen
    for (let i = 0; i < 4; i++) {
      const x = ik.x - 11 + i * 7.3;
      mb.addAt(box(5, 5, 0.3), M.get('paintBlack'), new THREE.Vector3(x, -3.6, ze + 0.2));
      for (let k = 0; k < 14; k++) mb.addAt(box(0.06, 5, 0.1), M.get('steel'), new THREE.Vector3(x - 2.4 + k * 0.37, -3.6, ze + 0.45));
    }
    // Rechenreinigungsmaschine auf Schienen
    mb.addAt(box(30, 0.2, 0.3), M.get('steel'), new THREE.Vector3(ik.x, 8.5, ze - 1));
    mb.addAt(box(4, 4, 2.6), M.get('paintYellow'), new THREE.Vector3(ik.x + 5, 10.4, ze - 1.4));
    windowBand(mb, new THREE.Vector3(ik.x, 5.5, zb), 24, 1.4, new THREE.Vector3(0, 0, -1), M.get('window'), 10, M.get('steel'));
    // Nebenkühlwasserleitungen zum Werk (erdverlegt angedeutet durch Schachtdeckel)
    for (let z = 140; z > 40; z -= 20) mb.addAt(cyl(0.9, 0.9, 0.2, 16), M.get('concreteDark'), new THREE.Vector3(ik.x, 0.1, z));
    model.add('intake', mb.build(), { explode: new THREE.Vector3(0, 10, 10) });
    model.collision.addBoxCS(ik.x, 4, (zb + ze) / 2, 30, 8, ze - zb, false);
  }
  // ---------- Bürogebäude, Wache, Gelände ----------
  {
    const mb = new MeshBuilder();
    const of = SITE.office;
    building(model, mb, new THREE.Vector3(of.x, 0, of.z), 44, 16, 12.5, { wall: M.get('claddingWhite'), windowRows: [2.2, 6.2, 10.2] });
    building(model, mb, new THREE.Vector3(of.x - 30, 0, of.z + 10), 16, 22, 8.5, { wall: M.get('claddingWhite'), windowRows: [2.2, 6.2] });
    model.add('office', mb.build(), { explode: new THREE.Vector3(0, 10, 0) });
  }
  buildSiteInfrastructure(model);
}

function buildSiteInfrastructure(model: PlantModel): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  const f = SITE.fence;
  const road = M.variant('asphalt', 'road', (m) => {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
  });
  const apron = M.variant('ground', 'apron', (m) => {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    m.polygonOffsetUnits = -1;
    m.color.setRGB(0.72, 0.71, 0.68);
  });
  const plane = (x0: number, z0: number, x1: number, z1: number, mat: THREE.Material, y = 0.02, uvs = 0.12): void => {
    const w = Math.abs(x1 - x0);
    const d = Math.abs(z1 - z0);
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * uvs, uv.getY(i) * d * uvs);
    mb.addAt(g, mat, new THREE.Vector3((x0 + x1) / 2, y, (z0 + z1) / 2));
  };
  // Befestigte Fläche um den Kraftwerksblock
  plane(-200, -95, 100, 100, apron, 0.015, 0.08);
  // Straßen (8 m)
  const roads: [number, number, number, number][] = [
    [116, 100, 124, 168], // Tor → Süd
    [116, -110, 124, 100], // Ost
    [-215, -114, 124, -106], // Nord
    [-219, -114, -211, 100], // West
    [-219, 96, 124, 104], // Süd
    [-64, -190, -56, -110], // zum Kühlturm-Pumpenhaus
    [16, 104, 24, 150], // zum Einlaufbauwerk
    [-300, -110, -219, -102], // zur Schaltanlage
  ];
  for (const [x0, z0, x1, z1] of roads) {
    plane(x0, z0, x1, z1, road, 0.03, 0.12);
  }
  // Mittellinien
  const dash = M.variant('paintWhite', 'roadmark', (m) => {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -3;
    m.polygonOffsetUnits = -3;
  });
  for (const [x0, z0, x1, z1] of roads) {
    const along = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 'x' : 'z';
    const len = along === 'x' ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    for (let s = 2; s < len - 2; s += 9) {
      if (along === 'x') plane(Math.min(x0, x1) + s, (z0 + z1) / 2 - 0.08, Math.min(x0, x1) + s + 4, (z0 + z1) / 2 + 0.08, dash, 0.04, 1);
      else plane((x0 + x1) / 2 - 0.08, Math.min(z0, z1) + s, (x0 + x1) / 2 + 0.08, Math.min(z0, z1) + s + 4, dash, 0.04, 1);
    }
  }
  // Parkplatz am Bürogebäude
  plane(66, 140, 112, 162, road, 0.03, 0.12);
  for (let i = 0; i < 18; i++) plane(68 + i * 2.5, 141, 68.12 + i * 2.5, 146, dash, 0.04, 1);
  // Doppelzaun mit Übersteigschutz
  const fenceMat = M.get('grating');
  const posts = cyl(0.05, 0.05, 3.2, 6);
  const seg = (a: THREE.Vector3, b: THREE.Vector3): void => {
    const len = a.distanceTo(b);
    const g = new THREE.PlaneGeometry(len, 2.8);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * 0.8, uv.getY(i) * 2.4);
    const rot = Math.atan2(-(b.z - a.z), b.x - a.x);
    mb.addAt(g, fenceMat, a.clone().lerp(b, 0.5).setY(1.4), new THREE.Euler(0, rot, 0));
    const n = Math.ceil(len / 4);
    for (let i = 0; i <= n; i++) mb.addAt(posts, M.get('steel'), a.clone().lerp(b, i / n).setY(1.6));
    mb.add(cylBetween(a.clone().setY(3.1), b.clone().setY(3.1), 0.03, 4), M.get('steel'));
    mb.add(cylBetween(a.clone().setY(3.3), b.clone().setY(3.3), 0.03, 4), M.get('steel'));
  };
  const gx = SITE.gate.x;
  const corners = [new THREE.Vector3(f.minX, 0, f.minZ), new THREE.Vector3(f.maxX, 0, f.minZ), new THREE.Vector3(f.maxX, 0, f.maxZ), new THREE.Vector3(f.minX, 0, f.maxZ)];
  seg(corners[0], corners[1]);
  seg(corners[1], corners[2]);
  seg(corners[2], new THREE.Vector3(gx + 6, 0, f.maxZ));
  seg(new THREE.Vector3(gx - 6, 0, f.maxZ), corners[3]);
  seg(corners[3], corners[0]);
  // Zaun-Kollision
  const C = model.collision;
  C.addBoxCS((f.minX + f.maxX) / 2, 1.5, f.minZ, f.maxX - f.minX, 3, 0.4, false);
  C.addBoxCS(f.minX, 1.5, (f.minZ + f.maxZ) / 2, 0.4, 3, f.maxZ - f.minZ, false);
  C.addBoxCS(f.maxX, 1.5, (f.minZ + f.maxZ) / 2, 0.4, 3, f.maxZ - f.minZ, false);
  C.addBoxCS((gx + 6 + f.maxX) / 2, 1.5, f.maxZ, f.maxX - gx - 6, 3, 0.4, false);
  C.addBoxCS((gx - 6 + f.minX) / 2, 1.5, f.maxZ, gx - 6 - f.minX, 3, 0.4, false);
  // Wache mit Schranke
  mb.addAt(box(8, 3.4, 6), M.get('claddingWhite'), new THREE.Vector3(gx + 10, 1.7, f.maxZ - 4));
  mb.addAt(box(9, 0.3, 7), M.get('paintGrey'), new THREE.Vector3(gx + 10, 3.55, f.maxZ - 4));
  windowBand(mb, new THREE.Vector3(gx + 6, 2.2, f.maxZ - 4), 5, 1.2, new THREE.Vector3(-1, 0, 0), M.get('window'), 3, M.get('steel'));
  C.addBoxCS(gx + 10, 1.7, f.maxZ - 4, 8, 3.4, 6, false);
  mb.addAt(box(0.4, 1.1, 0.4), M.get('paintGrey'), new THREE.Vector3(gx + 5, 0.55, f.maxZ));
  mb.addAt(box(9.5, 0.12, 0.12), M.get('paintRed'), new THREE.Vector3(gx + 0.3, 1.0, f.maxZ));
  mb.addAt(box(11, 0.4, 14), M.get('paintGrey'), new THREE.Vector3(gx, 5.2, f.maxZ));
  for (const dx of [-5.3, 5.3]) for (const dz of [-6.8, 6.8]) mb.addAt(box(0.3, 5.2, 0.3), M.get('paintGrey'), new THREE.Vector3(gx + dx, 2.6, f.maxZ + dz));
  // Straßenlaternen entlang der Straßen
  const lamp = M.get('lampWarm');
  if (!model.nightLights.includes(lamp)) model.nightLights.push(lamp);
  const pole = cyl(0.08, 0.12, 9, 8);
  const head = box(1.0, 0.18, 0.4);
  const arm = box(1.4, 0.08, 0.08);
  for (const [x0, z0, x1, z1] of roads.slice(0, 6)) {
    const along = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 'x' : 'z';
    const len = along === 'x' ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    for (let s = 10; s < len; s += 32) {
      const p =
        along === 'x' ? new THREE.Vector3(Math.min(x0, x1) + s, 0, Math.max(z0, z1) + 1) : new THREE.Vector3(Math.max(x0, x1) + 1, 0, Math.min(z0, z1) + s);
      const inward = along === 'x' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(-1, 0, 0);
      mb.addAt(pole, M.get('paintGrey'), p.clone().setY(4.5));
      mb.addAt(arm, M.get('paintGrey'), p.clone().setY(9).addScaledVector(inward, 0.7), new THREE.Euler(0, along === 'x' ? Math.PI / 2 : 0, 0));
      mb.addAt(head, lamp, p.clone().setY(8.9).addScaledVector(inward, 1.4), new THREE.Euler(0, along === 'x' ? Math.PI / 2 : 0, 0));
    }
  }
  // Flutlichtmasten am Reaktorgebäude
  for (const [x, z] of [
    [40, -40],
    [-40, 45],
    [45, 50],
  ]) {
    mb.addAt(cyl(0.2, 0.3, 24, 10), M.get('paintGrey'), new THREE.Vector3(x, 12, z));
    mb.addAt(box(2.4, 1.0, 0.6), lamp, new THREE.Vector3(x, 24.2, z));
  }
  // Kleinteile: Ringleitungen für Feuerlöschwasser (Hydranten)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const p = new THREE.Vector3(Math.cos(a) * 42, 0, Math.sin(a) * 42);
    if (p.x < -30 && Math.abs(p.z) < 26) continue;
    mb.addAt(cyl(0.12, 0.14, 0.9, 8), M.get('paintRed'), p.clone().setY(0.45));
    mb.addAt(ring(0.14, 0.03, 8), M.get('paintRed'), p.clone().setY(0.75));
  }
  model.add('site', mb.build(), { explode: new THREE.Vector3(0, 0, 0) });
}
