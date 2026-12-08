import * as THREE from 'three';
import type { PlantModel } from './plantModel';
import { MeshBuilder, box, cyl, cylBetween, lathe, ring } from './geom';
import { SITE } from './layout';

/**
 * Naturzug-Nasskühlturm (Hyperboloid-Schale, Stahlbeton). Höhe 165 m wie bei Konvoi-Anlagen mit
 * Kühlturm (z. B. Isar 2, Neckarwestheim 2: Q~), Basisdurchmesser ~ 112 m (A).
 *
 * Schalenkontur: r(y) = a·√(1 + ((y − y_t)/b)²) mit Taillenradius a in Höhe y_t.
 */
export function towerRadius(y: number): number {
  const ct = SITE.coolingTower;
  const a = ct.throatRadius;
  const y0 = 10; // Oberkante Stützenkranz
  const b = (ct.throatY - y0) / Math.sqrt((ct.baseRadius / a) ** 2 - 1);
  return a * Math.sqrt(1 + ((y - ct.throatY) / b) ** 2);
}

export function buildCoolingTower(model: PlantModel): void {
  const M = model.mats;
  const S = (n: number): number => model.seg(n);
  const ct = SITE.coolingTower;
  const pos = new THREE.Vector3(ct.x, 0, ct.z);
  const mb = new MeshBuilder();
  // Schale (außen hoch, innen runter); Wandstärke unten 0.9 m, oben 0.2 m (visuell 0.6 → 0.3)
  const n = 40;
  const y0 = 10;
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const y = y0 + ((ct.height - y0) * i) / n;
    const r = towerRadius(y);
    const t = 0.6 - 0.3 * (i / n);
    outer.push([r + t / 2, y]);
    inner.push([r - t / 2, y]);
  }
  // Randglied unten und Kopfring
  const prof: [number, number][] = [[towerRadius(y0) - 0.8, y0 - 0.6], [towerRadius(y0) + 0.8, y0 - 0.6], ...outer, [towerRadius(ct.height) + 0.5, ct.height], [towerRadius(ct.height) + 0.5, ct.height + 0.8], [towerRadius(ct.height) - 0.6, ct.height + 0.8], ...inner.reverse()];
  prof.push([towerRadius(y0) - 0.8, y0 - 0.6]);
  const shellMat = M.variant('concrete', 'tower', (m) => m.color.setRGB(0.93, 0.92, 0.88));
  mb.addAt(lathe(prof, S(128), 0.06), shellMat, pos);
  // Betonierabschnitte (Ringe in 10-m-Abständen) als leicht dunklere Bänder
  for (let y = 20; y < ct.height; y += 10) mb.addAt(ring(towerRadius(y) + 0.32 - 0.003 * y, 0.05, S(128)), M.get('concreteDark'), pos.clone().setY(y));
  // Stützenkranz: 48 Paare schräger Stützen (Diagonalen)
  const nc = Math.round(48 * Math.min(1, model.quality.geometryDetail + 0.25));
  const rb = towerRadius(y0);
  for (let i = 0; i < nc; i++) {
    const a = (i / nc) * Math.PI * 2;
    const da = (Math.PI * 2) / nc / 2;
    const top = new THREE.Vector3(Math.cos(a) * rb, y0 - 0.6, Math.sin(a) * rb).add(pos);
    for (const s of [-1, 1]) {
      const bot = new THREE.Vector3(Math.cos(a + s * da) * (rb + 1.5), 0, Math.sin(a + s * da) * (rb + 1.5)).add(pos);
      mb.add(cylBetween(bot, top, 0.55, 8), shellMat);
    }
  }
  // Tasse (Becken) mit Rand
  mb.addAt(cyl(rb + 4.6, rb + 4.6, 1.6, S(96), true), M.get('concreteDark'), pos.clone().setY(0.4));
  mb.addAt(ring(rb + 4.6, 0.4, S(96)), M.get('concreteDark'), pos.clone().setY(1.2));
  // Einbauten: Rieselplatten (dunkel) auf Stützen, Verteilleitungen, Tropfenabscheider
  const fill = new THREE.CylinderGeometry(rb - 1.5, rb - 1.5, 1.8, S(96));
  mb.addAt(fill, M.get('paintBlack'), pos.clone().setY(12.5));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI;
    const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(rb - 2);
    mb.add(cylBetween(pos.clone().add(d).setY(14.2), pos.clone().sub(d).setY(14.2), 0.7, 10), M.get('concreteLight'));
  }
  for (let i = 0; i < 60; i++) {
    const a = i * 2.39996;
    const rr = Math.sqrt((i + 0.5) / 60) * (rb - 4);
    const p = new THREE.Vector3(Math.cos(a) * rr, 0, Math.sin(a) * rr).add(pos);
    mb.add(cylBetween(p.clone().setY(0.4), p.clone().setY(11.6), 0.35, 6), M.get('concreteLight'));
  }
  // Steigleitung (Mittelschacht)
  mb.addAt(cyl(3.2, 3.6, 15, 24), M.get('concreteLight'), pos.clone().setY(7.5));
  // Flugbefeuerung (rote Lampen am Kopf)
  const red = M.variant('lampWarm', 'red', (m) => m.emissive.set(0xff2a1a));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rt = towerRadius(ct.height) + 0.6;
    mb.addAt(box(0.5, 0.5, 0.5), red, new THREE.Vector3(Math.cos(a) * rt, ct.height + 1.1, Math.sin(a) * rt).add(pos));
  }
  model.nightLights.push(red);
  // Wasserfläche im Becken
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(rb + 4.2, S(96)).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x395f6e, roughness: 0.12, metalness: 0.2, envMapIntensity: 1.2 }),
  );
  water.position.copy(pos).setY(0.9);
  water.receiveShadow = true;
  water.userData.noPick = true;
  const g = mb.build();
  g.add(water);
  // Anker für die Dampffahne (fx)
  const plumeAnchor = new THREE.Object3D();
  plumeAnchor.position.copy(pos).setY(ct.height + 1);
  g.add(plumeAnchor);
  model.fx.towerTop = plumeAnchor;
  model.add('coolingTower', g, { explode: new THREE.Vector3(0, 40, 0), labelOffset: new THREE.Vector3(0, 6, 0) });
  model.collision.addCylinder({ x: ct.x, z: ct.z, r: rb + 4.6, y0: -1, y1: ct.height, hollow: { thickness: 1.5, doors: [] } });
}
