import * as THREE from 'three';
import type { PlantModel } from './plantModel';
import { MeshBuilder, box, cyl, cylBetween, lathe, vessel, ring, pipeRun, platform, stairs, railing, valve, iBeam, windowBand } from './geom';
import { SITE } from './layout';
import { sgCenter } from './reactorBuilding';

/**
 * Maschinenhaus (Turbinenhalle) mit Turbosatz, Kondensatoren, Wasser-Dampf-Kreislauf,
 * Armaturenkammer und Frischdampf-/Speisewasserleitungen vom Reaktorgebäude.
 * Turbinenachse radial zum Reaktorgebäude (entlang −x), wie bei KWU-Anlagen.
 */

const TH = SITE.turbineHall;
export const HALL = {
  x0: TH.x + TH.length / 2, // Ostwand (zum Reaktor)
  x1: TH.x - TH.length / 2, // Westwand
  zHalf: TH.width / 2,
  h: TH.height,
  floorY: TH.operatingFloor,
};
export const SHAFT_Y = HALL.floorY + 2.6;

/** Turbosatz entlang der Welle (x-Positionen) */
export const TG = {
  hp: { x0: -68, x1: -79, r: 2.4 },
  lp: [
    { x0: -83, x1: -97 },
    { x0: -101, x1: -115 },
    { x0: -119, x1: -133 },
  ],
  gen: { x0: -137, x1: -152, r: 2.3 },
  exc: { x0: -154, x1: -160 },
};

const VH = { x0: -33, x1: -55, z0: -16, z1: 16, h: 41 }; // Armaturenkammer

export function buildTurbineHall(model: PlantModel): void {
  buildHallStructure(model);
  buildValveHouse(model);
  buildMainSteamLines(model);
  buildTurbines(model);
  buildGenerator(model);
  buildCondensers(model);
  buildMsr(model);
  buildFeedwater(model);
  buildBypass(model);
}

