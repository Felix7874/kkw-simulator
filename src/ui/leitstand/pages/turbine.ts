import { h, svg, setText } from '../../dom';
import { t, fmt } from '../../../app/i18n';
import type { SimFrame } from '../../../sim/frame';
import type { TurbineMode } from '../../../sim/state';
import { Readout, Segmented, Stepper, Positioner, Switch, GuardedButton, RoundGauge, Lamp, box, row, level } from '../widgets';
import type { LsContext, Page } from './page';

/**
 * Synchronoskop: Zeiger = Phasenwinkel Generator gegen Netz, dreht im Uhrzeigersinn, wenn der Generator
 * schneller läuft. Zuschalten nur im grünen Sektor (±10°) bei kleinem Schlupf.
 */
class Synchroscope {
  readonly el: HTMLElement;
  private needle: SVGLineElement;
  private slip: HTMLElement;
  private zone: SVGPathElement;
  constructor() {
    const s = svg('svg', { viewBox: '0 0 120 120', class: 'rg-svg' });
    s.append(svg('circle', { cx: 60, cy: 60, r: 52, class: 'rg-face' }));
    this.zone = svg('path', { d: sector(60, 60, 50, -10, 10), class: 'sync-zone' });
    s.append(this.zone);
    for (let a = 0; a < 360; a += 30) {
      const r = (a * Math.PI) / 180;
      s.append(svg('line', { x1: 60 + Math.sin(r) * 42, y1: 60 - Math.cos(r) * 42, x2: 60 + Math.sin(r) * 50, y2: 60 - Math.cos(r) * 50, class: 'rg-tick' }));
    }
    s.append(svg('text', { x: 22, y: 64, class: 'rg-num' }, '◄'), svg('text', { x: 92, y: 64, class: 'rg-num' }, '►'));
    this.needle = svg('line', { x1: 60, y1: 60, x2: 60, y2: 14, class: 'rg-needle' });
    s.append(this.needle, svg('circle', { cx: 60, cy: 60, r: 4, class: 'rg-hub' }));
    this.slip = h('span', { class: 'rg-v' }, '—');
    this.el = h('div', { class: 'roundgauge' }, h('div', { class: 'rg-l', 'data-i18n': 'ls.synchroscope' }, t('ls.synchroscope')), s as unknown as HTMLElement, this.slip);
  }
  update(phaseDeg: number, speed: number, breaker: boolean, gridOk: boolean): void {
    const a = breaker ? 0 : (phaseDeg * Math.PI) / 180;
    this.needle.setAttribute('x2', (60 + Math.sin(a) * 44).toFixed(1));
    this.needle.setAttribute('y2', (60 - Math.cos(a) * 44).toFixed(1));
    const slipPct = (speed - 1) * 100;
    setText(this.slip, breaker ? t('ls.synced') : !gridOk ? t('ls.noGrid') : `${t('ls.slip')} ${fmt(slipPct, 2)} %`);
    this.zone.classList.toggle('ok', !breaker && Math.abs(phaseDeg) < 10 && Math.abs(slipPct) < 0.2);
  }
}

function sector(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const p = (a: number): string => `${(cx + Math.sin((a * Math.PI) / 180) * r).toFixed(1)},${(cy - Math.cos((a * Math.PI) / 180) * r).toFixed(1)}`;
  return `M${cx},${cy} L${p(a0)} A${r},${r} 0 0 1 ${p(a1)} Z`;
}

/** Turbine/Generator: Drehzahl- und Leistungsregelung, Synchronisierung, Umleitstation, Kondensator */
export class TurbinePage implements Page {
  readonly id = 'turbine';
  readonly el: HTMLElement;
  private speed: RoundGauge;
  private power: RoundGauge;
  private sync: Synchroscope;
  private mode: Segmented<TurbineMode>;
  private speedT: Stepper;
  private loadT: Stepper;
  private loadR: Stepper;
  private loadRate = 30;
  private autoSync: Switch;
  private ro: Record<string, Readout> = {};
  private tripLamp: Lamp;
  private bpAuto: Segmented<'auto' | 'manual'>;
  private bpSp: Stepper;
  private bpMan: Positioner;
  private bpBlocked: Lamp;
  private cw: Stepper;
  private vac: Switch;
  private breakerLamp: Lamp;

