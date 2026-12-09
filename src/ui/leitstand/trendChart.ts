import { h } from '../dom';
import { t, fmt } from '../../app/i18n';
import type { TrendPoint } from '../../sim/frame';

/**
 * Bandschreiber (Linienschreiber) auf Canvas: bis zu 6 Kanäle mit je eigener Skala.
 * Zeitachse rechts = jetzt; Zeitfenster wählbar. Kanalfarben kontraststark auf dunklem Papier.
 */

export type TrendKey = Exclude<keyof TrendPoint, 't'>;

export interface ChannelDef {
  key: TrendKey;
  unit: string;
  min: number;
  max: number;
  digits: number;
}

export const CHANNELS: Record<TrendKey, ChannelDef> = {
  power: { key: 'power', unit: '%', min: 0, max: 120, digits: 1 },
  thermal: { key: 'thermal', unit: 'MW', min: 0, max: 4200, digits: 0 },
  el: { key: 'el', unit: 'MW', min: 0, max: 1500, digits: 0 },
  p: { key: 'p', unit: 'bar', min: 120, max: 180, digits: 1 },
  tAvg: { key: 'tAvg', unit: '°C', min: 280, max: 320, digits: 1 },
  tRef: { key: 'tRef', unit: '°C', min: 280, max: 320, digits: 1 },
  tHot: { key: 'tHot', unit: '°C', min: 270, max: 340, digits: 1 },
  tCold: { key: 'tCold', unit: '°C', min: 270, max: 340, digits: 1 },
  pzrLevel: { key: 'pzrLevel', unit: '%', min: 0, max: 100, digits: 1 },
  subcool: { key: 'subcool', unit: 'K', min: 0, max: 60, digits: 1 },
  flow: { key: 'flow', unit: '%', min: 0, max: 120, digits: 1 },
  sgP: { key: 'sgP', unit: 'bar', min: 40, max: 90, digits: 1 },
  header: { key: 'header', unit: 'bar', min: 40, max: 90, digits: 1 },
  sgLevel: { key: 'sgLevel', unit: '%', min: 0, max: 100, digits: 1 },
  steam: { key: 'steam', unit: 'kg/s', min: 0, max: 2400, digits: 0 },
  fw: { key: 'fw', unit: 'kg/s', min: 0, max: 2400, digits: 0 },
  boron: { key: 'boron', unit: 'ppm', min: 0, max: 2000, digits: 0 },
  rho: { key: 'rho', unit: 'pcm', min: -1000, max: 1000, digits: 0 },
  xe: { key: 'xe', unit: 'pcm', min: -4000, max: 0, digits: 0 },
  dBank: { key: 'dBank', unit: '%', min: 0, max: 100, digits: 1 },
  lBank: { key: 'lBank', unit: '%', min: 0, max: 100, digits: 1 },
  ao: { key: 'ao', unit: '%', min: -30, max: 30, digits: 1 },
  mdnbr: { key: 'mdnbr', unit: '', min: 0, max: 6, digits: 2 },
  tFuelMax: { key: 'tFuelMax', unit: '°C', min: 200, max: 2600, digits: 0 },
  valve: { key: 'valve', unit: '%', min: 0, max: 100, digits: 1 },
  rpm: { key: 'rpm', unit: '1/min', min: 0, max: 1700, digits: 0 },
  cond: { key: 'cond', unit: 'mbar', min: 0, max: 1000, digits: 0 },
  bypass: { key: 'bypass', unit: '%', min: 0, max: 100, digits: 1 },
  contP: { key: 'contP', unit: 'bar', min: 0.8, max: 7, digits: 2 },
  tClad: { key: 'tClad', unit: '°C', min: 200, max: 1400, digits: 0 },
  leak: { key: 'leak', unit: 'kg/s', min: 0, max: 1000, digits: 0 },
  inject: { key: 'inject', unit: 'kg/s', min: 0, max: 1000, digits: 0 },
  vessel: { key: 'vessel', unit: '%', min: 0, max: 100, digits: 1 },
};

export const TREND_PRESETS: Record<string, TrendKey[]> = {
  reactor: ['power', 'rho', 'dBank', 'lBank', 'ao'],
  primary: ['p', 'tAvg', 'tRef', 'pzrLevel', 'subcool'],
  secondary: ['header', 'sgLevel', 'steam', 'fw'],
  turbine: ['el', 'valve', 'rpm', 'bypass', 'cond'],
  poisons: ['xe', 'boron', 'power', 'dBank'],
  limits: ['mdnbr', 'tFuelMax', 'power', 'flow'],
  safety: ['tClad', 'vessel', 'leak', 'inject', 'contP'],
};

const PEN_COLORS = ['#4fc3ff', '#ffb547', '#7be38b', '#ff6f91', '#c49bff', '#f2f2f2'];

export class TrendChart {
  readonly el: HTMLElement;
  private canvas: HTMLCanvasElement;
  private legend: HTMLElement;
  private keys: TrendKey[] = [];
  span = 600;
  autoScale = false;
  private ro: ResizeObserver;
  private w = 0;
  private hgt = 0;

