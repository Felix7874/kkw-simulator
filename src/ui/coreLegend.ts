import { h, setText } from './dom';
import { t, fmt } from '../app/i18n';
import { CORE_SCALES } from '../render/viz/coreViz';
import { PIPE_SCALE } from '../render/viz/flowViz';
import { cssGradient } from '../render/viz/colormap';
import type { CoreMode } from '../render/viz/viewController';
import { ASSEMBLIES } from '../sim/core/coreLayout';

/** BE-Bezeichnung nach üblichem Raster: Spalten A–R ohne I, O, Q; Zeilen 01–15 */
const COLS = 'ABCDEFGHJKLMNPR';
export function faName(index: number): string {
  const a = ASSEMBLIES[index];
  return `${COLS[a.dx + 7]}-${String(a.dy + 8).padStart(2, '0')}`;
}

/**
 * Legende der Kern-Heatmap (Farbverlauf, Achsenwerte, Einheit) und Hover-Tooltip je Zelle.
 */
export class CoreLegend {
  readonly el: HTMLElement;
  private readonly tip: HTMLElement;
  private mode: CoreMode = 'off';
  private pipes = false;
  private readonly pipeEl: HTMLElement;

  constructor(parent: HTMLElement) {
    this.el = h('div', { class: 'core-legend photo-keep', role: 'img' });
    this.el.style.display = 'none';
    this.tip = h('div', { class: 'heat-tip', role: 'tooltip' });
    this.tip.style.display = 'none';
    this.pipeEl = h('div', { class: 'core-legend photo-keep', role: 'img' });
    this.pipeEl.style.display = 'none';
    parent.append(h('div', { class: 'viz-legends photo-keep' }, this.pipeEl, this.el), this.tip);
  }

  /** Legende für Strömungspartikel / Leitungstemperatur */
  setPipes(on: boolean): void {
    if (on === this.pipes && (this.pipeEl.childElementCount || !on)) return;
    this.pipes = on;
    this.renderPipes();
  }

  private renderPipes(): void {
    this.pipeEl.replaceChildren();
    this.pipeEl.style.display = this.pipes ? '' : 'none';
    if (!this.pipes) return;
    const s = PIPE_SCALE;
    this.pipeEl.append(
      h('div', { class: 't' }, t('cm.pipeT')),
      h('div', { class: 'bar', style: { background: cssGradient(s) } }),
      h('div', { class: 'ticks' }, h('span', {}, fmt(s.min, 0)), h('span', {}, `${fmt(s.max, 0)} °C`)),
      h('div', { class: 'n' }, t('cm.flowNote')),
    );
    this.pipeEl.setAttribute('aria-label', `${t('cm.pipeT')}: ${s.min} – ${s.max} °C`);
  }

  setMode(mode: CoreMode): void {
    if (mode === this.mode && this.el.childElementCount) return;
    this.mode = mode;
    this.render();
  }

  relabel(): void {
    this.render();
    this.renderPipes();
  }

  private render(): void {
    this.el.replaceChildren();
    if (this.mode === 'off') {
      this.el.style.display = 'none';
      this.hideCell();
      return;
    }
    const info = CORE_SCALES[this.mode];
    const s = info.scale;
    const lbl = (v: number) => fmt(v * info.disp, info.digits === 2 ? 1 : 0);
    const unit = info.unit || (this.mode === 'power' ? t('cm.relPower') : t('cm.relXe'));
    const ticks = h('div', { class: 'ticks' }, h('span', {}, lbl(s.min)));
    if (s.mid !== undefined) {
      const mid = h('span', { class: 'mid' }, lbl(s.mid));
      mid.style.left = `50%`;
      ticks.append(mid);
    }
    ticks.append(h('span', {}, `≥ ${lbl(s.max)}`));
    this.el.append(
      h('div', { class: 't' }, t(`cm.${this.mode}`)),
      h('div', { class: 'bar', style: { background: cssGradient(s) } }),
      ticks,
      h('div', { class: 'u' }, unit),
      h('div', { class: 'n' }, t('cm.note')),
    );
    this.el.setAttribute('aria-label', `${t(`cm.${this.mode}`)}: ${lbl(s.min)} – ${lbl(s.max)} ${unit}`);
    this.el.style.display = '';
  }

  /** Tooltip an Bildschirmposition (px) */
  showCell(x: number, y: number, assembly: number, zFrom: number, zTo: number, value: number): void {
    if (this.mode === 'off') return;
    const info = CORE_SCALES[this.mode];
    const v = `${fmt(value * info.disp, info.digits)}${info.unit ? ` ${info.unit}` : ''}`;
    setText(this.tip, `${t('cm.cell', { fa: faName(assembly), z: `${fmt(zFrom, 2)}–${fmt(zTo, 2)}` })} · ${v}`);
    this.tip.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y + 14)}px)`;
    this.tip.style.display = '';
  }

  hideCell(): void {
    this.tip.style.display = 'none';
  }
}