  constructor(ctx: LsContext) {
    const send = ctx.send;
    const R = (k: string, lbl: string, unit: string, d = 1): Readout => (this.ro[k] = new Readout(lbl, unit, d, { small: true }));
    this.speed = new RoundGauge('ls.turbineSpeed', '1/min', 0, 1800, {
      ticks: 9,
      digits: 0,
      bands: [
        { from: 1575, to: 1650, cls: 'warn' },
        { from: 1650, to: 1800, cls: 'alarm' },
      ],
      size: 140,
    });
    this.power = new RoundGauge('ls.genPower', 'MW', 0, 1600, { ticks: 8, digits: 0, size: 140 });
    this.sync = new Synchroscope();
    this.mode = new Segmented(
      [
        { value: 'off', labelKey: 'ls.tmode.off' },
        { value: 'speed', labelKey: 'ls.tmode.speed' },
        { value: 'load', labelKey: 'ls.tmode.load' },
      ],
      (v) => send({ type: 'turbineMode', mode: v }),
    );
    this.speedT = new Stepper('ls.speedTarget', '1/min', 50, 0, 1575, (v) => send({ type: 'speedTarget', value: v / 1500 }), 0);
    this.loadT = new Stepper('ls.loadTarget', 'MW', 10, 0, 1520, (v) => send({ type: 'loadTarget', mw: v, rateMWmin: this.loadRate }), 0);
    this.loadR = new Stepper('ls.loadRate', 'MW/min', 5, 1, 200, (v) => {
      this.loadRate = v;
      send({ type: 'loadTarget', mw: this.lastLoadTarget, rateMWmin: v });
    }, 0);
    this.autoSync = new Switch('ls.autoSync', (on) => send({ type: 'autoSync', on }));
    const close = new GuardedButton('ls.breakerClose', () => send({ type: 'breaker', close: true }));
    const open = new GuardedButton('ls.breakerOpen', () => send({ type: 'breaker', close: false }));
    this.breakerLamp = new Lamp('ls.breakerClosed');
    const trip = new GuardedButton('ls.turbineTrip', () => send({ type: 'turbineTrip' }), { cls: 'danger' });
    const reset = h('button', { class: 'ls-btn', 'data-i18n': 'ls.turbineReset', onclick: () => send({ type: 'turbineReset' }) }, t('ls.turbineReset'));
    this.tripLamp = new Lamp('ls.turbineTripped');
    this.bpAuto = new Segmented(
      [
        { value: 'manual', labelKey: 'ls.manual' },
        { value: 'auto', labelKey: 'ls.auto' },
      ],
      (v) => send({ type: 'bypassAuto', on: v === 'auto' }),
    );
    this.bpSp = new Stepper('ls.bypassSp', 'bar', 0.5, 10, 85, (v) => send({ type: 'bypassSp', bar: v }), 1);
    this.bpMan = new Positioner('ls.bypassManual', (v) => send({ type: 'bypassManual', value: v }));
    this.bpBlocked = new Lamp('ls.bypassBlocked');
    this.cw = new Stepper('ls.cwPumps', '', 1, 0, 4, (v) => send({ type: 'cwPumps', n: v }), 0);
    this.vac = new Switch('ls.vacuumPumps', (on) => send({ type: 'vacuum', on }));
    this.el = h(
      'div',
      { class: 'ls-page ls-grid-3' },
      h(
        'div',
        { class: 'ls-col' },
        box('ls.box.turbineGauges', h('div', { class: 'gauge-row' }, this.speed.el, this.power.el, this.sync.el)),
        box(
          'ls.box.turbineState',
          h('div', { class: 'ls-ro-col' }, R('valve', 'ls.turbineValve', '%').el, R('steam', 'ls.turbineSteam', 'kg/s', 0).el, R('mech', 'ls.mechPower', 'MW', 0).el, R('net', 'ls.netPower', 'MW', 0).el, R('eff', 'ls.efficiency', '%').el, R('loadSp', 'ls.loadSp', 'MW', 0).el),
          row(this.tripLamp.el, this.breakerLamp.el),
        ),
      ),
      h(
        'div',
        { class: 'ls-col' },
        box(
          'ls.box.turbineCtrl',
          row(h('span', { class: 'ls-k', 'data-i18n': 'ls.turbineMode' }, t('ls.turbineMode')), this.mode.el),
          this.speedT.el,
          this.autoSync.el,
          row(close.el, open.el),
          this.loadT.el,
          this.loadR.el,
          row(trip.el, reset),
          h('div', { class: 'ls-note', 'data-i18n': 'ls.turbineNote' }, t('ls.turbineNote')),
        ),
      ),
      h(
        'div',
        { class: 'ls-col' },
        box('ls.box.bypass', row(h('span', { class: 'ls-k', 'data-i18n': 'ls.bypassCtrl' }, t('ls.bypassCtrl')), this.bpAuto.el), this.bpSp.el, this.bpMan.el, h('div', { class: 'ls-ro-col' }, R('bpFlow', 'ls.bypassFlow', 'kg/s', 0).el), this.bpBlocked.el),
        box('ls.box.condenser', h('div', { class: 'ls-ro-col' }, R('cond', 'ls.condP', 'mbar', 0).el, R('tcw', 'ls.tCw', '°C', 1).el), this.cw.el, this.vac.el),
      ),
    );
    this.speedT.update(1500);
    this.loadR.update(this.loadRate);
  }
  private lastLoadTarget = 1410;

