import type * as THREE from 'three';
import type { SimFrame, TrendPoint } from '../../sim/frame';
import { ALARMS, type AlarmGroup } from '../../sim/alarms/alarmDefs';
import { ASSEMBLIES, RODS, BANK_IDS } from '../../sim/core/coreLayout';
import { t, fmt } from '../../app/i18n';
import { CR, drawMosaic, type ControlRoomHandles, type PanelKind, type ScreenKind, type LiveSurface } from './controlRoom3d';

/**
 * Live-Anzeigen der begehbaren 3D-Warte: zeichnet Wartentafeln (Meldetableau, Fließbild-Ausschnitt mit
 * Stellungsmeldern, Rundinstrumente, Linienschreiber) und die Bildschirme des Prozessrechners aus den
 * aktuellen Simulationsdaten auf Canvas-Texturen.
 *
 * Kosten: Gezeichnet wird nur, solange sich die Kamera in der Warte befindet. Tafeln und Bildschirme werden
 * gestaffelt mit ≈ 1 Hz erneuert, die Meldetableau-Felder nur bei Zustandswechsel bzw. Blinkphase (≤ 4 Hz).
 *
 * Lampenkonvention der Tafel (IEC 60073 für Schaltgeräte): rot = EIN/AUF, grün = AUS/ZU.
 */

/** Leuchtzustand eines Meldefensters: 0 aus, 1 Dauerlicht, 2 schnell blinkend, 3 langsam blinkend */
export type LampState = 0 | 1 | 2 | 3;

export interface BoardData {
  frame: SimFrame;
  trend: readonly TrendPoint[];
  alarm(key: string): LampState;
  /** jüngste Meldungen (neueste zuerst) */
  recentAlarms(n: number): { t: number; key: string; prio: number; on: boolean }[];
}

type TKey = Exclude<keyof TrendPoint, 't'>;
type G = CanvasRenderingContext2D;

interface Gauge {
  label: string;
  unit: string;
  min: number;
  max: number;
  digits: number;
  get: (f: SimFrame) => number;
}
interface Pen {
  key: TKey;
  min: number;
  max: number;
}
interface Recorder {
  label: string;
  unit: string;
  digits: number;
  pens: Pen[];
}
interface PanelSpec {
  title: string;
  mimic: (g: G, f: SimFrame) => void;
  gauges: Gauge[];
  recs: Recorder[];
}

// ───────────────────────── Farben ─────────────────────────
const RED = '#e8392c';
const GREEN = '#2fae4a';
const LINE_PRIMARY = '#b0302a';
const LINE_STEAM = '#c9a227';
const LINE_WATER = '#2f7d3a';
const LINE_ELEC = '#2a5fa8';
const PEN = ['#1b5fc0', '#c0201a'];
const PRIO_COL = ['', '#ff4a3a', '#ffb020', '#fff6dc'];

const MONO = '"JetBrains Mono", ui-monospace, monospace';
const SANS = 'Inter, system-ui, sans-serif';

// ───────────────────────── Tafelbelegung ─────────────────────────
const gaugeKpi = {
  power: { label: 'trend.power', unit: '%', min: 0, max: 120, digits: 1, get: (f: SimFrame) => f.reactor.powerPct },
  rho: { label: 'trend.rho', unit: 'pcm', min: -1000, max: 1000, digits: 0, get: (f: SimFrame) => f.reactor.rho },
  boron: { label: 'trend.boron', unit: 'ppm', min: 0, max: 2000, digits: 0, get: (f: SimFrame) => f.reactor.boronPpm },
  thermal: { label: 'trend.thermal', unit: 'MW', min: 0, max: 4200, digits: 0, get: (f: SimFrame) => f.reactor.thermalMW },
} satisfies Record<string, Gauge>;

const loopGauge = (k: number): Gauge => ({ label: `cr.loopFlow${k + 1}`, unit: '%', min: 0, max: 120, digits: 0, get: (f) => f.rcs.loopFlowPct[k] });
const sgPGauge = (k: number): Gauge => ({ label: `cr.sgP${k + 1}`, unit: 'bar', min: 0, max: 100, digits: 1, get: (f) => f.sg[k].pBar });
const battGauge = (k: number): Gauge => ({ label: `cr.batt${k + 1}`, unit: '%', min: 0, max: 100, digits: 0, get: (f) => 100 * f.elec.battery[k] });