function buildHallStructure(model: PlantModel): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  const { x0, x1, zHalf, h } = HALL;
  const L = x0 - x1;
  const cx = (x0 + x1) / 2;
  const wallT = 0.4;
  const clad = M.get('claddingBlue');
  const cladW = M.get('claddingWhite');
  // Sockel (Beton) und Wände (Trapezblech)
  for (const s of [-1, 1]) {
    mb.addAt(box(L, 4, wallT + 0.2), M.get('concrete'), new THREE.Vector3(cx, 2, s * zHalf));
    mb.addAt(box(L, h - 4 - 8, wallT), clad, new THREE.Vector3(cx, 4 + (h - 12) / 2, s * zHalf));
    mb.addAt(box(L, 8, wallT), cladW, new THREE.Vector3(cx, h - 4, s * zHalf));
    windowBand(mb, new THREE.Vector3(cx, 30, s * (zHalf + 0.2)), L - 8, 2.4, new THREE.Vector3(0, 0, s), M.get('glass'), 28, M.get('steel'));
  }
  // Stirnwände (West mit Montagetor, Ost zum Reaktor)
  for (const [x, s] of [
    [x1, -1],
    [x0, 1],
  ] as [number, number][]) {
    mb.addAt(box(wallT + 0.2, 4, 2 * zHalf), M.get('concrete'), new THREE.Vector3(x, 2, 0));
    if (s < 0) {
      // Tor 12 m × 12 m
      mb.addAt(box(wallT, h - 4, zHalf - 6), clad, new THREE.Vector3(x, 4 + (h - 4) / 2, -(zHalf + 6) / 2));
      mb.addAt(box(wallT, h - 4, zHalf - 6), clad, new THREE.Vector3(x, 4 + (h - 4) / 2, (zHalf + 6) / 2));
      mb.addAt(box(wallT, h - 16, 12), clad, new THREE.Vector3(x, 16 + (h - 16) / 2, 0));
      mb.addAt(box(0.2, 12, 12), M.get('paintGrey'), new THREE.Vector3(x - 0.15, 6, 0));
      for (let y = 1; y < 12; y += 0.6) mb.addAt(box(0.05, 0.05, 12), M.get('steel'), new THREE.Vector3(x - 0.27, y, 0));
    } else {
      mb.addAt(box(wallT, h - 4, 2 * zHalf), clad, new THREE.Vector3(x, 4 + (h - 4) / 2, 0));
    }
  }
  // Dach mit leichtem Gefälle + Kiesschüttung, Attika, Lüfter
  mb.addAt(box(L + 1, 1.2, 2 * zHalf + 1), M.get('roofGravel'), new THREE.Vector3(cx, h + 0.6, 0));
  for (const s of [-1, 1]) mb.addAt(box(L + 1.4, 1.0, 0.4), cladW, new THREE.Vector3(cx, h + 1.5, s * (zHalf + 0.5)));
  for (let i = 0; i < 6; i++) {
    const x = x0 - 12 - i * 18;
    mb.addAt(box(6, 1.8, 4), M.get('paintGrey'), new THREE.Vector3(x, h + 2.1, -8));
    mb.addAt(cyl(1.2, 1.2, 0.8, 16), M.get('steel'), new THREE.Vector3(x, h + 3.4, -8));
  }
  // Stahlstützen innen und Kranbahn
  const bays = Math.round(L / 9);
  const colGeo = box(0.6, h - 1, 0.8);
  for (let i = 0; i <= bays; i++) {
    const x = x1 + (i * L) / bays;
    for (const s of [-1, 1]) mb.addAt(colGeo, M.get('paintGrey'), new THREE.Vector3(x, (h - 1) / 2, s * (zHalf - 0.8)));
  }
  for (const s of [-1, 1]) {
    mb.addAt(iBeam(L, 1.2, 0.6, 0.05), M.get('paintYellow'), new THREE.Vector3(cx, 34, s * (zHalf - 1.4)));
    mb.addAt(box(L, 0.15, 0.15), M.get('steel'), new THREE.Vector3(cx, 34.7, s * (zHalf - 1.4)));
  }
  // Dachbinder
  for (let i = 0; i <= bays; i++) {
    const x = x1 + (i * L) / bays;
    mb.addAt(iBeam(2 * zHalf - 1, 1.6, 0.4, 0.04), M.get('paintGrey'), new THREE.Vector3(x, h - 1.2, 0), new THREE.Euler(0, Math.PI / 2, 0));
  }
  // Turbinenflur (Betriebsebene) mit Aussparung um den Turbosatz, Kellerboden
  const fy = HALL.floorY;
  const slabT = 0.8;
  const opening = { z: 7.2, xa: TG.hp.x0 + 2, xb: TG.exc.x1 - 1 };
  mb.addAt(box(L - 1, slabT, zHalf - opening.z - 0.5), M.get('concreteLight'), new THREE.Vector3(cx, fy - slabT / 2, (zHalf + opening.z) / 2 - 0.25));
  mb.addAt(box(L - 1, slabT, zHalf - opening.z - 0.5), M.get('concreteLight'), new THREE.Vector3(cx, fy - slabT / 2, -(zHalf + opening.z) / 2 + 0.25));
  mb.addAt(box(x0 - opening.xa - 0.5, slabT, 2 * opening.z), M.get('concreteLight'), new THREE.Vector3((x0 + opening.xa) / 2 - 0.25, fy - slabT / 2, 0));
  mb.addAt(box(opening.xb - x1 - 0.5, slabT, 2 * opening.z), M.get('concreteLight'), new THREE.Vector3((opening.xb + x1) / 2 + 0.25, fy - slabT / 2, 0));
  railing(
    mb,
    [
      new THREE.Vector3(opening.xa, fy, -opening.z),
      new THREE.Vector3(opening.xa, fy, opening.z),
    ],
    M.get('paintYellow'),
  );
  // Gelbe Gehweg-Markierungen
  for (const s of [-1, 1]) mb.addAt(box(L - 4, 0.02, 0.15), M.get('paintYellow'), new THREE.Vector3(cx, fy + 0.01, s * (opening.z + 2.2)));
  const floorG = new THREE.PlaneGeometry(L - 1, 2 * zHalf - 1);
  floorG.rotateX(-Math.PI / 2);
  const uv = floorG.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L * 0.25, uv.getY(i) * zHalf * 0.5);
  mb.addAt(floorG, M.get('concreteLight'), new THREE.Vector3(cx, 0.02, 0));
  // Treppenhäuser an der Südwand (zum Turbinenflur)
  const st1 = stairs(mb, new THREE.Vector3(x0 - 6, 0, zHalf - 3.2), new THREE.Vector3(x0 - 6 - 13, 7, zHalf - 3.2), 1.6, M.get('paintGrey'), M.get('paintYellow'));
  platform(mb, new THREE.Vector3(x0 - 21, 7, zHalf - 3.2), 4, 2.2, M.get('grating'), M.get('paintGrey'));
  const st2 = stairs(mb, new THREE.Vector3(x0 - 23, 7, zHalf - 5.4), new THREE.Vector3(x0 - 10, fy, zHalf - 5.4), 1.6, M.get('paintGrey'), M.get('paintYellow'));
  for (const st of [...st1, ...st2]) model.collision.addBoxCS(st.center.x, st.center.y - 0.1, st.center.z, Math.abs(Math.cos(st.rotY)) * st.size.x + Math.abs(Math.sin(st.rotY)) * st.size.z, 0.2, Math.abs(Math.sin(st.rotY)) * st.size.x + Math.abs(Math.cos(st.rotY)) * st.size.z);
  model.collision.addBoxCS(x0 - 21, 6.9, zHalf - 4.3, 4, 0.2, 4.4);
  // Turbinentisch (Betonfundament mit Stützen)
  const tc = M.get('concrete');
  for (let x = TG.hp.x0 + 1; x >= TG.exc.x1; x -= 7) {
    for (const s of [-1, 1]) mb.addAt(box(1.6, fy - 1.2, 1.6), tc, new THREE.Vector3(x, (fy - 1.2) / 2, s * 5.6));
  }
  for (const s of [-1, 1]) mb.addAt(box(TG.hp.x0 - TG.exc.x1 + 3, 1.6, 2.0), tc, new THREE.Vector3((TG.hp.x0 + TG.exc.x1) / 2, fy - 0.8, s * 5.6));
  // Hallenkran
  const crane = new MeshBuilder();
  const kx = -110;
  for (const off of [-1.4, 1.4]) crane.addAt(box(1.0, 2.2, 2 * zHalf - 3.6), M.get('paintYellow'), new THREE.Vector3(kx + off, 35.9, 0));
  for (const s of [-1, 1]) crane.addAt(box(4.4, 1.2, 1.4), M.get('paintYellow'), new THREE.Vector3(kx, 35.1, s * (zHalf - 1.6)));
  crane.addAt(box(4.4, 1.8, 5.5), M.get('paintYellow'), new THREE.Vector3(kx, 37.9, 3));
  crane.addAt(box(2.2, 2.0, 2.0), M.get('glass'), new THREE.Vector3(kx + 1.8, 33.8, zHalf - 4));
  crane.add(cylBetween(new THREE.Vector3(kx, 37, 3), new THREE.Vector3(kx, 24, 3), 0.05, 4), M.get('steel'));
  crane.addAt(box(1.2, 1.6, 0.6), M.get('paintBlack'), new THREE.Vector3(kx, 23.4, 3));
  const g = mb.build();
  g.add(crane.build());
  model.add('turbineHall', g, { explode: new THREE.Vector3(0, 60, 0) });
  // Kollision: Wände (mit Tor im Westen), Turbinenflur
  const c = model.collision;
  for (const s of [-1, 1]) c.addBoxCS(cx, h / 2, s * zHalf, L, h, 0.8, false);
  c.addBoxCS(x0, h / 2, 0, 0.8, h, 2 * zHalf, false);
  c.addBoxCS(x1, h / 2, -(zHalf + 6) / 2, 0.8, h, zHalf - 6, false);
  c.addBoxCS(x1, h / 2, (zHalf + 6) / 2, 0.8, h, zHalf - 6, false);
  c.addBoxCS(x1, 12 + (h - 12) / 2, 0, 0.8, h - 12, 12, false);
  c.addBoxCS(cx, fy - slabT / 2, (zHalf + opening.z) / 2, L, slabT, zHalf - opening.z);
  c.addBoxCS(cx, fy - slabT / 2, -(zHalf + opening.z) / 2, L, slabT, zHalf - opening.z);
  c.addBoxCS((x0 + opening.xa) / 2, fy - slabT / 2, 0, x0 - opening.xa, slabT, 2 * opening.z);
  c.addBoxCS((opening.xb + x1) / 2, fy - slabT / 2, 0, opening.xb - x1, slabT, 2 * opening.z);
  // Turbinentisch als Hindernis im Keller
  c.addBoxCS((TG.hp.x0 + TG.exc.x1) / 2, (fy - 0.8) / 2, 0, TG.hp.x0 - TG.exc.x1 + 2, fy - 0.8, 13.2, false);
}

