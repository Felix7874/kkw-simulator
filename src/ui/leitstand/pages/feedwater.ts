import { h } from '../../dom';
import { t } from '../../../app/i18n';
import type { SimFrame } from '../../../sim/frame';
import { Readout, Segmented, Stepper, Positioner, Switch, BarGauge, box, row, level } from '../widgets';
import type { LsContext, Page } from './page';

/** Dampferzeuger und Speisewasser: Füllstandsregelung je DE, Speiseventile, Absperr-/Abblasearmaturen, Pumpen */
export class FeedwaterPage implements Page {
  readonly id = 'feedwater';
  readonly el: HTMLElement;
  private sgs: {
    lvl: BarGauge;
    ro: Record<string, Readout>;
    auto: Segmented<'auto' | 'manual'>;
    valve: Positioner;
    msiv: Switch;
    relief: Positioner;
    efw: Switch;
  }[] = [];
  private lvlSp: Stepper;
  private reliefAuto: Segmented<'auto' | 'manual'>;
  private ro: Record<string, Readout> = {};
  private fwp: Switch[] = [];
  private sup: Switch;

  constructor(ctx: LsContext) {
    const send = ctx.send;
    const cols: HTMLElement[] = [];
    for (let k = 0; k < 4; k++) {
      const ro: Record<string, Readout> = {};
      const R = (key: string, lbl: string, unit: string, d = 1): Readout => (ro[key] = new Readout(lbl, unit, d, { small: true }));
      const lvl = new BarGauge('ls.levelNR', '%', 0, 100, { lo: 20, hi: 85, digits: 1 });
      const auto = new Segmented(
        [
          { value: 'manual', labelKey: 'ls.manual' },
          { value: 'auto', labelKey: 'ls.auto' },
        ],
        (v) => send({ type: 'sgLevelAuto', sg: k, on: v === 'auto' }),
        { small: true },
      );
      const valve = new Positioner('ls.fwValve', (v) => send({ type: 'fwValve', sg: k, value: v }));
      const msiv = new Switch('ls.msiv', (on) => send({ type: 'msiv', sg: k, open: on }), { onKey: 'ls.open', offKey: 'ls.closed', guarded: true });
      const relief = new Positioner('ls.reliefManual', (v) => send({ type: 'reliefManual', sg: k, value: v }));
      const efw = new Switch('ls.efwTrain', (on) => send({ type: 'efw', train: k, on }));
      this.sgs.push({ lvl, ro, auto, valve, msiv, relief, efw });
      cols.push(
        box(
          `ls.sg${k + 1}`,
          h('div', { class: 'gauge-row' }, lvl.el, h('div', { class: 'ls-ro-col' }, R('p', 'ls.sgPressure', 'bar').el, R('wr', 'ls.levelWR', '%').el, R('steam', 'ls.steamFlow', 'kg/s', 0).el, R('fw', 'ls.fwFlow', 'kg/s', 0).el, R('efw', 'ls.efwFlow', 'kg/s', 1).el, R('q', 'ls.sgHeat', 'MW', 0).el)),
          row(h('span', { class: 'ls-k', 'data-i18n': 'ls.levelCtrl' }, t('ls.levelCtrl')), auto.el),
          valve.el,
          msiv.el,
          relief.el,
          efw.el,
        ),
      );
    }
    this.lvlSp = new Stepper('ls.sgLevelSp', '%', 1, 30, 80, (v) => send({ type: 'sgLevelSp', value: v }), 0);
    this.reliefAuto = new Segmented(
      [
        { value: 'manual', labelKey: 'ls.manual' },
        { value: 'auto', labelKey: 'ls.auto' },
      ],
      (v) => send({ type: 'reliefAuto', on: v === 'auto' }),
    );
    const R = (key: string, lbl: string, unit: string, d = 1): Readout => (this.ro[key] = new Readout(lbl, unit, d, { small: true }));
    const pumps = h('div', { class: 'pump-grid' });
    for (let i = 0; i < 3; i++) {
      const s = new Switch(`ls.fwPump${i + 1}`, (on) => send({ type: 'fwPump', idx: i, on }), { guarded: true });
      this.fwp.push(s);
      pumps.append(s.el);
    }
    this.sup = new Switch('ls.startupPump', (on) => send({ type: 'startupPump', on }));
    pumps.append(this.sup.el);
    this.el = h(
      'div',
      { class: 'ls-page' },
      h('div', { class: 'ls-grid-4' }, ...cols),
      h(
        'div',
        { class: 'ls-grid-3' },
        box('ls.box.sgCommon', this.lvlSp.el, row(h('span', { class: 'ls-k', 'data-i18n': 'ls.reliefCtrl' }, t('ls.reliefCtrl')), this.reliefAuto.el), R('reliefSp', 'ls.reliefSp', 'bar').el, h('div', { class: 'ls-note', 'data-i18n': 'ls.sgNote' }, t('ls.sgNote'))),
        box('ls.box.fwPumps', pumps, h('div', { class: 'ls-ro-col' }, R('fwHeader', 'ls.fwHeader', 'bar').el, R('tFw', 'ls.tFw', '°C', 0).el)),
        box('ls.box.steam', h('div', { class: 'ls-ro-col' }, R('header', 'ls.headerP', 'bar').el, R('steamTot', 'ls.steamTotal', 'kg/s', 0).el, R('fwTot', 'ls.fwTotal', 'kg/s', 0).el)),
      ),
    );
  }

  update(f: SimFrame): void {
    let steam = 0;
    let fw = 0;
    for (let k = 0; k < 4; k++) {
      const g = f.sg[k];
      const s = this.sgs[k];
      s.lvl.update(g.levelNR, f.ctrl.sgLSp, level(g.levelNR, { lo: 35, hi: 75, loLo: 20, hiHi: 85 }));
      s.ro.p.update(g.pBar, level(g.pBar, { hi: 80, hiHi: 87 }));
      s.ro.wr.update(g.levelWR);
      s.ro.steam.update(g.steam);
      s.ro.fw.update(g.fw);
      s.ro.efw.update(g.efw);
      s.ro.q.update(g.qMW);
      s.auto.update(f.ctrl.sgLAuto[k] ? 'auto' : 'manual');
      s.valve.update(f.ctrl.sgLAuto[k] ? g.fwValve : f.ctrl.fwValveManual[k], g.fwValve);
      s.msiv.update(g.msiv);
      s.relief.update(f.ctrl.reliefAuto ? g.relief : f.ctrl.reliefManual[k], g.relief);
      s.efw.update(f.secondary.efw[k]);
      steam += g.steam;
      fw += g.fw + g.efw;
    }
    this.lvlSp.update(f.ctrl.sgLSp);
    this.reliefAuto.update(f.ctrl.reliefAuto ? 'auto' : 'manual');
    this.ro.reliefSp.update(f.ctrl.reliefSpBar);
    for (let i = 0; i < 3; i++) this.fwp[i].update(f.secondary.fwPumps[i]);
    this.sup.update(f.secondary.startupPump);
    this.ro.fwHeader.update(f.secondary.fwHeaderBar);
    this.ro.tFw.update(f.secondary.tFw);
    this.ro.header.update(f.secondary.headerPressureBar);
    this.ro.steamTot.update(steam);
    this.ro.fwTot.update(fw);
  }
}
