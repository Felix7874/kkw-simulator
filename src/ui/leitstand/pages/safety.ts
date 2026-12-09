import { h, svg, setText, setClass } from '../../dom';
import { t, fmt } from '../../../app/i18n';
import type { SimFrame } from '../../../sim/frame';
import { Readout, Segmented, GuardedButton, Switch, Positioner, Lamp, box, row, level, type Level } from '../widgets';
import type { LsContext, Page } from './page';

type Mode = '0' | '1' | '2';

/** wissenschaftliche Kurzform für relative Aktivitäten (z. B. 3,2e-5) */
function sci(v: number): string {
  if (!(v > 0)) return '0';
  if (v >= 0.01) return fmt(v, 3);
  const e = Math.floor(Math.log10(v));
  return `${fmt(v / 10 ** e, 1)}e${e}`;
}

/**
 * Notkühlung & Sicherheitsbehälter (M6):
 * Übersichtsfließbild (Druckspeicher, Flutbehälter, HD-/ND-Einspeisung, Sumpf, Venting),
 * vier Stränge mit Druckspeicher-Absperrung und Pumpen-Wahlschaltern (AUTO/AUS/EIN),
 * gemeinsame Bedienung (Notkühlsignal rücksetzen, Teilabfahren, mobile DE-Bespeisung, Venting)
 * und Überwachung von Inventar, Sicherheitsbehälter, Wasserstoff und (qualitativer) Aktivität.
 */
export class SafetyPage implements Page {
  readonly id = 'safety';
  readonly el: HTMLElement;
  private ro: Record<string, Readout> = {};
  private trains: {
    ro: Record<string, Readout>;
    acc: Switch;
    hp: Segmented<Mode>;
    lp: Segmented<Mode>;
    repair: HTMLButtonElement;
  }[] = [];
  private siLamp = new Lamp('ls.siActive');
  private isoLamp = new Lamp('ls.contIsolated');
  private sumpLamp = new Lamp('ls.sumpMode');
  private prtLamp = new Lamp('ls.prtRupture');
  private cooldown: Switch;
  private mobile: Switch;
  private vent: Positioner;
  // Fließbild
  private mimic: SVGSVGElement;
  private m: Record<string, SVGElement> = {};
  private mAcc: { fill: SVGRectElement; flow: SVGElement; pipe: SVGElement }[] = [];
  private mHp: SVGElement[] = [];
  private mLp: SVGElement[] = [];
  private mTxt: Record<string, SVGTextElement> = {};