function buildValveHouse(model: PlantModel): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  const { x0, x1, z0, z1, h } = VH;
  const cx = (x0 + x1) / 2;
  const w = x0 - x1;
  const d = z1 - z0;
  const conc = M.get('concrete');
  // Wände (Stahlbeton, 1.2 m)
  mb.addAt(box(w, h, 1.2), conc, new THREE.Vector3(cx, h / 2, z0 + 0.6));
  mb.addAt(box(w, h, 1.2), conc, new THREE.Vector3(cx, h / 2, z1 - 0.6));
  mb.addAt(box(1.2, h, d), conc, new THREE.Vector3(x1 + 0.6, h / 2, 0));
  mb.addAt(box(1.2, h, d), conc, new THREE.Vector3(x0 - 0.6, h / 2, 0));
  mb.addAt(box(w, 1.0, d), M.get('concreteDark'), new THREE.Vector3(cx, h + 0.5, 0));
  // Zwischendecken
  for (const y of [10, 20, 30]) mb.addAt(box(w - 2.4, 0.5, d - 2.4), M.get('concreteLight'), new THREE.Vector3(cx, y, 0));
  // Abblaseschalldämpfer auf dem Dach (4 Stränge)
  for (let i = 0; i < 4; i++) {
    const z = -10.5 + i * 7;
    const p = new THREE.Vector3(x1 + 6, h + 1, z);
    mb.addAt(cyl(1.0, 1.0, 7, 20), M.get('steel'), p.clone().setY(h + 4.5));
    mb.addAt(cyl(1.15, 1.15, 0.3, 20), M.get('steel'), p.clone().setY(h + 8.1));
    mb.addAt(cyl(0.6, 0.9, 1.2, 16), M.get('steel'), p.clone().setY(h + 8.8));
    model.fx[`reliefStack${i}`] = new THREE.Object3D();
    model.fx[`reliefStack${i}`].position.copy(p.clone().setY(h + 9.5));
  }
  model.add('valveHouse', mb.build(), { explode: new THREE.Vector3(-6, 30, 0) });
  model.collision.addBoxCS(cx, h / 2, 0, w, h, d, false);
}

