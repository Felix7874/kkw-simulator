import { h, setText } from '../../dom';
import { t, fmt } from '../../../app/i18n';
import type { SimFrame } from '../../../sim/frame';
import { Readout, Segmented, Stepper, Positioner, Switch, Lamp, RoundGauge, BarGauge, box, row, level } from '../widgets';
import type { LsContext, Page } from './page';

/** Primärkreis: Druckhalter (Druck/Niveau), Volumenregelung, Hauptkühlmittelpumpen, Schleifentemperaturen */
export class PrimaryPage implements Page {
  readonly id = 'primary';
  readonly el: HTMLElement;
  private pGauge: RoundGauge;
  private lvl: BarGauge;
  private ro: Record<string, Readout> = {};
  private pAuto: Segmented<'auto' | 'manual'>;
  private pSp: Stepper;
  private heater: Positioner;
  private spray: Positioner;
  private porv: Switch;
  private lampRelief: Lamp;
  private lampSafety: Lamp;
  private lampBackup: Lamp;
  private lAuto: Segmented<'auto' | 'manual'>;
  private charging: Positioner;
  private letdown: Stepper;
  private pumps: Switch[] = [];
  private loopCells: HTMLElement[][] = [];

  constructor(ctx: LsContext) {
    const send = ctx.send;
    const R = (k: string, lbl: string, unit: string, d = 1): Readout => (this.ro[k] = new Readout(lbl, unit, d, { small: true }));
    this.pGauge = new RoundGauge('ls.pzrPressure', 'bar', 120, 180, {
      ticks: 12,
      digits: 1,
      bands: [
        { from: 120, to: 132, cls: 'alarm' },
        { from: 132, to: 152, cls: 'warn' },
        { from: 163, to: 170, cls: 'warn' },
        { from: 170, to: 180, cls: 'alarm' },
      ],
      size: 150,
    });
    this.lvl = new BarGauge('ls.pzrLevel', '%', 0, 100, { lo: 20, hi: 75, digits: 1 });
    const am = (cb: (on: boolean) => void): Segmented<'auto' | 'manual'> =>
      new Segmented(
        [
          { value: 'manual', labelKey: 'ls.manual' },
          { value: 'auto', labelKey: 'ls.auto' },
        ],
        (v) => cb(v === 'auto'),
      );
    this.pAuto = am((on) => send({ type: 'pzrPressAuto', on }));
    this.pSp = new Stepper('ls.pressureSp', 'bar', 0.5, 130, 165, (v) => send({ type: 'pzrPressSp', bar: v }), 1);
    this.heater = new Positioner('ls.heaterManual', (v) => send({ type: 'heater', value: v }));
    this.spray = new Positioner('ls.sprayManual', (v) => send({ type: 'spray', value: v }));
    this.porv = new Switch('ls.porv', (on) => send({ type: 'porv', open: on }), { onKey: 'ls.open', offKey: 'ls.closed', guarded: false });
    this.lampRelief = new Lamp('ls.lampRelief');
    this.lampSafety = new Lamp('ls.lampSafety');
    this.lampBackup = new Lamp('ls.lampBackup');
    this.lAuto = am((on) => send({ type: 'pzrLevelAuto', on }));
    this.charging = new Positioner('ls.chargingManual', (v) => send({ type: 'charging', value: v * 30 }), { max: 30, unit: 'kg/s', digits: 1 });
    this.letdown = new Stepper('ls.letdownSp', 'kg/s', 1, 0, 20, (v) => send({ type: 'letdown', value: v }), 1);
    const pumpBox = h('div', { class: 'pump-grid' });
    for (let k = 0; k < 4; k++) {
      const sw = new Switch(`ls.rcp${k + 1}`, (on) => send({ type: 'pump', loop: k, on }), { guarded: true });
      this.pumps.push(sw);
      pumpBox.append(sw.el);
    }
    const tbl = h('table', { class: 'ls-table' });
    const head = h('tr', {}, h('th', {}, ''), ...[1, 2, 3, 4].map((k) => h('th', {}, `${t('ls.loop')} ${k}`)));
    tbl.append(head);
    const rows = ['ls.tHot', 'ls.tCold', 'ls.dT', 'ls.loopFlow', 'ls.pumpSpeed'];
    for (const rk of rows) {
      const cells: HTMLElement[] = [];
      const tr = h('tr', {}, h('th', { 'data-i18n': rk }, t(rk)));
      for (let k = 0; k < 4; k++) {
        const td = h('td', {}, '—');
        cells.push(td);
        tr.append(td);
      }
      tbl.append(tr);
      this.loopCells.push(cells);
    }

    this.el = h(
      'div',
      { class: 'ls-page ls-grid-3' },
      h(
        'div',
        { class: 'ls-col' },
        box(
          'ls.box.pzrPressure',
          h('div', { class: 'gauge-row' }, this.pGauge.el, this.lvl.el),
          row(h('span', { class: 'ls-k', 'data-i18n': 'ls.pressureCtrl' }, t('ls.pressureCtrl')), this.pAuto.el),
          this.pSp.el,
          this.heater.el,
          this.spray.el,
          row(this.lampBackup.el, this.lampRelief.el, this.lampSafety.el),
          this.porv.el,
          h('div', { class: 'ls-ro-col' }, R('pzrT', 'ls.pzrTemp', '°C').el, R('heater', 'ls.heaterPower', 'kW', 0).el, R('surge', 'ls.surge', 'kg/s').el),
        ),
      ),
      h(
        'div',
        { class: 'ls-col' },
        box(
          'ls.box.volume',
          row(h('span', { class: 'ls-k', 'data-i18n': 'ls.levelCtrl' }, t('ls.levelCtrl')), this.lAuto.el),
          h('div', { class: 'ls-ro-col' }, R('lvlSp', 'ls.levelSp', '%').el, R('charging', 'ls.charging', 'kg/s').el, R('letdown', 'ls.letdown', 'kg/s').el, R('mass', 'ls.rcsMass', 't', 1).el),
          this.charging.el,
          this.letdown.el,
          h('div', { class: 'ls-note', 'data-i18n': 'ls.volumeNote' }, t('ls.volumeNote')),
        ),
        box('ls.box.prt', h('div', { class: 'ls-ro-col' }, R('prtP', 'ls.prtP', 'bar', 2).el, R('prtT', 'ls.prtT', '°C', 1).el)),
      ),
      h(
        'div',
        { class: 'ls-col' },
        box('ls.box.rcp', pumpBox, h('div', { class: 'ls-note', 'data-i18n': 'ls.rcpNote' }, t('ls.rcpNote'))),
        box(
          'ls.box.loops',
          tbl,
          h('div', { class: 'ls-ro-col' }, R('tavg', 'ls.tavg', '°C').el, R('tref', 'ls.tref', '°C').el, R('subcool', 'ls.subcool', 'K').el, R('coreFlow', 'ls.coreFlow', '%').el),
        ),
      ),
    );
  }

