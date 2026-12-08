import * as THREE from 'three';
import type { PlantModel } from './plantModel';
import { MeshBuilder, box, cyl } from './geom';
import { SITE } from './layout';
import { patchPlantMaterial } from '../materials/library';

/**
 * Begehbare 3D-Hauptwarte im Schaltanlagengebäude (Ebene +12 m).
 * Aufbau angelehnt an KWU-Warten: Wartentafel (Mosaik-Fließbild, Meldelampen, Anzeiger, Schreiber)
 * als flacher Bogen, davor Bedienpulte, dahinter Schichtleiterpult.
 * Tafelflächen sind CanvasTextures, die in M4 live aus der Simulation aktualisiert werden.
 */

export const CR = {
  x0: -14,
  x1: 14,
  z0: SITE.controlBuilding.z - 8,
  z1: SITE.controlBuilding.z + 8,
  y: SITE.controlBuilding.controlRoomY,
  h: 4.6,
};

export interface ControlRoomHandles {
  /** Tafelsegmente mit ihren Canvas-Texturen (Index 0 = links) */
  panels: { mesh: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; kind: PanelKind }[];
  /** Spawnpunkt für den Rundgang */
  spawn: THREE.Vector3;
  lookAt: THREE.Vector3;
}

export type PanelKind = 'reactor' | 'primary' | 'secondary' | 'turbine' | 'electrical' | 'safety';

const PANEL_ORDER: PanelKind[] = ['safety', 'reactor', 'reactor', 'primary', 'primary', 'secondary', 'turbine', 'electrical', 'electrical'];

