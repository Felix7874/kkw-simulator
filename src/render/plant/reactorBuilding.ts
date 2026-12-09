import * as THREE from 'three';
import type { PlantModel } from './plantModel';
import { MeshBuilder, box, cyl, cylBetween, lathe, vessel, ring, flange, pipeRun, platform, stairs, railing, valve, alignY, dome } from './geom';
import { SITE, LOOP_ANGLES } from './layout';
import { ASSEMBLIES, ASSEMBLY_PITCH, RODS } from '../../sim/core/coreLayout';

/**
 * Reaktorgebäude: Stahlbetonhülle, Stahlkugel-Sicherheitsbehälter, Innenbauwerk, RDB mit Einbauten und Kern,
 * 4 Hauptkühlmittelschleifen (Dampferzeuger, Pumpen, Leitungen), Druckhalter mit Abblasetank,
 * Druckspeicher, Flutbehälter und Notkühlpumpen im Ringraum, BE-Lagerbecken, Lademaschine, Rundlaufkran.
 *
 * Koordinaten: Reaktorachse im Ursprung; y = Höhe über Gelände (m).
 */

const LV = SITE.levels;
const R = SITE.reactor;
export const RPV = {
  rIn: 2.5,
  rOut: 2.75,
  bottomY: 4.6, // Beginn zylindrischer Teil
  flangeY: LV.rpvFlange,
  nozzleY: LV.loopY,
  coreBottom: LV.coreBottom,
  coreTop: LV.coreBottom + 3.9,
};
export const PIPE_R = 0.45; // Außenradius Hauptkühlmittelleitung (DN 750 + Wand)
const SG_X = 11.5; // radialer Abstand DE-Achse (lokal)
const SG_Z = -1.8; // tangentialer Versatz DE
const SG_BOTTOM = 13.2;
const PUMP_X = 8.1;
const PUMP_Z = 3.4;

/** Lokales Schleifen-Koordinatensystem → Welt */
export function loopLocal(loop: number, x: number, y: number, z: number): THREE.Vector3 {
  const th = LOOP_ANGLES[loop];
  const c = Math.cos(th);
  const s = Math.sin(th);
  return new THREE.Vector3(c * x - s * z, y, s * x + c * z);
}

export function sgCenter(loop: number): THREE.Vector3 {
  return loopLocal(loop, SG_X, 0, SG_Z);
}
export function pumpCenter(loop: number): THREE.Vector3 {
  return loopLocal(loop, PUMP_X, RPV.nozzleY, PUMP_Z);
}

function nozzleDir(loop: number, outlet: boolean): THREE.Vector3 {
  const th = LOOP_ANGLES[loop] + (outlet ? -1 : 1) * THREE.MathUtils.degToRad(12);
  return new THREE.Vector3(Math.cos(th), 0, Math.sin(th));
}

/** Punkte der Hauptkühlmittelleitungen je Schleife */
export function loopPaths(loop: number): { hot: THREE.Vector3[]; cross: THREE.Vector3[]; cold: THREE.Vector3[] } {
  const dOut = nozzleDir(loop, true);
  const dIn = nozzleDir(loop, false);
  const y = RPV.nozzleY;
  const hot = [dOut.clone().multiplyScalar(3.05).setY(y), loopLocal(loop, SG_X - 0.85, y, SG_Z), loopLocal(loop, SG_X - 0.85, SG_BOTTOM + 0.4, SG_Z)];
  const cross = [
    loopLocal(loop, SG_X + 0.85, SG_BOTTOM + 0.4, SG_Z),
    loopLocal(loop, SG_X + 0.85, 7.6, SG_Z),
    loopLocal(loop, PUMP_X, 7.6, PUMP_Z),
    loopLocal(loop, PUMP_X, y - 1.15, PUMP_Z),
  ];
  const pc = pumpCenter(loop);
  const toRpv = dIn.clone().multiplyScalar(3.05).setY(y);
  const disch = pc.clone().add(toRpv.clone().sub(pc).setY(0).normalize().multiplyScalar(1.25));
  const cold = [disch, toRpv];
  return { hot, cross, cold };
}

