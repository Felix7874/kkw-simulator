import { h, setText, setClass } from '../../dom';
import { t, fmt } from '../../../app/i18n';
import { BANK_IDS, RODS, type BankId } from '../../../sim/core/coreLayout';
import type { SimFrame } from '../../../sim/frame';
import type { BoronMode } from '../../../sim/state';
import { CoreMap } from '../coreMap';
import { Readout, Segmented, HoldButton, Stepper, GuardedButton, Switch, Lamp, box, row, level } from '../widgets';
import type { LsContext, Page } from './page';

type BankSel = BankId | 'rod';

/** Reaktor: Kernbelegungsbild, Steuerstäbe (Bank/Gruppe/Einzelstab), Borsäure, Reaktivitätsbilanz, Reaktorschutz */
export class ReactorPage implements Page {
  readonly id = 'reactor';
  readonly el: HTMLElement;
  private map: CoreMap;
  private mapMode: Segmented<'power' | 'rods'>;
  private axCanvas: HTMLCanvasElement;
  private ro: Record<string, Readout> = {};
  private rodAuto: Segmented<'auto' | 'manual'>;
  private lAuto: Segmented<'auto' | 'manual'>;
  private bankSel: Segmented<BankSel>;
  private sel: BankSel = 'D';
  private selRod = 0;
  private selLbl: HTMLElement;
  private bankBars = new Map<BankId, { fill: HTMLElement; v: HTMLElement }>();
  private boronMode: Segmented<BoronMode>;
  private boronRate: Stepper;
  private boronTarget: Stepper;
  private rate = 3;
  private target = 1300;
  private tripState: HTMLElement;
  private lpb: Switch;
  private moving: HTMLElement;
  private latch = false;
  private latchSw: Switch;
  private seqSw: Switch;
  private blockLamp: Lamp;