export function buildControlRoom(model: PlantModel): ControlRoomHandles {
  const M = model.mats;
  const mb = new MeshBuilder();
  const { x0, x1, z0, z1, y, h } = CR;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const wallMat = M.color(0xa9a69e, 'structure', 0, 0.85);
  const carpet = M.color(0x3a4450, 'structure', 0, 0.95);
  const panelFrame = M.color(0xb8b5aa, 'component', 0.2, 0.6);
  const deskMat = M.color(0x9fa49e, 'component', 0.25, 0.5);
  const darkMat = M.color(0x2a2d31, 'component', 0.3, 0.5);
  // Boden, Decke, Wände
  const floor = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  mb.addAt(floor, carpet, new THREE.Vector3(cx, y + 0.01, cz));
  const ceil = new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2);
  mb.addAt(ceil, M.color(0xe4e2dc, 'structure', 0, 0.9), new THREE.Vector3(cx, y + h, cz));
  const lightPanel = M.get('lampCool');
  if (!model.nightLights.includes(lightPanel)) model.nightLights.push(lightPanel);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) mb.addAt(box(2.4, 0.05, 0.6), lightPanel, new THREE.Vector3(x0 + 3 + i * 4.4, y + h - 0.03, z0 + 4 + j * 4.5));
  const doorZ = z0 + 4;
  mb.addAt(box(w, h, 0.25), wallMat, new THREE.Vector3(cx, y + h / 2, z0 - 0.12));
  mb.addAt(box(w, h, 0.25), wallMat, new THREE.Vector3(cx, y + h / 2, z1 + 0.12));
  mb.addAt(box(0.25, h, d), wallMat, new THREE.Vector3(x0 - 0.12, y + h / 2, cz));
  // Ostwand mit Tür
  mb.addAt(box(0.25, h, doorZ - 0.9 - z0), wallMat, new THREE.Vector3(x1 + 0.12, y + h / 2, (z0 + doorZ - 0.9) / 2));
  mb.addAt(box(0.25, h, z1 - doorZ - 0.9), wallMat, new THREE.Vector3(x1 + 0.12, y + h / 2, (z1 + doorZ + 0.9) / 2));
  mb.addAt(box(0.25, h - 2.4, 1.8), wallMat, new THREE.Vector3(x1 + 0.12, y + 2.4 + (h - 2.4) / 2, doorZ));
  const C = model.collision;
  C.addBoxCS(cx, y + h / 2, z0 - 0.12, w, h, 0.3, false);
  C.addBoxCS(cx, y + h / 2, z1 + 0.12, w, h, 0.3, false);
  C.addBoxCS(x0 - 0.12, y + h / 2, cz, 0.3, h, d, false);
  C.addBoxCS(x1 + 0.12, y + h / 2, (z0 + doorZ - 0.9) / 2, 0.3, h, doorZ - 0.9 - z0, false);
  C.addBoxCS(x1 + 0.12, y + h / 2, (z1 + doorZ + 0.9) / 2, 0.3, h, z1 - doorZ - 0.9, false);

  // Wartentafel: 9 Segmente auf flachem Bogen an der Nordwand
  const panels: ControlRoomHandles['panels'] = [];
  const segW = 2.75;
  const panelH = 2.6;
  const R = 22; // Bogenradius
  const arcC = new THREE.Vector3(cx, y, z0 + 1.0 + R);
  const n = PANEL_ORDER.length;
  for (let i = 0; i < n; i++) {
    const a = ((i - (n - 1) / 2) * segW) / R;
    const p = new THREE.Vector3(arcC.x + Math.sin(a) * R, y, arcC.z - Math.cos(a) * R);
    const rotY = -a;
    // Gehäuse
    mb.addAt(box(segW, panelH + 0.6, 0.6), panelFrame, p.clone().setY(y + (panelH + 0.6) / 2).add(new THREE.Vector3(0, 0, -0.3).applyAxisAngle(UP, rotY)), new THREE.Euler(0, rotY, 0));
    mb.addAt(box(segW, 0.12, 0.8), darkMat, p.clone().setY(y + panelH + 0.66), new THREE.Euler(0, rotY, 0));
    // Fläche mit Canvas
    const kind = PANEL_ORDER[i];
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    drawPanel(canvas, kind, i);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = model.quality.anisotropy;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.05, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.05 });
    patchPlantMaterial(mat, 'component');
    const face = new THREE.Mesh(new THREE.PlaneGeometry(segW - 0.08, panelH - 0.1), mat);
    face.position.copy(p).setY(y + 0.35 + panelH / 2).add(new THREE.Vector3(0, 0, 0.005).applyAxisAngle(UP, rotY));
    face.rotation.y = rotY;
    face.userData.panel = i;
    panels.push({ mesh: face, canvas, tex, kind });
    C.addBoxCS(p.x, y + 1.5, p.z - 0.3, segW, 3, 0.8, false);
  }
  // Bedienpulte vor der Tafel (3 Pultgruppen, schräge Bedienfläche)
  const consoleZ = z0 + 4.6;
  const deskTex = (() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    drawDesk(c);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const deskTop = new THREE.MeshStandardMaterial({ map: deskTex, roughness: 0.5, metalness: 0.1 });
  patchPlantMaterial(deskTop, 'component');
  for (let k = 0; k < 3; k++) {
    const xc = cx + (k - 1) * 7.2;
    const rot = -(k - 1) * 0.12;
    const base = new THREE.Vector3(xc, y, consoleZ + Math.abs(k - 1) * 0.5);
    mb.addAt(box(6.4, 0.75, 0.9), deskMat, base.clone().setY(y + 0.375), new THREE.Euler(0, rot, 0));
    const top = new THREE.PlaneGeometry(6.4, 0.75);
    top.rotateX(-Math.PI / 2 + 0.45);
    const mTop = new THREE.Matrix4().compose(base.clone().setY(y + 0.95).add(new THREE.Vector3(0, 0, -0.1).applyAxisAngle(UP, rot)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0)), new THREE.Vector3(1, 1, 1));
    mb.add(top, deskTop, mTop);
    mb.addAt(box(6.4, 0.36, 0.2), deskMat, base.clone().setY(y + 0.95).add(new THREE.Vector3(0, 0, -0.42).applyAxisAngle(UP, rot)), new THREE.Euler(0, rot, 0));
    // Bildschirme des Prozessrechners
    for (let s = 0; s < 3; s++) {
      const sp = base.clone().setY(y + 1.45).add(new THREE.Vector3((s - 1) * 1.9, 0, -0.35).applyAxisAngle(UP, rot));
      mb.addAt(box(0.9, 0.62, 0.06), darkMat, sp, new THREE.Euler(-0.15, rot, 0));
      mb.addAt(box(0.82, 0.52, 0.01), M.get('screen'), sp.clone().add(new THREE.Vector3(0, 0, 0.035).applyAxisAngle(UP, rot)), new THREE.Euler(-0.15, rot, 0));
      mb.addAt(box(0.08, 0.3, 0.08), darkMat, sp.clone().setY(y + 1.05), new THREE.Euler(0, rot, 0));
    }
    // Stühle
    for (const dx of [-1.6, 1.6]) {
      const cp = base.clone().add(new THREE.Vector3(dx, 0, 1.3).applyAxisAngle(UP, rot));
      mb.addAt(cyl(0.3, 0.3, 0.08, 12), darkMat, cp.clone().setY(y + 0.5));
      mb.addAt(box(0.5, 0.6, 0.08), darkMat, cp.clone().setY(y + 0.85).add(new THREE.Vector3(0, 0, 0.28).applyAxisAngle(UP, rot)), new THREE.Euler(0, rot, 0));
      mb.addAt(cyl(0.04, 0.04, 0.45, 6), M.get('steel'), cp.clone().setY(y + 0.24));
      mb.addAt(cyl(0.28, 0.28, 0.04, 5), darkMat, cp.clone().setY(y + 0.03));
    }
    C.addBoxCS(base.x, y + 0.6, base.z, 6.4, 1.2, 1.1, false);
  }
  // Schichtleiterpult (erhöht, hinten)
  {
    const p = new THREE.Vector3(cx, y, z1 - 3.2);
    mb.addAt(box(9, 0.2, 3.4), M.color(0x6b7078, 'structure', 0.1, 0.7), p.clone().setY(y + 0.1));
    mb.addAt(box(5.2, 0.78, 1.0), deskMat, p.clone().setY(y + 0.59));
    for (let s = 0; s < 4; s++) {
      const sp = p.clone().setY(y + 1.35).add(new THREE.Vector3((s - 1.5) * 1.2, 0, -0.25));
      mb.addAt(box(1.0, 0.62, 0.05), darkMat, sp, new THREE.Euler(-0.12, 0, 0));
      mb.addAt(box(0.92, 0.54, 0.01), M.get('screen'), sp.clone().add(new THREE.Vector3(0, 0, 0.03)), new THREE.Euler(-0.12, 0, 0));
    }
    mb.addAt(box(0.4, 0.04, 0.3), darkMat, p.clone().setY(y + 1.0).add(new THREE.Vector3(1.8, 0, 0.1)));
    C.addBoxCS(p.x, y + 0.6, p.z, 5.2, 1.2, 1.2, false);
  }
  // Wanduhr und Schild
  {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = '#20262c';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#e9e6dc';
    g.font = 'bold 26px sans-serif';
    g.textAlign = 'center';
    g.fillText('HAUPTWARTE  1UCA10', 128, 42);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
    patchPlantMaterial(m, 'component');
    mb.addAt(new THREE.PlaneGeometry(3.2, 0.8).rotateY(-Math.PI / 2), m, new THREE.Vector3(x1 - 0.02, y + 3.4, cz + 2));
  }
  const g = mb.build({ castShadow: false });
  for (const pnl of panels) g.add(pnl.mesh);
  model.add('controlRoom', g, { explode: new THREE.Vector3(0, 30, -10), labelOffset: new THREE.Vector3(0, 2, 0) });
  // Raumlicht (nur Medium+, sonst Emissive allein)
  if (model.quality.level !== 'low') {
    const l = new THREE.PointLight(0xf2f6ff, 12, 22, 1.6);
    l.position.set(cx, y + h - 0.6, cz);
    l.castShadow = false;
    g.add(l);
  }
  return { panels, spawn: new THREE.Vector3(cx + 4, y, z1 - 1.2), lookAt: new THREE.Vector3(cx, y + 1.6, z0) };
}