/** Tafelsegmente von links nach rechts (passend zu PANEL_ORDER in controlRoom3d.ts) */
const PANELS: PanelSpec[] = [
  {
    title: 'cr.p.safety',
    mimic: mimicSafety,
    gauges: [
      { label: 'trend.subcool', unit: 'K', min: 0, max: 60, digits: 1, get: (f) => f.rcs.subcool },
      { label: 'cr.pWide', unit: 'bar', min: 0, max: 200, digits: 1, get: (f) => f.rcs.pressureBar },
      { label: 'cr.sgLevelMin', unit: '%', min: 0, max: 100, digits: 0, get: (f) => Math.min(...f.sg.map((s) => s.levelNR)) },
      { label: 'cr.tHotMax', unit: '°C', min: 250, max: 350, digits: 1, get: (f) => Math.max(...f.rcs.tHot) },
    ],
    recs: [
      { label: 'trend.p', unit: 'bar', digits: 1, pens: [{ key: 'p', min: 100, max: 180 }] },
      { label: 'trend.subcool', unit: 'K', digits: 1, pens: [{ key: 'subcool', min: 0, max: 60 }] },
    ],
  },
  {
    title: 'cr.p.reactor1',
    mimic: mimicBanks,
    gauges: [gaugeKpi.power, gaugeKpi.rho, gaugeKpi.boron, gaugeKpi.thermal],
    recs: [
      { label: 'trend.power', unit: '%', digits: 1, pens: [{ key: 'power', min: 0, max: 120 }] },
      { label: 'trend.rho', unit: 'pcm', digits: 0, pens: [{ key: 'rho', min: -500, max: 500 }] },
    ],
  },
  {
    title: 'cr.p.reactor2',
    mimic: mimicCore,
    gauges: [
      { label: 'trend.ao', unit: '%', min: -30, max: 30, digits: 1, get: (f) => f.reactor.ao },
      { label: 'trend.tFuelMax', unit: '°C', min: 0, max: 2600, digits: 0, get: (f) => f.reactor.tFuelMax },
      { label: 'trend.mdnbr', unit: '', min: 0, max: 5, digits: 2, get: (f) => Math.min(f.reactor.mdnbr, 9.99) },
      { label: 'trend.xe', unit: 'pcm', min: -4000, max: 0, digits: 0, get: (f) => f.reactor.rhoXe },
    ],
    recs: [
      { label: 'trend.ao', unit: '%', digits: 1, pens: [{ key: 'ao', min: -30, max: 30 }] },
      { label: 'trend.xe', unit: 'pcm', digits: 0, pens: [{ key: 'xe', min: -4000, max: 0 }] },
    ],
  },
  {
    title: 'cr.p.pzr',
    mimic: mimicPzr,
    gauges: [
      { label: 'trend.p', unit: 'bar', min: 120, max: 180, digits: 1, get: (f) => f.rcs.pressureBar },
      { label: 'trend.pzrLevel', unit: '%', min: 0, max: 100, digits: 1, get: (f) => f.rcs.pzrLevel },
      { label: 'cr.heater', unit: 'kW', min: 0, max: 2500, digits: 0, get: (f) => f.rcs.heaterKW },
      { label: 'cr.spray', unit: '%', min: 0, max: 100, digits: 0, get: (f) => 100 * f.rcs.spray },
    ],
    recs: [
      { label: 'trend.p', unit: 'bar', digits: 1, pens: [{ key: 'p', min: 140, max: 175 }] },
      { label: 'trend.pzrLevel', unit: '%', digits: 1, pens: [{ key: 'pzrLevel', min: 0, max: 100 }] },
    ],
  },
  {
    title: 'cr.p.loops',
    mimic: mimicLoops,
    gauges: [loopGauge(0), loopGauge(1), loopGauge(2), loopGauge(3)],
    recs: [
      { label: 'cr.tAvgRef', unit: '°C', digits: 1, pens: [{ key: 'tAvg', min: 280, max: 320 }, { key: 'tRef', min: 280, max: 320 }] },
      { label: 'trend.flow', unit: '%', digits: 1, pens: [{ key: 'flow', min: 0, max: 120 }] },
    ],
  },
  {
    title: 'cr.p.sg',
    mimic: mimicSg,
    gauges: [sgPGauge(0), sgPGauge(1), sgPGauge(2), sgPGauge(3)],
    recs: [
      { label: 'trend.sgLevel', unit: '%', digits: 1, pens: [{ key: 'sgLevel', min: 0, max: 100 }] },
      { label: 'cr.steamFw', unit: 'kg/s', digits: 0, pens: [{ key: 'steam', min: 0, max: 2400 }, { key: 'fw', min: 0, max: 2400 }] },
    ],
  },
  {
    title: 'cr.p.turbine',
    mimic: mimicTurbine,
    gauges: [
      { label: 'trend.rpm', unit: '1/min', min: 0, max: 1800, digits: 0, get: (f) => f.turbine.rpm },
      { label: 'trend.el', unit: 'MW', min: 0, max: 1500, digits: 0, get: (f) => f.turbine.genPowerMW },
      { label: 'trend.valve', unit: '%', min: 0, max: 100, digits: 1, get: (f) => 100 * f.turbine.valve },
      { label: 'trend.cond', unit: 'mbar', min: 0, max: 250, digits: 0, get: (f) => f.secondary.condenserMbar },
    ],
    recs: [
      { label: 'trend.el', unit: 'MW', digits: 0, pens: [{ key: 'el', min: 0, max: 1500 }] },
      { label: 'trend.rpm', unit: '1/min', digits: 0, pens: [{ key: 'rpm', min: 1400, max: 1600 }] },
    ],
  },
  {
    title: 'cr.p.grid',
    mimic: mimicGrid,
    gauges: [
      { label: 'trend.el', unit: 'MW', min: 0, max: 1500, digits: 0, get: (f) => f.turbine.genPowerMW },
      { label: 'cr.net', unit: 'MW', min: -100, max: 1500, digits: 0, get: (f) => f.turbine.netMW },
      { label: 'cr.freq', unit: 'Hz', min: 45, max: 55, digits: 2, get: (f) => (f.turbine.breaker && f.elec.gridOk ? 50 : f.turbine.rpm / 30) },
      { label: 'cr.house', unit: 'MW', min: 0, max: 100, digits: 0, get: (f) => (f.elec.normalBus ? f.turbine.genPowerMW - f.turbine.netMW : 0) },
    ],
    recs: [
      { label: 'trend.el', unit: 'MW', digits: 0, pens: [{ key: 'el', min: 0, max: 1500 }] },
      { label: 'trend.thermal', unit: 'MW', digits: 0, pens: [{ key: 'thermal', min: 0, max: 4200 }] },
    ],
  },
  {
    title: 'cr.p.emergency',
    mimic: mimicEmergency,
    gauges: [battGauge(0), battGauge(1), battGauge(2), battGauge(3)],
    recs: [
      { label: 'trend.power', unit: '%', digits: 1, pens: [{ key: 'power', min: 0, max: 120 }] },
      { label: 'trend.header', unit: 'bar', digits: 1, pens: [{ key: 'header', min: 40, max: 90 }] },
    ],
  },
];
const PANEL_GROUP: { kind: PanelKind; group: AlarmGroup; part: number; parts: number }[] = [
  { kind: 'safety', group: 'safety', part: 0, parts: 1 },
  { kind: 'reactor', group: 'reactor', part: 0, parts: 2 },
  { kind: 'reactor', group: 'reactor', part: 1, parts: 2 },
  { kind: 'primary', group: 'primary', part: 0, parts: 2 },
  { kind: 'primary', group: 'primary', part: 1, parts: 2 },
  { kind: 'secondary', group: 'sg', part: 0, parts: 1 },
  { kind: 'turbine', group: 'turbine', part: 0, parts: 1 },
  { kind: 'electrical', group: 'elec', part: 0, parts: 2 },
  { kind: 'electrical', group: 'elec', part: 1, parts: 2 },
];
/** Meldungen je Tafelsegment */
const PANEL_ALARMS: { key: string; prio: number }[][] = PANEL_GROUP.map(({ group, part, parts }) => {
  const all = ALARMS.filter((a) => a.group === group);
  const n = Math.ceil(all.length / parts);
  return all.slice(part * n, part * n + n);
});

// ───────────────────────── Steuerung ─────────────────────────
export class ControlRoomLive {
  private phase = 0;
  private acc = 0;
  private inside = false;
  private drawnOnce = false;
  private annSig: string[] = [];
  private lang = '';

  constructor(private h: ControlRoomHandles) {}

  /** Kamera in der Warte (mit kleinem Rand)? */
  static contains(p: THREE.Vector3): boolean {
    return p.x > CR.x0 - 0.5 && p.x < CR.x1 + 0.5 && p.z > CR.z0 - 0.5 && p.z < CR.z1 + 0.5 && p.y > CR.y - 0.5 && p.y < CR.y + CR.h + 0.5;
  }

  /** Alle Meshes, die ein Leitstand-Bild öffnen (für Raycasting) */
  get pickables(): THREE.Object3D[] {
    return [...this.h.panels.flatMap((p) => [p.mesh, p.ann.mesh]), ...this.h.screens.map((s) => s.mesh)];
  }

  /** Sprachwechsel: beim nächsten Tick alles neu zeichnen */
  invalidate(): void {
    this.drawnOnce = false;
    this.annSig = [];
  }

  /**
   * Pro Render-Frame aufrufen.
   * @param dt Echtzeit seit letztem Aufruf (s)
   * @param camPos Kameraposition (m)
   */
  tick(dt: number, camPos: THREE.Vector3, data: BoardData | null): void {
    if (!data) return;
    const inside = ControlRoomLive.contains(camPos);
    if (inside && !this.inside) this.drawnOnce = false; // beim Betreten alles aktualisieren
    this.inside = inside;
    const lang = t('cr.p.safety');
    if (lang !== this.lang) {
      this.lang = lang;
      this.invalidate();
    }
    if (!this.drawnOnce) {
      // einmalig alles zeichnen (auch außerhalb, damit die Tafeln beim Überflug nicht leer sind)
      for (let i = 0; i < this.h.panels.length; i++) this.drawPanel(i, data);
      for (let i = 0; i < this.h.screens.length; i++) this.drawScreen(i, data);
      this.drawnOnce = true;
    }
    if (!inside) return;
    // Meldetableau: Blinkphase/Zustand prüfen (billig: nur Signatur vergleichen)
    this.acc += dt;
    for (let i = 0; i < this.h.panels.length; i++) this.updateAnn(i, data);
    if (this.acc < 1 / 3) return;
    this.acc = 0;
    this.phase = (this.phase + 1) % 3;
    for (let i = this.phase; i < this.h.panels.length; i += 3) this.drawPanel(i, data);
    for (let i = this.phase; i < this.h.screens.length; i += 3) this.drawScreen(i, data);
  }