  constructor(ctx: LsContext) {
    this.map = new CoreMap((rod) => {
      this.selRod = rod;
      this.sel = 'rod';
      this.bankSel.update('rod');
      this.updateSelLabel();
    });
    this.mapMode = new Segmented(
      [
        { value: 'power', labelKey: 'ls.map.power' },
        { value: 'rods', labelKey: 'ls.map.rods' },
      ],
      (v) => {
        this.map.mode = v;
        this.mapMode.update(v);
        this.map.draw();
      },
      { small: true },
    );
    this.mapMode.update('power');
    this.axCanvas = h('canvas', { class: 'ax-canvas', width: 240, height: 220 });
    const R = (k: string, lbl: string, unit: string, d = 0): Readout => (this.ro[k] = new Readout(lbl, unit, d, { small: true }));

    // Steuerstäbe
    const send = ctx.send;
    this.rodAuto = new Segmented(
      [
        { value: 'manual', labelKey: 'ls.manual' },
        { value: 'auto', labelKey: 'ls.auto' },
      ],
      (v) => send({ type: 'rodAuto', on: v === 'auto' }),
    );
    this.lAuto = new Segmented(
      [
        { value: 'manual', labelKey: 'ls.manual' },
        { value: 'auto', labelKey: 'ls.auto' },
      ],
      (v) => send({ type: 'lAuto', on: v === 'auto' }),
    );
    const opts = [...BANK_IDS.map((b) => ({ value: b as BankSel, labelKey: `ls.bank.${b}` })), { value: 'rod' as BankSel, labelKey: 'ls.bank.rod' }];
    this.bankSel = new Segmented(opts, (v) => {
      this.sel = v;
      this.bankSel.update(v);
      this.updateSelLabel();
    });
    this.bankSel.update('D');
    this.selLbl = h('div', { class: 'ls-note' });
    this.updateSelLabel();
    const move = (dir: number): void => send({ type: 'rodMove', bank: this.sel, dir, rod: this.sel === 'rod' ? this.selRod : undefined });
    const stop = (): void => send({ type: 'rodMove', bank: 'none', dir: 0 });
    // Selbsthaltung: Loslassen stoppt nicht, die Bank fährt bis zur Endlage oder bis STOPP
    const release = (): void => {
      if (!this.latch) stop();
    };
    const outBtn = new HoldButton(`▲ ${t('ls.rodOut')}`, () => move(-1), release, { cls: 'hold-out', title: t('ls.holdHint') });
    const inBtn = new HoldButton(`▼ ${t('ls.rodIn')}`, () => move(1), release, { cls: 'hold-in', title: t('ls.holdHint') });
    const stopBtn = h('button', { class: 'ls-btn', 'data-i18n': 'ls.rodStop', title: t('ls.rodStop'), onclick: stop }, t('ls.rodStop'));
    this.latchSw = new Switch('ls.rodLatch', (on) => {
      this.latch = on;
      this.latchSw.update(on);
      if (!on) stop();
    });
    this.seqSw = new Switch('ls.rodSeq', (on) => send({ type: 'rodSeq', on }));
    this.blockLamp = new Lamp('ls.rodBlock');
    this.moving = h('span', { class: 'ls-move' });
    const bars = h('div', { class: 'bank-bars' });
    for (const b of BANK_IDS) {
      const fill = h('div', { class: 'bb-fill' });
      const v = h('span', { class: 'bb-v' }, '—');
      bars.append(h('div', { class: 'bb' }, h('div', { class: 'bb-track' }, fill), h('span', { class: 'bb-l' }, b), v));
      this.bankBars.set(b, { fill, v });
    }

    // Bor
    this.boronMode = new Segmented(
      [
        { value: 'auto', labelKey: 'ls.boron.auto' },
        { value: 'borate', labelKey: 'ls.boron.borate' },
        { value: 'dilute', labelKey: 'ls.boron.dilute' },
      ],
      (v) => send({ type: 'boron', mode: v, rate: this.rate, target: this.target }),
    );
    this.boronRate = new Stepper('ls.boron.rate', 'kg/s', 0.5, 0.5, 15, (v) => (this.rate = v), 1);
    this.boronTarget = new Stepper('ls.boron.target', 'ppm', 10, 0, 3000, (v) => (this.target = v), 0);
    this.boronRate.update(this.rate);

    // Schutz
    const trip = new GuardedButton('ls.scram', () => send({ type: 'trip' }), { cls: 'big danger' });
    const reset = h('button', { class: 'ls-btn', 'data-i18n': 'ls.tripReset', onclick: () => send({ type: 'resetTrip' }) }, t('ls.tripReset'));
    this.lpb = new Switch('ls.lowPowerBypass', (on) => send({ type: 'lowPowerBypass', on }), { guarded: true });
    this.tripState = h('div', { class: 'trip-state' });

    this.el = h(
      'div',
      { class: 'ls-page ls-grid-3' },
      h(
        'div',
        { class: 'ls-col' },
        box('ls.box.coreMap', row(this.mapMode.el, h('span', { class: 'ls-note', 'data-i18n': 'ls.mapHint' }, t('ls.mapHint'))), this.map.el, legendBar()),
        box('ls.box.axial', h('div', { class: 'ax-wrap' }, this.axCanvas, h('div', { class: 'ls-ro-col' }, R('ao', 'ls.ao', '%', 1).el, R('fq', 'ls.fq', '', 2).el, R('fdh', 'ls.fdh', '', 2).el, R('tilt', 'ls.tilt', '%', 1).el))),
      ),
      h(
        'div',
        { class: 'ls-col' },
        box(
          'ls.box.rods',
          row(h('span', { class: 'ls-k', 'data-i18n': 'ls.rodAutoD' }, t('ls.rodAutoD')), this.rodAuto.el),
          row(h('span', { class: 'ls-k', 'data-i18n': 'ls.rodAutoL' }, t('ls.rodAutoL')), this.lAuto.el),
          h('div', { class: 'ls-k', 'data-i18n': 'ls.bankSelect' }, t('ls.bankSelect')),
          this.bankSel.el,
          this.selLbl,
          row(outBtn.el, inBtn.el, stopBtn, this.moving),
          row(this.latchSw.el, this.blockLamp.el),
          this.seqSw.el,
          bars,
          h('div', { class: 'ls-note', 'data-i18n': 'ls.rodNote' }, t('ls.rodNote')),
        ),
        box(
          'ls.box.boron',
          row(R('boron', 'ls.boronConc', 'ppm', 0).el, R('makeup', 'ls.makeup', 'kg/s', 1).el),
          this.boronMode.el,
          this.boronRate.el,
          this.boronTarget.el,
          h('div', { class: 'ls-note', 'data-i18n': 'ls.boronNote' }, t('ls.boronNote')),
        ),
      ),
      h(
        'div',
        { class: 'ls-col' },
        box(
          'ls.box.reactivity',
          h(
            'div',
            { class: 'ls-ro-col' },
            R('rhoRods', 'ls.rho.rods', 'pcm').el,
            R('rhoBoron', 'ls.rho.boron', 'pcm').el,
            R('rhoDoppler', 'ls.rho.doppler', 'pcm').el,
            R('rhoMod', 'ls.rho.mod', 'pcm').el,
            R('rhoXe', 'ls.rho.xe', 'pcm').el,
            R('rhoSm', 'ls.rho.sm', 'pcm').el,
            R('rhoBu', 'ls.rho.burnup', 'pcm').el,
            R('rhoExcess', 'ls.rho.excess', 'pcm').el,
            R('rho', 'ls.rho.total', 'pcm', 1).el,
          ),
        ),
        box(
          'ls.box.kinetics',
          h(
            'div',
            { class: 'ls-ro-col' },
            R('power', 'ls.neutronPower', '%', 2).el,
            R('pth', 'ls.thermalPower', 'MW', 0).el,
            R('decay', 'ls.decayHeat', 'MW', 1).el,
            R('period', 'ls.period', 's', 0).el,
            R('sur', 'ls.sur', 'dpm', 2).el,
            R('tfuel', 'ls.tFuelMax', '°C', 0).el,
            R('tclad', 'ls.tCladMax', '°C', 0).el,
            R('dnbr', 'ls.mdnbr', '', 2).el,
            R('burnup', 'ls.burnup', 'MWd/t', 0).el,
          ),
        ),
        box('ls.box.protection', this.tripState, row(trip.el, reset), this.lpb.el),
      ),
    );
  }