  constructor(ctx: LsContext) {
    const send = ctx.send;
    this.mimic = this.buildMimic();
    const cols: HTMLElement[] = [];
    const modes = (kind: 'hp' | 'lp', k: number): Segmented<Mode> =>
      new Segmented<Mode>(
        [
          { value: '1', labelKey: 'ls.off' },
          { value: '0', labelKey: 'ls.auto' },
          { value: '2', labelKey: 'ls.on' },
        ],
        (v) => send({ type: 'eccsPump', kind, train: k, mode: Number(v) as 0 | 1 | 2 }),
        { small: true, title: t('ls.pumpModeHint') },
      );
    for (let k = 0; k < 4; k++) {
      const ro: Record<string, Readout> = {};
      const R = (key: string, lbl: string, unit: string, d = 1): Readout => (ro[key] = new Readout(lbl, unit, d, { small: true }));
      const acc = new Switch('ls.accValve', (on) => send({ type: 'accIso', loop: k, iso: !on }), { onKey: 'ls.open', offKey: 'ls.closed', guarded: true });
      const hp = modes('hp', k);
      const lp = modes('lp', k);
      const repair = h('button', { class: 'ls-btn', 'data-i18n': 'ls.dieselRepair', onclick: () => send({ type: 'dieselRepair', train: k }) }, t('ls.dieselRepair'));
      this.trains.push({ ro, acc, hp, lp, repair });
      cols.push(
        box(
          `ls.train${k + 1}`,
          h('div', { class: 'ls-k', 'data-i18n': 'ls.accumulator' }, t('ls.accumulator')),
          h('div', { class: 'ls-ro-col' }, R('accPct', 'ls.accLevel', '%', 0).el, R('accBar', 'ls.accPressure', 'bar').el, R('accFlow', 'ls.flow', 'kg/s', 0).el),
          acc.el,
          R('hp', 'ls.hpPump', '').el,
          hp.el,
          R('lp', 'ls.lpPump', '').el,
          lp.el,
          R('dg', 'ls.diesel', '').el,
          R('efwDg', 'ls.efwDiesel', '').el,
          repair,
        ),
      );
    }
    const R = (key: string, lbl: string, unit: string, d = 1): Readout => (this.ro[key] = new Readout(lbl, unit, d, { small: true }));
    const siReset = new GuardedButton('ls.siReset', () => send({ type: 'siReset' }), { title: t('ls.siResetHint') });
    this.cooldown = new Switch('ls.cooldown', (on) => send({ type: 'cooldown', on }));
    this.mobile = new Switch('ls.mobileFeed', (on) => send({ type: 'mobileFeed', on }));
    this.vent = new Positioner('ls.ventValve', (v) => send({ type: 'vent', value: v }));
    this.el = h(
      'div',
      { class: 'ls-page' },
      box('ls.box.eccsMimic', this.mimic as unknown as HTMLElement),
      h('div', { class: 'ls-grid-4' }, ...cols),
      h(
        'div',
        { class: 'ls-grid-3' },
        box(
          'ls.box.eccs',
          row(this.siLamp.el, this.sumpLamp.el),
          siReset.el,
          h('div', { class: 'ls-ro-col' }, R('hpTot', 'ls.hpTotal', 'kg/s', 0).el, R('lpTot', 'ls.lpTotal', 'kg/s', 0).el, R('fwst', 'ls.fwstLevel', '%', 0).el, R('rhr', 'ls.rhrPower', 'MW', 1).el),
          this.cooldown.el,
          R('cdT', 'ls.cooldownT', '°C', 0).el,
          this.mobile.el,
          R('mob', 'ls.mobileFlow', 'kg/s', 1).el,
          h('div', { class: 'ls-note', 'data-i18n': 'ls.eccsNote' }, t('ls.eccsNote')),
        ),
        box(
          'ls.box.inventory',
          h(
            'div',
            { class: 'ls-ro-col' },
            R('vessel', 'ls.vesselLevel', '%', 0).el,
            R('void', 'ls.coreVoid', '%', 0).el,
            R('subcool', 'ls.subcool', 'K', 1).el,
            R('clad', 'ls.cladMax', '°C', 0).el,
            R('leak', 'ls.breakFlow', 'kg/s', 1).el,
            R('tube', 'ls.tubeLeak', 'kg/s', 1).el,
            R('sgAct', 'ls.sgActivity', '', 0).el,
          ),
          this.prtLamp.el,
        ),
        box(
          'ls.box.cont',
          this.isoLamp.el,
          h(
            'div',
            { class: 'ls-ro-col' },
            R('cp', 'ls.contPressure', 'bar', 2).el,
            R('cT', 'ls.contTemp', '°C', 0).el,
            R('cWall', 'ls.contWall', '°C', 0).el,
            R('h2', 'ls.h2Conc', 'Vol-%', 2).el,
            R('h2kg', 'ls.h2Mass', 'kg', 0).el,
            R('sump', 'ls.sumpVolume', 'm³', 0).el,
            R('act', 'ls.contActivity', '', 0).el,
            R('doseIn', 'ls.doseIn', 'mSv/h', 3).el,
            R('doseF', 'ls.doseFence', 'mSv/h', 4).el,
          ),
          this.vent.el,
          R('ventW', 'ls.ventFlow', 'kg/s', 1).el,
          h('div', { class: 'ls-note', 'data-i18n': 'ls.contNote' }, t('ls.contNote')),
        ),
      ),
    );
  }