/** Frischdampfleitungen (DE → Armaturenkammer → HD-Turbine) und Speisewasserleitungen zurück */
function buildMainSteamLines(model: PlantModel): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  const det = model.quality.geometryDetail;
  const r = 0.42;
  const zSlots = [10.5, 3.5, -3.5, -10.5];
  const order = [0, 1, 2, 3]; // DE1 (Süd-Ost) → z=10.5 ...
  for (const k of order) {
    const c = sgCenter(k);
    const zt = zSlots[k];
    const y = 36.2 + k * 0.9;
    const top = new THREE.Vector3(c.x, 35.4, c.z);
    const pts: THREE.Vector3[] = [top, top.clone().setY(y)];
    if (c.x > 0) {
      // östliche DE: um den Flutraum herum nach Westen
      const zr = k === 0 ? 17 : -17;
      pts.push(new THREE.Vector3(c.x, y, zr), new THREE.Vector3(-14, y, zr));
    }
    pts.push(new THREE.Vector3(c.x > 0 ? -18 : c.x, y, zt));
    pts.push(new THREE.Vector3(VH.x1 + 6, y, zt));
    // Abzweig Sicherheits-/Abblaseventile nach oben zum Dachschalldämpfer
    pts.push(new THREE.Vector3(VH.x1 + 6, 18, zt));
    pts.push(new THREE.Vector3(HALL.x0 - 2, 18, zt * 0.55));
    pts.push(new THREE.Vector3(TG.hp.x0 + 2.5, 18, zt * 0.55));
    pts.push(new THREE.Vector3(TG.hp.x0 + 2.5, SHAFT_Y + 0.5, zt * 0.55));
    // eindeutige Punkte (zwei aufeinanderfolgende gleiche Punkte vermeiden)
    const clean = pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.3);
    const run = pipeRun(mb, clean, r, M.get('insulation'), { bendR: 1.4, weldMat: M.get('steel'), flanges: false, detail: det });
    model.addFlow({ id: `ms${k}`, kind: 'steam', loop: k, curve: run.curve, radius: r });
    // Armaturen in der Kammer: FD-Absperrventil (MSIV), Abblaseregelventil, Sicherheitsventil
    const vx = VH.x1 + 6;
    valve(mb, new THREE.Vector3(vx, 26, zt), new THREE.Vector3(0, -1, 0), 0.55, M.get('paintGrey'), M.get('paintRed'), true);
    mb.add(cylBetween(new THREE.Vector3(vx, y, zt), new THREE.Vector3(vx, VH.h + 1, zt), 0.3, 12), M.get('steel'));
    valve(mb, new THREE.Vector3(vx + 3, y, zt), new THREE.Vector3(1, 0, 0), 0.35, M.get('paintGrey'), M.get('paintBlue'), true);
    mb.add(cylBetween(new THREE.Vector3(vx + 1, y, zt), new THREE.Vector3(vx + 3.5, y, zt), 0.22, 10), M.get('steel'));
    mb.add(cylBetween(new THREE.Vector3(vx + 3.5, y, zt), new THREE.Vector3(vx + 3.5, VH.h + 1, zt), 0.22, 10), M.get('steel'));
    // Turbinen-Schnellschluss-/Stellventilkombination vor HD
    const sv = new THREE.Vector3(TG.hp.x0 + 2.5, 18, zt * 0.55);
    mb.addAt(vessel(0.85, 1.6, 0.5, 20), M.get('paintGrey'), sv.clone().add(new THREE.Vector3(3, 0.2, 0)));
    mb.addAt(cyl(0.45, 0.45, 1.4, 14), M.get('paintRed'), sv.clone().add(new THREE.Vector3(3, 2.0, 0)));
  }
  // Speisewasserleitungen (DN 400): Maschinenhaus → Armaturenkammer → DE-Speisewasserstutzen
  for (let k = 0; k < 4; k++) {
    const c = sgCenter(k);
    const outward = new THREE.Vector3(c.x, 0, c.z).normalize();
    const nozzle = new THREE.Vector3(c.x, 27.8, c.z).addScaledVector(outward, 3.35);
    const zt = [12.5, 5.5, -5.5, -12.5][k];
    const y = 30.2 + k * 0.6;
    const pts: THREE.Vector3[] = [new THREE.Vector3(HALL.x0 - 4, 9, zt * 0.8), new THREE.Vector3(VH.x1 + 3, 9, zt), new THREE.Vector3(VH.x1 + 3, y, zt), new THREE.Vector3(-20, y, zt)];
    if (c.x > 0) {
      // östliche DE: außen um Druckhalter und Flutraum herum
      const zr = k === 0 ? 21 : -21;
      pts.push(new THREE.Vector3(-14, y, zr), new THREE.Vector3(12, y, zr));
    }
    // radial von außen an den Speisewasserstutzen heran (nicht durch den DE-Mantel)
    const radial = outward.clone().multiplyScalar(19).setY(y);
    const before = nozzle.clone().addScaledVector(outward, 1.6);
    pts.push(radial, before.clone().setY(y), before.clone().setY(nozzle.y), nozzle.clone());
    const clean = pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.3);
    const run = pipeRun(mb, clean, 0.24, M.get('paintGreen'), { bendR: 0.9, weldMat: M.get('steel'), flanges: false, detail: det });
    model.addFlow({ id: `fw${k}`, kind: 'feed', loop: k, curve: run.curve, radius: 0.24 });
    valve(mb, new THREE.Vector3(VH.x1 + 3, 15, zt), new THREE.Vector3(0, 1, 0), 0.32, M.get('paintGreen'), M.get('paintRed'), true);
  }
  model.add('msLines', mb.build(), { explode: new THREE.Vector3(0, 12, 0) });
}