export function buildReactorBuilding(model: PlantModel): void {
  const M = model.mats;
  const det = model.quality.geometryDetail;
  const S = (n: number): number => model.seg(n);

  // ================= Außenhülle =================
  {
    const mb = new MeshBuilder();
    const ri = R.shellInnerRadius;
    const ro = ri + R.shellThickness;
    const prof: [number, number][] = [];
    prof.push([ri, R.shellBottom], [ro, R.shellBottom], [ro, R.shellCylTop]);
    const n = 24;
    for (let i = 1; i <= n; i++) {
      const a = (i / n) * (Math.PI / 2);
      prof.push([Math.cos(a) * ro, R.shellCylTop + Math.sin(a) * ro]);
    }
    for (let i = n; i >= 0; i--) {
      const a = (i / n) * (Math.PI / 2);
      prof.push([Math.cos(a) * ri, R.shellCylTop + Math.sin(a) * ri]);
    }
    prof.push([ri, R.shellBottom]);
    mb.add(lathe(prof, S(96), 0.12), M.get('concrete'));
    // Fundamentplatte
    mb.addAt(cyl(ro + 1.5, ro + 1.5, 2.5, S(64)), M.get('concreteDark'), new THREE.Vector3(0, R.shellBottom - 1.25, 0));
    // Sockel/Spritzwasserzone sichtbar über Gelände
    mb.addAt(cyl(ro + 0.05, ro + 0.05, 1.2, S(96), true), M.get('concreteDark'), new THREE.Vector3(0, 0.6, 0));
    // Ringförmige Fugen (Betonierabschnitte)
    for (let y = 4; y < R.shellCylTop; y += 5) mb.addAt(ring(ro + 0.01, 0.04, S(96)), M.get('concreteDark'), new THREE.Vector3(0, y, 0));
    // Dachaufbauten: Lüftungshaube, Blitzschutz
    mb.addAt(cyl(2.2, 2.6, 1.6, 24), M.get('paintGrey'), new THREE.Vector3(0, R.shellCylTop + ro + 0.6, 0));
    mb.addAt(cyl(0.05, 0.05, 6, 6), M.get('steel'), new THREE.Vector3(0, R.shellCylTop + ro + 4, 0));
    // Eingangsbauwerk (Personenzugang) zum Ringraum auf der Westseite
    mb.addAt(box(8, 6, 6), M.get('concreteLight'), new THREE.Vector3(-ro - 2.5, 3, 18));
    model.add('shell', mb.build(), { explode: new THREE.Vector3(0, 80, 0) });
    model.collision.addCylinder({ x: 0, z: 0, r: ro, y0: -10, y1: 70 });
  }

  // ================= Sicherheitsbehälter (Stahlkugel) =================
  {
    const mb = new MeshBuilder();
    const sph = new THREE.SphereGeometry(R.sphereRadius, S(96), S(64));
    const uv = sph.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 40, uv.getY(i) * 20);
    mb.addAt(sph, M.get('steelContainment'), new THREE.Vector3(0, R.sphereCenterY, 0));
    // Schweißnähte (Breitenkreise)
    for (let k = -4; k <= 4; k++) {
      const y = (k / 5) * R.sphereRadius;
      const rr = Math.sqrt(R.sphereRadius ** 2 - y * y);
      mb.addAt(ring(rr + 0.02, 0.03, S(96)), M.get('steel'), new THREE.Vector3(0, R.sphereCenterY + y, 0));
    }
    // Materialschleuse und Personenschleuse (auf Höhe Beckenflur)
    const hatchY = 25.6;
    for (const [ang, r0, len] of [
      [Math.PI * 0.86, 4.2, 6],
      [Math.PI * 1.1, 1.6, 9],
    ] as [number, number, number][]) {
      const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
      const rIn = Math.sqrt(R.sphereRadius ** 2 - (hatchY - R.sphereCenterY) ** 2);
      const a = dir.clone().multiplyScalar(rIn - 1).setY(hatchY);
      const b = dir.clone().multiplyScalar(rIn + len).setY(hatchY);
      mb.add(cylBetween(a, b, r0 / 2, S(32)), M.get('paintGrey'));
      mb.add(flange(r0 / 2 + 0.3, 0.3, 24), M.get('steel'), alignY(b, dir));
      mb.add(flange(r0 / 2 + 0.3, 0.3, 24), M.get('steel'), alignY(a.clone().addScaledVector(dir, 1.2), dir));
    }
    model.add('containment', mb.build(), { explode: new THREE.Vector3(0, 45, 0) });
  }

  // ================= Innenbauwerk =================
  {
    const mb = new MeshBuilder();
    const conc = M.get('concrete');
    const concL = M.get('concreteLight');
    // Betonfüllung Kugelboden
    const capR = Math.sqrt(R.sphereRadius ** 2 - R.sphereCenterY ** 2);
    mb.addAt(cyl(capR, capR * 0.2, R.sphereCenterY - R.sphereRadius + 4.2, S(64)), conc, new THREE.Vector3(0, -1.9, 0));
    mb.addAt(cyl(capR + 0.6, capR + 0.6, 0.4, S(64)), concL, new THREE.Vector3(0, -0.2, 0));
    // Biologischer Schild
    const bio: [number, number][] = [
      [3.3, 0],
      [5.4, 0],
      [5.4, 11.8],
      [3.3, 11.8],
      [3.3, 0],
    ];
    mb.add(lathe(bio, S(64)), conc);
    const bioTop: [number, number][] = [
      [3.3, 13.4],
      [5.4, 13.4],
      [5.4, LV.rpvFlange],
      [3.3, LV.rpvFlange],
      [3.3, 13.4],
    ];
    mb.add(lathe(bioTop, S(64)), conc);
    for (let k = 0; k < 4; k++) {
      // Pfeiler zwischen den Stutzen
      const a = LOOP_ANGLES[k] + Math.PI / 4;
      mb.addAt(box(2.0, 1.6, 1.8), conc, new THREE.Vector3(Math.cos(a) * 4.35, 12.6, Math.sin(a) * 4.35), new THREE.Euler(0, -a, 0));
    }
    // Reaktorbecken (Flutraum) über dem RDB, Wände mit Edelstahlauskleidung
    const cav: [number, number][] = [
      [4.2, LV.rpvFlange],
      [5.6, LV.rpvFlange],
      [5.6, LV.poolFloor],
      [4.2, LV.poolFloor],
      [4.2, LV.rpvFlange],
    ];
    const cavGeo = new THREE.LatheGeometry(
      cav.map(([r, y]) => new THREE.Vector2(r, y)),
      S(64),
      THREE.MathUtils.degToRad(16),
      Math.PI * 2 - THREE.MathUtils.degToRad(32),
    );
    mb.add(cavGeo, conc);
    mb.add(cyl(4.19, 4.19, LV.poolFloor - LV.rpvFlange, S(64), true), M.get('stainless'), new THREE.Matrix4().makeTranslation(0, (LV.poolFloor + LV.rpvFlange) / 2, 0));
    // Splitterschutzzylinder in Sektoren um die Schleifen (Lagerbeckenbereich offen)
    for (let k = 0; k < 4; k++) {
      const start = LOOP_ANGLES[k] - Math.PI / 4 + (k === 0 ? 0.42 : 0);
      const len = Math.PI / 2 - (k === 0 || k === 3 ? 0.42 : 0);
      const g = new THREE.LatheGeometry(
        [new THREE.Vector2(15, 0), new THREE.Vector2(16.2, 0), new THREE.Vector2(16.2, LV.poolFloor), new THREE.Vector2(15, LV.poolFloor), new THREE.Vector2(15, 0)],
        S(24),
        -start - len + Math.PI / 2,
        len,
      );
      mb.add(g, conc);
    }
    // Beckenflur (Betriebsflur) mit Aussparungen
    const floorR = Math.sqrt(R.sphereRadius ** 2 - (LV.poolFloor - R.sphereCenterY) ** 2) - 0.05;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, floorR, 0, Math.PI * 2, false);
    // Becken + Kanal + Flutraum als ein Loch (Shape-Koordinaten: x, -z)
    const hole = new THREE.Path();
    const a0 = Math.asin(0.8 / 4.2);
    hole.absarc(0, 0, 4.2, a0, Math.PI * 2 - a0, false);
    hole.lineTo(12, -0.8);
    hole.lineTo(12, -3.8);
    hole.lineTo(19, -3.8);
    hole.lineTo(19, 3.8);
    hole.lineTo(12, 3.8);
    hole.lineTo(12, 0.8);
    hole.closePath();
    shape.holes.push(hole);
    for (let k = 0; k < 4; k++) {
      const c = sgCenter(k);
      const p = new THREE.Path();
      p.absarc(c.x, -c.z, 2.9, 0, Math.PI * 2, true);
      shape.holes.push(p);
    }
    const pz = pzrCenter();
    const ph = new THREE.Path();
    ph.absarc(pz.x, -pz.z, 1.9, 0, Math.PI * 2, true);
    shape.holes.push(ph);
    const floorGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false, curveSegments: S(32) });
    floorGeo.rotateX(-Math.PI / 2);
    const fuv = floorGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 0.25, fuv.getY(i) * 0.25);
    mb.addAt(floorGeo, concL, new THREE.Vector3(0, LV.poolFloor - 0.6, 0));
    // Gelbe Sicherheitsmarkierung um die Beckenkanten
    railing(
      mb,
      [new THREE.Vector3(12, LV.poolFloor, -3.9), new THREE.Vector3(19.1, LV.poolFloor, -3.9), new THREE.Vector3(19.1, LV.poolFloor, 3.9), new THREE.Vector3(12, LV.poolFloor, 3.9)],
      M.get('paintYellow'),
    );
    // Lagerbecken-Wände (Beton + Edelstahl-Liner)
    const poolWall = (cx: number, cz: number, sx: number, sz: number): void => {
      mb.addAt(box(sx, LV.poolFloor - 11.4, sz), conc, new THREE.Vector3(cx, (LV.poolFloor + 11.4) / 2, cz));
    };
    poolWall(15.5, -4.6, 8.6, 1.6);
    poolWall(15.5, 4.6, 8.6, 1.6);
    poolWall(19.8, 0, 1.6, 10.8);
    poolWall(11.2, -2.6, 1.6, 4.0);
    poolWall(11.2, 2.6, 1.6, 4.0);
    mb.addAt(box(8.6, 1.2, 9.2), conc, new THREE.Vector3(15.5, 11.4, 0));
    // Kanal Flutraum ↔ Lagerbecken
    mb.addAt(box(6.2, 8, 0.9), conc, new THREE.Vector3(8.4, 21, -1.25));
    mb.addAt(box(6.2, 8, 0.9), conc, new THREE.Vector3(8.4, 21, 1.25));
    mb.addAt(box(6.2, 1, 3.4), conc, new THREE.Vector3(8.4, 16.5, 0));
    // Ringbühnen (Gitterroste) um die Dampferzeuger
    for (let k = 0; k < 4; k++) {
      const c = sgCenter(k);
      for (const y of [16.5, 21.5, 30.5]) {
        mb.addAt(ring(3.05, 0.06, 32), M.get('paintYellow'), new THREE.Vector3(c.x, y + 1.1, c.z));
        const g = new THREE.RingGeometry(2.55, 3.1, S(32));
        g.rotateX(-Math.PI / 2);
        mb.addAt(g, M.get('grating'), new THREE.Vector3(c.x, y, c.z));
      }
    }
    // Treppen im Ringbereich
    stairs(mb, new THREE.Vector3(-12, 0.1, 9), new THREE.Vector3(-12, 12.5, -4), 1.2, M.get('paintGrey'), M.get('paintYellow'));
    stairs(mb, new THREE.Vector3(-13.5, 12.5, -4), new THREE.Vector3(-13.5, LV.poolFloor, 9), 1.2, M.get('paintGrey'), M.get('paintYellow'));
    platform(mb, new THREE.Vector3(-12.75, 12.5, -5.2), 3, 2.4, M.get('grating'), M.get('paintGrey'), M.get('paintYellow'), 'n');
    model.add('internals', mb.build(), { explode: new THREE.Vector3(0, 0, 0) });
  }

  // ================= Reaktordruckbehälter =================
  {
    const mb = new MeshBuilder();
    const r1 = RPV.rIn;
    const r2 = RPV.rOut;
    const prof: [number, number][] = [];
    const n = 12;
    // außen: Kalotte unten → Zylinder → Flansch
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * (Math.PI / 2);
      prof.push([Math.sin(a) * r2, RPV.bottomY - Math.cos(a) * r2]);
    }
    prof.push([r2, RPV.flangeY - 1.0], [r2 + 0.45, RPV.flangeY - 0.8], [r2 + 0.45, RPV.flangeY], [r1, RPV.flangeY]);
    for (let i = n; i >= 0; i--) {
      const a = (i / n) * (Math.PI / 2);
      prof.push([Math.sin(a) * r1, RPV.bottomY - Math.cos(a) * r1]);
    }
    mb.add(lathe(prof, S(64)), M.get('rpvSteel'));
    // Plattierung innen (hell)
    mb.add(cyl(r1 - 0.01, r1 - 0.01, RPV.flangeY - RPV.bottomY, S(64), true), M.get('stainless'), new THREE.Matrix4().makeTranslation(0, (RPV.flangeY + RPV.bottomY) / 2, 0));
    // Schweißnähte
    for (const y of [RPV.bottomY, 8.2, 11.4]) mb.addAt(ring(r2 + 0.01, 0.035, S(64)), M.get('steel'), new THREE.Vector3(0, y, 0));
    // Stutzen (4 Ein-, 4 Austritt)
    for (let k = 0; k < 4; k++) {
      for (const outlet of [true, false]) {
        const d = nozzleDir(k, outlet);
        const a = d.clone().multiplyScalar(r1).setY(RPV.nozzleY);
        const b = d.clone().multiplyScalar(3.1).setY(RPV.nozzleY);
        mb.add(cylBetween(a, b, 0.62, S(24)), M.get('rpvSteel'));
        mb.add(cylBetween(d.clone().multiplyScalar(r2).setY(RPV.nozzleY), d.clone().multiplyScalar(r2 + 0.25).setY(RPV.nozzleY), 0.8, S(24)), M.get('rpvSteel'));
      }
    }
    // Tragpratzen
    for (let k = 0; k < 4; k++) {
      const a = LOOP_ANGLES[k] + Math.PI / 4;
      mb.addAt(box(1.0, 0.8, 0.9), M.get('rpvSteel'), new THREE.Vector3(Math.cos(a) * 3.0, RPV.nozzleY - 0.5, Math.sin(a) * 3.0), new THREE.Euler(0, -a, 0));
    }
    // Instrumentierungsstutzen unten (Kerninstrumentierung)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(a) * 1.3, RPV.bottomY - 2.4, Math.sin(a) * 1.3);
      mb.add(cylBetween(p, p.clone().setY(p.y - 1.2), 0.05, 6), M.get('stainless'));
    }
    model.add('rpv', mb.build(), { explode: new THREE.Vector3(0, 0, 0) });
  }

  // RDB-Deckel mit Antriebsgehäusen (eigene Komponente für Explosionsansicht)
  {
    const mb = new MeshBuilder();
    const r2 = RPV.rOut;
    const y0 = RPV.flangeY;
    const prof: [number, number][] = [];
    const n = 12;
    prof.push([r2 + 0.45, y0], [r2 + 0.45, y0 + 0.75], [r2, y0 + 0.9]);
    for (let i = 1; i <= n; i++) {
      const a = (i / n) * (Math.PI / 2);
      prof.push([Math.cos(a) * r2, y0 + 0.9 + Math.sin(a) * r2 * 0.92]);
    }
    for (let i = n; i >= 0; i--) {
      const a = (i / n) * (Math.PI / 2);
      prof.push([Math.cos(a) * (r2 - 0.22), y0 + 0.9 + Math.sin(a) * (r2 - 0.22) * 0.92]);
    }
    prof.push([RPV.rIn, y0], [r2 + 0.45, y0]);
    mb.add(lathe(prof, S(64)), M.get('rpvSteel'));
    // Stiftschrauben
    const stud = cyl(0.08, 0.08, 1.3, 6);
    const nut = cyl(0.13, 0.13, 0.18, 6);
    const ns = Math.round(52 * Math.min(1, det));
    for (let i = 0; i < ns; i++) {
      const a = (i / ns) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(a) * (r2 + 0.22), y0 + 0.5, Math.sin(a) * (r2 + 0.22));
      mb.addAt(stud, M.get('steel'), p);
      mb.addAt(nut, M.get('steel'), p.clone().setY(y0 + 1.0));
    }
    model.add('rpvHead', mb.build(), { explode: new THREE.Vector3(0, 9, 0) });
  }

  // Steuerstabantriebe (Gehäuse auf dem Deckel)
  {
    const mb = new MeshBuilder();
    const headTop = (x: number, z: number): number => {
      const r = Math.hypot(x, z);
      const rr = RPV.rOut;
      return RPV.flangeY + 0.9 + Math.sqrt(Math.max(0, rr * rr - r * r)) * 0.92;
    };
    const tube = cyl(0.11, 0.11, 1, 8);
    const coil = cyl(0.17, 0.17, 1.1, 10);
    for (const rod of RODS) {
      const x = rod.dx * ASSEMBLY_PITCH * 1.05;
      const z = rod.dy * ASSEMBLY_PITCH * 1.05;
      const y0 = headTop(x, z) - 0.1;
      const top = 23.2;
      mb.addAt(tube, M.get('stainless'), new THREE.Vector3(x, (y0 + top) / 2, z), undefined, new THREE.Vector3(1, top - y0, 1));
      mb.addAt(coil, M.get('paintGrey'), new THREE.Vector3(x, y0 + 1.6, z));
      mb.addAt(coil, M.get('paintGrey'), new THREE.Vector3(x, y0 + 3.0, z));
    }
    // Lüftungs-/Erdbebenhaube
    mb.addAt(cyl(2.6, 2.6, 0.25, S(48)), M.get('paintGrey'), new THREE.Vector3(0, 23.3, 0));
    mb.addAt(cyl(2.65, 2.65, 2.2, S(48), true), M.get('paintGrey'), new THREE.Vector3(0, 22.2, 0));
    model.add('crdm', mb.build(), { explode: new THREE.Vector3(0, 14, 0) });
  }

  // Kernbehälter und Einbauten
  {
    const mb = new MeshBuilder();
    const yb = 4.9;
    const yt = 13.7;
    mb.addAt(cyl(2.08, 2.08, yt - yb, S(64), true), M.get('stainless'), new THREE.Vector3(0, (yb + yt) / 2, 0));
    mb.addAt(cyl(2.0, 2.0, yt - yb, S(64), true), M.get('stainless'), new THREE.Vector3(0, (yb + yt) / 2, 0));
    mb.addAt(cyl(2.12, 2.12, 0.35, S(64)), M.get('stainless'), new THREE.Vector3(0, RPV.coreBottom - 0.35, 0));
    mb.addAt(cyl(2.0, 2.0, 0.3, S(64)), M.get('stainless'), new THREE.Vector3(0, RPV.coreTop + 0.55, 0));
    mb.addAt(cyl(2.3, 2.3, 0.4, S(64)), M.get('stainless'), new THREE.Vector3(0, yt, 0));
    // Kernumfassung (Baffle) – Treppenkontur aus Platten
    for (const a of ASSEMBLIES) {
      // Nur Rand-BE: Außenwände
      const p = ASSEMBLY_PITCH;
      const sides: [number, number, number, number][] = [
        [0, -1, 0, -p / 2],
        [0, 1, 0, p / 2],
        [-1, 0, -p / 2, 0],
        [1, 0, p / 2, 0],
      ];
      for (const [ddx, ddy, ox, oz] of sides) {
        const nb = ASSEMBLIES.find((b) => b.dx === a.dx + ddx && b.dy === a.dy + ddy);
        if (nb) continue;
        const cx = a.dx * p + ox;
        const cz = a.dy * p + oz;
        mb.addAt(box(ddx !== 0 ? 0.03 : p, 3.95, ddx !== 0 ? p : 0.03), M.get('stainless'), new THREE.Vector3(cx, RPV.coreBottom + 1.95, cz));
      }
    }
    // Führungsrohreinsätze im oberen Kerngerüst
    const gt = cyl(0.09, 0.09, yt - RPV.coreTop - 0.7, 8);
    for (const rod of RODS) {
      mb.addAt(gt, M.get('stainless'), new THREE.Vector3(rod.dx * ASSEMBLY_PITCH, (yt + RPV.coreTop + 0.7) / 2, rod.dy * ASSEMBLY_PITCH));
    }
    model.add('coreBarrel', mb.build(), { explode: new THREE.Vector3(0, 0, 0) });
  }

  // Kern: 193 BE instanziert (Farbe pro BE für Heatmaps) + 61 Steuerelemente
  {
    const group = new THREE.Group();
    const p = ASSEMBLY_PITCH;
    const g = box(p * 0.96, 4.4, p * 0.96, 2);
    const mat = M.variant('zircaloy', 'core-inst', (m) => {
      m.color.set(0xffffff);
    });
    const inst = new THREE.InstancedMesh(g, mat, ASSEMBLIES.length);
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color(0x9a9a92);
    for (const a of ASSEMBLIES) {
      m4.makeTranslation(a.dx * p, RPV.coreBottom + 1.95, a.dy * p);
      inst.setMatrixAt(a.index, m4);
      inst.setColorAt(a.index, col);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor!.needsUpdate = true;
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.userData.componentId = 'core';
    group.add(inst);
    model.coreInstances = inst;
    // Steuerelemente (Spinne + Absorberbündel als dunkle Säule), y wird aus der Simulation gesetzt
    const rg = box(p * 0.55, 3.95, p * 0.55, 1);
    const rods = new THREE.InstancedMesh(rg, M.get('absorber'), RODS.length);
    for (const r of RODS) {
      m4.makeTranslation(r.dx * p, RPV.coreBottom + 1.95 + 3.9, r.dy * p);
      rods.setMatrixAt(r.rod, m4);
    }
    rods.instanceMatrix.needsUpdate = true;
    rods.userData.componentId = 'core';
    group.add(rods);
    model.rodInstances = rods;
    model.add('core', group, { explode: new THREE.Vector3(0, -6, 0) });
  }

  // ================= Schleifen: Dampferzeuger, Pumpen, Leitungen =================
  for (let k = 0; k < 4; k++) {
    buildSteamGenerator(model, k);
    buildPump(model, k);
    buildLoopPiping(model, k);
  }
  buildPressurizer(model);
  buildSafetySystems(model);
  buildPoolAndCranes(model);
}

