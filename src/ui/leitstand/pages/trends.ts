import { h } from '../../dom';
import { t } from '../../../app/i18n';
import type { SimFrame } from '../../../sim/frame';
import { TrendChart, TREND_PRESETS, CHANNELS, type TrendKey } from '../trendChart';
import { Segmented } from '../widgets';
import type { LsContext, Page } from './page';

const SPANS: { s: number; key: string }[] = [
  { s: 300, key: 'ls.span.5m' },
  { s: 1800, key: 'ls.span.30m' },
  { s: 3600, key: 'ls.span.1h' },
  { s: 8 * 3600, key: 'ls.span.8h' },
  { s: 24 * 3600, key: 'ls.span.24h' },
];

/** Bandschreiber: zwei Schreiber mit wählbaren Kanalgruppen und Zeitfenster */
export class TrendPage implements Page {
  readonly id = 'trends';
  readonly el: HTMLElement;
  private charts: TrendChart[] = [];
  private visible = false;
  private span = 1800;
  private spanSel: Segmented<string>;

  constructor(private ctx: LsContext) {
    this.spanSel = new Segmented(
      SPANS.map((x) => ({ value: String(x.s), labelKey: x.key })),
      (v) => {
        this.span = Number(v);
        for (const c of this.charts) c.span = this.span;
        this.spanSel.update(v);
      },
    );
    this.spanSel.update(String(this.span));
    const autoBtn = h('button', { class: 'ls-btn', 'data-i18n': 'ls.autoScale' }, t('ls.autoScale'));
    autoBtn.addEventListener('click', () => {
      const on = !this.charts[0].autoScale;
      for (const c of this.charts) c.autoScale = on;
      autoBtn.classList.toggle('on', on);
    });
    const blocks: HTMLElement[] = [];
    const defaults = ['reactor', 'primary'];
    for (let i = 0; i < 2; i++) {
      const chart = new TrendChart(TREND_PRESETS[defaults[i]], { height: 250 });
      chart.span = this.span;
      this.charts.push(chart);
      const presets = new Segmented(
        Object.keys(TREND_PRESETS).map((k) => ({ value: k, labelKey: `ls.preset.${k}` })),
        (v) => {
          chart.setChannels(TREND_PRESETS[v]);
          presets.update(v);
          picker.querySelectorAll<HTMLInputElement>('input').forEach((cb) => (cb.checked = TREND_PRESETS[v].includes(cb.value as TrendKey)));
        },
        { small: true },
      );
      presets.update(defaults[i]);
      // freie Kanalauswahl
      const picker = h('div', { class: 'tc-picker' });
      for (const k of Object.keys(CHANNELS) as TrendKey[]) {
        const cb = h('input', { type: 'checkbox', value: k });
        cb.checked = TREND_PRESETS[defaults[i]].includes(k);
        cb.addEventListener('change', () => {
          const sel = Array.from(picker.querySelectorAll<HTMLInputElement>('input:checked')).map((x) => x.value as TrendKey);
          if (sel.length > 6) {
            cb.checked = false;
            return;
          }
          chart.setChannels(sel);
          presets.update('' as string);
        });
        picker.append(h('label', {}, cb, h('span', { 'data-i18n': `trend.${k}` }, t(`trend.${k}`))));
      }
      const det = h('details', { class: 'tc-details' }, h('summary', { 'data-i18n': 'ls.channels' }, t('ls.channels')), picker);
      blocks.push(h('section', { class: 'ls-box' }, h('div', { class: 'ls-row' }, presets.el, det), chart.el));
    }
    this.el = h('div', { class: 'ls-page' }, h('div', { class: 'ls-row ls-toolbar' }, h('span', { class: 'ls-k', 'data-i18n': 'ls.timeSpan' }, t('ls.timeSpan')), this.spanSel.el, autoBtn, h('span', { class: 'ls-note', 'data-i18n': 'ls.trendNote' }, t('ls.trendNote'))), ...blocks);
  }

  show(v: boolean): void {
    this.visible = v;
  }

  private lastDraw = 0;
  update(f: SimFrame): void {
    if (!this.visible) return;
    const now = performance.now();
    if (now - this.lastDraw < 200) return;
    this.lastDraw = now;
    const data = this.span > 3600 ? this.ctx.trendLong : this.ctx.trend;
    for (const c of this.charts) c.draw(data, f.time);
  }

  relabel(): void {
    for (const c of this.charts) c.relabel();
  }
}