  /** vereinfachtes Fließbild: SB (Kugel), RDB, 4 Druckspeicher, Flutbehälter, HD/ND-Pumpen, Sumpf, Venting */
  private buildMimic(): SVGSVGElement {
    const s = svg('svg', { viewBox: '0 0 1000 330', class: 'mimic sf-mimic' });
    const add = <T extends SVGElement>(el: T, key?: string): T => {
      s.append(el);
      if (key) this.m[key] = el;
      return el;
    };
    const lbl = (x: number, y: number, key: string, anchor = 'middle'): void => {
      add(svg('text', { x, y, class: 'mm-l mm-l-s', 'text-anchor': anchor, 'data-i18n': key }, t(key)));
    };
    const val = (x: number, y: number, key: string, anchor = 'middle'): void => {
      this.mTxt[key] = add(svg('text', { x, y, class: 'mm-v mm-v-s', 'text-anchor': anchor }, '—'));
    };
    const cx = 560;
    const cy = 165;
    // Sicherheitsbehälter (Stahlkugel)
    add(svg('circle', { cx, cy, r: 150, class: 'sf-shell' }), 'shell');
    lbl(cx + 100, 14, 'ls.mm.containment', 'start');
    // Sumpf
    add(svg('path', { d: `M${cx - 95},${cy + 115} L${cx + 95},${cy + 115}`, class: 'sf-floor' }));
    add(svg('path', { d: `M${cx - 55},${cy + 115} L${cx - 55},${cy + 138} L${cx + 55},${cy + 138} L${cx + 55},${cy + 115}`, class: 'sf-floor' }));
    add(svg('rect', { x: cx - 54, y: cy + 138, width: 108, height: 0, class: 'mm-water' }), 'sumpW');
    lbl(cx + 75, cy + 108, 'ls.mm.sump');
    // Leitungen: Einspeisung in die kalten Stränge (Ringleitung um den RDB)
    add(svg('path', { d: `M${cx - 130},${cy + 30} L${cx - 22},${cy + 30}`, class: 'mm-pipe cold' }), 'injPipe');
    add(svg('path', { d: `M${cx - 130},${cy + 30} L${cx - 22},${cy + 30}`, class: 'mm-flow' }), 'injFlow');
    // RDB
    add(svg('rect', { x: cx - 22, y: cy - 70, width: 44, height: 140, rx: 20, class: 'mm-vessel' }));
    const clip = svg('clipPath', { id: 'sf-rpv-clip' });
    clip.append(svg('rect', { x: cx - 21, y: cy - 69, width: 42, height: 138, rx: 19 }));
    s.append(clip);
    add(svg('rect', { x: cx - 22, y: cy - 70, width: 44, height: 140, class: 'mm-water', 'clip-path': 'url(#sf-rpv-clip)' }), 'rpvW');
    add(svg('rect', { x: cx - 13, y: cy - 5, width: 26, height: 55, class: 'mm-core', fill: '#3a4048' }), 'core');
    lbl(cx, cy - 78, 'ls.mm.rpv');
    val(cx + 30, cy - 50, 'vessel', 'start');
    // Leck (Strahl) am kalten Strang
    add(svg('path', { d: `M${cx + 22},${cy + 30} L${cx + 60},${cy + 30}`, class: 'mm-pipe cold' }));
    add(svg('path', { d: `M${cx + 60},${cy + 30} l26,-14 M${cx + 60},${cy + 30} l30,0 M${cx + 60},${cy + 30} l26,14`, class: 'sf-jet' }), 'jet');
    val(cx + 95, cy + 55, 'leak', 'start');
    // Druckspeicher (4) im SB
    for (let k = 0; k < 4; k++) {
      const x = cx - 110 + k * 28 + (k > 1 ? 136 : 0);
      const y = cy - 105;
      add(svg('rect', { x: x - 9, y, width: 18, height: 50, rx: 8, class: 'mm-vessel' }));
      const fill = add(svg('rect', { x: x - 8, y: y + 1, width: 16, height: 48, rx: 7, class: 'mm-water' })) as SVGRectElement;
      const d = k < 2 ? `M${x},${y + 50} L${x},${cy + 30}` : `M${x},${y + 50} L${x},${cy + 5} L${cx + 22},${cy + 5}`;
      const pipe = add(svg('path', { d, class: 'mm-pipe cold sf-thin' }));
      const flow = add(svg('path', { d, class: 'mm-flow' }));
      this.mAcc.push({ fill, flow, pipe });
    }
    lbl(cx, cy - 103, 'ls.mm.acc');
    // Flutbehälter (Ringraum, außerhalb Stahlkugel)
    add(svg('rect', { x: 60, y: 70, width: 70, height: 110, rx: 6, class: 'mm-vessel' }));
    add(svg('rect', { x: 61, y: 71, width: 68, height: 108, rx: 5, class: 'mm-water' }), 'fwstW');
    lbl(95, 62, 'ls.mm.fwst');
    val(95, 196, 'fwst');
    // HD- und ND-Pumpen (je 4)
    const pumpRow = (y: number, list: SVGElement[], key: string): void => {
      for (let k = 0; k < 4; k++) {
        const x = 200 + k * 34;
        list.push(add(svg('circle', { cx: x, cy: y, r: 11, class: 'mm-pump' })));
        add(svg('text', { x, y: y + 4, class: 'mm-sym mm-sym-s', 'text-anchor': 'middle' }, String(k + 1)));
      }
      lbl(180, y + 4, key, 'end');
    };
    // Saugleitung Flutbehälter → Pumpen, Druckleitung → SB
    add(svg('path', { d: 'M130,150 L180,150 L180,95 L330,95 L330,195', class: 'mm-pipe cold sf-thin' }));
    add(svg('path', { d: 'M180,150 L180,235 L330,235 L330,195 L430,195', class: 'mm-pipe cold sf-thin' }));
    add(svg('path', { d: 'M330,95 L330,195 L430,195', class: 'mm-flow' }), 'hpFlow');
    add(svg('path', { d: 'M330,235 L330,195 L430,195', class: 'mm-flow' }), 'lpFlow');
    // Sumpfansaugung → ND
    add(svg('path', { d: `M${cx - 40},${cy + 138} L${cx - 40},${cy + 158} L250,${cy + 158} L250,247`, class: 'mm-pipe cold sf-thin sf-sumpline' }), 'sumpPipe');
    add(svg('path', { d: `M${cx - 40},${cy + 138} L${cx - 40},${cy + 158} L250,${cy + 158} L250,247`, class: 'mm-flow' }), 'sumpFlow');
    pumpRow(95, this.mHp, 'ls.mm.hp');
    pumpRow(235, this.mLp, 'ls.mm.lp');
    val(265, 78, 'hp');
    val(265, 270, 'lp');
    // Nachkühler
    add(svg('rect', { x: 345, y: 222, width: 40, height: 26, rx: 4, class: 'mm-machine' }), 'rhr');
    lbl(365, 262, 'ls.mm.rhr');
    // Venting (gefilterte Druckentlastung) → Kamin
    add(svg('path', { d: `M${cx + 106},${cy - 106} L800,60 L880,60 L880,25`, class: 'mm-pipe steam sf-thin' }));
    add(svg('path', { d: `M${cx + 106},${cy - 106} L800,60 L880,60 L880,25`, class: 'mm-flow' }), 'ventFlow');
    add(svg('path', { d: 'M760,52 l14,8 l-14,8 z M788,52 l-14,8 l14,8 z', class: 'mm-valve' }), 'ventValve');
    add(svg('rect', { x: 820, y: 46, width: 40, height: 28, rx: 4, class: 'mm-machine' }));
    lbl(840, 88, 'ls.mm.filter');
    lbl(880, 18, 'ls.mm.stack');
    // Messwerte SB
    lbl(800, 150, 'ls.mm.contP', 'start');
    val(800, 166, 'cp', 'start');
    lbl(800, 192, 'ls.mm.contT', 'start');
    val(800, 208, 'cT', 'start');
    lbl(800, 234, 'ls.mm.h2', 'start');
    val(800, 250, 'h2', 'start');
    return s;
  }