function pzrCenter(): THREE.Vector3 {
  return new THREE.Vector3(0, 0, 13.4);
}

function buildSteamGenerator(model: PlantModel, k: number): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  const c = sgCenter(k);
  const S = (n: number): number => model.seg(n);
  const y0 = SG_BOTTOM;
  const prof: [number, number][] = [];
  const n = 10;
  const r1 = 1.8;
  const r2 = 2.45;
  // Wasserkammer (Halbkugel)
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * (Math.PI / 2);
    prof.push([Math.sin(a) * 1.75, y0 + 1.75 - Math.cos(a) * 1.75]);
  }
  prof.push([1.95, y0 + 1.75], [1.95, y0 + 2.3], [r1, y0 + 2.35], [r1, y0 + 11.8], [r2, y0 + 13.8], [r2, y0 + 19.3]);
  for (let i = 1; i <= n; i++) {
    const a = (i / n) * (Math.PI / 2);
    prof.push([Math.cos(a) * r2, y0 + 19.3 + Math.sin(a) * 1.9]);
  }
  mb.addAt(lathe(prof, S(48)), M.get('paintWhite'), new THREE.Vector3(c.x, 0, c.z));
  // Rundnähte
  for (const y of [y0 + 5, y0 + 8.5, y0 + 15, y0 + 17.5]) mb.addAt(ring(y < y0 + 12 ? r1 + 0.01 : r2 + 0.01, 0.035, S(48)), M.get('steel'), new THREE.Vector3(c.x, y, c.z));
  // Frischdampfstutzen oben
  mb.addAt(cyl(0.42, 0.5, 1.2, 20), M.get('paintWhite'), new THREE.Vector3(c.x, y0 + 21.6, c.z));
  // Speisewasserstutzen
  const outward = new THREE.Vector3(c.x, 0, c.z).normalize();
  const fwA = new THREE.Vector3(c.x, y0 + 14.6, c.z).addScaledVector(outward, r2);
  mb.add(cylBetween(fwA, fwA.clone().addScaledVector(outward, 0.9), 0.24, 14), M.get('paintWhite'));
  // Mannlöcher
  for (const ang of [0.5, 2.6]) {
    const d = new THREE.Vector3(Math.cos(ang + k), 0, Math.sin(ang + k));
    const p = new THREE.Vector3(c.x, y0 + 16.5, c.z).addScaledVector(d, r2);
    mb.add(flange(0.38, 0.18, 16), M.get('steel'), alignY(p, d));
  }
  // Stützen (4 Beine) + Querverband
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const p = new THREE.Vector3(c.x + Math.cos(a) * 1.6, 0, c.z + Math.sin(a) * 1.6);
    mb.add(cylBetween(p, p.clone().setY(y0 + 1.2), 0.22, 12), M.get('paintGrey'));
    mb.add(cylBetween(p.clone().setY(y0 + 1.2), new THREE.Vector3(c.x, y0 + 1.6, c.z).lerp(p.clone().setY(y0 + 1.6), 0.6), 0.12, 8), M.get('paintGrey'));
  }
  // seitliche Halterung oben
  mb.addAt(ring(r2 + 0.25, 0.18, S(32)), M.get('paintGrey'), new THREE.Vector3(c.x, y0 + 15.5, c.z));
  // Innenleben (sichtbar in X-Ray/Schnitt): Heizrohrbündel + Abscheider
  mb.addAt(cyl(1.55, 1.55, 9.2, S(32)), M.get('copper'), new THREE.Vector3(c.x, y0 + 7.0, c.z));
  mb.addAt(dome(1.55, S(32), 8), M.get('copper'), new THREE.Vector3(c.x, y0 + 11.6, c.z));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    mb.addAt(cyl(0.35, 0.35, 2.6, 12), M.get('steel'), new THREE.Vector3(c.x + Math.cos(a) * 1.4, y0 + 16, c.z + Math.sin(a) * 1.4));
  }
  mb.addAt(cyl(0.35, 0.35, 2.6, 12), M.get('steel'), new THREE.Vector3(c.x, y0 + 16, c.z));
  mb.addAt(box(0.05, 1.7, 3.4), M.get('steel'), new THREE.Vector3(c.x, y0 + 1.0, c.z), new THREE.Euler(0, -LOOP_ANGLES[k], 0));
  const grp = mb.build();
  model.add(`sg${k + 1}`, grp, { explode: outward.clone().multiplyScalar(9).setY(6) });
  // Strömungspfad im Heizrohrbündel (für Partikel in X-Ray)
  const t = new THREE.CatmullRomCurve3([
    loopLocal(k, SG_X - 0.85, y0 + 1.2, SG_Z),
    loopLocal(k, SG_X - 0.85, y0 + 6, SG_Z),
    loopLocal(k, SG_X - 0.7, y0 + 11.2, SG_Z),
    loopLocal(k, SG_X, y0 + 12.4, SG_Z),
    loopLocal(k, SG_X + 0.7, y0 + 11.2, SG_Z),
    loopLocal(k, SG_X + 0.85, y0 + 6, SG_Z),
    loopLocal(k, SG_X + 0.85, y0 + 1.2, SG_Z),
  ]);
  model.addFlow({ id: `sgtube${k}`, kind: 'sgtube', loop: k, curve: t, radius: 0.5 });
}