  // ── Meldetableau ──
  private updateAnn(i: number, data: BoardData): void {
    const now = performance.now() / 1000;
    const fast = Math.floor(now * 4) % 2 === 0;
    const slow = Math.floor(now * 1.4) % 2 === 0;
    const list = PANEL_ALARMS[i];
    let sig = '';
    const lit: boolean[] = [];
    for (const a of list) {
      const s = data.alarm(a.key);
      const on = s === 1 || (s === 2 && fast) || (s === 3 && slow);
      lit.push(on);
      sig += on ? '1' : '0';
    }
    if (sig === this.annSig[i]) return;
    this.annSig[i] = sig;
    drawAnnunciator(this.h.panels[i].ann, list, lit);
  }

  // ── Tafel ──
  private drawPanel(i: number, data: BoardData): void {
    const surf = this.h.panels[i];
    const spec = PANELS[i];
    const g = surf.canvas.getContext('2d')!;
    const f = data.frame;
    drawMosaic(surf.canvas);
    plate(g, 8, 6, 496, 20, t(spec.title), 13);
    g.save();
    spec.mimic(g, f);
    g.restore();
    spec.gauges.forEach((gs, k) => drawGauge(g, 64 + k * 128, 249, 36, gs, gs.get(f)));
    spec.recs.forEach((r, k) => drawRecorder(g, 8 + k * 252, 300, 244, 78, r, data.trend));
    surf.tex.needsUpdate = true;
  }

  // ── Bildschirm ──
  private drawScreen(i: number, data: BoardData): void {
    const s = this.h.screens[i];
    const g = s.canvas.getContext('2d')!;
    drawScreenContent(g, s.kind, data);
    s.tex.needsUpdate = true;
  }
}

// ───────────────────────── Zeichenhilfen ─────────────────────────
function plate(g: G, x: number, y: number, w: number, h: number, text: string, size = 11): void {
  g.fillStyle = '#eceadf';
  g.fillRect(x, y, w, h);
  g.strokeStyle = '#8b887d';
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  g.fillStyle = '#1d1d1b';
  g.font = `600 ${size}px ${SANS}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text.toUpperCase(), x + w / 2, y + h / 2 + 0.5, w - 6);
}

function label(g: G, x: number, y: number, text: string, size = 10, align: CanvasTextAlign = 'center', color = '#22221f'): void {
  g.fillStyle = color;
  g.font = `500 ${size}px ${SANS}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(text, x, y);
}

/** Stellungsmelder: rot = EIN/AUF, grün = AUS/ZU */
function lamp(g: G, x: number, y: number, on: boolean, r = 5): void {
  g.fillStyle = '#2a2a28';
  g.beginPath();
  g.arc(x, y, r + 1.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = on ? RED : GREEN;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath();
  g.arc(x - r * 0.3, y - r * 0.35, r * 0.35, 0, Math.PI * 2);
  g.fill();
}

/** Leuchtmelder (an = farbig, aus = dunkel) */
function indicator(g: G, x: number, y: number, w: number, h: number, on: boolean, color: string, text: string): void {
  g.fillStyle = on ? color : '#d9d5c6';
  g.fillRect(x, y, w, h);
  g.strokeStyle = '#6f6c62';
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  g.fillStyle = on ? '#111' : '#77746a';
  g.font = `600 9px ${SANS}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x + w / 2, y + h / 2 + 0.5, w - 4);
}

function digital(g: G, x: number, y: number, w: number, h: number, text: string, size = 13): void {
  g.fillStyle = '#0b0b0a';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#ff6a2a';
  g.font = `700 ${size}px ${MONO}`;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  g.fillText(text, x + w - 4, y + h / 2 + 1, w - 6);
}

/** Senkrechter Bandanzeiger */
function bar(g: G, x: number, y: number, w: number, h: number, frac: number, color: string): void {
  g.fillStyle = '#20211f';
  g.fillRect(x - 2, y - 2, w + 4, h + 4);
  g.fillStyle = '#f1efe6';
  g.fillRect(x, y, w, h);
  const f = Math.max(0, Math.min(1, frac));
  g.fillStyle = color;
  g.fillRect(x, y + h * (1 - f), w, h * f);
}

function pipe(g: G, pts: [number, number][], color: string, w = 5): void {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = 'square';
  g.lineJoin = 'miter';
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

function valveSym(g: G, x: number, y: number, open: boolean, vertical = false): void {
  g.save();
  g.translate(x, y);
  if (vertical) g.rotate(Math.PI / 2);
  g.fillStyle = '#efede4';
  g.strokeStyle = '#2b2b29';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-9, -6);
  g.lineTo(9, 6);
  g.lineTo(9, -6);
  g.lineTo(-9, 6);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  lamp(g, x + (vertical ? 12 : 0), y + (vertical ? 0 : -13), open, 3.5);
}

function pumpSym(g: G, x: number, y: number, on: boolean, r = 10): void {
  g.fillStyle = '#efede4';
  g.strokeStyle = '#2b2b29';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(x - r * 0.5, y - r * 0.6);
  g.lineTo(x + r * 0.8, y);
  g.lineTo(x - r * 0.5, y + r * 0.6);
  g.stroke();
  lamp(g, x, y + r + 8, on, 3.5);
}

/** Rundinstrument (270°-Skala) mit Digitalfenster */
function drawGauge(g: G, cx: number, cy: number, r: number, s: Gauge, v: number): void {
  g.fillStyle = '#1d1f22';
  g.beginPath();
  g.arc(cx, cy, r + 5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f2f0e8';
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#222';
  for (let k = 0; k <= 10; k++) {
    const a = Math.PI * 0.75 + (k / 10) * Math.PI * 1.5;
    const r0 = k % 5 === 0 ? r - 9 : r - 6;
    g.lineWidth = k % 5 === 0 ? 1.6 : 1;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
    g.stroke();
  }
  g.fillStyle = '#333';
  g.font = `500 7px ${SANS}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Skalenwerte: Mitte innen, Anfang/Ende außerhalb des Zifferblatts (unten ist das Digitalfenster)
  for (const k of [0, 5, 10]) {
    const a = Math.PI * 0.75 + (k / 10) * Math.PI * 1.5;
    const val = s.min + ((s.max - s.min) * k) / 10;
    const rr = k === 5 ? r - 16 : r + 11;
    g.textAlign = k === 0 ? 'right' : k === 10 ? 'left' : 'center';
    g.fillText(fmt(val, Math.abs(s.max - s.min) < 10 ? 1 : 0), cx + Math.cos(a) * rr + (k === 0 ? 4 : k === 10 ? -4 : 0), cy + Math.sin(a) * rr);
  }
  g.textAlign = 'center';
  const ok = Number.isFinite(v);
  const fr = ok ? Math.max(-0.03, Math.min(1.03, (v - s.min) / (s.max - s.min))) : 0;
  const a = Math.PI * 0.75 + fr * Math.PI * 1.5;
  g.strokeStyle = '#c0201a';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(cx - Math.cos(a) * 6, cy - Math.sin(a) * 6);
  g.lineTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5));
  g.stroke();
  g.fillStyle = '#222';
  g.beginPath();
  g.arc(cx, cy, 3, 0, Math.PI * 2);
  g.fill();
  digital(g, cx - 26, cy + 13, 52, 14, ok ? fmt(v, s.digits) : '----', 10);
  label(g, cx, cy - r - 12, t(s.label), 9.5);
  if (s.unit) label(g, cx, cy + r - 2, s.unit, 7.5, 'center', '#555');
}