  private updateSelLabel(): void {
    setText(this.selLbl, this.sel === 'rod' ? `${t('ls.selectedRod')}: ${RODS[this.selRod].name}` : `${t('ls.selectedBank')}: ${t(`ls.bank.${this.sel}`)}`);
    this.map.selectedRod = this.sel === 'rod' ? this.selRod : -1;
  }

  update(f: SimFrame): void {
    const r = f.reactor;
    this.map.update(f);
    this.drawAxial(r.axPower);
    const ro = this.ro;
    ro.ao.update(r.ao, level(Math.abs(r.ao), { hi: 10 }));
    ro.fq.update(r.fq, level(r.fq, { hi: 2.4 }));
    ro.fdh.update(r.fdh, level(r.fdh, { hi: 1.65 }));
    ro.tilt.update(quadTilt(r.radPower) * 100, level(quadTilt(r.radPower), { hi: 0.02 }));
    this.rodAuto.update(f.ctrl.rodAuto ? 'auto' : 'manual');
    this.lAuto.update(f.ctrl.lAuto ? 'auto' : 'manual');
    for (const b of BANK_IDS) {
      const bb = this.bankBars.get(b)!;
      const v = r.banks[b];
      bb.fill.style.height = `${(v * 100).toFixed(1)}%`;
      setText(bb.v, fmt(v * 100, 0));
    }
    const mv = f.ctrl.rodSpeed;
    setText(this.moving, mv > 0 ? `▼ ${t('ls.moving')}` : mv < 0 ? `▲ ${t('ls.moving')}` : '');
    this.seqSw.update(f.ctrl.rodSeq);
    this.blockLamp.update(f.ctrl.rodBlock, 'warn');
    ro.boron.update(r.boronPpm);
    ro.makeup.update(f.ctrl.boronMode === 'auto' ? 0 : f.ctrl.boronRate);
    this.boronMode.update(f.ctrl.boronMode);
    this.boronTarget.update(f.ctrl.boronMode === 'auto' ? Math.round(r.boronPpm) : f.ctrl.boronTarget);
    if (f.ctrl.boronMode === 'auto') this.target = Math.round(r.boronPpm);
    ro.rhoRods.update(r.rhoRods);
    ro.rhoBoron.update(r.rhoBoron);
    ro.rhoDoppler.update(r.rhoDoppler);
    ro.rhoMod.update(r.rhoMod);
    ro.rhoXe.update(r.rhoXe);
    ro.rhoSm.update(r.rhoSm);
    ro.rhoBu.update(r.rhoBurnup);
    ro.rhoExcess.update(r.rho - (r.rhoRods + r.rhoBoron + r.rhoDoppler + r.rhoMod + r.rhoXe + r.rhoSm + r.rhoBurnup));
    ro.rho.update(r.rho, level(r.rho, { hi: 100, hiHi: 500 }));
    ro.power.update(r.powerPct, level(r.powerPct, { hi: 103, hiHi: 109 }), r.powerPct < 1 ? 4 : 2);
    ro.pth.update(r.thermalMW);
    ro.decay.update(r.decayMW);
    if (!Number.isFinite(r.periodS) || Math.abs(r.periodS) > 9999) ro.period.text('∞');
    else ro.period.update(r.periodS, r.periodS > 0 && r.periodS < 20 ? 'alarm' : 'ok');
    ro.sur.update(r.sur);
    ro.tfuel.update(r.tFuelMax, level(r.tFuelMax, { hi: 1800, hiHi: 2400 }));
    ro.tclad.update(r.tCladMax, level(r.tCladMax, { hi: 400, hiHi: 1000 }));
    ro.dnbr.update(Math.min(r.mdnbr, 99), level(r.mdnbr, { lo: 1.6, loLo: 1.3 }));
    ro.burnup.update(r.burnup);
    setClass(this.tripState, 'tripped', r.trip);
    setText(this.tripState, r.trip ? `${t('ls.tripped')}: ${t(`cause.${r.tripCause}`)}` : r.stew ? t('ls.stewActive') : t('ls.notTripped'));
    this.lpb.update(f.prot.lowPowerBypass);
  }

