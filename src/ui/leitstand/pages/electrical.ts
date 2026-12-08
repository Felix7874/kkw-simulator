import { h, svg, setText } from '../../dom';
import { t, fmt } from '../../../app/i18n';
import type { SimFrame } from '../../../sim/frame';
import { Readout, Segmented, GuardedButton, Switch, box, row } from '../widgets';
import type { LsContext, Page } from './page';

/** Elektrotechnik: Übersichtsschaltbild (einpolig), Netzanbindung, Notstromdiesel, Batterien */
export class ElectricalPage implements Page {
  readonly id = 'electrical';
  readonly el: HTMLElement;
  private sld: SVGSVGElement;
  private seg = new Map<string, SVGElement[]>();
  private dg: { auto: Segmented<'auto' | 'manual'>; state: HTMLElement; bat: HTMLElement; batFill: HTMLElement }[] = [];
  private grid: Switch;
  private reserve: Switch;
  private ro: Record<string, Readout> = {};
  private dTxt: SVGTextElement[] = [];

  constructor(ctx: LsContext) {
    const send = ctx.send;
    this.sld = this.buildSld();
    this.grid = new Switch('ls.grid380', (on) => send({ type: 'grid', ok: on }), { onKey: 'ls.available', offKey: 'ls.lost', guarded: true });
    this.reserve = new Switch('ls.grid110', (on) => send({ type: 'reserveGrid', ok: on }), { onKey: 'ls.available', offKey: 'ls.lost', guarded: true });
    const dCols: HTMLElement[] = [];
    for (let k = 0; k < 4; k++) {
      const auto = new Segmented(
        [
          { value: 'manual', labelKey: 'ls.manual' },
          { value: 'auto', labelKey: 'ls.auto' },
        ],
        (v) => send({ type: 'diesel', train: k, action: v }),
        { small: true },
      );
      const start = h('button', { class: 'ls-btn', 'data-i18n': 'ls.dieselStart', onclick: () => send({ type: 'diesel', train: k, action: 'start' }) }, t('ls.dieselStart'));
      const stop = new GuardedButton('ls.dieselStop', () => send({ type: 'diesel', train: k, action: 'stop' }));
      const state = h('div', { class: 'dg-state' }, '—');
      const batFill = h('div', { class: 'bat-fill' });
      const bat = h('span', { class: 'bat-v' }, '—');
      this.dg.push({ auto, state, bat, batFill });
      dCols.push(
        h(
          'div',
          { class: 'dg-col' },
          h('div', { class: 'ls-k' }, `${t('ls.diesel')} ${k + 1}`),
          state,
          auto.el,
          row(start, stop.el),
          h('div', { class: 'bat' }, h('span', { class: 'ls-k', 'data-i18n': 'ls.battery' }, t('ls.battery')), h('div', { class: 'bat-track' }, batFill), bat),
        ),
      );
    }
    const R = (k: string, lbl: string, unit: string, d = 0): Readout => (this.ro[k] = new Readout(lbl, unit, d, { small: true }));
    this.el = h(
      'div',
      { class: 'ls-page' },
      box('ls.box.sld', this.sld as unknown as HTMLElement),
      h(
        'div',
        { class: 'ls-grid-3' },
        box('ls.box.grid', this.grid.el, this.reserve.el, h('div', { class: 'ls-ro-col' }, R('gen', 'ls.genPower', 'MW').el, R('aux', 'ls.auxLoad', 'MW').el, R('net', 'ls.netPower', 'MW').el), h('div', { class: 'ls-note', 'data-i18n': 'ls.gridNote' }, t('ls.gridNote'))),
        h('section', { class: 'ls-box ls-span2' }, h('h3', { 'data-i18n': 'ls.box.diesels' }, t('ls.box.diesels')), h('div', { class: 'dg-grid' }, ...dCols), h('div', { class: 'ls-note', 'data-i18n': 'ls.dieselNote' }, t('ls.dieselNote'))),
      ),
    );
  }

