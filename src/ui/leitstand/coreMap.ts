import { h } from '../dom';
import { t, fmt } from '../../app/i18n';
import { ASSEMBLIES, RODS, ROD_OF_ASSEMBLY } from '../../sim/core/coreLayout';
import type { SimFrame } from '../../sim/frame';

/**
 * Kernbelegungsbild: 193 Brennelemente im 15×15-Raster.
 * Farbe = relative BE-Leistung (blau → grün → gelb → rot), Kreise = Steuerelemente mit Einfahrtiefe.
 * BE-Koordinaten: Spalten A…R (ohne I, O, Q – wie bei Kernpositionen üblich), Zeilen 01…15.
 * Klick auf ein Steuerelement wählt es für die Einzelstabfahrt.
 */

const COLS = 'ABCDEFGHJKLMNPR';

export function assemblyName(index: number): string {
  const a = ASSEMBLIES[index];
  return `${COLS[a.dx + 7]}-${String(a.dy + 8).padStart(2, '0')}`;
}

export function powerColor(v: number): string {
  // 0,3 … 1,5 → Blau … Rot
  const f = Math.max(0, Math.min(1, (v - 0.3) / 1.2));
  const stops = [
    [40, 80, 170],
    [40, 160, 190],
    [80, 190, 90],
    [235, 210, 60],
    [235, 120, 40],
    [215, 40, 40],
  ];
  const x = f * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const u = x - i;
  const c = stops[i].map((s, k) => Math.round(s + (stops[i + 1][k] - s) * u));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export type CoreMapMode = 'power' | 'rods';

export class CoreMap {
  readonly el: HTMLElement;
  private canvas: HTMLCanvasElement;
  private tip: HTMLElement;
  mode: CoreMapMode = 'power';
  private frame: SimFrame | null = null;
  private hover = -1;
  selectedRod = -1;
  private size = 0;

  constructor(private onSelectRod: (rod: number) => void) {
    this.canvas = h('canvas', { class: 'cm-canvas', width: 480, height: 480, 'aria-label': t('ls.coreMap') });
    this.tip = h('div', { class: 'cm-tip' });
    this.el = h('div', { class: 'coremap' }, this.canvas, this.tip);
    this.canvas.addEventListener('pointermove', (e) => this.move(e));
    this.canvas.addEventListener('pointerleave', () => {
      this.hover = -1;
      this.tip.style.display = 'none';
      this.draw();
    });
    this.canvas.addEventListener('click', () => {
      if (this.hover >= 0 && ROD_OF_ASSEMBLY[this.hover] >= 0) {
        this.selectedRod = ROD_OF_ASSEMBLY[this.hover];
        this.onSelectRod(this.selectedRod);
        this.draw();
      }
    });
  }

  private cell(): { cs: number; ox: number; oy: number } {
    const W = this.canvas.width;
    const cs = W / 15.6;
    return { cs, ox: (W - cs * 15) / 2, oy: (W - cs * 15) / 2 };
  }

  private move(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * this.canvas.width;
    const sy = ((e.clientY - r.top) / r.height) * this.canvas.height;
    const { cs, ox, oy } = this.cell();
    const dx = Math.floor((sx - ox) / cs) - 7;
    const dy = Math.floor((sy - oy) / cs) - 7;
    const a = ASSEMBLIES.find((q) => q.dx === dx && q.dy === dy);
    const idx = a ? a.index : -1;
    if (idx !== this.hover) {
      this.hover = idx;
      this.draw();
    }
    if (idx < 0 || !this.frame) {
      this.tip.style.display = 'none';
      return;
    }
    const rod = ROD_OF_ASSEMBLY[idx];
    const f = this.frame;
    const lines = [`${t('ls.assembly')} ${assemblyName(idx)}`, `${t('ls.relPower')}: ${fmt(f.reactor.radPower[idx], 3)}`];
    if (rod >= 0) lines.push(`${t('ls.rod')} ${RODS[rod].name}: ${fmt(f.reactor.rods[rod] * 100, 1)} % ${t('ls.inserted')}`);
    this.tip.textContent = lines.join('\n');
    this.tip.style.display = 'block';
    this.tip.style.left = `${e.clientX - r.left + 14}px`;
    this.tip.style.top = `${e.clientY - r.top + 10}px`;
    this.canvas.style.cursor = rod >= 0 ? 'pointer' : 'default';
  }

  update(f: SimFrame): void {
    this.frame = f;
    this.draw();
  }

  draw(): void {
    const f = this.frame;
    const g = this.canvas.getContext('2d');
    if (!g || !f) return;
    const W = this.canvas.width;
    if (this.size !== W) this.size = W;
    const { cs, ox, oy } = this.cell();
    g.fillStyle = '#0f151c';
    g.fillRect(0, 0, W, W);
    // Kernumriss / Reflektor
    g.fillStyle = '#1b2530';
    g.beginPath();
    g.arc(W / 2, W / 2, cs * 8.1, 0, Math.PI * 2);
    g.fill();
    g.font = `${Math.round(cs * 0.3)}px DejaVu Sans Mono, monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const a of ASSEMBLIES) {
      const x = ox + (a.dx + 7) * cs;
      const y = oy + (a.dy + 7) * cs;
      const p = f.reactor.radPower[a.index];
      g.fillStyle = this.mode === 'power' ? powerColor(p) : '#3a4654';
      g.fillRect(x + 1, y + 1, cs - 2, cs - 2);
      if (a.index === this.hover) {
        g.strokeStyle = '#fff';
        g.lineWidth = 2;
        g.strokeRect(x + 1.5, y + 1.5, cs - 3, cs - 3);
      }
      const rod = ROD_OF_ASSEMBLY[a.index];
      if (rod >= 0) {
        const ins = f.reactor.rods[rod];
        const cx = x + cs / 2;
        const cy = y + cs / 2;
        const r = cs * 0.34;
        g.fillStyle = 'rgba(10,14,18,0.85)';
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fill();
        // Einfahrtiefe als Kreissektor
        if (ins > 0.002) {
          g.fillStyle = ins > 0.98 ? '#e8e8e8' : '#9fb4c8';
          g.beginPath();
          g.moveTo(cx, cy);
          g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + ins * Math.PI * 2);
          g.closePath();
          g.fill();
        }
        g.strokeStyle = rod === this.selectedRod ? '#46c8ff' : 'rgba(255,255,255,0.55)';
        g.lineWidth = rod === this.selectedRod ? 3 : 1;
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.stroke();
        if (this.mode === 'rods') {
          g.fillStyle = '#fff';
          g.fillText(RODS[rod].bank, cx, cy + r + cs * 0.12 > y + cs ? cy : cy);
        }
      } else if (this.mode === 'power') {
        g.fillStyle = 'rgba(0,0,0,0.65)';
        g.fillText((p * 100).toFixed(0), x + cs / 2, y + cs / 2);
      }
    }
  }
}