/** Linienschreiber: letzte 10 min, Zeitachse nach rechts */
function drawRecorder(g: G, x: number, y: number, w: number, h: number, r: Recorder, trend: readonly TrendPoint[]): void {
  g.fillStyle = '#26292d';
  g.fillRect(x, y, w, h);
  const px = x + 6;
  const py = y + 16;
  const pw = w - 70;
  const ph = h - 22;
  g.fillStyle = '#f4f1e6';
  g.fillRect(px, py, pw, ph);
  g.strokeStyle = 'rgba(40,80,160,0.22)';
  g.lineWidth = 1;
  g.beginPath();
  for (let k = 1; k < 5; k++) {
    g.moveTo(px, py + (ph * k) / 5 + 0.5);
    g.lineTo(px + pw, py + (ph * k) / 5 + 0.5);
  }
  for (let k = 1; k < 10; k++) {
    g.moveTo(px + (pw * k) / 10 + 0.5, py);
    g.lineTo(px + (pw * k) / 10 + 0.5, py + ph);
  }
  g.stroke();
  label(g, x + 6, y + 8, t(r.label), 9, 'left', '#e8e6de');
  const span = 600;
  const last = trend.length ? trend[trend.length - 1] : null;
  if (last) {
    const t1 = last.t;
    r.pens.forEach((pen, k) => {
      g.strokeStyle = PEN[k];
      g.lineWidth = 1.4;
      g.beginPath();
      let first = true;
      for (let i = Math.max(0, trend.length - span - 1); i < trend.length; i++) {
        const p = trend[i];
        const xx = px + pw * (1 - (t1 - p.t) / span);
        if (xx < px) continue;
        const fr = Math.max(0, Math.min(1, ((p[pen.key] as number) - pen.min) / (pen.max - pen.min)));
        const yy = py + ph * (1 - fr);
        if (first) g.moveTo(xx, yy);
        else g.lineTo(xx, yy);
        first = false;
      }
      g.stroke();
    });
    r.pens.forEach((pen, k) => {
      digital(g, x + w - 60, y + 16 + k * 20, 54, 16, fmt(last[pen.key] as number, r.digits), 11);
      g.fillStyle = PEN[k];
      g.fillRect(x + w - 64, y + 18 + k * 20, 3, 12);
    });
  }
  label(g, x + w - 33, y + h - 7, r.unit, 8, 'center', '#c9c6bb');
}

// ───────────────────────── Meldetableau ─────────────────────────
function drawAnnunciator(surf: LiveSurface, list: { key: string; prio: number }[], lit: boolean[]): void {
  const g = surf.canvas.getContext('2d')!;
  g.fillStyle = '#3a3c3e';
  g.fillRect(0, 0, 512, 96);
  const cols = 6;
  const tw = 82;
  const th = 21;
  list.forEach((a, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const x = 5 + c * (tw + 2);
    const y = 3 + r * (th + 2);
    g.fillStyle = lit[i] ? PRIO_COL[a.prio] : '#d8d3c2';
    g.fillRect(x, y, tw, th);
    g.fillStyle = lit[i] ? (a.prio === 1 ? '#fff' : '#161206') : '#8b877a';
    wrapText(g, t(`alarm.${a.key}`).replace(/­/g, ''), x + tw / 2, y + th / 2, tw - 4);
  });
  surf.tex.needsUpdate = true;
}

/** Text in höchstens 2 Zeilen setzen (Umbruch an Leerzeichen/Bindestrich, sonst verkleinern) */
function wrapText(g: G, text: string, cx: number, cy: number, maxW: number): void {
  let size = 8.5;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const parts = text.split(/(?<=[\s-])/);
  for (; size >= 6; size -= 0.5) {
    g.font = `600 ${size}px ${SANS}`;
    const lines: string[] = [];
    let cur = '';
    for (const p of parts) {
      const tryS = cur + p;
      if (g.measureText(tryS.trim()).width <= maxW || !cur) cur = tryS;
      else {
        lines.push(cur.trim());
        cur = p;
      }
    }
    if (cur) lines.push(cur.trim());
    if (lines.length <= 2 && lines.every((l) => g.measureText(l).width <= maxW)) {
      const lh = size + 1;
      lines.forEach((l, k) => g.fillText(l, cx, cy + (k - (lines.length - 1) / 2) * lh));
      return;
    }
  }
  g.fillText(text, cx, cy, maxW);
}

// ───────────────────────── Fließbild-Ausschnitte (Bereich y 30…190) ─────────────────────────
function mimicSafety(g: G, f: SimFrame): void {
  indicator(g, 16, 36, 96, 22, f.reactor.trip, '#ff4a3a', t('cr.ind.tripShort'));
  indicator(g, 120, 36, 96, 22, f.turbine.trip, '#ff4a3a', t('cr.ind.ttripShort'));
  indicator(g, 224, 36, 96, 22, f.prot.efwStart, '#ffb020', t('cr.ind.efw'));
  indicator(g, 328, 36, 96, 22, f.prot.si, '#ffb020', t('cr.ind.si'));
  indicator(g, 432, 36, 64, 22, f.prot.lowPowerBypass, '#fff6dc', t('cr.ind.bypass'));
  for (let k = 0; k < 4; k++) {
    const x = 20 + k * 122;
    g.strokeStyle = '#8b887d';
    g.lineWidth = 1;
    g.strokeRect(x + 0.5, 68.5, 112, 118);
    label(g, x + 56, 78, `${t('cr.train')} ${k + 1}`, 10);
    // Diesel
    const d = f.elec.diesel[k];
    g.fillStyle = '#efede4';
    g.strokeStyle = '#2b2b29';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x + 22, 106, 11, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    label(g, x + 22, 106, 'D', 11);
    lamp(g, x + 42, 106, d === 2);
    label(g, x + 52, 106, t(f.elec.dieselFail[k] ? 'cr.dFail' : d === 2 ? 'cr.dRun' : d === 1 ? 'cr.dStart' : 'cr.dReady'), 8.5, 'left');
    // Notstromschiene
    pipe(g, [[x + 10, 134], [x + 102, 134]], f.elec.ebus[k] ? LINE_ELEC : '#9a978c', 4);
    label(g, x + 56, 126, t('cr.ebus'), 8);
    lamp(g, x + 100, 124, f.elec.ebus[k], 3.5);
    // Notspeisepumpe
    pumpSym(g, x + 30, 160, f.secondary.efw[k], 8);
    label(g, x + 44, 160, t('mm.efw'), 8.5, 'left');
  }
}

function mimicBanks(g: G, f: SimFrame): void {
  label(g, 20, 40, t('cr.rodPos'), 10, 'left');
  BANK_IDS.forEach((b, k) => {
    const x = 34 + k * 50;
    bar(g, x, 56, 22, 104, f.reactor.banks[b], b === 'D' || b === 'L' ? '#4b6fa8' : '#6d6a60');
    label(g, x + 11, 172, b, 10);
    label(g, x + 11, 184, `${fmt(100 * f.reactor.banks[b], 0)} %`, 8.5);
  });
  label(g, 330, 40, t('cr.rodCtrl'), 10, 'left');
  indicator(g, 330, 54, 80, 20, f.ctrl.rodAuto, '#fff6dc', 'AUTO');
  indicator(g, 414, 54, 80, 20, !f.ctrl.rodAuto, '#ffb020', t('cr.manual'));
  indicator(g, 330, 80, 80, 20, f.ctrl.rodDir > 0 || f.ctrl.rodSpeed > 0.05, '#fff6dc', t('cr.rodIn'));
  indicator(g, 414, 80, 80, 20, f.ctrl.rodDir < 0 || f.ctrl.rodSpeed < -0.05, '#fff6dc', t('cr.rodOut'));
  indicator(g, 330, 106, 164, 20, f.reactor.stew, '#ff4a3a', t('alarm.stew'));
  label(g, 330, 142, t('cr.period'), 9, 'left');
  digital(g, 414, 132, 80, 18, Math.abs(f.reactor.periodS) > 9999 ? '∞' : fmt(f.reactor.periodS, 0), 11);
  label(g, 330, 168, t('cr.sr'), 9, 'left');
  // Quellbereichskanäle werden oberhalb ≈ 1e5 1/s abgeschaltet (Hochspannung aus, Übergabe an den Zwischenbereich)
  digital(g, 414, 158, 80, 18, f.reactor.srCps > 1e5 ? t('cr.srOff') : fmt(f.reactor.srCps, 0), 11);
}

