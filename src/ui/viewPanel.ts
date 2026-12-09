import { h, setClass } from './dom';
import { t, tr, fmt, type Bilingual } from '../app/i18n';
import { LAYERS, type LayerId } from '../app/componentDefs';
import { CORE_MODES, type Axis, type CoreMode, type ViewController } from '../render/viz/viewController';

export type ClipPreset = 'none' | 'rb' | 'rpv' | 'fa';

export interface ViewPanelHooks {
  view: ViewController;
  onPreset(p: ClipPreset): void;
  tours: { id: string; title: Bilingual }[];
  onTour(id: string): void;
  onPhoto(): void;
  onVisibility(v: boolean): void;
}

/**
 * Werkzeugleiste „Ansicht“: X-Ray, Explosion, Schnittebenen mit Vorlagen, Ebenen, Beschriftungen,
 * Daten-Overlays (Kern-Heatmap, Strömung, Leitungstemperatur), Touren und Foto-Modus.
 * Der Panelzustand wird vollständig aus dem ViewController gelesen (sync), damit Touren und
 * Spielstände die Regler mitziehen.
 */
export class ViewPanel {
  readonly el: HTMLElement;
  private body!: HTMLElement;
  private syncers: (() => void)[] = [];
  private syncing = false;

  constructor(
    parent: HTMLElement,
    private hooks: ViewPanelHooks,
  ) {
    this.el = h('section', { class: 'panel tool-panel view-panel', 'aria-label': t('menu.view') });
    this.el.style.display = 'none';
    parent.append(this.el);
    this.build();
    hooks.view.onChange(() => this.sync());
  }

  get visible(): boolean {
    return this.el.style.display !== 'none';
  }

  toggle(force?: boolean): void {
    const v = force ?? !this.visible;
    this.el.style.display = v ? '' : 'none';
    if (v) this.sync();
    this.hooks.onVisibility(v);
  }

  relabel(): void {
    const was = this.visible;
    this.el.replaceChildren();
    this.syncers = [];
    this.build();
    this.el.style.display = was ? '' : 'none';
    this.sync();
  }

  private sync(): void {
    if (!this.visible) return;
    this.syncing = true;
    for (const s of this.syncers) s();
    this.syncing = false;
  }

  private build(): void {
    const v = this.hooks.view;
    const head = h(
      'div',
      { class: 'panel-head' },
      h('span', {}, t('menu.view')),
      h(
        'span',
        {},
        h('button', { class: 'icon-btn', title: t('view.reset'), 'aria-label': t('view.reset'), onclick: () => v.reset() }, '↺'),
        h('button', { class: 'icon-btn', title: t('menu.close'), 'aria-label': t('menu.close'), onclick: () => this.toggle(false) }, '✕'),
      ),
    );
    this.body = h('div', { class: 'panel-body' });
    this.el.append(head, this.body);

    // ── Darstellung ──
    this.body.append(
      this.slider('view.xray', () => v.state.xray, (x) => v.setXray(x), (x) => `${Math.round(x * 100)} %`),
      this.slider('view.explode', () => v.state.explode, (x) => v.setExplode(x), (x) => `${Math.round(x * 100)} %`),
      this.toggleRow('view.labels', () => v.state.labels, (on) => v.setLabels(on)),
    );

    // ── Schnitte ──
    this.body.append(h('div', { class: 'section-title' }, t('view.clip')));
    const presets = h('div', { class: 'chips' });
    for (const p of ['none', 'rb', 'rpv', 'fa'] as ClipPreset[]) {
      presets.append(h('button', { class: 'chip', onclick: () => this.hooks.onPreset(p) }, t(`view.preset.${p}`)));
    }
    this.body.append(presets);
    for (const a of ['x', 'y', 'z'] as Axis[]) this.body.append(this.clipRow(a));

    // ── Daten ──
    this.body.append(h('div', { class: 'section-title' }, t('view.data')));
    const sel = h('select', { 'aria-label': t('view.coreMode') }) as HTMLSelectElement;
    for (const m of CORE_MODES) sel.append(h('option', { value: m }, t(`cm.${m}`)));
    sel.addEventListener('change', () => v.setOption('core', sel.value as CoreMode));
    this.syncers.push(() => (sel.value = v.state.core));
    this.body.append(
      h('div', { class: 'row' }, h('label', {}, t('view.coreMode')), sel),
      this.toggleRow('ov.flow', () => v.state.flow, (on) => v.setOption('flow', on)),
      this.toggleRow('view.pipeTemp', () => v.state.pipeTemp, (on) => v.setOption('pipeTemp', on)),
      this.toggleRow('view.fuelDetail', () => v.state.fuelDetail, (on) => v.setOption('fuelDetail', on)),
    );

    // ── Ebenen ──
    this.body.append(h('div', { class: 'section-title' }, t('menu.layers')));
    const layers = h('div', { class: 'chips' });
    for (const l of LAYERS) layers.append(this.layerChip(l));
    this.body.append(layers);

    // ── Touren & Foto ──
    if (this.hooks.tours.length) {
      this.body.append(h('div', { class: 'section-title' }, t('view.tours')));
      const tours = h('div', { class: 'chips' });
      for (const tour of this.hooks.tours) tours.append(h('button', { class: 'chip', onclick: () => this.hooks.onTour(tour.id) }, tr(tour.title)));
      this.body.append(tours);
    }
    this.body.append(h('div', { class: 'row', style: { marginTop: '12px' } }, h('button', { class: 'chip', onclick: () => this.hooks.onPhoto() }, `📷 ${t('cam.photo')}`)));
  }