function buildPump(model: PlantModel, k: number): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  const c = pumpCenter(k);
  // Spiralgehäuse
  mb.addAt(new THREE.SphereGeometry(1.25, 28, 20), M.get('stainless'), c);
  mb.addAt(ring(1.2, 0.1, 28), M.get('steel'), c.clone().setY(c.y + 0.75));
  // Laterne/Motorbock
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const p = new THREE.Vector3(c.x + Math.cos(a) * 0.85, c.y + 1.0, c.z + Math.sin(a) * 0.85);
    mb.add(cylBetween(p, p.clone().setY(c.y + 3.0), 0.13, 8), M.get('paintGrey'));
  }
  mb.addAt(cyl(0.25, 0.25, 2.0, 12), M.get('steel'), c.clone().setY(c.y + 2.0));
  // Motor
  mb.addAt(cyl(1.15, 1.15, 3.6, 28), M.get('paintBlue'), c.clone().setY(c.y + 4.9));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    mb.addAt(box(0.08, 3.2, 0.2), M.get('paintBlue'), new THREE.Vector3(c.x + Math.cos(a) * 1.17, c.y + 4.9, c.z + Math.sin(a) * 1.17), new THREE.Euler(0, -a, 0));
  }
  mb.addAt(cyl(1.3, 1.3, 0.6, 28), M.get('paintGrey'), c.clone().setY(c.y + 7.0));
  mb.addAt(cyl(0.9, 1.3, 0.5, 28), M.get('paintGrey'), c.clone().setY(c.y + 7.55));
  // Ölkühler / Anbauten
  mb.addAt(box(0.7, 1.2, 0.5), M.get('paintGrey'), c.clone().add(new THREE.Vector3(1.4, 4.5, 0)));
  mb.addAt(cyl(0.2, 0.2, 1.4, 10), M.get('paintGrey'), c.clone().add(new THREE.Vector3(-1.35, 4.2, 0.3)));
  // Stützen
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.2;
    const p = new THREE.Vector3(c.x + Math.cos(a) * 1.0, 0, c.z + Math.sin(a) * 1.0);
    mb.add(cylBetween(p, p.clone().setY(c.y - 0.8), 0.18, 10), M.get('paintGrey'));
  }
  const g = mb.build();
  const outward = new THREE.Vector3(c.x, 0, c.z).normalize();
  model.add(`mcp${k + 1}`, g, { explode: outward.multiplyScalar(6).setY(3) });
  // Laufrad/Welle für Drehanimation
  const shaftMb = new MeshBuilder();
  shaftMb.addAt(box(1.9, 0.12, 0.3), M.get('steel'), new THREE.Vector3(0, 0, 0));
  shaftMb.addAt(box(0.3, 0.12, 1.9), M.get('steel'), new THREE.Vector3(0, 0, 0));
  const fan = shaftMb.build({ castShadow: false });
  fan.position.copy(c).setY(c.y + 7.9);
  g.add(fan);
  model.animated.push({ obj: fan, kind: 'pump', index: k });
}