const UP = new THREE.Vector3(0, 1, 0);

/** Prozedurale Wartentafel (Mosaik-Fließbild, Meldelampen, Rundinstrumente, Schreiber) */
export function drawPanel(c: HTMLCanvasElement, kind: PanelKind, seed: number): void {
  const g = c.getContext('2d')!;
  const W = c.width;
  const H = c.height;
  let s = seed * 9301 + 49297;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  // Mosaikraster (KWU-typisch hellgrau)
  g.fillStyle = '#c8c6be';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(0,0,0,0.08)';
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 12) {
    g.beginPath();
    g.moveTo(x + 0.5, 0);
    g.lineTo(x + 0.5, H);
    g.stroke();
  }
  for (let y = 0; y < H; y += 12) {
    g.beginPath();
    g.moveTo(0, y + 0.5);
    g.lineTo(W, y + 0.5);
    g.stroke();
  }
  // Meldefeld oben (Gefahrmeldeanlage)
  for (let r = 0; r < 4; r++)
    for (let k = 0; k < 16; k++) {
      const on = rnd() < 0.05;
      g.fillStyle = on ? (rnd() < 0.5 ? '#ffb020' : '#ff3b30') : '#e8e4d6';
      g.fillRect(8 + k * 31, 8 + r * 18, 27, 14);
      g.strokeStyle = '#7a776e';
      g.strokeRect(8 + k * 31 + 0.5, 8 + r * 18 + 0.5, 27, 14);
    }
  // Fließbild
  const colors: Record<PanelKind, string> = {
    reactor: '#b0302a',
    primary: '#b0302a',
    secondary: '#2f7d3a',
    turbine: '#2f7d3a',
    electrical: '#2a5fa8',
    safety: '#c88a10',
  };
  g.strokeStyle = colors[kind];
  g.lineWidth = 6;
  g.lineCap = 'square';
  const yb = 100;
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    const x = 40 + k * 120;
    g.moveTo(x, yb + 20);
    g.lineTo(x, yb + 120 + rnd() * 60);
    g.lineTo(x + 60 + rnd() * 40, yb + 120 + rnd() * 60);
    g.stroke();
    // Armaturensymbole
    g.fillStyle = '#e9e7df';
    g.strokeStyle = '#333';
    g.lineWidth = 2;
    const vy = yb + 60;
    g.beginPath();
    g.moveTo(x - 10, vy - 8);
    g.lineTo(x + 10, vy + 8);
    g.lineTo(x + 10, vy - 8);
    g.lineTo(x - 10, vy + 8);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = rnd() < 0.7 ? '#2fbf4a' : '#e23b2e';
    g.beginPath();
    g.arc(x + 18, vy, 4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = colors[kind];
    g.lineWidth = 6;
  }
  // Rundinstrumente
  for (let k = 0; k < 4; k++) {
    const x = 64 + k * 124;
    const y = 330;
    g.fillStyle = '#1d1f22';
    g.beginPath();
    g.arc(x, y, 40, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f2f0e8';
    g.beginPath();
    g.arc(x, y, 34, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#222';
    g.lineWidth = 1.5;
    for (let t = 0; t <= 10; t++) {
      const a = Math.PI * 0.75 + (t / 10) * Math.PI * 1.5;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26);
      g.lineTo(x + Math.cos(a) * 32, y + Math.sin(a) * 32);
      g.stroke();
    }
    const a = Math.PI * 0.75 + (0.55 + rnd() * 0.3) * Math.PI * 1.5;
    g.strokeStyle = '#c0201a';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * 28, y + Math.sin(a) * 28);
    g.stroke();
  }
  // Schreiber und Digitalanzeigen
  for (let k = 0; k < 3; k++) {
    const x = 20 + k * 165;
    g.fillStyle = '#26292d';
    g.fillRect(x, 400, 150, 96);
    g.fillStyle = '#f4f1e6';
    g.fillRect(x + 8, 408, 134, 58);
    g.strokeStyle = '#1b5fc0';
    g.lineWidth = 1.5;
    g.beginPath();
    let v = 30;
    for (let t = 0; t < 134; t += 3) {
      v += (rnd() - 0.5) * 4;
      v = Math.max(8, Math.min(50, v));
      if (t === 0) g.moveTo(x + 8 + t, 408 + v);
      else g.lineTo(x + 8 + t, 408 + v);
    }
    g.stroke();
    g.fillStyle = '#0a0a0a';
    g.fillRect(x + 8, 472, 134, 18);
    g.fillStyle = '#ff5a2a';
    g.font = 'bold 15px monospace';
    g.fillText((100 * rnd()).toFixed(1).padStart(6, ' '), x + 40, 487);
  }
}

function drawDesk(c: HTMLCanvasElement): void {
  const g = c.getContext('2d')!;
  g.fillStyle = '#a9aca4';
  g.fillRect(0, 0, c.width, c.height);
  let s = 77;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let k = 0; k < 28; k++) {
    const x = 12 + k * 18;
    // Drehschalter / Taster
    g.fillStyle = '#2b2b2b';
    g.beginPath();
    g.arc(x, 40, 6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = rnd() < 0.3 ? '#2fbf4a' : rnd() < 0.5 ? '#e23b2e' : '#f0f0e8';
    g.fillRect(x - 5, 64, 10, 10);
    g.fillStyle = '#e8e6de';
    g.fillRect(x - 7, 88, 14, 6);
  }
  // Abdeckhauben (rot) für Schnellabschaltung u. ä.
  g.fillStyle = '#c42a22';
  g.fillRect(470, 24, 30, 30);
  g.fillStyle = '#ffd200';
  g.fillRect(476, 30, 18, 18);
}
