import { svg, setText } from '../dom';
import { fmt, t } from '../../app/i18n';
import type { SimFrame } from '../../sim/frame';

/**
 * Übersichtsfließbild der Anlage (SVG, 1200 × 640):
 * Reaktor, Druckhalter, 4 Dampferzeuger mit HKMP (Sammelschienen-Darstellung heiß/kalt), Frischdampf mit
 * Absperr- und Abblasearmaturen, Turbine/Generator, Umleitstation, Kondensator, Speisewasser, Notspeisung.
 * Symbole sind anklickbar (data-fp → Bedienfenster). Strömung wird über laufende Strichmuster gezeigt.
 */

const SGX = [370, 460, 550, 640];

type Txt = SVGTextElement;

export class Mimic {
  readonly el: SVGSVGElement;
  private texts = new Map<string, Txt>();
  private shapes = new Map<string, SVGElement>();
  private flows: { el: SVGElement; key: string }[] = [];
  private flowSpeed = new Map<string, number>();

  constructor(private onPick: (id: string, anchor: DOMRect) => void) {
    const s = svg('svg', { viewBox: '0 0 1200 640', class: 'mimic', role: 'group', 'aria-label': t('ls.mimicLabel') });
    this.el = s;
    s.addEventListener('click', (e) => {
      const g = (e.target as Element).closest('[data-fp]');
      if (g) this.onPick(g.getAttribute('data-fp')!, (g as SVGGraphicsElement).getBoundingClientRect());
    });
    this.build();
  }

  // ───────── Bausteine ─────────
  private line(pts: [number, number][], cls: string, flowKey?: string): void {
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
    this.el.append(svg('path', { d, class: `mm-pipe ${cls}` }));
    if (flowKey) {
      const f = svg('path', { d, class: `mm-flow ${cls}` });
      this.el.append(f);
      this.flows.push({ el: f, key: flowKey });
    }
  }
  private text(id: string, x: number, y: number, cls = 'mm-v', anchor = 'middle'): Txt {
    const el = svg('text', { x, y, class: cls, 'text-anchor': anchor }, '');
    this.el.append(el);
    this.texts.set(id, el);
    return el;
  }
  private label(key: string, x: number, y: number, anchor = 'middle', cls = 'mm-l'): void {
    this.el.append(svg('text', { x, y, class: cls, 'text-anchor': anchor, 'data-i18n': key }, t(key)));
  }
  private group(fp: string, title: string): SVGGElement {
    const g = svg('g', { class: 'mm-c', 'data-fp': fp, tabindex: 0, role: 'button' });
    g.append(svg('title', {}, title));
    this.el.append(g);
    return g;
  }
  /** Ventilsymbol (Doppeldreieck), horizontal oder vertikal */
  private valve(id: string, x: number, y: number, vertical: boolean, fp: string, title: string): void {
    const g = this.group(fp, title);
    const d = vertical ? `M${x - 7},${y - 9} L${x + 7},${y - 9} L${x - 7},${y + 9} L${x + 7},${y + 9} Z` : `M${x - 9},${y - 7} L${x + 9},${y + 7} L${x + 9},${y - 7} L${x - 9},${y + 7} Z`;
    const p = svg('path', { d, class: 'mm-valve' });
    g.append(svg('rect', { x: x - 12, y: y - 12, width: 24, height: 24, class: 'mm-hit' }), p);
    this.shapes.set(id, p);
  }
  private pump(id: string, x: number, y: number, r: number, fp: string, title: string): void {
    const g = this.group(fp, title);
    const c = svg('circle', { cx: x, cy: y, r, class: 'mm-pump' });
    const tri = svg('path', { d: `M${x - r * 0.45},${y - r * 0.6} L${x + r * 0.7},${y} L${x - r * 0.45},${y + r * 0.6} Z`, class: 'mm-pump-i' });
    g.append(c, tri);
    this.shapes.set(id, c);
  }