function buildTurbines(model: PlantModel): void {
  const M = model.mats;
  const S = (n: number): number => model.seg(n);
  // HD-Turbine (zweiflutig, doppelkonisches Gehäuse)
  {
    const mb = new MeshBuilder();
    const { x0, x1, r } = TG.hp;
    const L = x0 - x1;
    const prof: [number, number][] = [
      [0, -L / 2],
      [r * 0.55, -L / 2],
      [r * 0.8, -L / 2 + 1.2],
      [r, -0.6],
      [r * 1.04, 0],
      [r, 0.6],
      [r * 0.8, L / 2 - 1.2],
      [r * 0.55, L / 2],
      [0, L / 2],
    ];
    const g = lathe(prof, S(40));
    g.rotateZ(Math.PI / 2);
    mb.addAt(g, M.get('insulation'), new THREE.Vector3((x0 + x1) / 2, SHAFT_Y, 0));
    // Teilfuge (horizontaler Flansch)
    mb.addAt(box(L - 1, 0.25, 2 * r + 0.5), M.get('steel'), new THREE.Vector3((x0 + x1) / 2, SHAFT_Y, 0));
    // Lagerböcke
    for (const x of [x0 + 0.8, x1 - 1.2]) mb.addAt(box(1.6, 2.4, 3), M.get('paintGreen'), new THREE.Vector3(x, SHAFT_Y - 0.6, 0));
    // Abdampfleitungen zum WZÜ (oben, beide Seiten)
    for (const s of [-1, 1]) {
      pipeRun(
        mb,
        [new THREE.Vector3((x0 + x1) / 2, SHAFT_Y + r * 0.9, s * 0.9), new THREE.Vector3((x0 + x1) / 2, SHAFT_Y + 5, s * 0.9), new THREE.Vector3((x0 + x1) / 2, SHAFT_Y + 5, s * 12), new THREE.Vector3(TG.lp[0].x0 + 2, SHAFT_Y + 5, s * 15), new THREE.Vector3(TG.lp[0].x0 + 1, SHAFT_Y + 1.2, s * 15)],
        0.75,
        M.get('insulation'),
        { bendR: 1.6, flanges: false },
      );
    }
    model.add('hpTurbine', mb.build(), { explode: new THREE.Vector3(0, 10, 0) });
    addShaft(model, x0 + 1.5, x1 - 1.5, 0.5);
  }
  // ND-Turbinen
  TG.lp.forEach((lp, i) => {
    const mb = new MeshBuilder();
    const L = lp.x0 - lp.x1;
    const cx = (lp.x0 + lp.x1) / 2;
    const fy = HALL.floorY;
    // Unterteil (Kastenform, auf Kondensator) + Haube (Halbzylinder)
    mb.addAt(box(L, 2.6, 12.4), M.get('paintGreen'), new THREE.Vector3(cx, fy + 1.0, 0));
    const hood = new THREE.CylinderGeometry(5.4, 5.4, L - 0.4, S(40), 1, false, 0, Math.PI);
    hood.rotateZ(Math.PI / 2);
    mb.addAt(hood, M.get('paintGreen'), new THREE.Vector3(cx, SHAFT_Y + 0.0, 0));
    // Stirnwände der Haube
    for (const s of [-1, 1]) {
      const cap = new THREE.CircleGeometry(5.4, S(40), 0, Math.PI);
      cap.rotateY((s * Math.PI) / 2);
      mb.addAt(cap, M.get('paintGreen'), new THREE.Vector3(cx + s * (L / 2 - 0.2), SHAFT_Y, 0));
    }
    // Rippen und Teilfuge
    for (let k = 1; k < 4; k++) {
      const rib = new THREE.TorusGeometry(5.42, 0.08, 4, S(32), Math.PI);
      rib.rotateY(Math.PI / 2);
      mb.addAt(rib, M.get('paintGreen'), new THREE.Vector3(lp.x0 - (L * k) / 4, SHAFT_Y, 0));
    }
    mb.addAt(box(L + 0.2, 0.3, 11.2), M.get('steel'), new THREE.Vector3(cx, SHAFT_Y, 0));
    // Überströmleitungen vom WZÜ (zwei je Seite, oben in die Haube)
    for (const s of [-1, 1]) {
      pipeRun(
        mb,
        [new THREE.Vector3(cx, SHAFT_Y + 1.6, s * 15), new THREE.Vector3(cx, SHAFT_Y + 7.6, s * 15), new THREE.Vector3(cx, SHAFT_Y + 7.6, s * 1.6), new THREE.Vector3(cx, SHAFT_Y + 5.2, s * 1.6)],
        0.9,
        M.get('insulation'),
        { bendR: 1.8, flanges: true, flangeMat: M.get('steel') },
      );
    }
    // Lager
    mb.addAt(box(1.6, 2.4, 3), M.get('paintGreen'), new THREE.Vector3(lp.x1 - 1.6, SHAFT_Y - 0.6, 0));
    model.add(`lpTurbine${i + 1}`, mb.build(), { explode: new THREE.Vector3(0, 12 + i * 2, 0) });
    model.collision.addBoxCS(cx, fy + 3, 0, L, 7, 12.4, false);
    addShaft(model, lp.x0 + 1.6, lp.x1 - 1.6, 0.7);
  });
  model.collision.addBoxCS((TG.hp.x0 + TG.hp.x1) / 2, HALL.floorY + 3, 0, TG.hp.x0 - TG.hp.x1, 6, 6, false);
}

/** Welle zwischen den Gehäusen (dreht sich mit Drehzahl aus der Simulation) */
function addShaft(model: PlantModel, xa: number, xb: number, r: number): void {
  const g = cyl(r, r, xa - xb, 12);
  g.rotateZ(Math.PI / 2);
  const mb = new MeshBuilder();
  mb.add(g, model.mats.get('steel'));
  // Markierung, damit Drehung sichtbar ist
  mb.addAt(box(xa - xb, 0.08, 0.12), model.mats.get('paintRed'), new THREE.Vector3(0, r, 0));
  const shaft = mb.build({ castShadow: false });
  shaft.position.set((xa + xb) / 2, SHAFT_Y, 0);
  model.root.add(shaft);
  shaft.userData.componentId = 'hpTurbine';
  model.animated.push({ obj: shaft, kind: 'shaft' });
}