function mimicCore(g: G, f: SimFrame): void {
  const cell = 9.6;
  const cx = 130;
  const cy = 112;
  let pmax = 0;
  for (let i = 0; i < f.reactor.radPower.length; i++) pmax = Math.max(pmax, f.reactor.radPower[i]);
  for (const a of ASSEMBLIES) {
    const v = pmax > 0 ? f.reactor.radPower[a.index] / pmax : 0;
    const x = cx + a.dx * cell - cell / 2;
    const y = cy + a.dy * cell - cell / 2;
    g.fillStyle = `rgb(${Math.round(70 + 185 * v)},${Math.round(80 + 110 * v * (1 - v) * 2)},${Math.round(150 * (1 - v) + 30)})`;
    g.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
  }
  for (const rd of RODS) {
    const ins = f.reactor.rods[rd.rod];
    g.fillStyle = ins > 0.98 ? '#111' : ins > 0.02 ? '#f2f0e8' : 'rgba(0,0,0,0)';
    g.strokeStyle = '#111';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx + rd.dx * cell, cy + rd.dy * cell, 2.6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  label(g, 280, 44, t('cr.coreMap'), 10, 'left');
  label(g, 280, 64, t('cr.coreLegend'), 8.5, 'left', '#444');
  const kv: [string, string][] = [
    ['Fq', fmt(f.reactor.fq, 2)],
    ['FΔH', fmt(f.reactor.fdh, 2)],
    [t('cr.burnup'), `${fmt(f.reactor.burnup, 0)}`],
    [t('trend.tFuelMax'), fmt(f.reactor.tFuelMax, 0)],
  ];
  kv.forEach(([k, v], i) => {
    label(g, 280, 92 + i * 24, k, 9, 'left');
    digital(g, 410, 83 + i * 24, 84, 18, v, 11);
  });
}

function mimicPzr(g: G, f: SimFrame): void {
  // Druckhalter (Behälter x 60…110, y 60…180) mit Füllstand und Heizstäben
  const x = 60;
  g.fillStyle = '#efede4';
  g.strokeStyle = '#2b2b29';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x, 60, 50, 122, 22);
  g.fill();
  g.stroke();
  const lv = Math.max(0, Math.min(1, f.rcs.pzrLevel / 100));
  g.save();
  g.beginPath();
  g.roundRect(x + 3, 63, 44, 116, 19);
  g.clip();
  g.fillStyle = '#5b8fd0';
  g.fillRect(x + 3, 63 + 116 * (1 - lv), 44, 116 * lv);
  g.restore();
  g.strokeStyle = f.rcs.heaterKW > 50 ? '#e8392c' : '#6f6c62';
  g.lineWidth = 1.5;
  g.beginPath();
  for (let k = 0; k <= 8; k++) g.lineTo(x + 9 + k * 4, 170 + (k % 2 ? -5 : 0));
  g.stroke();
  label(g, x - 6, 120, t('mm.pzr'), 9, 'right');
  label(g, x - 6, 134, `${fmt(f.rcs.pzrLevel, 0)} %`, 9, 'right');
  // Dampfraum → Sicherheitsventil / Abblaseventil → Abblasebehälter
  pipe(g, [[x + 25, 60], [x + 25, 46], [300, 46], [300, 116]], LINE_STEAM, 4);
  valveSym(g, 196, 46, f.rcs.pzrSafety > 0.01);
  label(g, 208, 33, t('cr.safetyValveShort'), 8, 'left');
  valveSym(g, 300, 82, f.rcs.porv > 0.05 || f.rcs.pzrRelief, true);
  label(g, 318, 82, t('mm.porv'), 8.5, 'left');
  g.fillStyle = '#efede4';
  g.strokeStyle = '#2b2b29';
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(266, 116, 70, 30, 12);
  g.fill();
  g.stroke();
  label(g, 301, 131, t('mm.prt'), 8.5);
  label(g, 346, 124, `${fmt(f.rcs.prtP, 2)} bar`, 9, 'left');
  label(g, 346, 140, `${fmt(f.rcs.prtT, 0)} °C`, 9, 'left');
  // Sprühleitung (vom kalten Strang) mit Sprühventil
  pipe(g, [[128, 178], [128, 70], [x + 42, 70]], LINE_WATER, 3);
  valveSym(g, 128, 128, f.rcs.spray > 0.02, true);
  // Heizung, Kennwerte
  indicator(g, 148, 58, 104, 20, f.rcs.heaterKW > 50, '#fff6dc', t('cr.heaterOn'));
  indicator(g, 148, 82, 104, 20, f.rcs.heaterBackup, '#ffb020', t('cr.backupHeater'));
  const row = (y: number, key: string, v: string): void => {
    label(g, 150, y, t(key), 9, 'left');
    digital(g, 210, y - 8, 42, 16, v, 10);
  };
  row(118, 'cr.sprayPct', fmt(100 * f.rcs.spray, 0));
  row(140, 'cr.surge', fmt(f.rcs.surge, 1));
  row(162, 'cr.subcoolK', fmt(f.rcs.subcool, 1));
  // Volumenregelung
  label(g, 446, 58, t('cr.cvcs'), 10);
  label(g, 398, 80, t('cr.charging'), 9, 'left');
  digital(g, 454, 72, 42, 16, fmt(f.rcs.charging, 1), 10);
  label(g, 398, 102, t('cr.letdown'), 9, 'left');
  digital(g, 454, 94, 42, 16, fmt(f.rcs.letdown, 1), 10);
  label(g, 398, 172, `${t('cr.pzrT')}: ${fmt(f.rcs.pzrT, 1)} °C`, 9, 'left');
}

function mimicLoops(g: G, f: SimFrame): void {
  // Reaktor links, 4 Schleifen
  g.fillStyle = '#efede4';
  g.strokeStyle = '#2b2b29';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(14, 60, 40, 110, 18);
  g.fill();
  g.stroke();
  label(g, 34, 50, t('mm.reactor'), 9);
  for (let k = 0; k < 4; k++) {
    const x = 92 + k * 104;
    pipe(g, [[54, 82], [x, 82], [x, 60]], LINE_PRIMARY, 4);
    pipe(g, [[x + 30, 60], [x + 30, 150], [54, 150]], '#3c6fb0', 4);
    // Dampferzeuger
    g.fillStyle = '#efede4';
    g.strokeStyle = '#2b2b29';
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(x - 4, 36, 38, 30, 8);
    g.fill();
    g.stroke();
    label(g, x + 15, 51, `${t('cr.sgShort')} ${k + 1}`, 8.5);
    pumpSym(g, x + 30, 118, f.rcs.pumpOn[k], 10);
    label(g, x + 52, 96, `${fmt(f.rcs.tHot[k], 1)}`, 9, 'left', '#8a1d16');
    label(g, x + 52, 160, `${fmt(f.rcs.tCold[k], 1)}`, 9, 'left', '#1f4f8c');
    label(g, x + 52, 118, `${fmt(f.rcs.pumpSpeed[k] * 1490, 0)}`, 8, 'left', '#444');
  }
  label(g, 480, 186, `°C · 1/min`, 8, 'right', '#555');
}