function buildLoopPiping(model: PlantModel, k: number): void {
  const M = model.mats;
  const mb = new MeshBuilder();
  const p = loopPaths(k);
  const det = model.quality.geometryDetail;
  const opts = { bendR: 1.2, flangeMat: M.get('stainless'), weldMat: M.get('steel'), detail: det, flanges: false };
  const hot = pipeRun(mb, p.hot, PIPE_R, M.get('insulation'), opts);
  const cross = pipeRun(mb, p.cross, PIPE_R, M.get('insulation'), opts);
  const cold = pipeRun(mb, p.cold, PIPE_R, M.get('insulation'), opts);
  // Rohrhalterungen (Hänger) am Pumpenbogen
  for (const t of [0.3, 0.7]) {
    const q = cross.curve.getPointAt(t);
    mb.add(cylBetween(q.clone().setY(0), q.clone().setY(q.y - PIPE_R), 0.12, 8), M.get('paintGrey'));
  }
  // Messstutzen (Temperatur) am heißen und kalten Strang
  for (const [curve, t] of [
    [hot.curve, 0.35],
    [cold.curve, 0.5],
  ] as [THREE.Curve<THREE.Vector3>, number][]) {
    const q = curve.getPointAt(t);
    mb.add(cylBetween(q, q.clone().setY(q.y + PIPE_R + 0.35), 0.06, 8), M.get('stainless'));
  }
  const g = mb.build();
  const outward = loopLocal(k, 1, 0, 0).normalize();
  model.add(`loop${k + 1}`, g, { explode: outward.multiplyScalar(4) });
  model.addFlow({ id: `hot${k}`, kind: 'hot', loop: k, curve: hot.curve, radius: PIPE_R });
  model.addFlow({ id: `cross${k}`, kind: 'cold', loop: k, curve: cross.curve, radius: PIPE_R });
  model.addFlow({ id: `cold${k}`, kind: 'cold', loop: k, curve: cold.curve, radius: PIPE_R });
  // Leckstelle für den Dampfstrahl (M6): kalter Strang, ungefähr in der Mitte zwischen HKMP und RDB
  const brk = new THREE.Object3D();
  brk.position.copy(cold.curve.getPointAt(0.55));
  model.fx[`break${k}`] = brk;
  // Kern-Strömungspfad (Downcomer abwärts, Kern aufwärts, Richtung Austrittsstutzen)
  const dIn = nozzleDir(k, false);
  const dOut = nozzleDir(k, true);
  const core = new THREE.CatmullRomCurve3([
    dIn.clone().multiplyScalar(2.7).setY(RPV.nozzleY),
    dIn.clone().multiplyScalar(2.3).setY(RPV.nozzleY - 1),
    dIn.clone().multiplyScalar(2.3).setY(5.6),
    dIn.clone().multiplyScalar(1.4).setY(3.4),
    dIn.clone().multiplyScalar(0.6).setY(5.4),
    dIn.clone().multiplyScalar(0.7).setY(RPV.coreBottom + 0.2),
    dIn.clone().multiplyScalar(0.8).setY(RPV.coreTop),
    dOut.clone().multiplyScalar(1.5).setY(RPV.nozzleY - 0.3),
    dOut.clone().multiplyScalar(2.7).setY(RPV.nozzleY),
  ]);
  model.addFlow({ id: `core${k}`, kind: 'core', loop: k, curve: core, radius: 0.6 });
}