  private drawAxial(ax: number[]): void {
    const c = this.axCanvas;
    const g = c.getContext('2d');
    if (!g) return;
    const W = c.width;
    const H = c.height;
    g.fillStyle = '#0f151c';
    g.fillRect(0, 0, W, H);
    const n = ax.length;
    const bh = (H - 20) / n;
    const max = 2;
    g.strokeStyle = 'rgba(160,190,220,0.15)';
    g.beginPath();
    for (let v = 0.5; v <= max; v += 0.5) {
      const x = 30 + ((W - 40) * v) / max;
      g.moveTo(x, 4);
      g.lineTo(x, H - 16);
    }
    g.stroke();
    g.font = '10px DejaVu Sans Mono, monospace';
    g.fillStyle = 'rgba(190,210,230,0.7)';
    g.textAlign = 'center';
    for (let v = 0.5; v <= max; v += 0.5) g.fillText(v.toFixed(1), 30 + ((W - 40) * v) / max, H - 4);
    for (let j = 0; j < n; j++) {
      const y = 4 + (n - 1 - j) * bh; // oben = Kernoberkante
      const v = ax[j];
      g.fillStyle = v > 1.4 ? '#e0703a' : '#5aa0d8';
      g.fillRect(30, y + 1, ((W - 40) * v) / max, bh - 2);
    }
    g.textAlign = 'right';
    g.fillText(t('ls.top'), 27, 12);
    g.fillText(t('ls.bottom'), 27, H - 20);
  }

  relabel(): void {
    this.updateSelLabel();
  }
}

function legendBar(): HTMLElement {
  return h('div', { class: 'cm-legend' }, h('span', {}, '0,3'), h('i'), h('span', {}, '1,5'), h('span', { class: 'ls-note', 'data-i18n': 'ls.mapLegend' }, t('ls.mapLegend')));
}

import { ASSEMBLIES } from '../../../sim/core/coreLayout';
function quadTilt(rad: ArrayLike<number>): number {
  const q = [0, 0, 0, 0];
  const n = [0, 0, 0, 0];
  for (const a of ASSEMBLIES) {
    if (a.dx === 0 || a.dy === 0) continue;
    q[a.quadrant] += rad[a.index];
    n[a.quadrant]++;
  }
  const m = q.reduce((s, v, i) => s + v / n[i], 0) / 4;
  return Math.max(...q.map((v, i) => v / n[i] / m - 1));
}