function buildGenerator(model: PlantModel): void {
  const M = model.mats;
  const S = (n: number): number => model.seg(n);
  const mb = new MeshBuilder();
  const { x0, x1, r } = TG.gen;
  const L = x0 - x1;
  const cx = (x0 + x1) / 2;
  // Ständergehäuse (wasserstoffgekühlt): Zylinder mit Fußkasten
  const g = cyl(r + 0.6, r + 0.6, L, S(40));
  g.rotateZ(Math.PI / 2);
  mb.addAt(g, M.get('paintGreen'), new THREE.Vector3(cx, SHAFT_Y, 0));
  mb.addAt(box(L, 2.6, 2 * r + 1.6), M.get('paintGreen'), new THREE.Vector3(cx, SHAFT_Y - 1.6, 0));
  for (let k = 0; k <= 6; k++) mb.addAt(ring(r + 0.62, 0.1, S(32)), M.get('paintGreen'), new THREE.Vector3(x0 - (k * L) / 6, SHAFT_Y, 0), new THREE.Euler(0, 0, Math.PI / 2));
  // Lagerschilde
  for (const x of [x0, x1]) {
    const d = cyl(r * 0.9, r + 0.6, 0.8, S(32));
    d.rotateZ(Math.PI / 2);
    mb.addAt(d, M.get('paintGreen'), new THREE.Vector3(x + (x === x0 ? 0.4 : -0.4), SHAFT_Y, 0));
  }
  // Generatorableitung (Phasen nach unten) + H2-Kühler-Dome
  for (let i = 0; i < 6; i++) mb.add(cylBetween(new THREE.Vector3(cx - 4 + i * 1.6, SHAFT_Y - 2.9, 2), new THREE.Vector3(cx - 4 + i * 1.6, 4, 2), 0.22, 10), M.get('porcelain'));
  for (const s of [-1, 1]) mb.addAt(box(L * 0.6, 1.2, 1.4), M.get('paintGreen'), new THREE.Vector3(cx, SHAFT_Y + r + 0.9, s * 1.6));
  // Erregermaschine
  const e = cyl(1.4, 1.4, TG.exc.x0 - TG.exc.x1, S(28));
  e.rotateZ(Math.PI / 2);
  mb.addAt(e, M.get('paintGrey'), new THREE.Vector3((TG.exc.x0 + TG.exc.x1) / 2, SHAFT_Y, 0));
  mb.addAt(box(TG.exc.x0 - TG.exc.x1, 1.4, 3.2), M.get('paintGrey'), new THREE.Vector3((TG.exc.x0 + TG.exc.x1) / 2, SHAFT_Y - 1.2, 0));
  // Generatorableitung (gekapselte Phasenleiter) zum Maschinentransformator
  const busY = 9;
  for (let p = 0; p < 3; p++) {
    const z = 4 + p * 1.6;
    pipeRun(
      mb,
      [new THREE.Vector3(cx - 4 + p * 3.2, 4, z - 2), new THREE.Vector3(cx - 4 + p * 3.2, busY, z), new THREE.Vector3(HALL.x1 + 2, busY, z), new THREE.Vector3(SITE.transformers.x + 10, busY, z + 6)],
      0.45,
      M.get('paintGrey'),
      { bendR: 1, flanges: false },
    );
  }
  model.add('generator', mb.build(), { explode: new THREE.Vector3(0, 10, 0) });
  model.collision.addBoxCS(cx, HALL.floorY + 3, 0, L + 8, 6, 2 * r + 2, false);
}

function buildCondensers(model: PlantModel): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  const fy = HALL.floorY;
  for (const lp of TG.lp) {
    const cx = (lp.x0 + lp.x1) / 2;
    const L = lp.x0 - lp.x1 - 1.0;
    // Kondensatormantel unter dem ND-Gehäuse (zwischen den Tischstützen)
    mb.addAt(box(L, fy - 3.2, 9.6), M.get('paintGrey'), new THREE.Vector3(cx, 1.2 + (fy - 3.2) / 2, 0));
    // Hotwell
    mb.addAt(box(L - 2, 1.2, 7), M.get('paintGrey'), new THREE.Vector3(cx, 0.6, 0));
    // Wasserkammern an beiden Seiten (Kühlwasser-Ein-/Austritt)
    for (const s of [-1, 1]) {
      const wb = cyl(3.2, 3.2, 1.8, 24, false);
      wb.rotateX(Math.PI / 2);
      wb.scale(L / 7.2, 1, 1);
      mb.addAt(wb, M.get('paintBlue'), new THREE.Vector3(cx, 5.4, s * 5.7));
      for (const dx of [-L / 4, L / 4]) mb.add(cylBetween(new THREE.Vector3(cx + dx, 3.2, s * 6.4), new THREE.Vector3(cx + dx, -1.2, s * 6.4), 1.2, 20), M.get('paintBlue'));
    }
    // Versteifungen
    for (let k = 0; k < 5; k++) mb.addAt(box(0.15, fy - 3.2, 9.8), M.get('paintGrey'), new THREE.Vector3(lp.x0 - 0.5 - (k + 0.5) * (L / 5), 1.2 + (fy - 3.2) / 2, 0));
  }
  model.add('condenser', mb.build(), { explode: new THREE.Vector3(0, -6, 0) });
}