  private build(): void {
    const s = this.el;
    // ── Primärkreis ──
    // Sammelschienen heiß / kalt
    this.line([[165, 430], [652, 430]], 'hot', 'primary');
    this.line([[652, 520], [165, 520]], 'cold', 'primary');
    for (let k = 0; k < 4; k++) {
      const x = SGX[k];
      this.line([[x - 12, 430], [x - 12, 368]], 'hot', `loop${k}`);
      this.line([[x + 12, 368], [x + 12, 456]], 'cold', `loop${k}`);
      this.line([[x + 12, 484], [x + 12, 520]], 'cold', `loop${k}`);
    }
    // Reaktordruckbehälter
    const rpv = this.group('reactor', t('mm.reactor'));
    rpv.append(svg('rect', { x: 95, y: 330, width: 70, height: 240, rx: 30, class: 'mm-vessel' }));
    const core = svg('rect', { x: 108, y: 450, width: 44, height: 90, class: 'mm-core' });
    rpv.append(core);
    this.shapes.set('core', core);
    for (let i = 0; i < 5; i++) {
      const x = 113 + i * 8.5;
      rpv.append(svg('line', { x1: x, y1: 300, x2: x, y2: 335, class: 'mm-crdm' }));
      const rod = svg('line', { x1: x, y1: 340, x2: x, y2: 450, class: 'mm-rod' });
      rpv.append(rod);
      this.shapes.set(`rod${i}`, rod);
    }
    this.label('mm.reactor', 130, 590);
    this.text('rpvP', 130, 607);
    this.text('rpvN', 130, 624, 'mm-v mm-v-s');
    // Druckhalter
    const pzr = this.group('pzr', t('mm.pzr'));
    pzr.append(svg('rect', { x: 215, y: 210, width: 40, height: 150, rx: 18, class: 'mm-vessel' }));
    const lvl = svg('rect', { x: 218, y: 300, width: 34, height: 57, class: 'mm-water' });
    pzr.append(lvl);
    this.shapes.set('pzrLvl', lvl);
    const heat = svg('path', { d: 'M222,350 l4,-6 l4,6 l4,-6 l4,6 l4,-6 l4,6 l4,-6 l4,6', class: 'mm-heater' });
    pzr.append(heat);
    this.shapes.set('pzrHeat', heat);
    this.line([[235, 360], [235, 430]], 'hot');
    this.label('mm.pzr', 207, 272, 'end');
    this.text('pzrP', 207, 290, 'mm-v', 'end');
    this.text('pzrL', 207, 306, 'mm-v mm-v-s', 'end');
    // Sprühleitung + Sprühventil
    this.line([[272, 520], [272, 185], [242, 185], [242, 210]], 'cold spray', 'spray');
    this.valve('spray', 272, 250, true, 'pzr', t('mm.spray'));
    // Abblaseventil → Abblasebehälter
    this.line([[228, 210], [228, 180]], 'steam');
    this.valve('porv', 228, 192, true, 'pzr', t('mm.porv'));
    const prt = this.group('pzr', t('mm.prt'));
    prt.append(svg('rect', { x: 190, y: 152, width: 60, height: 22, rx: 10, class: 'mm-vessel' }));
    this.label('mm.prt', 172, 167, 'end', 'mm-l mm-l-s');
    this.text('prt', 172, 181, 'mm-v mm-v-s', 'end');
    // Volumenregelung
    this.line([[205, 560], [205, 520]], 'cold', 'charging');
    this.line([[190, 430], [190, 400]], 'hot', 'letdown');
    this.text('charging', 210, 578, 'mm-v mm-v-s', 'start');
    this.text('letdown', 195, 395, 'mm-v mm-v-s', 'start');
    this.text('tHot', 320, 422, 'mm-v hot');
    this.text('tCold', 320, 538, 'mm-v cold');

    // Dampferzeuger, HKMP, Notspeisung
    for (let k = 0; k < 4; k++) {
      const x = SGX[k];
      const sg = this.group(`sg${k}`, `${t('mm.sg')} ${k + 1}`);
      sg.append(svg('path', { d: `M${x - 22},368 L${x - 22},200 Q${x - 22},150 ${x - 27},140 L${x - 27},150 Q${x - 27},128 ${x},128 Q${x + 27},128 ${x + 27},150 L${x + 27},140 Q${x + 22},150 ${x + 22},200 L${x + 22},368 Z`, class: 'mm-vessel' }));
      const w = svg('rect', { x: x - 19, y: 250, width: 38, height: 115, class: 'mm-water' });
      sg.append(w);
      this.shapes.set(`sgLvl${k}`, w);
      sg.append(svg('path', { d: `M${x - 12},368 L${x - 12},250 Q${x - 12},230 ${x},230 Q${x + 12},230 ${x + 12},250 L${x + 12},368`, class: 'mm-tubes' }));
      this.text(`sgL${k}`, x, 318, 'mm-v mm-v-in');
      this.text(`sgP${k}`, x, 386, 'mm-v mm-v-s');
      this.pump(`rcp${k}`, x + 12, 470, 13, `rcp${k}`, `${t('mm.rcp')} ${k + 1}`);
      this.text(`flow${k}`, x + 12, 500, 'mm-v mm-v-s');
      this.label(`mm.loop${k + 1}`, x, 218, 'middle', 'mm-l mm-l-s');
      // Notspeisung
      this.pump(`efw${k}`, x - 38, 262, 7, `efw${k}`, `${t('mm.efw')} ${k + 1}`);
      this.line([[x - 31, 262], [x - 22, 262]], 'fw', `efw${k}`);
    }
    this.label('mm.efw', SGX[0] - 47, 283, 'end', 'mm-l mm-l-s');

    // ── Frischdampf ──
    this.line([[SGX[0], 40], [800, 40]], 'steam', 'steamHeader');
    for (let k = 0; k < 4; k++) {
      const x = SGX[k];
      this.line([[x, 128], [x, 40]], 'steam', `steam${k}`);
      this.valve(`msiv${k}`, x, 72, true, `msiv${k}`, `${t('mm.msiv')} ${k + 1}`);
      // Abblaseregelventil über Dach
      this.line([[x, 55], [x - 22, 55], [x - 22, 18]], 'steam', `relief${k}`);
      this.valve(`relief${k}`, x - 22, 34, true, `relief${k}`, `${t('mm.relief')} ${k + 1}`);
      this.el.append(svg('path', { d: `M${x - 26},16 L${x - 22},8 L${x - 18},16`, class: 'mm-arrow' }));
    }
    this.text('header', 700, 30, 'mm-v');
    this.label('mm.steamHeader', 700, 58, 'middle', 'mm-l mm-l-s');

    // ── Speisewasser ──
    this.line([[700, 560], [700, 95], [SGX[0] + 18, 95]], 'fw', 'fwHeader');
    for (let k = 0; k < 4; k++) {
      const x = SGX[k];
      this.line([[x + 18, 95], [x + 18, 160], [x + 22, 160]], 'fw', `fw${k}`);
      this.valve(`fwv${k}`, x + 18, 118, true, `fwv${k}`, `${t('mm.fwValve')} ${k + 1}`);
    }
    this.text('fwHeader', 708, 330, 'mm-v', 'start');
    this.text('tFw', 708, 347, 'mm-v mm-v-s', 'start');
    // Speisepumpen (3 × 50 %) + Anfahrpumpe
    this.line([[990, 230], [990, 560], [940, 560]], 'fw', 'condensate');
    const ys = [520, 560, 600];
    this.line([[940, 520], [940, 600]], 'fw');
    this.line([[820, 520], [820, 640 - 20]], 'fw');
    for (let i = 0; i < 3; i++) {
      this.line([[940, ys[i]], [820, ys[i]]], 'fw', `fwp${i}`);
      this.pump(`fwp${i}`, 880, ys[i], 11, `fwp${i}`, `${t('mm.fwPump')} ${i + 1}`);
    }
    this.line([[940, 600], [940, 620], [820, 620]], 'fw', 'sup');
    this.pump('sup', 880, 620, 8, 'sup', t('mm.startupPump'));
    this.line([[820, 560], [700, 560]], 'fw', 'fwHeader');
    this.label('mm.fwPumps', 880, 503);
    const hp = this.group('fwHeater', t('mm.hpHeater'));
    hp.append(svg('rect', { x: 735, y: 545, width: 50, height: 30, rx: 6, class: 'mm-vessel' }));
    this.label('mm.hpHeaterShort', 760, 591, 'middle', 'mm-l mm-l-s');

    // ── Turbine / Generator ──
    this.valve('tv', 805, 40, false, 'turbine', t('mm.turbineValve'));
    const tur = this.group('turbine', t('mm.turbine'));
    tur.append(svg('path', { d: 'M822,30 L870,18 L870,62 L822,50 Z', class: 'mm-machine' }));
    for (let i = 0; i < 3; i++) {
      const x0 = 885 + i * 68;
      tur.append(svg('path', { d: `M${x0},28 L${x0 + 28},10 L${x0 + 28},70 L${x0},52 Z M${x0 + 28},10 L${x0 + 56},28 L${x0 + 56},52 L${x0 + 28},70 Z`, class: 'mm-machine' }));
    }
    this.line([[1080, 40], [1100, 40]], 'shaft');
    this.line([[870, 40], [885, 40]], 'shaft');
    const gen = this.group('generator', t('mm.generator'));
    gen.append(svg('rect', { x: 1100, y: 22, width: 46, height: 36, rx: 6, class: 'mm-machine' }));
    gen.append(svg('text', { x: 1123, y: 45, class: 'mm-sym', 'text-anchor': 'middle' }, 'G'));
    this.line([[1146, 40], [1158, 40]], 'el');
    const brk = this.group('breaker', t('mm.breaker'));
    const b = svg('rect', { x: 1158, y: 33, width: 14, height: 14, class: 'mm-breaker' });
    brk.append(b);
    this.shapes.set('breaker', b);
    this.line([[1172, 40], [1180, 40]], 'el');
    const grid = this.group('grid', t('mm.grid'));
    grid.append(svg('circle', { cx: 1185, cy: 40, r: 7, class: 'mm-trafo' }), svg('circle', { cx: 1185, cy: 50, r: 7, class: 'mm-trafo' }));
    this.shapes.set('grid', grid.querySelector('circle')!);
    this.text('rpm', 1123, 112, 'mm-v mm-v-s');
    this.text('tv', 820, 85, 'mm-v mm-v-s');
    this.text('gen', 1123, 80, 'mm-v');
    this.text('genNet', 1123, 96, 'mm-v mm-v-s');
    // ND-Abdampf → Kondensator
    for (let i = 0; i < 3; i++) this.line([[913 + i * 68, 70], [913 + i * 68, 150]], 'exhaust', 'exhaust');
    // Umleitstation
    this.line([[760, 40], [760, 190], [880, 190]], 'steam', 'bypass');
    this.valve('bypass', 760, 120, true, 'bypass', t('mm.bypass'));
    this.text('bypass', 772, 124, 'mm-v mm-v-s', 'start');
    this.label('mm.bypass', 772, 140, 'start', 'mm-l mm-l-s');
    const cond = this.group('condenser', t('mm.condenser'));
    cond.append(svg('rect', { x: 880, y: 150, width: 220, height: 80, rx: 6, class: 'mm-vessel' }));
    this.label('mm.condenser', 990, 182);
    this.text('cond', 990, 200, 'mm-v');
    // Kühlwasser
    this.line([[1170, 175], [1100, 175]], 'cw', 'cw');
    this.line([[1100, 210], [1170, 210]], 'cw', 'cw');
    this.pump('cw', 1150, 175, 9, 'cw', t('mm.cwPumps'));
    this.text('cwN', 1150, 240, 'mm-v mm-v-s');
    this.label('mm.cw', 1150, 256, 'middle', 'mm-l mm-l-s');
    // Legende
    const lg = svg('g', { class: 'mm-legend' });
    lg.append(svg('circle', { cx: 1010, cy: 300, r: 6, class: 'mm-pump on' }), svg('circle', { cx: 1010, cy: 318, r: 6, class: 'mm-pump' }));
    lg.append(svg('text', { x: 1022, y: 304, class: 'mm-l mm-l-s', 'data-i18n': 'mm.legendOn' }, t('mm.legendOn')));
    lg.append(svg('text', { x: 1022, y: 322, class: 'mm-l mm-l-s', 'data-i18n': 'mm.legendOff' }, t('mm.legendOff')));
    s.append(lg);
  }