function mimicSg(g: G, f: SimFrame): void {
  pipe(g, [[20, 40], [492, 40]], LINE_STEAM, 5);
  label(g, 430, 32, `${fmt(f.secondary.headerPressureBar, 1)} bar`, 9, 'left');
  pipe(g, [[20, 172], [492, 172]], LINE_WATER, 4);
  label(g, 430, 182, `${fmt(f.secondary.fwHeaderBar, 1)} bar`, 9, 'left');
  for (let k = 0; k < 4; k++) {
    const x = 40 + k * 104;
    const sg = f.sg[k];
    pipe(g, [[x + 14, 40], [x + 14, 60]], LINE_STEAM, 4);
    valveSym(g, x + 14, 52, sg.msiv, true);
    pipe(g, [[x + 46, 172], [x + 46, 120]], LINE_WATER, 3);
    valveSym(g, x + 46, 150, sg.fwValve > 0.02, true);
    label(g, x + 70, 150, `${fmt(100 * sg.fwValve, 0)}%`, 8, 'left');
    bar(g, x + 4, 68, 22, 96, sg.levelNR / 100, '#5b8fd0');
    // Sollwertmarke
    g.strokeStyle = '#c0201a';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x, 68 + 96 * (1 - f.ctrl.sgLSp / 100));
    g.lineTo(x + 30, 68 + 96 * (1 - f.ctrl.sgLSp / 100));
    g.stroke();
    label(g, x + 34, 76, `${t('cr.sgShort')} ${k + 1}`, 9, 'left');
    label(g, x + 34, 92, `${fmt(sg.levelNR, 0)} %`, 9, 'left');
    lamp(g, x + 78, 118, sg.relief > 0.02 || sg.safety, 3.5);
    label(g, x + 68, 118, t('cr.reliefShort'), 7.5, 'right');
  }
  const fwp = f.secondary.fwPumps;
  label(g, 20, 183, t('mm.fwPumps'), 8.5, 'left');
  fwp.forEach((on, k) => lamp(g, 100 + k * 16, 183, on, 3.5));
}