  update(f: SimFrame): void {
    const e = f.eccs;
    const c = f.cont;
    const r = f.rcs;
    const el = f.elec;
    for (let k = 0; k < 4; k++) {
      const tr = this.trains[k];
      tr.ro.accPct.update(e.accPct[k]);
      tr.ro.accBar.update(e.accBar[k]);
      tr.ro.accFlow.update(e.accFlow[k]);
      tr.acc.update(!e.accIso[k]);
      const pump = (ro: Readout, run: boolean, fail: boolean): void => {
        ro.text(fail ? t('ls.dg.fail') : run ? t('ls.pumpRunning') : t('ls.pumpStopped'), fail ? 'alarm' : 'ok');
        setClass(ro.el, 'on', run && !fail);
      };
      pump(tr.ro.hp, e.hpRun[k], e.hpFail[k]);
      pump(tr.ro.lp, e.lpRun[k], e.lpFail[k]);
      tr.hp.update(String(e.hpMode[k]) as Mode);
      tr.lp.update(String(e.lpMode[k]) as Mode);
      const dgSt = el.dieselFail[k] ? t('ls.dg.fail') : el.diesel[k] === 2 ? t('ls.dg.running') : el.diesel[k] === 1 ? t('ls.dg.starting') : t('ls.dg.off');
      tr.ro.dg.text(dgSt, el.dieselFail[k] ? 'alarm' : 'ok');
      tr.ro.efwDg.text(e.efwDieselFail[k] ? t('ls.dg.fail') : t('ls.dg.off'), e.efwDieselFail[k] ? 'alarm' : 'ok');
      const canRepair = el.dieselFail[k] && el.dieselRepairIn === 0;
      tr.repair.style.display = el.dieselFail[k] ? '' : 'none';
      tr.repair.disabled = !canRepair;
      tr.repair.title = canRepair ? '' : t('ls.dieselRepairIn', { m: Math.ceil(el.dieselRepairIn / 60) });
    }
    this.siLamp.update(e.si, 'alarm');
    this.sumpLamp.update(e.sump, 'warn');
    this.ro.hpTot.update(e.hpFlow);
    this.ro.lpTot.update(e.lpFlow);
    this.ro.fwst.update(e.fwstPct, level(e.fwstPct, { lo: 20, loLo: 5 }));
    this.ro.rhr.update(e.rhrMW);
    this.cooldown.update(e.cooldown);
    if (e.cooldown) this.ro.cdT.update(e.cooldownT);
    else this.ro.cdT.text('—');
    this.mobile.update(e.mobileFeed);
    this.ro.mob.update(e.mobileFlow);
    this.ro.vessel.update(r.vesselLevel, level(r.vesselLevel, { lo: 95, loLo: 70 }));
    this.ro.void.update(r.coreVoid * 100, level(r.coreVoid * 100, { hi: 5, hiHi: 50 }));
    this.ro.subcool.update(r.subcool, level(r.subcool, { lo: 15, loLo: 5 }));
    this.ro.clad.update(f.reactor.tCladMax, level(f.reactor.tCladMax, { hi: 400, hiHi: 1000 }));
    this.ro.leak.update(r.breakFlow, r.breakFlow > 0.5 ? 'alarm' : 'ok');
    this.ro.tube.update(r.tubeLeak, r.tubeLeak > 0.5 ? 'alarm' : 'ok');
    const sgAct = Math.max(...f.sg.map((g) => g.activity));
    this.ro.sgAct.text(sci(sgAct), sgAct > 1e-4 ? 'alarm' : 'ok');
    this.prtLamp.update(r.prtRupture, 'alarm');
    this.isoLamp.update(c.isolated, 'warn');
    this.ro.cp.update(c.pBar, level(c.pBar, { hi: 1.3, hiHi: 6.3 }));
    this.ro.cT.update(c.T, level(c.T, { hi: 60, hiHi: 120 }));
    this.ro.cWall.update(c.tWall);
    this.ro.h2.update(c.h2Pct, level(c.h2Pct, { hi: 2, hiHi: 4 }));
    this.ro.h2kg.update(c.h2Kg);
    this.ro.sump.update(c.sumpM3);
    this.ro.act.text(sci(c.activity), c.activity > 1e-3 ? 'alarm' : c.activity > 1e-6 ? 'warn' : 'ok');
    const dl: Level = c.doseIn > 1 ? 'alarm' : c.doseIn > 0.05 ? 'warn' : 'ok';
    this.ro.doseIn.update(c.doseIn, dl, c.doseIn >= 10 ? 0 : c.doseIn >= 1 ? 1 : 3);
    this.ro.doseF.update(c.doseFence, c.doseFence > 0.01 ? 'alarm' : 'ok', c.doseFence >= 1 ? 1 : 4);
    this.vent.update(c.vent);
    this.ro.ventW.update(c.ventFlow);
    this.updateMimic(f);
  }