function buildMsr(model: PlantModel): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  const S = (n: number): number => model.seg(n);
  const x0 = TG.lp[0].x0 + 1;
  const x1 = TG.lp[2].x1 - 1;
  for (const s of [-1, 1]) {
    const g = vessel(2.0, x0 - x1 - 4, 0.5, S(32));
    g.rotateZ(Math.PI / 2);
    mb.addAt(g, M.get('insulation'), new THREE.Vector3((x0 + x1) / 2, SHAFT_Y + 1.2, s * 15));
    for (let k = 0; k <= 4; k++) {
      const x = x0 - 2 - (k * (x0 - x1 - 4)) / 4;
      mb.addAt(box(0.6, SHAFT_Y + 1.2 - HALL.floorY - 1.2, 2.6), M.get('paintGrey'), new THREE.Vector3(x, HALL.floorY + (SHAFT_Y - HALL.floorY) / 2, s * 15));
      mb.addAt(ring(2.02, 0.05, S(32)), M.get('steel'), new THREE.Vector3(x, SHAFT_Y + 1.2, s * 15), new THREE.Euler(0, 0, Math.PI / 2));
    }
    model.collision.addBoxCS((x0 + x1) / 2, HALL.floorY + 2.5, s * 15, x0 - x1, 5, 4.2, false);
  }
  model.add('msr', mb.build(), { explode: new THREE.Vector3(0, 6, 0) });
}

function buildFeedwater(model: PlantModel): void {
  const M = model.mats;
  const S = (n: number): number => model.seg(n);
  const zh = HALL.zHalf;
  // Speisewasserbehälter mit Entgaser auf Bühne an der Nordseite
  {
    const mb = new MeshBuilder();
    const y = 27;
    const x0 = -92;
    const x1 = -128;
    const g = vessel(2.6, x0 - x1 - 3, 0.45, S(36));
    g.rotateZ(Math.PI / 2);
    mb.addAt(g, M.get('paintWhite'), new THREE.Vector3((x0 + x1) / 2, y, -(zh - 5)));
    for (const x of [-100, -114]) {
      const d = vessel(1.3, 4, 0.5, S(24));
      d.rotateZ(Math.PI / 2);
      mb.addAt(d, M.get('paintWhite'), new THREE.Vector3(x, y + 3.6, -(zh - 5)));
      mb.addAt(cyl(0.6, 0.6, 1.4, 16), M.get('paintWhite'), new THREE.Vector3(x, y + 2.4, -(zh - 5)));
    }
    for (let k = 0; k < 6; k++) mb.addAt(box(0.8, 2.4, 3.6), M.get('paintGrey'), new THREE.Vector3(x0 - 1.5 - k * 6.4, y - 2.2, -(zh - 5)));
    platform(mb, new THREE.Vector3((x0 + x1) / 2, y - 3.4, -(zh - 5)), x0 - x1 + 4, 8, M.get('grating'), M.get('paintGrey'), M.get('paintYellow'));
    for (const x of [x0 + 1, x1 - 1]) for (const dz of [-3.8, 3.8]) mb.addAt(box(0.5, y - 3.4 - HALL.floorY, 0.5), M.get('paintGrey'), new THREE.Vector3(x, (y - 3.4 + HALL.floorY) / 2, -(zh - 5) + dz));
    model.add('fwTank', mb.build(), { explode: new THREE.Vector3(0, 8, -8) });
  }
  // Speisewasserpumpen (3 × 50 %) im Keller an der Nordseite
  {
    const mb = new MeshBuilder();
    for (let i = 0; i < 3; i++) {
      const x = -72 - i * 8;
      const z = -(zh - 6);
      mb.addAt(box(6.6, 0.6, 2.6), M.get('concrete'), new THREE.Vector3(x, 0.3, z));
      const p = cyl(0.8, 0.8, 2.4, 20);
      p.rotateZ(Math.PI / 2);
      mb.addAt(p, M.get('paintBlue'), new THREE.Vector3(x + 1.6, 1.6, z));
      const mo = cyl(0.9, 0.9, 2.8, 20);
      mo.rotateZ(Math.PI / 2);
      mb.addAt(mo, M.get('paintGrey'), new THREE.Vector3(x - 1.4, 1.7, z));
      for (let k = 0; k < 10; k++) mb.addAt(box(2.6, 0.05, 1.95), M.get('paintGrey'), new THREE.Vector3(x - 1.4, 0.9 + k * 0.17, z));
      // Saug- und Druckleitung
      mb.add(cylBetween(new THREE.Vector3(x + 1.6, 2.2, z), new THREE.Vector3(x + 1.6, 24, z), 0.25, 12), M.get('paintGreen'));
      pipeRun(mb, [new THREE.Vector3(x + 2.9, 1.6, z), new THREE.Vector3(x + 4, 1.6, z), new THREE.Vector3(x + 4, 6, z), new THREE.Vector3(x + 4, 6, z + 4)], 0.22, M.get('paintGreen'), { bendR: 0.5, flanges: false });
      valve(mb, new THREE.Vector3(x + 4, 4, z), new THREE.Vector3(0, 1, 0), 0.26, M.get('paintGreen'), M.get('paintBlue'), true);
      model.collision.addBoxCS(x, 1.5, z, 6.6, 3, 2.6, false);
    }
    model.add('fwPumps', mb.build(), { explode: new THREE.Vector3(0, 0, -8) });
  }
  // HD-Vorwärmer (2 Stränge, liegend) und ND-Vorwärmer
  {
    const mb = new MeshBuilder();
    for (let i = 0; i < 2; i++) {
      const g = vessel(1.1, 9, 0.5, S(24));
      g.rotateZ(Math.PI / 2);
      mb.addAt(g, M.get('paintWhite'), new THREE.Vector3(-82 - i * 0, 4.5 + i * 3.4, -(zh - 11)));
      mb.addAt(box(0.5, 4.5 + i * 3.4 - 1.1, 1.8), M.get('paintGrey'), new THREE.Vector3(-79, (4.5 + i * 3.4 - 1.1) / 2, -(zh - 11)));
      mb.addAt(box(0.5, 4.5 + i * 3.4 - 1.1, 1.8), M.get('paintGrey'), new THREE.Vector3(-85, (4.5 + i * 3.4 - 1.1) / 2, -(zh - 11)));
    }
    for (let i = 0; i < 4; i++) {
      const g = vessel(0.9, 8, 0.5, S(24));
      g.rotateZ(Math.PI / 2);
      mb.addAt(g, M.get('paintWhite'), new THREE.Vector3(-100 - i * 11, 2.2, zh - 6));
      for (const dx of [-3, 3]) mb.addAt(box(0.4, 1.4, 1.4), M.get('paintGrey'), new THREE.Vector3(-100 - i * 11 + dx, 0.7, zh - 6));
    }
    // Hauptspeisewasser-Sammler zur Armaturenkammer
    pipeRun(mb, [new THREE.Vector3(-82, 7.9, -(zh - 11)), new THREE.Vector3(-70, 7.9, -(zh - 11)), new THREE.Vector3(-70, 9, -10), new THREE.Vector3(HALL.x0 - 4, 9, -10), new THREE.Vector3(HALL.x0 - 4, 9, 10)], 0.36, M.get('paintGreen'), {
      bendR: 1,
      flanges: false,
    });
    model.add('preheaters', mb.build(), { explode: new THREE.Vector3(0, 0, -6) });
  }
}