function mimicTurbine(g: G, f: SimFrame): void {
  pipe(g, [[16, 70], [80, 70]], LINE_STEAM, 5);
  valveSym(g, 54, 70, f.turbine.valve > 0.01);
  label(g, 54, 92, `${fmt(100 * f.turbine.valve, 1)} %`, 8.5);
  // HD + 3 ND
  const tx = [96, 170, 244, 318];
  tx.forEach((x, k) => {
    g.fillStyle = '#efede4';
    g.strokeStyle = '#2b2b29';
    g.lineWidth = 1.5;
    g.beginPath();
    if (k === 0) {
      g.moveTo(x, 58);
      g.lineTo(x + 50, 46);
      g.lineTo(x + 50, 94);
      g.lineTo(x, 82);
    } else {
      g.moveTo(x, 50);
      g.lineTo(x + 26, 40);
      g.lineTo(x + 52, 50);
      g.lineTo(x + 52, 90);
      g.lineTo(x + 26, 100);
      g.lineTo(x, 90);
    }
    g.closePath();
    g.fill();
    g.stroke();
    label(g, x + 25, 70, k === 0 ? 'HD' : 'ND', 9);
  });
  pipe(g, [[146, 70], [170, 70]], '#555', 3);
  pipe(g, [[370, 70], [400, 70]], '#555', 3);
  // Generator
  g.fillStyle = '#efede4';
  g.beginPath();
  g.arc(420, 70, 20, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  label(g, 420, 70, 'G', 13);
  pipe(g, [[440, 70], [496, 70]], f.turbine.breaker ? LINE_ELEC : '#9a978c', 4);
  lamp(g, 470, 56, f.turbine.breaker);
  label(g, 470, 44, t('cr.breakerShort'), 8);
  // Umleitstation, Kondensator
  pipe(g, [[30, 70], [30, 150], [120, 150]], LINE_STEAM, 3);
  valveSym(g, 70, 150, f.secondary.bypass > 0.01);
  label(g, 70, 170, `${t('mm.bypass')} ${fmt(100 * f.secondary.bypass, 0)} %`, 8.5);
  g.fillStyle = '#efede4';
  g.strokeStyle = '#2b2b29';
  g.beginPath();
  g.rect(130, 122, 250, 50);
  g.fill();
  g.stroke();
  label(g, 255, 140, t('mm.condenser'), 10);
  label(g, 255, 158, `${fmt(f.secondary.condenserMbar, 0)} mbar`, 9);
  indicator(g, 400, 112, 96, 20, f.turbine.trip, '#ff4a3a', t('cr.ind.ttripShort'));
  indicator(g, 400, 136, 96, 20, f.elec.island, '#ffb020', t('alarm.island'));
  label(g, 448, 172, `${t('cr.mode')}: ${t(`cr.tm.${f.turbine.mode}`)}`, 8.5);
}

function mimicGrid(g: G, f: SimFrame): void {
  pipe(g, [[20, 44], [200, 44]], f.elec.gridOk ? LINE_ELEC : '#9a978c', 5);
  label(g, 110, 34, t('cr.grid380'), 9);
  pipe(g, [[300, 44], [490, 44]], f.elec.reserveOk ? LINE_ELEC : '#9a978c', 5);
  label(g, 395, 34, t('cr.grid110'), 9);
  // Maschinentrafo, Generatorschalter
  pipe(g, [[110, 44], [110, 140]], f.turbine.breaker || f.elec.gridOk ? LINE_ELEC : '#9a978c', 3);
  g.strokeStyle = '#2b2b29';
  g.lineWidth = 1.5;
  for (const yy of [66, 78]) {
    g.beginPath();
    g.arc(110, yy, 8, 0, Math.PI * 2);
    g.stroke();
  }
  lamp(g, 126, 108, f.turbine.breaker);
  g.fillStyle = f.turbine.breaker ? RED : GREEN;
  g.fillRect(104, 100, 12, 14);
  g.fillStyle = '#efede4';
  g.beginPath();
  g.arc(110, 158, 16, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  label(g, 110, 158, 'G', 12);
  label(g, 138, 108, t('cr.breakerShort'), 8, 'left');
  // Eigenbedarf
  const nb = f.elec.normalBus;
  pipe(g, [[110, 126], [230, 126], [230, 156]], nb ? LINE_ELEC : '#9a978c', 3);
  pipe(g, [[395, 44], [395, 156]], f.elec.reserveOk ? LINE_ELEC : '#9a978c', 3);
  pipe(g, [[190, 160], [480, 160]], nb ? LINE_ELEC : '#9a978c', 6);
  label(g, 335, 174, t('cr.normalBus'), 9);
  lamp(g, 470, 176, nb);
  indicator(g, 240, 70, 120, 20, f.elec.island, '#ffb020', t('alarm.island'));
  indicator(g, 240, 96, 120, 20, !nb, '#ff4a3a', t('alarm.normalBusLoss'));
}

function mimicEmergency(g: G, f: SimFrame): void {
  pipe(g, [[20, 44], [492, 44]], f.elec.normalBus ? LINE_ELEC : '#9a978c', 5);
  label(g, 256, 34, t('cr.normalBus'), 9);
  for (let k = 0; k < 4; k++) {
    const x = 70 + k * 118;
    const on = f.elec.ebus[k];
    pipe(g, [[x, 44], [x, 100]], f.elec.normalBus ? LINE_ELEC : '#9a978c', 3);
    lamp(g, x + 14, 72, f.elec.normalBus);
    pipe(g, [[x - 40, 104], [x + 40, 104]], on ? LINE_ELEC : '#9a978c', 5);
    label(g, x, 116, `${t('cr.ebusShort')} ${k + 1}`, 9);
    const d = f.elec.diesel[k];
    pipe(g, [[x, 104], [x, 140]], d === 2 ? LINE_ELEC : '#9a978c', 3);
    lamp(g, x + 14, 132, d === 2);
    g.fillStyle = f.elec.dieselFail[k] ? '#ff9a8a' : '#efede4';
    g.strokeStyle = '#2b2b29';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, 156, 14, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    label(g, x, 156, 'D', 12);
    label(g, x, 182, t(f.elec.dieselFail[k] ? 'cr.dFail' : d === 2 ? 'cr.dRun' : d === 1 ? 'cr.dStart' : 'cr.dReady'), 8.5);
    indicator(g, x + 20, 146, 30, 14, f.elec.dieselAuto[k], '#fff6dc', 'AUTO');
  }
}

// ───────────────────────── Bildschirme (320 × 200) ─────────────────────────
const SCR_BG = '#0d1216';
const SCR_TXT = '#d3dae0';
const SCR_DIM = '#7f8b96';

function scrHeader(g: G, title: string, f: SimFrame): void {
  g.fillStyle = SCR_BG;
  g.fillRect(0, 0, 320, 200);
  g.fillStyle = '#1e2a33';
  g.fillRect(0, 0, 320, 20);
  g.fillStyle = SCR_TXT;
  g.font = `600 11px ${SANS}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(title, 8, 10.5);
  g.fillStyle = SCR_DIM;
  g.font = `500 10px ${MONO}`;
  g.textAlign = 'right';
  g.fillText(clock(f.time), 312, 10.5);
  if (f.reactor.trip) {
    g.fillStyle = '#7a1414';
    g.fillRect(0, 186, 320, 14);
    g.fillStyle = '#fff';
    g.font = `700 9.5px ${SANS}`;
    g.textAlign = 'center';
    g.fillText(t('cr.ind.trip'), 160, 193.5);
  }
}

function clock(s: number): string {
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  return `T+${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function kvList(g: G, rows: [string, string, string, boolean?][], x = 10, y = 34, lh = 18, valX = 250): void {
  rows.forEach(([k, v, u, warn], i) => {
    const yy = y + i * lh;
    g.fillStyle = SCR_DIM;
    g.font = `500 11px ${SANS}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(k, x, yy);
    g.fillStyle = warn ? '#ffb020' : SCR_TXT;
    g.font = `600 12px ${MONO}`;
    g.textAlign = 'right';
    g.fillText(v, valX, yy);
    g.fillStyle = SCR_DIM;
    g.font = `500 9.5px ${SANS}`;
    g.textAlign = 'left';
    g.fillText(u, valX + 5, yy);
  });
}

function scrTrend(g: G, data: BoardData, pens: Pen[], labels: string[]): void {
  const x = 30;
  const y = 28;
  const w = 282;
  const h = 128;
  g.strokeStyle = '#26323c';
  g.lineWidth = 1;
  g.beginPath();
  for (let k = 0; k <= 4; k++) {
    g.moveTo(x, y + (h * k) / 4 + 0.5);
    g.lineTo(x + w, y + (h * k) / 4 + 0.5);
  }
  for (let k = 0; k <= 6; k++) {
    g.moveTo(x + (w * k) / 6 + 0.5, y);
    g.lineTo(x + (w * k) / 6 + 0.5, y + h);
  }
  g.stroke();
  g.fillStyle = SCR_DIM;
  g.font = `500 8.5px ${MONO}`;
  g.textAlign = 'center';
  g.textBaseline = 'top';
  for (let k = 0; k <= 6; k += 2) g.fillText(`-${30 - k * 5}m`, x + (w * k) / 6, y + h + 3);
  const tr = data.trend;
  const cols = ['#4fc3ff', '#ffb547', '#7be38b'];
  if (!tr.length) return;
  const t1 = tr[tr.length - 1].t;
  const span = 1800;
  pens.forEach((pen, k) => {
    g.strokeStyle = cols[k];
    g.lineWidth = 1.5;
    g.beginPath();
    let first = true;
    const step = Math.max(1, Math.floor(Math.min(tr.length, span) / 300));
    for (let i = Math.max(0, tr.length - span - 1); i < tr.length; i += step) {
      const p = tr[i];
      const xx = x + w * (1 - (t1 - p.t) / span);
      if (xx < x) continue;
      const fr = Math.max(0, Math.min(1, ((p[pen.key] as number) - pen.min) / (pen.max - pen.min)));
      if (first) g.moveTo(xx, y + h * (1 - fr));
      else g.lineTo(xx, y + h * (1 - fr));
      first = false;
    }
    g.stroke();
    const last = tr[tr.length - 1][pen.key] as number;
    g.fillStyle = cols[k];
    g.font = `600 9.5px ${SANS}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(`${labels[k]} ${fmt(last, Math.abs(pen.max - pen.min) <= 100 ? 1 : 0)}`, 8 + k * 104, 175);
  });
}

function drawScreenContent(g: G, kind: ScreenKind, data: BoardData): void {
  const f = data.frame;
  switch (kind) {
    case 'core': {
      scrHeader(g, t('cr.s.core'), f);
      const cell = 9;
      const cx = 92;
      const cy = 104;
      let pmax = 0;
      for (let i = 0; i < f.reactor.radPower.length; i++) pmax = Math.max(pmax, f.reactor.radPower[i]);
      for (const a of ASSEMBLIES) {
        const v = pmax > 0 ? f.reactor.radPower[a.index] / pmax : 0;
        g.fillStyle = `hsl(${Math.round(220 - 200 * v)}, 70%, ${Math.round(28 + 30 * v)}%)`;
        g.fillRect(cx + a.dx * cell - cell / 2 + 0.5, cy + a.dy * cell - cell / 2 + 0.5, cell - 1, cell - 1);
      }
      for (const rd of RODS) {
        const ins = f.reactor.rods[rd.rod];
        if (ins < 0.02) continue;
        g.fillStyle = ins > 0.98 ? '#fff' : '#ffb020';
        g.fillRect(cx + rd.dx * cell - 1.5, cy + rd.dy * cell - 1.5, 3, 3);
      }
      BANK_IDS.forEach((b, k) => {
        const x = 196 + k * 20;
        g.fillStyle = '#26323c';
        g.fillRect(x, 40, 12, 110);
        g.fillStyle = b === 'D' || b === 'L' ? '#4fc3ff' : '#7f8b96';
        const fr = f.reactor.banks[b];
        g.fillRect(x, 40, 12, 110 * fr);
        g.fillStyle = SCR_TXT;
        g.font = `600 9px ${SANS}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(b, x + 6, 160);
      });
      g.fillStyle = SCR_DIM;
      g.font = `500 9px ${SANS}`;
      g.textAlign = 'left';
      g.fillText(t('cr.rodIns'), 196, 32);
      break;
    }
    case 'reactorKpi':
      scrHeader(g, t('cr.s.reactor'), f);
      kvList(g, [
        [t('trend.power'), fmt(f.reactor.powerPct, 2), '%'],
        [t('trend.thermal'), fmt(f.reactor.thermalMW, 0), 'MW'],
        [t('trend.rho'), fmt(f.reactor.rho, 0), 'pcm', Math.abs(f.reactor.rho) > 50],
        [t('cr.period'), Math.abs(f.reactor.periodS) > 9999 ? '∞' : fmt(f.reactor.periodS, 0), 's', Math.abs(f.reactor.periodS) < 60],
        [t('trend.boron'), fmt(f.reactor.boronPpm, 0), 'ppm'],
        [t('trend.dBank'), fmt(100 * f.reactor.banks.D, 1), '%'],
        [t('trend.ao'), fmt(f.reactor.ao, 1), '%', Math.abs(f.reactor.ao) > 10],
        [t('trend.mdnbr'), fmt(Math.min(f.reactor.mdnbr, 9.99), 2), '', f.reactor.mdnbr < 1.6],
      ]);
      break;
    case 'overviewKpi':
      scrHeader(g, t('cr.s.overview'), f);
      kvList(g, [
        [t('trend.power'), fmt(f.reactor.powerPct, 1), '%'],
        [t('trend.el'), fmt(f.turbine.genPowerMW, 0), 'MW'],
        [t('trend.p'), fmt(f.rcs.pressureBar, 1), 'bar', Math.abs(f.rcs.pressureBar - 158) > 5],
        [t('cr.tAvgRef'), `${fmt(f.rcs.tAvg, 1)}/${fmt(f.rcs.tRef, 1)}`, '°C', Math.abs(f.rcs.tAvg - f.rcs.tRef) > 2],
        [t('trend.pzrLevel'), fmt(f.rcs.pzrLevel, 1), '%'],
        [t('trend.header'), fmt(f.secondary.headerPressureBar, 1), 'bar'],
        [t('trend.sgLevel'), fmt(f.sg.reduce((a, s) => a + s.levelNR, 0) / 4, 1), '%'],
        [t('trend.subcool'), fmt(f.rcs.subcool, 1), 'K', f.rcs.subcool < 15],
      ]);
      break;
    case 'alarms': {
      scrHeader(g, t('cr.s.alarms'), f);
      const list = data.recentAlarms(9);
      if (!list.length) {
        g.fillStyle = SCR_DIM;
        g.font = `500 11px ${SANS}`;
        g.textAlign = 'center';
        g.fillText(t('cr.noAlarms'), 160, 100);
      }
      list.forEach((a, i) => {
        const y = 32 + i * 17;
        g.fillStyle = SCR_DIM;
        g.font = `500 9.5px ${MONO}`;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText(clock(a.t).slice(2), 6, y);
        g.fillStyle = PRIO_COL[a.prio];
        g.fillRect(70, y - 5, 4, 10);
        g.fillStyle = a.on ? SCR_TXT : SCR_DIM;
        g.font = `500 10.5px ${SANS}`;
        g.fillText(t(`alarm.${a.key}`).replace(/­/g, ''), 80, y, 190);
        g.textAlign = 'right';
        g.font = `500 9px ${SANS}`;
        g.fillText(t(a.on ? 'ls.come' : 'ls.go'), 314, y);
      });
      break;
    }
    case 'trendReactor':
      scrHeader(g, t('cr.s.trendReactor'), f);
      scrTrend(g, data, [{ key: 'power', min: 0, max: 120 }, { key: 'dBank', min: 0, max: 100 }, { key: 'ao', min: -30, max: 30 }], [t('cr.pow'), 'D', 'AO']);
      break;
    case 'trendPrimary':
      scrHeader(g, t('cr.s.trendPrimary'), f);
      scrTrend(g, data, [{ key: 'p', min: 120, max: 180 }, { key: 'tAvg', min: 270, max: 330 }, { key: 'pzrLevel', min: 0, max: 100 }], ['p', 'Tm', 'L-DH']);
      break;
    case 'trendTurbine':
      scrHeader(g, t('cr.s.trendTurbine'), f);
      scrTrend(g, data, [{ key: 'el', min: 0, max: 1500 }, { key: 'header', min: 40, max: 90 }, { key: 'valve', min: 0, max: 100 }], ['MW', 'p-FD', t('cr.valveShort')]);
      break;
    case 'turbineKpi':
      scrHeader(g, t('cr.s.turbine'), f);
      kvList(g, [
        [t('trend.rpm'), fmt(f.turbine.rpm, 0), '1/min'],
        [t('trend.el'), fmt(f.turbine.genPowerMW, 0), 'MW'],
        [t('cr.net'), fmt(f.turbine.netMW, 0), 'MW'],
        [t('trend.valve'), fmt(100 * f.turbine.valve, 1), '%'],
        [t('trend.steam'), fmt(f.turbine.steamFlow, 0), 'kg/s'],
        [t('trend.cond'), fmt(f.secondary.condenserMbar, 0), 'mbar', f.secondary.condenserMbar > 120],
        [t('trend.bypass'), fmt(100 * f.secondary.bypass, 0), '%', f.secondary.bypass > 0.02],
        [t('cr.eff'), fmt(f.efficiency, 1), '%'],
      ]);
      break;
    case 'elecKpi': {
      scrHeader(g, t('cr.s.elec'), f);
      const yes = (b: boolean): string => t(b ? 'cr.avail' : 'cr.lost');
      kvList(g, [
        [t('cr.grid380'), yes(f.elec.gridOk), '', !f.elec.gridOk],
        [t('cr.grid110'), yes(f.elec.reserveOk), '', !f.elec.reserveOk],
        [t('cr.normalBus'), yes(f.elec.normalBus), '', !f.elec.normalBus],
        [t('cr.breakerShort'), t(f.turbine.breaker ? 'cr.closed' : 'cr.open'), ''],
      ], 10, 34, 18, 300);
      for (let k = 0; k < 4; k++) {
        const x = 10 + k * 76;
        const d = f.elec.diesel[k];
        g.fillStyle = '#1e2a33';
        g.fillRect(x, 112, 70, 64);
        g.fillStyle = SCR_TXT;
        g.font = `600 10px ${SANS}`;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText(`D${k + 1}`, x + 6, 124);
        g.fillStyle = f.elec.dieselFail[k] ? '#ff4a3a' : d === 2 ? '#7be38b' : d === 1 ? '#ffb020' : SCR_DIM;
        g.font = `500 9.5px ${SANS}`;
        g.fillText(t(f.elec.dieselFail[k] ? 'cr.dFail' : d === 2 ? 'cr.dRun' : d === 1 ? 'cr.dStart' : 'cr.dReady'), x + 6, 140);
        g.fillStyle = f.elec.ebus[k] ? SCR_TXT : '#ff4a3a';
        g.fillText(`${t('cr.ebusShort')} ${f.elec.ebus[k] ? '✓' : '✗'}`, x + 6, 155);
        g.fillStyle = SCR_DIM;
        g.fillText(`${t('cr.battShort')} ${fmt(100 * f.elec.battery[k], 0)} %`, x + 6, 169);
      }
      break;
    }
    case 'loops': {
      scrHeader(g, t('cr.s.loops'), f);
      const rows: [string, (k: number) => string][] = [
        [t('cr.tHot'), (k) => fmt(f.rcs.tHot[k], 1)],
        [t('cr.tCold'), (k) => fmt(f.rcs.tCold[k], 1)],
        [t('cr.flow'), (k) => fmt(f.rcs.loopFlowPct[k], 0)],
        [t('cr.sgP'), (k) => fmt(f.sg[k].pBar, 1)],
        [t('cr.sgL'), (k) => fmt(f.sg[k].levelNR, 0)],
        [t('cr.rcp'), (k) => (f.rcs.pumpOn[k] ? t('cr.on') : t('cr.off'))],
      ];
      g.textBaseline = 'middle';
      for (let k = 0; k < 4; k++) {
        g.fillStyle = SCR_DIM;
        g.font = `600 10px ${SANS}`;
        g.textAlign = 'right';
        g.fillText(`${t('cr.loop')} ${k + 1}`, 150 + k * 52, 32);
      }
      rows.forEach(([lbl, fn], i) => {
        const y = 52 + i * 21;
        g.fillStyle = SCR_DIM;
        g.font = `500 10.5px ${SANS}`;
        g.textAlign = 'left';
        g.fillText(lbl, 8, y);
        g.fillStyle = SCR_TXT;
        g.font = `600 11px ${MONO}`;
        g.textAlign = 'right';
        for (let k = 0; k < 4; k++) g.fillText(fn(k), 150 + k * 52, y);
      });
      break;
    }
  }
}