  private updateMimic(f: SimFrame): void {
    const e = f.eccs;
    const c = f.cont;
    const r = f.rcs;
    const m = this.m;
    const show = (el: SVGElement, on: boolean): void => {
      el.style.display = on ? '' : 'none';
    };
    // Füllstände
    const fillRect = (el: SVGElement, y0: number, hgt: number, frac: number): void => {
      const fr = Math.max(0, Math.min(1, frac));
      el.setAttribute('y', String(y0 + hgt * (1 - fr)));
      el.setAttribute('height', String(hgt * fr));
    };
    fillRect(m.rpvW, 95, 140, r.vesselLevel / 100);
    fillRect(m.fwstW, 71, 108, e.fwstPct / 100);
    // Sumpfgrube (Anzeige bis ≈ 1500 m³ Wasser)
    fillRect(m.sumpW, 280, 23, c.sumpM3 / 1500);
    for (let k = 0; k < 4; k++) {
      const a = this.mAcc[k];
      fillRect(a.fill, 61, 48, e.accPct[k] / 100);
      show(a.flow, e.accFlow[k] > 1);
      setClass(a.pipe, 'iso', e.accIso[k]);
      setClass(this.mHp[k], 'on', e.hpRun[k]);
      setClass(this.mHp[k], 'fault', e.hpFail[k]);
      setClass(this.mLp[k], 'on', e.lpRun[k]);
      setClass(this.mLp[k], 'fault', e.lpFail[k]);
    }
    // Kern: Hüllrohrtemperatur als Farbe
    const tc = f.reactor.tCladMax;
    m.core.setAttribute('fill', tc > 1200 ? '#d04030' : tc > 800 ? '#d07a30' : tc > 450 ? '#b8963a' : '#3a4048');
    show(m.hpFlow, e.hpFlow > 0.5);
    show(m.lpFlow, e.lpFlow > 0.5);
    show(m.injFlow, r.siFlow > 0.5);
    show(m.sumpFlow, e.sump && e.lpFlow > 0.5);
    setClass(m.sumpPipe, 'on', e.sump);
    setClass(m.rhr, 'on', e.rhrMW > 0.1);
    show(m.jet, r.breakFlow > 0.5);
    show(m.ventFlow, c.ventFlow > 0.1);
    setClass(m.ventValve, 'on', c.vent > 0);
    const shellLvl = c.pBar > 6.3 ? 'alarm' : c.pBar > 1.3 ? 'warn' : '';
    setClass(m.shell, 'warn', shellLvl === 'warn');
    setClass(m.shell, 'alarm', shellLvl === 'alarm');
    const T = this.mTxt;
    setText(T.vessel, `${fmt(r.vesselLevel, 0)} %`);
    setText(T.leak, r.breakFlow > 0.5 ? `${t('ls.mm.leak')} ${fmt(r.breakFlow, 0)} kg/s` : '');
    setText(T.fwst, `${fmt(e.fwstPct, 0)} %`);
    setText(T.hp, `${fmt(e.hpFlow, 0)} kg/s`);
    setText(T.lp, `${fmt(e.lpFlow, 0)} kg/s`);
    setText(T.cp, `${fmt(c.pBar, 2)} bar`);
    setText(T.cT, `${fmt(c.T, 0)} °C`);
    setText(T.h2, `${fmt(c.h2Pct, 2)} Vol-%`);
  }
}