function buildPressurizer(model: PlantModel): void {
  const M = model.mats;
  const S = (n: number): number => model.seg(n);
  const c = pzrCenter();
  {
    const mb = new MeshBuilder();
    const yB = 16.2;
    const r = 1.45;
    const h = 11.6;
    mb.addAt(vessel(r, h, 0.5, S(40)), M.get('paintWhite'), new THREE.Vector3(c.x, yB + r * 0.5 + h / 2, c.z));
    for (const y of [yB + 3, yB + 6.5, yB + 10]) mb.addAt(ring(r + 0.01, 0.03, S(40)), M.get('steel'), new THREE.Vector3(c.x, y, c.z));
    // Standzarge
    mb.addAt(cyl(1.25, 1.3, 2.2, S(32), true), M.get('paintGrey'), new THREE.Vector3(c.x, yB - 0.5, c.z));
    // Heizstäbe unten
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rr = 0.25 + (i % 3) * 0.22;
      const p = new THREE.Vector3(c.x + Math.cos(a) * rr, yB + 0.2, c.z + Math.sin(a) * rr);
      mb.add(cylBetween(p, p.clone().setY(yB - 0.6), 0.03, 5), M.get('stainless'));
    }
    // Ventile oben (Sprühventil, Abblase- und Sicherheitsventile)
    const top = yB + h + r + 0.4;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const p = new THREE.Vector3(c.x + Math.cos(a) * 0.7, top + 0.2, c.z + Math.sin(a) * 0.7);
      mb.add(cylBetween(p.clone().setY(top - 0.6), p, 0.1, 8), M.get('stainless'));
      valve(mb, p.clone().setY(top + 0.4), new THREE.Vector3(0, 1, 0), 0.14, M.get('stainless'), M.get('paintRed'), i !== 1);
    }
    // Bühne am Druckhalterkopf
    platform(mb, new THREE.Vector3(c.x, top - 0.9, c.z + 0.2), 4.6, 4.2, M.get('grating'), M.get('paintGrey'), M.get('paintYellow'));
    // Volumenausgleichsleitung zum heißen Strang 1
    const hot0 = loopPaths(0).hot;
    const join = hot0[0].clone().lerp(hot0[1], 0.45);
    const surge = pipeRun(
      mb,
      [new THREE.Vector3(c.x, yB - 0.2, c.z), new THREE.Vector3(c.x, 14.2, c.z), new THREE.Vector3(join.x, 14.2, join.z), join.clone().setY(RPV.nozzleY + PIPE_R - 0.05)],
      0.2,
      M.get('insulation'),
      { bendR: 0.8, weldMat: M.get('steel'), flanges: false },
    );
    model.addFlow({ id: 'surge', kind: 'surge', curve: surge.curve, radius: 0.2 });
    // Sprühleitungen von kalten Strängen 1 und 2
    for (const lk of [0, 1]) {
      const cl = loopPaths(lk).cold;
      const j = cl[0].clone().lerp(cl[1], 0.35);
      const side = lk === 0 ? 1 : -1;
      const spray = pipeRun(
        mb,
        [j.clone().setY(RPV.nozzleY + PIPE_R - 0.05), j.clone().setY(15.5), new THREE.Vector3(c.x + side * 1.9, 15.5, c.z - 0.8), new THREE.Vector3(c.x + side * 1.9, top - 0.3, c.z - 0.8), new THREE.Vector3(c.x, top - 0.3, c.z)],
        0.09,
        M.get('stainless'),
        { bendR: 0.4, flanges: false },
      );
      model.addFlow({ id: `spray${lk}`, kind: 'spray', curve: spray.curve, radius: 0.09 });
    }
    model.add('pzr', mb.build(), { explode: new THREE.Vector3(0, 6, 7) });
  }
  // Abblasetank
  {
    const mb = new MeshBuilder();
    const pc = new THREE.Vector3(0, 2.4, 8.6);
    const g = vessel(1.6, 7, 0.45, S(32));
    g.rotateZ(Math.PI / 2);
    mb.addAt(g, M.get('paintWhite'), pc);
    for (const dx of [-2.5, 2.5]) mb.addAt(box(0.5, 1.0, 2.6), M.get('paintGrey'), pc.clone().add(new THREE.Vector3(dx, -1.3, 0)));
    // Abblaseleitung vom DH-Kopf
    const c2 = pzrCenter();
    pipeRun(
      mb,
      [new THREE.Vector3(c2.x - 0.7, 29.9, c2.z), new THREE.Vector3(c2.x - 2.4, 29.9, c2.z), new THREE.Vector3(c2.x - 2.4, 3.6, c2.z), new THREE.Vector3(pc.x - 2.4, 3.6, pc.z + 1.2)],
      0.16,
      M.get('stainless'),
      { bendR: 0.6, flanges: false },
    );
    model.add('prt', mb.build(), { explode: new THREE.Vector3(0, -2, 6) });
  }
}

