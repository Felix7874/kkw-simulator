import type { SimFrame } from '../sim/frame';
import { t, fmt } from '../app/i18n';

/**
 * Live-Werte je 3D-Komponente (für Hover-Beschriftung und Infopanel).
 * Rückgabe: Liste [Bezeichnung, Wert, Einheit]; die ersten beiden erscheinen in der 3D-Beschriftung.
 */
export type LiveRow = [string, string, string];

const avg = (a: number[]): number => a.reduce((s, x) => s + x, 0) / a.length;
const onOff = (b: boolean): string => t(b ? 'lv.on' : 'lv.off');
const dState = (d: number, fail: boolean): string => t(fail ? 'cr.dFail' : d === 2 ? 'cr.dRun' : d === 1 ? 'cr.dStart' : 'cr.dReady');

export function liveRows(id: string, f: SimFrame): LiveRow[] {
  const r = f.rcs;
  const re = f.reactor;
  const loop = /^(sg|mcp|loop)(\d)$/.exec(id);
  if (loop) {
    const k = Number(loop[2]) - 1;
    const sg = f.sg[k];
    if (loop[1] === 'sg')
      return [
        [t('lv.level'), fmt(sg.levelNR, 1), '%'],
        [t('lv.pressure'), fmt(sg.pBar, 1), 'bar'],
        [t('lv.levelWR'), fmt(sg.levelWR, 1), '%'],
        [t('lv.steam'), fmt(sg.steam, 0), 'kg/s'],
        [t('lv.fw'), fmt(sg.fw + sg.efw, 0), 'kg/s'],
        [t('lv.heat'), fmt(sg.qMW, 0), 'MW'],
        [t('lv.msiv'), t(sg.msiv ? 'lv.open' : 'lv.closed'), ''],
      ];
    if (loop[1] === 'mcp')
      return [
        [t('lv.speed'), fmt(r.pumpSpeed[k] * 1490, 0), '1/min'],
        [t('lv.flow'), fmt(r.loopFlowPct[k], 1), '%'],
        [t('lv.state'), onOff(r.pumpOn[k]), ''],
      ];
    return [
      [t('lv.tHot'), fmt(r.tHot[k], 1), '°C'],
      [t('lv.tCold'), fmt(r.tCold[k], 1), '°C'],
      [t('lv.flow'), fmt(r.loopFlowPct[k], 1), '%'],
      ['ΔT', fmt(r.tHot[k] - r.tCold[k], 1), 'K'],
    ];
  }
  const lp = /^lpTurbine\d$/.test(id);
  if (lp || id === 'hpTurbine')
    return [
      [t('lv.speed'), fmt(f.turbine.rpm, 0), '1/min'],
      [t('lv.valve'), fmt(100 * f.turbine.valve, 1), '%'],
      [t('lv.mech'), fmt(f.turbine.mechMW, 0), 'MW'],
      [t('lv.steam'), fmt(f.turbine.steamFlow, 0), 'kg/s'],
    ];
  if (/^acc\d$/.test(id) || /^flood\d$/.test(id)) return [[t('lv.si'), onOff(f.prot.si), ''], [t('trend.p'), fmt(r.pressureBar, 1), 'bar']];
  switch (id) {
    case 'core':
      return [
        [t('trend.power'), fmt(re.powerPct, 1), '%'],
        [t('trend.thermal'), fmt(re.thermalMW, 0), 'MW'],
        [t('trend.tFuelMax'), fmt(re.tFuelMax, 0), '°C'],
        [t('lv.tClad'), fmt(re.tCladMax, 0), '°C'],
        [t('trend.mdnbr'), fmt(Math.min(re.mdnbr, 9.99), 2), ''],
        ['F_Q / F_ΔH', `${fmt(re.fq, 2)} / ${fmt(re.fdh, 2)}`, ''],
        [t('trend.ao'), fmt(re.ao, 1), '%'],
        [t('lv.decay'), fmt(re.decayMW, 1), 'MW'],
      ];
    case 'rpv':
    case 'coreBarrel':
      return [
        [t('trend.p'), fmt(r.pressureBar, 1), 'bar'],
        [t('lv.tHotAvg'), fmt(avg(r.tHot), 1), '°C'],
        [t('lv.tColdAvg'), fmt(avg(r.tCold), 1), '°C'],
        [t('trend.flow'), fmt(r.coreFlowPct, 1), '%'],
        [t('trend.subcool'), fmt(r.subcool, 1), 'K'],
      ];
    case 'rpvHead':
    case 'crdm':
      return [
        ['D', fmt(100 * re.banks.D, 1), '%'],
        ['L', fmt(100 * re.banks.L, 1), '%'],
        ['S1–S4', fmt((100 * (re.banks.S1 + re.banks.S2 + re.banks.S3 + re.banks.S4)) / 4, 1), '%'],
        [t('lv.rodCtrl'), f.ctrl.rodAuto ? 'AUTO' : t('cr.manual'), ''],
      ];
    case 'pzr':
      return [
        [t('trend.p'), fmt(r.pressureBar, 1), 'bar'],
        [t('trend.pzrLevel'), fmt(r.pzrLevel, 1), '%'],
        [t('cr.heater'), fmt(r.heaterKW, 0), 'kW'],
        [t('cr.spray'), fmt(100 * r.spray, 0), '%'],
        [t('cr.pzrT'), fmt(r.pzrT, 1), '°C'],
        [t('mm.porv'), t(r.porv > 0.05 || r.pzrRelief ? 'lv.open' : 'lv.closed'), ''],
      ];
    case 'prt':
      return [
        [t('lv.pressure'), fmt(r.prtP, 2), 'bar'],
        [t('lv.temp'), fmt(r.prtT, 1), '°C'],
      ];
    case 'eccs':
      return [
        [t('lv.si'), onOff(f.prot.si), ''],
        [t('trend.subcool'), fmt(r.subcool, 1), 'K'],
      ];
    case 'generator':
      return [
        [t('trend.el'), fmt(f.turbine.genPowerMW, 0), 'MW'],
        [t('cr.net'), fmt(f.turbine.netMW, 0), 'MW'],
        [t('cr.breakerShort'), t(f.turbine.breaker ? 'cr.closed' : 'cr.open'), ''],
        [t('lv.efficiency'), fmt(f.efficiency, 1), '%'],
      ];
    case 'condenser':
      return [
        [t('trend.cond'), fmt(f.secondary.condenserMbar, 0), 'mbar'],
        [t('lv.cwPumps'), `${f.secondary.cwPumps}/4`, ''],
        [t('lv.cwIn'), fmt(f.secondary.tCwIn, 1), '°C'],
      ];
    case 'msr':
    case 'msLines':
    case 'valveHouse':
      return [
        [t('trend.header'), fmt(f.secondary.headerPressureBar, 1), 'bar'],
        [t('lv.steam'), fmt(f.sg.reduce((s, x) => s + x.steam, 0), 0), 'kg/s'],
        [t('lv.msivOpen'), `${f.sg.filter((s) => s.msiv).length}/4`, ''],
      ];
    case 'bypass':
      return [
        [t('lv.opening'), fmt(100 * f.secondary.bypass, 1), '%'],
        [t('lv.steam'), fmt(f.secondary.bypassFlow, 0), 'kg/s'],
      ];
    case 'fwTank':
    case 'preheaters':
      return [
        [t('lv.tFw'), fmt(f.secondary.tFw, 1), '°C'],
        [t('lv.fwTotal'), fmt(f.sg.reduce((s, x) => s + x.fw, 0), 0), 'kg/s'],
      ];
    case 'fwPumps':
      return [
        [t('lv.running'), `${f.secondary.fwPumps.filter(Boolean).length}/3`, ''],
        [t('lv.fwHeader'), fmt(f.secondary.fwHeaderBar, 1), 'bar'],
      ];
    case 'efw':
      return [[t('lv.running'), `${f.secondary.efw.filter(Boolean).length}/4`, ''], [t('lv.efwFlow'), fmt(f.sg.reduce((s, x) => s + x.efw, 0), 1), 'kg/s']];
    case 'coolingTower':
    case 'cwPipes':
    case 'intake':
      return [
        [t('lv.heatReject'), fmt(Math.max(0, f.reactor.thermalMW - f.turbine.genPowerMW), 0), 'MW'],
        [t('lv.cwIn'), fmt(f.secondary.tCwIn, 1), '°C'],
        [t('lv.cwPumps'), `${f.secondary.cwPumps}/4`, ''],
      ];
    case 'mainTrafo':
    case 'switchyard':
    case 'powerLine':
      return [
        [t('cr.net'), fmt(f.turbine.netMW, 0), 'MW'],
        [t('cr.grid380'), t(f.elec.gridOk ? 'cr.avail' : 'cr.lost'), ''],
      ];
    case 'auxTrafo':
      return [
        [t('cr.house'), fmt(f.elec.normalBus ? f.turbine.genPowerMW - f.turbine.netMW : 0, 0), 'MW'],
        [t('cr.grid110'), t(f.elec.reserveOk ? 'cr.avail' : 'cr.lost'), ''],
      ];
    case 'dieselA':
    case 'dieselB': {
      const o = id === 'dieselA' ? 0 : 2;
      return [
        [`D${o + 1}`, dState(f.elec.diesel[o], f.elec.dieselFail[o]), ''],
        [`D${o + 2}`, dState(f.elec.diesel[o + 1], f.elec.dieselFail[o + 1]), ''],
      ];
    }
    case 'controlRoom':
    case 'controlBuilding':
      return [
        [t('trend.power'), fmt(re.powerPct, 1), '%'],
        [t('trend.el'), fmt(f.turbine.genPowerMW, 0), 'MW'],
      ];
    default:
      return [];
  }
}