  update(f: SimFrame): void {
    const T = (id: string, v: string): void => {
      const el = this.texts.get(id);
      if (el) setText(el, v);
    };
    const on = (id: string, v: boolean, fault = false): void => {
      const el = this.shapes.get(id);
      if (!el) return;
      el.classList.toggle('on', v);
      el.classList.toggle('fault', fault);
    };
    const r = f.reactor;
    T('rpvP', `${fmt(r.thermalMW, 0)} MW`);
    T('rpvN', `${fmt(r.powerPct, r.powerPct < 10 ? 2 : 1)} %`);
    // Kernfarbe nach Leistung
    const core = this.shapes.get('core')!;
    const pc = Math.min(1, r.powerPct / 100);
    core.setAttribute('style', `fill: rgb(${Math.round(60 + 170 * pc)}, ${Math.round(70 + 40 * pc)}, ${Math.round(90 - 50 * pc)})`);
    const dIns = r.banks.D;
    for (let i = 0; i < 5; i++) {
      const ins = i === 2 ? dIns : i % 2 ? r.banks.L : (r.banks.S1 + r.banks.S2 + r.banks.S3 + r.banks.S4) / 4;
      this.shapes.get(`rod${i}`)!.setAttribute('y2', String(340 + 2 + ins * 198));
    }
    const rc = f.rcs;
    T('pzrP', `${fmt(rc.pressureBar, 1)} bar`);
    T('pzrL', `${fmt(rc.pzrLevel, 1)} %`);
    const lvl = this.shapes.get('pzrLvl')!;
    const lh = Math.max(0, Math.min(1, rc.pzrLevel / 100)) * 144;
    lvl.setAttribute('y', String(357 - lh));
    lvl.setAttribute('height', String(lh));
    on('pzrHeat', rc.heaterKW > 10);
    on('spray', rc.spray > 0.02);
    on('porv', rc.porv > 0 || rc.pzrSafety > 0, rc.pzrSafety > 0);
    T('prt', `${fmt(rc.prtP, 1)} bar`);
    T('charging', `${fmt(rc.charging, 1)} kg/s`);
    T('letdown', `${fmt(rc.letdown, 1)} kg/s`);
    const avg = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
    T('tHot', `${fmt(avg(rc.tHot), 1)} °C`);
    T('tCold', `${fmt(avg(rc.tCold), 1)} °C`);
    for (let k = 0; k < 4; k++) {
      const g = f.sg[k];
      T(`sgL${k}`, `${fmt(g.levelNR, 0)} %`);
      T(`sgP${k}`, `${fmt(g.pBar, 1)} bar`);
      const w = this.shapes.get(`sgLvl${k}`)!;
      const hh = Math.max(0, Math.min(1, g.levelWR / 125)) * 225;
      w.setAttribute('y', String(365 - hh));
      w.setAttribute('height', String(hh));
      on(`rcp${k}`, rc.pumpOn[k], !rc.pumpOn[k] && rc.pumpSpeed[k] > 0.05);
      T(`flow${k}`, `${fmt(rc.loopFlowPct[k], 0)} %`);
      on(`efw${k}`, f.secondary.efw[k]);
      on(`msiv${k}`, g.msiv);
      on(`relief${k}`, g.relief > 0.01 || g.safety, g.safety);
      on(`fwv${k}`, g.fwValve > 0.01);
      this.flowSpeed.set(`loop${k}`, rc.loopFlowPct[k] / 100);
      this.flowSpeed.set(`steam${k}`, g.msiv ? g.steam / 520 : 0);
      this.flowSpeed.set(`fw${k}`, g.fw / 520);
      this.flowSpeed.set(`efw${k}`, g.efw / 25);
      this.flowSpeed.set(`relief${k}`, g.relief + (g.safety ? 1 : 0));
    }
    const sec = f.secondary;
    const tu = f.turbine;
    T('header', `${fmt(sec.headerPressureBar, 1)} bar · ${fmt(tu.steamFlow, 0)} kg/s`);
    T('fwHeader', `${fmt(sec.fwHeaderBar, 1)} bar`);
    T('tFw', `${fmt(sec.tFw, 0)} °C`);
    for (let i = 0; i < 3; i++) on(`fwp${i}`, sec.fwPumps[i]);
    on('sup', sec.startupPump);
    on('tv', tu.valve > 0.005, tu.trip);
    T('tv', `${fmt(tu.valve * 100, 0)} %`);
    T('rpm', `${fmt(tu.rpm, 0)} min⁻¹`);
    T('gen', `${fmt(tu.genPowerMW, 0)} MW`);
    T('genNet', `${t('mm.net')} ${fmt(tu.netMW, 0)} MW`);
    on('breaker', tu.breaker);
    on('grid', f.elec.gridOk, !f.elec.gridOk);
    on('bypass', sec.bypass > 0.01);
    T('bypass', `${fmt(sec.bypass * 100, 0)} %`);
    T('cond', `${fmt(sec.condenserMbar, 0)} mbar`);
    on('cw', sec.cwPumps > 0);
    T('cwN', `${sec.cwPumps}/4`);
    // Strömungsgeschwindigkeiten
    const totalSteam = f.sg.reduce((a, g) => a + g.steam, 0);
    const totalFw = f.sg.reduce((a, g) => a + g.fw, 0);
    this.flowSpeed.set('primary', rc.coreFlowPct / 100);
    this.flowSpeed.set('spray', rc.spray);
    this.flowSpeed.set('charging', rc.charging / 10);
    this.flowSpeed.set('letdown', rc.letdown / 10);
    this.flowSpeed.set('steamHeader', totalSteam / 2100);
    this.flowSpeed.set('fwHeader', totalFw / 2100);
    this.flowSpeed.set('condensate', totalFw / 2100);
    for (let i = 0; i < 3; i++) this.flowSpeed.set(`fwp${i}`, sec.fwPumps[i] ? totalFw / 2100 : 0);
    this.flowSpeed.set('sup', sec.startupPump ? 0.3 : 0);
    this.flowSpeed.set('exhaust', tu.steamFlow / 2100);
    this.flowSpeed.set('bypass', sec.bypass);
    this.flowSpeed.set('cw', sec.cwPumps / 4);
    for (const fl of this.flows) {
      const v = Math.max(0, this.flowSpeed.get(fl.key) ?? 0);
      const dur = v > 0.01 ? Math.max(0.25, Math.min(8, 1.2 / v)) : 0;
      const prev = fl.el.dataset.d ? parseFloat(fl.el.dataset.d) : -1;
      if (Math.abs(prev - dur) > prev * 0.15 || (prev === 0) !== (dur === 0)) {
        fl.el.dataset.d = String(dur);
        if (dur === 0) fl.el.style.display = 'none';
        else {
          fl.el.style.display = '';
          (fl.el as SVGElement & { style: CSSStyleDeclaration }).style.animationDuration = `${dur.toFixed(2)}s`;
        }
      }
    }
  }
}
