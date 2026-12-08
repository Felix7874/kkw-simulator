import { h } from '../dom';
import { t } from '../../app/i18n';
import type { SimFrame } from '../../sim/frame';
import type { Command } from '../../sim/commands';
import { Readout, Segmented, Switch, Positioner, GuardedButton, Stepper, row, level } from './widgets';

/**
 * Bedienfenster („Faceplate“) für ein Fließbildsymbol: kompakte Anzeige + direkte Bedienung,
 * plus Sprung in das zugehörige Detailbild.
 */
export interface Faceplate {
  title: string;
  el: HTMLElement;
  update(f: SimFrame): void;
}

type Send = (c: Command) => void;

const am = (cb: (auto: boolean) => void): Segmented<'auto' | 'manual'> =>
  new Segmented(
    [
      { value: 'manual', labelKey: 'ls.manual' },
      { value: 'auto', labelKey: 'ls.auto' },
    ],
    (v) => cb(v === 'auto'),
    { small: true },
  );

export function makeFaceplate(id: string, send: Send, goto: (page: string) => void): Faceplate | null {
  const m = /^([a-zA-Z]+)(\d?)$/.exec(id);
  if (!m) return null;
  const kind = m[1];
  const k = m[2] ? Number(m[2]) : 0;
  const link = (page: string): HTMLElement => h('button', { class: 'ls-btn ls-link', onclick: () => goto(page) }, `→ ${t(`ls.page.${page}`)}`);
  const R = (lbl: string, unit: string, d = 1): Readout => new Readout(lbl, unit, d, { small: true });

  switch (kind) {
    case 'reactor': {
      const p = R('ls.neutronPower', '%', 2);
      const th = R('ls.thermalPower', 'MW', 0);
      const d = R('ls.bankD', '%', 1);
      const b = R('ls.boronConc', 'ppm', 0);
      const trip = new GuardedButton('ls.scram', () => send({ type: 'trip' }), { cls: 'danger' });
      return {
        title: t('mm.reactor'),
        el: h('div', {}, p.el, th.el, d.el, b.el, row(trip.el), link('reactor')),
        update: (f) => {
          p.update(f.reactor.powerPct, 'ok', f.reactor.powerPct < 1 ? 4 : 2);
          th.update(f.reactor.thermalMW);
          d.update(f.reactor.banks.D * 100);
          b.update(f.reactor.boronPpm);
        },
      };
    }
    case 'pzr': {
      const p = R('ls.pzrPressure', 'bar', 1);
      const l = R('ls.pzrLevel', '%', 1);
      const auto = am((on) => send({ type: 'pzrPressAuto', on }));
      const heat = new Positioner('ls.heaterManual', (v) => send({ type: 'heater', value: v }));
      const spray = new Positioner('ls.sprayManual', (v) => send({ type: 'spray', value: v }));
      const porv = new Switch('ls.porv', (on) => send({ type: 'porv', open: on }), { onKey: 'ls.open', offKey: 'ls.closed' });
      return {
        title: t('mm.pzr'),
        el: h('div', {}, p.el, l.el, row(h('span', { class: 'ls-k' }, t('ls.pressureCtrl')), auto.el), heat.el, spray.el, porv.el, link('primary')),
        update: (f) => {
          const r = f.rcs;
          p.update(r.pressureBar, level(r.pressureBar, { lo: 152, hi: 163, loLo: 132, hiHi: 170 }));
          l.update(r.pzrLevel, level(r.pzrLevel, { lo: 20, hi: 75 }));
          auto.update(f.ctrl.pzrPAuto ? 'auto' : 'manual');
          heat.update(f.ctrl.pzrPAuto ? r.heaterKW / 2300 : f.ctrl.heaterManual, r.heaterKW / 2300);
          spray.update(f.ctrl.pzrPAuto ? r.spray : f.ctrl.sprayManual, r.spray);
          porv.update(r.porv > 0);
        },
      };
    }
    case 'rcp': {
      const sw = new Switch(`ls.rcp${k + 1}`, (on) => send({ type: 'pump', loop: k, on }), { guarded: true });
      const sp = R('ls.pumpSpeed', '%', 0);
      const fl = R('ls.loopFlow', '%', 1);
      return {
        title: `${t('mm.rcp')} ${k + 1}`,
        el: h('div', {}, sw.el, sp.el, fl.el, link('primary')),
        update: (f) => {
          sw.update(f.rcs.pumpOn[k]);
          sp.update(f.rcs.pumpSpeed[k] * 100);
          fl.update(f.rcs.loopFlowPct[k]);
        },
      };
    }
    case 'sg':
    case 'fwv': {
      const l = R('ls.levelNR', '%', 1);
      const p = R('ls.sgPressure', 'bar', 1);
      const auto = am((on) => send({ type: 'sgLevelAuto', sg: k, on }));
      const v = new Positioner('ls.fwValve', (x) => send({ type: 'fwValve', sg: k, value: x }));
      return {
        title: `${t('mm.sg')} ${k + 1}`,
        el: h('div', {}, l.el, p.el, row(h('span', { class: 'ls-k' }, t('ls.levelCtrl')), auto.el), v.el, link('feedwater')),
        update: (f) => {
          const g = f.sg[k];
          l.update(g.levelNR, level(g.levelNR, { lo: 35, hi: 75, loLo: 20, hiHi: 85 }));
          p.update(g.pBar);
          auto.update(f.ctrl.sgLAuto[k] ? 'auto' : 'manual');
          v.update(f.ctrl.sgLAuto[k] ? g.fwValve : f.ctrl.fwValveManual[k], g.fwValve);
        },
      };
    }
    case 'msiv': {
      const sw = new Switch('ls.msiv', (on) => send({ type: 'msiv', sg: k, open: on }), { onKey: 'ls.open', offKey: 'ls.closed', guarded: true });
      const st = R('ls.steamFlow', 'kg/s', 0);
      return {
        title: `${t('mm.msiv')} ${k + 1}`,
        el: h('div', {}, sw.el, st.el, link('feedwater')),
        update: (f) => {
          sw.update(f.sg[k].msiv);
          st.update(f.sg[k].steam);
        },
      };
    }
    case 'relief': {
      const auto = am((on) => send({ type: 'reliefAuto', on }));
      const v = new Positioner('ls.reliefManual', (x) => send({ type: 'reliefManual', sg: k, value: x }));
      const p = R('ls.sgPressure', 'bar', 1);
      return {
        title: `${t('mm.relief')} ${k + 1}`,
        el: h('div', {}, p.el, row(h('span', { class: 'ls-k' }, t('ls.reliefCtrl')), auto.el), v.el, link('feedwater')),
        update: (f) => {
          p.update(f.sg[k].pBar);
          auto.update(f.ctrl.reliefAuto ? 'auto' : 'manual');
          v.update(f.ctrl.reliefAuto ? f.sg[k].relief : f.ctrl.reliefManual[k], f.sg[k].relief);
        },
      };
    }
    case 'efw': {
      const sw = new Switch('ls.efwTrain', (on) => send({ type: 'efw', train: k, on }));
      const w = R('ls.efwFlow', 'kg/s', 1);
      return {
        title: `${t('mm.efw')} ${k + 1}`,
        el: h('div', {}, sw.el, w.el),
        update: (f) => {
          sw.update(f.secondary.efw[k]);
          w.update(f.sg[k].efw);
        },
      };
    }
    case 'fwp':
    case 'sup': {
      const sw = kind === 'sup' ? new Switch('ls.startupPump', (on) => send({ type: 'startupPump', on })) : new Switch(`ls.fwPump${k + 1}`, (on) => send({ type: 'fwPump', idx: k, on }), { guarded: true });
      const p = R('ls.fwHeader', 'bar', 1);
      return {
        title: kind === 'sup' ? t('mm.startupPump') : `${t('mm.fwPump')} ${k + 1}`,
        el: h('div', {}, sw.el, p.el, link('feedwater')),
        update: (f) => {
          sw.update(kind === 'sup' ? f.secondary.startupPump : f.secondary.fwPumps[k]);
          p.update(f.secondary.fwHeaderBar);
        },
      };
    }
    case 'turbine':
    case 'generator':
    case 'breaker': {
      const rpm = R('ls.turbineSpeed', '1/min', 0);
      const mw = R('ls.genPower', 'MW', 0);
      const v = R('ls.turbineValve', '%', 1);
      const close = new GuardedButton('ls.breakerClose', () => send({ type: 'breaker', close: true }));
      const open = new GuardedButton('ls.breakerOpen', () => send({ type: 'breaker', close: false }));
      const trip = new GuardedButton('ls.turbineTrip', () => send({ type: 'turbineTrip' }), { cls: 'danger' });
      return {
        title: t(kind === 'turbine' ? 'mm.turbine' : kind === 'generator' ? 'mm.generator' : 'mm.breaker'),
        el: h('div', {}, rpm.el, mw.el, v.el, row(close.el, open.el), row(trip.el), link('turbine')),
        update: (f) => {
          rpm.update(f.turbine.rpm);
          mw.update(f.turbine.genPowerMW);
          v.update(f.turbine.valve * 100);
        },
      };
    }
    case 'grid': {
      const g = new Switch('ls.grid380', (on) => send({ type: 'grid', ok: on }), { onKey: 'ls.available', offKey: 'ls.lost', guarded: true });
      return { title: t('mm.grid'), el: h('div', {}, g.el, link('electrical')), update: (f) => g.update(f.elec.gridOk, !f.elec.gridOk) };
    }
    case 'bypass': {
      const auto = am((on) => send({ type: 'bypassAuto', on }));
      const v = new Positioner('ls.bypassManual', (x) => send({ type: 'bypassManual', value: x }));
      const w = R('ls.bypassFlow', 'kg/s', 0);
      return {
        title: t('mm.bypass'),
        el: h('div', {}, row(h('span', { class: 'ls-k' }, t('ls.bypassCtrl')), auto.el), v.el, w.el, link('turbine')),
        update: (f) => {
          auto.update(f.ctrl.bypassAuto ? 'auto' : 'manual');
          v.update(f.ctrl.bypassAuto ? f.secondary.bypass : f.ctrl.bypassManual, f.secondary.bypass);
          w.update(f.secondary.bypassFlow);
        },
      };
    }
    case 'condenser':
    case 'cw': {
      const p = R('ls.condP', 'mbar', 0);
      const cw = new Stepper('ls.cwPumps', '', 1, 0, 4, (v) => send({ type: 'cwPumps', n: v }), 0);
      const vac = new Switch('ls.vacuumPumps', (on) => send({ type: 'vacuum', on }));
      return {
        title: t('mm.condenser'),
        el: h('div', {}, p.el, cw.el, vac.el, link('turbine')),
        update: (f) => {
          p.update(f.secondary.condenserMbar);
          cw.update(f.secondary.cwPumps);
          vac.update(f.secondary.vacuumPumps);
        },
      };
    }
    case 'fwHeater': {
      const tf = R('ls.tFw', '°C', 0);
      return { title: t('mm.hpHeater'), el: h('div', {}, tf.el, h('div', { class: 'ls-note' }, t('ls.hpHeaterNote'))), update: (f) => tf.update(f.secondary.tFw) };
    }
    default:
      return null;
  }
}