function buildBypass(model: PlantModel): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  // 4 Umleitventile an den FD-Leitungen hinter der Kammer, Leitungen in die Kondensatoren
  for (let i = 0; i < 4; i++) {
    const z = [5.8, 1.9, -1.9, -5.8][i];
    const p = new THREE.Vector3(HALL.x0 - 4, 18, z);
    mb.add(cylBetween(p, p.clone().setY(12), 0.28, 12), M.get('insulation'));
    valve(mb, p.clone().setY(11), new THREE.Vector3(0, -1, 0), 0.4, M.get('paintGrey'), M.get('paintOrange'), true);
    const lp = TG.lp[i % 3];
    pipeRun(mb, [p.clone().setY(10), p.clone().setY(7.6).setZ(z * 1.6), new THREE.Vector3(lp.x0 - 4, 7.6, z * 1.6 > 0 ? 6.6 : -6.6), new THREE.Vector3(lp.x0 - 4, 7.6, z > 0 ? 4.8 : -4.8)], 0.32, M.get('insulation'), {
      bendR: 0.8,
      flanges: true,
      flangeMat: M.get('steel'),
    });
  }
  model.add('bypass', mb.build(), { explode: new THREE.Vector3(6, -2, 0) });
}

// Kühlwasserleitungen: Kondensatoren ↔ Kühlturm (teils erdverlegt, sichtbar in X-Ray) + Einlaufbauwerk
export function buildCoolingWaterLines(model: PlantModel): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  const ct = SITE.coolingTower;
  const r = 1.4;
  const det = model.quality.geometryDetail;
  for (const [z0, name, off] of [
    [-HALL.zHalf - 3, 'supply', -6],
    [-HALL.zHalf - 3, 'return', 6],
  ] as [number, string, number][]) {
    const xs = (TG.lp[0].x0 + TG.lp[2].x1) / 2 + off;
    const pts = [
      new THREE.Vector3(xs, -1.2, -6.4),
      new THREE.Vector3(xs, -1.2, z0),
      new THREE.Vector3(xs, -1.2, ct.z + ct.baseRadius + 30),
      new THREE.Vector3(ct.x + off * 2, -1.2, ct.z + ct.baseRadius + 10),
      new THREE.Vector3(ct.x + off * 2, -1.2, ct.z + ct.baseRadius - 6),
    ];
    const run = pipeRun(mb, pts, r, M.get('concreteDark'), { bendR: 6, flanges: false, detail: det * 0.6 });
    model.addFlow({ id: `cw-${name}`, kind: 'cw', curve: run.curve, radius: r });
  }
  // Schachtbauwerke über den Leitungen
  for (const z of [-60, -120, -180]) mb.addAt(box(8, 1.2, 5), M.get('concreteDark'), new THREE.Vector3((TG.lp[0].x0 + TG.lp[2].x1) / 2, 0.4, z));
  // Kühlwasserpumpenhaus am Kühlturm
  const ph = new THREE.Vector3(ct.x, 0, ct.z + ct.baseRadius + 22);
  mb.addAt(box(30, 12, 16), M.get('concreteLight'), ph.clone().setY(6));
  mb.addAt(box(30.4, 0.6, 16.4), M.get('roofGravel'), ph.clone().setY(12.3));
  windowBand(mb, ph.clone().setY(9).add(new THREE.Vector3(0, 0, 8)), 26, 1.6, new THREE.Vector3(0, 0, 1), M.get('glass'), 13, M.get('steel'));
  model.add('cwPipes', mb.build(), { explode: new THREE.Vector3(0, 5, 0) });
  model.collision.addBoxCS(ph.x, 6, ph.z, 30, 12, 16, false);
}