  update(f: SimFrame): void {
    const tu = f.turbine;
    const sec = f.secondary;
    this.speed.update(tu.rpm, level(tu.rpm, { hi: 1575, hiHi: 1650 }));
    this.power.update(tu.genPowerMW);
    this.sync.update(tu.phaseDeg, tu.speed, tu.breaker, f.elec.gridOk);
    this.mode.update(tu.mode);
    this.speedT.update(f.ctrl.speedTarget * 1500);
    this.loadT.update(tu.loadTargetMW);
    this.lastLoadTarget = tu.loadTargetMW;
    this.loadR.update(f.ctrl.loadRateMWmin || this.loadRate);
    this.autoSync.update(f.ctrl.autoSync);
    this.breakerLamp.update(tu.breaker);
    this.tripLamp.update(tu.trip, 'alarm');
    const ro = this.ro;
    ro.valve.update(tu.valve * 100);
    ro.steam.update(tu.steamFlow);
    ro.mech.update(tu.mechMW);
    ro.net.update(tu.netMW);
    ro.eff.update(f.efficiency);
    ro.loadSp.update(tu.loadSpMW);
    this.bpAuto.update(f.ctrl.bypassAuto ? 'auto' : 'manual');
    this.bpSp.update(f.ctrl.bypassSpBar);
    this.bpMan.update(f.ctrl.bypassAuto ? sec.bypass : f.ctrl.bypassManual, sec.bypass);
    ro.bpFlow.update(sec.bypassFlow);
    this.bpBlocked.update(!!f.alarms.bypassBlocked, 'warn');
    ro.cond.update(sec.condenserMbar, level(sec.condenserMbar, { hi: 150, hiHi: 250 }));
    ro.tcw.update(sec.tCwIn);
    this.cw.update(sec.cwPumps);
    this.vac.update(sec.vacuumPumps);
  }
}