  private slider(key: string, get: () => number, set: (x: number) => void, fmtV: (x: number) => string): HTMLElement {
    const val = h('span', { class: 'val' });
    const inp = h('input', { type: 'range', min: 0, max: 1, step: 0.01, 'aria-label': t(key) }) as HTMLInputElement;
    inp.addEventListener('input', () => {
      if (this.syncing) return;
      set(Number(inp.value));
      val.textContent = fmtV(Number(inp.value));
    });
    this.syncers.push(() => {
      inp.value = String(get());
      val.textContent = fmtV(get());
    });
    return h('div', { class: 'row' }, h('label', {}, t(key)), inp, val);
  }

  private toggleRow(key: string, get: () => boolean, set: (on: boolean) => void): HTMLElement {
    const inp = h('input', { type: 'checkbox', 'aria-label': t(key) }) as HTMLInputElement;
    inp.addEventListener('change', () => !this.syncing && set(inp.checked));
    this.syncers.push(() => (inp.checked = get()));
    return h('div', { class: 'row' }, h('label', {}, t(key)), h('label', { class: 'switch' }, inp, h('span', {})));
  }

  private clipRow(a: Axis): HTMLElement {
    const v = this.hooks.view;
    const [lo, hi] = v.range[a];
    const on = h('input', { type: 'checkbox', 'aria-label': t(`view.clip${a}`) }) as HTMLInputElement;
    const inp = h('input', { type: 'range', min: lo, max: hi, step: 0.1, 'aria-label': t(`view.clip${a}`) }) as HTMLInputElement;
    const val = h('span', { class: 'val' });
    const flip = h('button', { class: 'icon-btn', title: t('view.flip'), 'aria-label': t('view.flip') }, '⇄');
    on.addEventListener('change', () => !this.syncing && v.setClip(a, { on: on.checked }));
    inp.addEventListener('input', () => {
      if (this.syncing) return;
      v.setClip(a, { pos: Number(inp.value), on: true });
    });
    flip.addEventListener('click', () => v.setClip(a, { flip: !v.state.clip[a].flip }));
    this.syncers.push(() => {
      const c = v.state.clip[a];
      on.checked = c.on;
      inp.value = String(c.pos);
      val.textContent = `${fmt(c.pos, 1)} m`;
      setClass(flip, 'on', c.flip);
      inp.disabled = false;
      setClass(inp, 'dim', !c.on);
    });
    return h('div', { class: 'row clip-row' }, h('label', { class: 'switch' }, on, h('span', {})), h('label', {}, t(`view.clip${a}`)), inp, val, flip);
  }

  private layerChip(l: LayerId): HTMLElement {
    const v = this.hooks.view;
    const b = h('button', { class: 'chip', 'aria-pressed': 'true', onclick: () => v.setLayer(l, !v.state.layers[l]) }, t(`layer.${l}`));
    this.syncers.push(() => {
      setClass(b, 'on', v.state.layers[l]);
      b.setAttribute('aria-pressed', String(v.state.layers[l]));
    });
    return b;
  }
}