function buildSafetySystems(model: PlantModel): void {
  const M = model.mats;
  const S = (n: number): number => model.seg(n);
  // Druckspeicher (8): je Schleife heiß- und kaltseitig
  for (let k = 0; k < 4; k++) {
    for (const side of [0, 1]) {
      const mb = new MeshBuilder();
      const ang = LOOP_ANGLES[k] + (side === 0 ? -1 : 1) * THREE.MathUtils.degToRad(24);
      const c = new THREE.Vector3(Math.cos(ang) * 18.6, 0, Math.sin(ang) * 18.6);
      mb.addAt(vessel(1.4, 6.0, 0.5, S(32)), M.get('paintGreen'), c.clone().setY(7.9));
      mb.addAt(cyl(1.2, 1.25, 1.6, S(24), true), M.get('paintGrey'), c.clone().setY(0.8 + 0.5));
      mb.addAt(ring(1.41, 0.03, S(32)), M.get('steel'), c.clone().setY(7.9));
      // Anschlussleitung zum heißen (side 0) bzw. kalten Strang (side 1)
      const lp = loopPaths(k);
      const join = side === 0 ? lp.hot[0].clone().lerp(lp.hot[1], 0.7) : lp.cold[0].clone().lerp(lp.cold[1], 0.6);
      const dirIn = join.clone().setY(0).sub(c).normalize();
      const start = c.clone().addScaledVector(dirIn, 1.1).setY(4.6);
      const inj = pipeRun(
        mb,
        [c.clone().setY(4.4), start, join.clone().setY(4.6), join.clone().setY(RPV.nozzleY - PIPE_R + 0.05)],
        0.14,
        M.get('stainless'),
        { bendR: 0.6, flanges: false },
      );
      valve(mb, inj.curve.getPointAt(0.5), join.clone().setY(4.6).sub(start).normalize(), 0.18, M.get('stainless'), M.get('paintRed'), false);
      model.addFlow({ id: `acc${k}${side}`, kind: 'eccs', loop: k, curve: inj.curve, radius: 0.14 });
      model.add(`acc${k * 2 + side + 1}`, mb.build(), { explode: c.clone().normalize().multiplyScalar(6) });
    }
  }
  // Flutbehälter (4) im Ringraum
  const floodAngles = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
  for (let i = 0; i < 4; i++) {
    const mb = new MeshBuilder();
    const a = floodAngles[i] + Math.PI / 8;
    const c = new THREE.Vector3(Math.cos(a) * 24, 0, Math.sin(a) * 24);
    mb.addAt(vessel(3.0, 8.0, 0.3, S(40)), M.get('paintGreen'), c.clone().setY(-0.6));
    for (const y of [-3, 0, 2.5]) mb.addAt(ring(3.01, 0.03, S(40)), M.get('steel'), c.clone().setY(y));
    mb.addAt(box(1.0, 1.2, 0.2), M.get('paintYellow'), c.clone().add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(c.clone().normalize(), -3.05));
    model.add(`flood${i + 1}`, mb.build(), { explode: c.clone().normalize().multiplyScalar(10) });
  }
  // Notkühl-/Nachkühlpumpen und Nachkühler im Ringraum (4 Stränge)
  {
    const mb = new MeshBuilder();
    for (let i = 0; i < 4; i++) {
      const a = floodAngles[i] - Math.PI / 9;
      const c = new THREE.Vector3(Math.cos(a) * 24.5, -5.4, Math.sin(a) * 24.5);
      const t = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      // HD-Pumpe + Motor
      for (const [off, len, col] of [
        [-2.2, 3.2, 'paintRed'],
        [1.8, 2.6, 'paintBlue'],
      ] as [number, number, 'paintRed' | 'paintBlue'][]) {
        const p = c.clone().addScaledVector(t, off);
        const pump = cyl(0.55, 0.55, len, 20);
        mb.add(pump, M.get(col), alignY(p.clone().setY(c.y + 0.8), t));
        mb.addAt(box(len + 1.2, 0.3, 1.4), M.get('paintGrey'), p.clone().setY(c.y + 0.15), new THREE.Euler(0, -a, 0));
        mb.add(cyl(0.6, 0.6, 0.8, 16), M.get('stainless'), alignY(p.clone().addScaledVector(t, len / 2 + 0.4).setY(c.y + 0.8), t));
      }
      // Nachkühler (stehender Wärmetauscher)
      const hx = c.clone().addScaledVector(c.clone().normalize(), -2.6).setY(-2.2);
      mb.addAt(vessel(0.85, 4.5, 0.5, 24), M.get('paintGreen'), hx);
      // Leitung Flutbehälter → Pumpen → Einspeisung (Durchführung in den Sicherheitsbehälter)
      const fl = new THREE.Vector3(Math.cos(floodAngles[i] + Math.PI / 8) * 24, -5.0, Math.sin(floodAngles[i] + Math.PI / 8) * 24);
      pipeRun(mb, [fl, fl.clone().setY(-5.2).lerp(c.clone().setY(-5.2), 0.5), c.clone().addScaledVector(t, -3.9).setY(-4.6)], 0.2, M.get('stainless'), { bendR: 0.6, flanges: false });
      const pen = new THREE.Vector3(Math.cos(a) * 20.2, 6.5, Math.sin(a) * 20.2);
      pipeRun(mb, [c.clone().addScaledVector(t, 3.4).setY(-4.6), c.clone().addScaledVector(t, 3.4).setY(5.5), pen.clone().setY(5.5).lerp(c.clone().addScaledVector(t, 3.4).setY(5.5), 0.2), pen], 0.18, M.get('stainless'), {
        bendR: 0.6,
        flanges: false,
      });
    }
    // Ringraum-Boden
    const g = new THREE.RingGeometry(14.6, SITE.reactor.shellInnerRadius - 0.05, S(64));
    g.rotateX(-Math.PI / 2);
    mb.addAt(g, M.get('concreteLight'), new THREE.Vector3(0, -5.95, 0));
    model.add('eccs', mb.build(), { explode: new THREE.Vector3(0, -8, 0) });
  }
  // H2-Rekombinatoren (Kästen an der Kugelwand / Innenbauwerk)
  {
    const mb = new MeshBuilder();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      const y = 27 + (i % 3) * 6;
      const rr = Math.sqrt(R.sphereRadius ** 2 - (y - R.sphereCenterY) ** 2) - 1.3;
      const p = new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr);
      mb.addAt(box(1.1, 1.4, 0.5), M.get('stainless'), p, new THREE.Euler(0, -a + Math.PI / 2, 0));
      mb.addAt(box(0.9, 0.25, 0.42), M.get('paintGrey'), p.clone().setY(y + 0.8), new THREE.Euler(0, -a + Math.PI / 2, 0));
    }
    model.add('recomb', mb.build(), { explode: new THREE.Vector3(0, 10, 0) });
  }
  // Sprühsystem (Lernsystem): zwei Ringleitungen mit Düsen unter der Kuppel
  {
    const mb = new MeshBuilder();
    for (const [y, r] of [
      [46, 13],
      [42.5, 18],
    ]) {
      mb.addAt(ring(r, 0.12, S(64)), M.get('paintOrange'), new THREE.Vector3(0, y, 0));
      const nn = Math.round(r * 2.2);
      for (let i = 0; i < nn; i++) {
        const a = (i / nn) * Math.PI * 2;
        mb.addAt(cyl(0.05, 0.12, 0.25, 6), M.get('paintOrange'), new THREE.Vector3(Math.cos(a) * r, y - 0.2, Math.sin(a) * r));
      }
    }
    mb.add(cylBetween(new THREE.Vector3(18, 42.5, 0), new THREE.Vector3(26.4, 26, 0), 0.12, 8), M.get('paintOrange'));
    model.add('spray', mb.build(), { explode: new THREE.Vector3(0, 14, 0) });
  }
  // Gefilterte Druckentlastung: Wäscherbehälter außen am Reaktorgebäude
  {
    const mb = new MeshBuilder();
    const c = new THREE.Vector3(30, 0, -30);
    mb.addAt(vessel(1.8, 7, 0.5, 32), M.get('paintGrey'), c.clone().setY(4.9));
    mb.addAt(box(6, 0.6, 6), M.get('concreteDark'), c.clone().setY(0.3));
    mb.add(cylBetween(c.clone().setY(9.2), c.clone().setY(60), 0.25, 12), M.get('steel'));
    pipeRun(mb, [new THREE.Vector3(22.8, 40, -22.8), new THREE.Vector3(27, 40, -27), c.clone().setY(40).add(new THREE.Vector3(0.6, 0, 0)), c.clone().setY(9).add(new THREE.Vector3(0.6, 0, 0))], 0.3, M.get('steel'), {
      bendR: 1,
      flanges: false,
    });
    model.add('vent', mb.build(), { explode: new THREE.Vector3(10, 0, -10) });
  }
}