  update(f: SimFrame): void {
    const r = f.rcs;
    const c = f.ctrl;
    const ro = this.ro;
    this.pGauge.update(r.pressureBar, level(r.pressureBar, { lo: 152, hi: 163, loLo: 132, hiHi: 170 }));
    this.lvl.update(r.pzrLevel, c.pzrLSp, level(r.pzrLevel, { lo: 20, hi: 75, loLo: 10 }));
    this.pAuto.update(c.pzrPAuto ? 'auto' : 'manual');
    this.pSp.update(c.pzrPSpBar);
    this.heater.update(c.pzrPAuto ? Math.min(1, r.heaterKW / 2300) : c.heaterManual, r.heaterKW / 2300);
    this.spray.update(c.pzrPAuto ? r.spray : c.sprayManual, r.spray);
    this.porv.update(r.porv > 0, false);
    this.lampRelief.update(r.porv > 0, 'warn');
    this.lampSafety.update(r.pzrSafety > 0, 'alarm');
    this.lampBackup.update(r.heaterBackup && r.heaterKW > 760);
    ro.pzrT.update(r.pzrT);
    ro.heater.update(r.heaterKW);
    ro.surge.update(r.surge);
    this.lAuto.update(c.pzrLAuto ? 'auto' : 'manual');
    ro.lvlSp.update(c.pzrLSp);
    ro.charging.update(r.charging);
    ro.letdown.update(r.letdown);
    ro.mass.update(r.massT);
    this.charging.update((c.pzrLAuto ? r.charging : c.chargingManual) / 30, r.charging / 30);
    this.letdown.update(c.letdownSp);
    ro.prtP.update(r.prtP, level(r.prtP, { hi: 3, hiHi: 5 }));
    ro.prtT.update(r.prtT);
    for (let k = 0; k < 4; k++) {
      this.pumps[k].update(r.pumpOn[k], !r.pumpOn[k] && r.pumpSpeed[k] > 0.05);
      const vals = [fmt(r.tHot[k], 1), fmt(r.tCold[k], 1), fmt(r.tHot[k] - r.tCold[k], 1), `${fmt(r.loopFlowPct[k], 1)} %`, `${fmt(r.pumpSpeed[k] * 100, 0)} %`];
      vals.forEach((v, i) => setText(this.loopCells[i][k], v));
      this.loopCells[3][k].classList.toggle('alarm', r.loopFlowPct[k] < 0);
    }
    ro.tavg.update(r.tAvg, level(Math.abs(r.tAvg - r.tRef), { hi: 3 }));
    ro.tref.update(r.tRef);
    ro.subcool.update(r.subcool, level(r.subcool, { lo: 20, loLo: 15 }));
    ro.coreFlow.update(r.coreFlowPct, f.reactor.powerPct > 10 ? level(r.coreFlowPct, { lo: 90, loLo: 85 }) : 'ok');
  }
}