  private buildSld(): SVGSVGElement {
    const s = svg('svg', { viewBox: '0 0 1000 300', class: 'sld' });
    const ln = (id: string, d: string): void => {
      const p = svg('path', { d, class: 'sld-l' });
      s.append(p);
      const list = this.seg.get(id) ?? [];
      list.push(p);
      this.seg.set(id, list);
    };
    const txt = (x: number, y: number, key: string, anchor = 'middle'): void => {
      s.append(svg('text', { x, y, class: 'mm-l mm-l-s', 'text-anchor': anchor, 'data-i18n': key }, t(key)));
    };
    const trafo = (x: number, y: number, id: string): void => {
      const a = svg('circle', { cx: x, cy: y - 6, r: 9, class: 'sld-t' });
      const b = svg('circle', { cx: x, cy: y + 6, r: 9, class: 'sld-t' });
      s.append(a, b);
      const list = this.seg.get(id) ?? [];
      list.push(a, b);
      this.seg.set(id, list);
    };
    // 380 kV
    ln('grid', 'M60,30 L260,30');
    txt(60, 20, 'ls.sld.grid380', 'start');
    ln('grid', 'M160,30 L160,60');
    trafo(160, 75, 'grid');
    txt(178, 78, 'ls.sld.mainTrafo', 'start');
    ln('gen', 'M160,90 L160,140');
    s.append(svg('rect', { x: 152, y: 105, width: 16, height: 16, class: 'sld-brk', id: 'sld-brk' }));
    ln('gen', 'M160,140 L160,160');
    const g = svg('circle', { cx: 160, cy: 180, r: 18, class: 'sld-g' });
    s.append(g, svg('text', { x: 160, y: 185, class: 'mm-sym', 'text-anchor': 'middle' }, 'G'));
    this.seg.set('genSym', [g]);
    txt(185, 184, 'ls.sld.generator', 'start');
    // Eigenbedarfstrafo vom Generatorableiter
    ln('gen', 'M160,140 L300,140 L300,160');
    trafo(300, 175, 'gen');
    ln('normal', 'M300,190 L300,215');
    // Reservenetz
    ln('reserve', 'M520,30 L700,30');
    txt(700, 20, 'ls.sld.grid110', 'end');
    ln('reserve', 'M600,30 L600,160');
    trafo(600, 175, 'reserve');
    ln('normal', 'M600,190 L600,215');
    // Normalschiene
    ln('normal', 'M240,215 L680,215');
    txt(460, 207, 'ls.sld.normalBus');
    // Notstromschienen
    for (let k = 0; k < 4; k++) {
      const x = 300 + k * 110;
      ln('normal', `M${x},215 L${x},245`);
      ln(`ebus${k}`, `M${x - 40},255 L${x + 40},255`);
      ln(`ebus${k}`, `M${x},245 L${x},255`);
      ln(`dg${k}`, `M${x + 30},255 L${x + 30},268`);
      const d = svg('circle', { cx: x + 30, cy: 280, r: 11, class: 'sld-g' });
      s.append(d, svg('text', { x: x + 30, y: 284, class: 'mm-sym mm-sym-s', 'text-anchor': 'middle' }, 'D'));
      const list = this.seg.get(`dg${k}`) ?? [];
      list.push(d);
      this.seg.set(`dg${k}`, list);
      const tx = svg('text', { x: x - 40, y: 280, class: 'mm-l mm-l-s' }, `EB${k + 1}`);
      s.append(tx);
      this.dTxt.push(tx);
    }
    // Hauptverbraucher-Beschriftung
    txt(780, 210, 'ls.sld.loads', 'start');
    ln('normal', 'M680,215 L770,215');
    return s;
  }

  update(f: SimFrame): void {
    const e = f.elec;
    const set = (id: string, on: boolean, cls = 'on'): void => {
      for (const el of this.seg.get(id) ?? []) el.classList.toggle(cls, on);
    };
    set('grid', e.gridOk);
    set('reserve', e.reserveOk);
    const genOn = f.turbine.rpm > 1400 && !f.turbine.trip;
    set('gen', genOn);
    set('genSym', genOn);
    set('normal', e.normalBus);
    this.sld.querySelector('#sld-brk')?.classList.toggle('on', f.turbine.breaker);
    for (let k = 0; k < 4; k++) {
      set(`ebus${k}`, e.ebus[k]);
      set(`dg${k}`, e.diesel[k] === 2);
      const d = this.dg[k];
      d.auto.update(e.dieselAuto[k] ? 'auto' : 'manual');
      const st = e.dieselFail[k] ? t('ls.dg.fail') : e.diesel[k] === 2 ? t('ls.dg.running') : e.diesel[k] === 1 ? `${t('ls.dg.starting')} ${fmt(e.dieselTimer[k], 0)} s` : t('ls.dg.off');
      setText(d.state, st);
      d.state.className = `dg-state ${e.dieselFail[k] ? 'alarm' : e.diesel[k] === 2 ? 'on' : e.diesel[k] === 1 ? 'warn' : ''}`;
      d.batFill.style.width = `${(e.battery[k] * 100).toFixed(0)}%`;
      setText(d.bat, `${fmt(e.battery[k] * 100, 0)} %`);
    }
    this.grid.update(e.gridOk, !e.gridOk);
    this.reserve.update(e.reserveOk, !e.reserveOk);
    this.ro.gen.update(f.turbine.genPowerMW);
    this.ro.aux.update(f.turbine.genPowerMW - f.turbine.netMW);
    this.ro.net.update(f.turbine.netMW);
  }
}