  constructor(keys: TrendKey[], opts: { height?: number } = {}) {
    this.canvas = h('canvas', { class: 'tc-canvas', style: { height: `${opts.height ?? 260}px` } });
    this.legend = h('div', { class: 'tc-legend' });
    this.el = h('div', { class: 'trendchart' }, this.canvas, this.legend);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.canvas);
    this.setChannels(keys);
  }

  setChannels(keys: TrendKey[]): void {
    this.keys = keys.slice(0, 6);
    this.legend.textContent = '';
    this.keys.forEach((k, i) => {
      const c = CHANNELS[k];
      this.legend.append(
        h(
          'div',
          { class: 'tc-pen' },
          h('i', { style: { background: PEN_COLORS[i] } }),
          h('span', { class: 'tc-name' }, t(`trend.${k}`)),
          h('span', { class: 'tc-val', 'data-k': k }, '—'),
          h('span', { class: 'tc-scale', 'data-s': k }, `${c.min}…${c.max} ${c.unit}`),
        ),
      );
    });
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(10, Math.round(r.width * dpr));
    this.hgt = Math.max(10, Math.round(r.height * dpr));
    this.canvas.width = this.w;
    this.canvas.height = this.hgt;
  }

  /** points: chronologisch; now: aktuelle Simulationszeit */
  draw(points: readonly TrendPoint[], now: number): void {
    if (!this.w) this.resize();
    const g = this.canvas.getContext('2d');
    if (!g || this.w < 20) return;
    const W = this.w;
    const H = this.hgt;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const padL = 6 * dpr;
    const padR = 6 * dpr;
    const padT = 6 * dpr;
    const padB = 18 * dpr;
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    g.fillStyle = '#0d1319';
    g.fillRect(0, 0, W, H);
    // Raster
    g.strokeStyle = 'rgba(160,190,220,0.10)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= 10; i++) {
      const y = Math.round(padT + (ph * i) / 10) + 0.5;
      g.moveTo(padL, y);
      g.lineTo(padL + pw, y);
    }
    const t0 = now - this.span;
    const step = niceTimeStep(this.span);
    g.font = `${10 * dpr}px DejaVu Sans Mono, monospace`;
    g.fillStyle = 'rgba(190,210,230,0.6)';
    g.textAlign = 'center';
    for (let tt = Math.ceil(t0 / step) * step; tt <= now; tt += step) {
      const x = Math.round(padL + ((tt - t0) / this.span) * pw) + 0.5;
      g.moveTo(x, padT);
      g.lineTo(x, padT + ph);
      g.fillText(fmtRel(tt - now), x, H - 5 * dpr);
    }
    g.stroke();
    // Startindex per Bisektion
    let lo = 0;
    let hi = points.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (points[m].t < t0) lo = m + 1;
      else hi = m;
    }
    const start = Math.max(0, lo - 1);
    const n = points.length - start;
    // höchstens ~2 Punkte je Pixelspalte zeichnen
    const stride = Math.max(1, Math.floor(n / (pw / dpr) / 2));
    this.keys.forEach((k, idx) => {
      const c = CHANNELS[k];
      let mn = c.min;
      let mx = c.max;
      if (this.autoScale && n > 1) {
        mn = Infinity;
        mx = -Infinity;
        for (let i = start; i < points.length; i++) {
          const v = points[i][k];
          if (v < mn) mn = v;
          if (v > mx) mx = v;
        }
        const pad = Math.max((mx - mn) * 0.1, Math.abs(mx) * 0.002 + 1e-3);
        mn -= pad;
        mx += pad;
      }
      const sc = this.legend.querySelector<HTMLElement>(`[data-s="${k}"]`);
      if (sc) {
        const s = `${fmt(mn, c.digits)}…${fmt(mx, c.digits)} ${c.unit}`;
        if (sc.textContent !== s) sc.textContent = s;
      }
      g.strokeStyle = PEN_COLORS[idx];
      g.lineWidth = 1.6 * dpr;
      g.beginPath();
      let first = true;
      for (let i = start; i < points.length; i += stride) {
        const p = points[i];
        const x = padL + ((p.t - t0) / this.span) * pw;
        const f = (p[k] - mn) / (mx - mn);
        const y = padT + ph * (1 - Math.max(-0.02, Math.min(1.02, f)));
        if (first) {
          g.moveTo(x, y);
          first = false;
        } else g.lineTo(x, y);
      }
      const last = points[points.length - 1];
      if (last && !first) {
        const x = padL + ((last.t - t0) / this.span) * pw;
        const f = (last[k] - mn) / (mx - mn);
        g.lineTo(x, padT + ph * (1 - Math.max(-0.02, Math.min(1.02, f))));
      }
      g.stroke();
      const val = this.legend.querySelector<HTMLElement>(`[data-k="${k}"]`);
      if (val && last) {
        const s = `${fmt(last[k], c.digits)} ${c.unit}`;
        if (val.textContent !== s) val.textContent = s;
      }
    });
  }

  relabel(): void {
    this.setChannels(this.keys);
  }

  dispose(): void {
    this.ro.disconnect();
  }
}

function niceTimeStep(span: number): number {
  const steps = [10, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600];
  for (const s of steps) if (span / s <= 8) return s;
  return 43200;
}

function fmtRel(dt: number): string {
  const a = Math.abs(dt);
  if (a < 1) return '0';
  if (a < 3600) return `−${Math.round(a / 60) === 0 ? `${Math.round(a)}s` : `${Math.round(a / 60)}m`}`;
  return `−${(a / 3600).toFixed(a % 3600 === 0 ? 0 : 1)}h`;
}