function buildPoolAndCranes(model: PlantModel): void {
  const M = model.mats;
  const S = (n: number): number => model.seg(n);
  // Lagerbecken: Gestelle mit abklingenden BE + Wasser + Tscherenkow-Glühen
  {
    const group = new THREE.Group();
    const mb = new MeshBuilder();
    mb.addAt(box(7.2, 0.1, 7.4), M.get('stainless'), new THREE.Vector3(15.5, 12.05, 0));
    // Gestelle
    const rack = new MeshBuilder();
    for (let i = 0; i <= 26; i++) rack.addAt(box(0.02, 4.4, 7.0), M.get('stainless'), new THREE.Vector3(12.2 + i * 0.255, 14.3, 0));
    for (let j = 0; j <= 26; j++) rack.addAt(box(6.7, 4.4, 0.02), M.get('stainless'), new THREE.Vector3(15.5, 14.3, -3.4 + j * 0.262));
    group.add(mb.build(), rack.build({ castShadow: false }));
    const fa = new THREE.InstancedMesh(box(0.22, 4.4, 0.22, 2), M.get('zircaloy'), 26 * 26);
    const m4 = new THREE.Matrix4();
    let n = 0;
    let seed = 3;
    for (let i = 0; i < 26; i++)
      for (let j = 0; j < 26; j++) {
        seed = (seed * 16807) % 2147483647;
        if (seed / 2147483647 < 0.28) continue;
        m4.makeTranslation(12.33 + i * 0.255, 14.3, -3.27 + j * 0.262);
        fa.setMatrixAt(n++, m4);
      }
    fa.count = n;
    fa.instanceMatrix.needsUpdate = true;
    fa.userData.componentId = 'pool';
    group.add(fa);
    // Tscherenkow-Leuchten (über den BE, additiv → Bloom)
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.75, 2.6), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 7.0).rotateX(-Math.PI / 2), glowMat);
    glow.position.set(15.5, 16.6, 0);
    glow.userData.noPick = true;
    group.add(glow);
    const glow2 = new THREE.Mesh(new THREE.BoxGeometry(6.6, 4.6, 6.9), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.08, 0.25, 0.9), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow2.position.set(15.5, 14.3, 0);
    glow2.userData.noPick = true;
    group.add(glow2);
    // Wasser (Becken + Kanal + Flutraum)
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x0f5a8a, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.42, depthWrite: false, envMapIntensity: 1.5 });
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(7.0, 12.2, 7.6), waterMat);
    w1.position.set(15.5, 12.1 + 6.1, 0);
    w1.renderOrder = 2;
    w1.userData.noPick = true;
    group.add(w1);
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 7.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a7fb0, roughness: 0.02, metalness: 0.2, transparent: true, opacity: 0.6, envMapIntensity: 2 }));
    surf.position.set(15.5, 24.4, 0);
    surf.userData.noPick = true;
    group.add(surf);
    model.fx.poolGlow = glow;
    model.fx.poolGlow2 = glow2;
    model.add('pool', group, { explode: new THREE.Vector3(10, 4, 0) });
  }
  // Lademaschine (Brücke über Flutraum und Becken)
  {
    const mb = new MeshBuilder();
    const y = LV.poolFloor;
    for (const z of [-5.2, 5.2]) mb.addAt(box(28, 0.2, 0.3), M.get('steel'), new THREE.Vector3(7.5, y + 0.1, z));
    const bx = 13;
    for (const z of [-5.2, 5.2]) mb.addAt(box(1.4, 1.2, 0.8), M.get('paintYellow'), new THREE.Vector3(bx, y + 0.8, z));
    mb.addAt(box(1.2, 0.9, 11.2), M.get('paintYellow'), new THREE.Vector3(bx - 0.6, y + 1.8, 0));
    mb.addAt(box(1.2, 0.9, 11.2), M.get('paintYellow'), new THREE.Vector3(bx + 0.6, y + 1.8, 0));
    mb.addAt(box(2.6, 2.4, 2.2), M.get('paintYellow'), new THREE.Vector3(bx, y + 3.2, 0.8));
    mb.addAt(box(1.6, 1.6, 1.6), M.get('glass'), new THREE.Vector3(bx + 1.6, y + 3.0, 0.8));
    mb.addAt(cyl(0.22, 0.22, 12, 12), M.get('stainless'), new THREE.Vector3(bx, y - 2.5, 0.8));
    railing(mb, [new THREE.Vector3(bx - 1.2, y + 2.25, -5.4), new THREE.Vector3(bx - 1.2, y + 2.25, 5.4)], M.get('paintYellow'), 1.0);
    model.add('refuel', mb.build(), { explode: new THREE.Vector3(0, 8, 0) });
  }
  // Rundlaufkran
  {
    const mb = new MeshBuilder();
    const y = 44;
    const rr = Math.sqrt(R.sphereRadius ** 2 - (y - R.sphereCenterY) ** 2) - 0.6;
    mb.addAt(ring(rr, 0.35, S(96)), M.get('paintYellow'), new THREE.Vector3(0, y, 0));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(a) * rr, y - 0.4, Math.sin(a) * rr);
      mb.add(cylBetween(p, p.clone().multiplyScalar(1.03).setY(y - 2.2), 0.15, 6), M.get('paintGrey'));
    }
    const rot = new THREE.Euler(0, 0.6, 0);
    for (const off of [-1.5, 1.5]) {
      const v = new THREE.Vector3(0, 0, off).applyEuler(rot);
      mb.addAt(box(rr * 2 - 0.4, 2.0, 0.8), M.get('paintYellow'), new THREE.Vector3(v.x, y + 1.2, v.z), rot);
    }
    mb.addAt(box(4.4, 2.2, 4.6), M.get('paintYellow'), new THREE.Vector3(Math.cos(0.6) * -3, y + 3.2, Math.sin(-0.6) * -3), rot);
    mb.add(cylBetween(new THREE.Vector3(Math.cos(0.6) * -3, y + 2, Math.sin(-0.6) * -3), new THREE.Vector3(Math.cos(0.6) * -3, y - 10, Math.sin(-0.6) * -3), 0.04, 4), M.get('steel'));
    mb.addAt(box(0.8, 1.4, 0.5), M.get('paintBlack'), new THREE.Vector3(Math.cos(0.6) * -3, y - 10.6, Math.sin(-0.6) * -3));
    model.add('polarCrane', mb.build(), { explode: new THREE.Vector3(0, 20, 0) });
  }
}
