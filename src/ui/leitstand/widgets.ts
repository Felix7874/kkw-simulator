import { h, svg, setText, setClass } from '../dom';
import { fmt, t } from '../../app/i18n';

/**
 * Bedien- und Anzeigeelemente des 2D-Leitstands.
 * Gestaltung angelehnt an „High-Performance-HMI“: ruhige Graustufen, Farbe nur für Abweichungen.
 * Alle Elemente aktualisieren das DOM nur bei Wertänderung.
 */

export type Level = 'ok' | 'warn' | 'alarm';

/** Digitalanzeige mit Bezeichnung und Einheit */
export class Readout {
  readonly el: HTMLElement;
  private v: HTMLElement;
  private last = NaN;
  constructor(
    labelKey: string,
    private unit: string,
    private digits = 1,
    opts: { small?: boolean; title?: string } = {},
  ) {
    this.v = h('span', { class: 'ro-v' }, '—');
    this.el = h(
      'div',
      { class: `ro ${opts.small ? 'ro-s' : ''}`, title: opts.title ?? '' },
      h('span', { class: 'ro-l', 'data-i18n': labelKey }, t(labelKey)),
      h('span', { class: 'ro-vu' }, this.v, h('span', { class: 'ro-u' }, unit)),
    );
  }
  update(v: number, level: Level = 'ok', digits = this.digits): void {
    if (v !== this.last || digits !== this.digits) {
      this.last = v;
      this.digits = digits;
      setText(this.v, fmt(v, digits));
    }
    setClass(this.el, 'warn', level === 'warn');
    setClass(this.el, 'alarm', level === 'alarm');
  }
  text(s: string, level: Level = 'ok'): void {
    setText(this.v, s);
    this.last = NaN;
    setClass(this.el, 'warn', level === 'warn');
    setClass(this.el, 'alarm', level === 'alarm');
  }
  setUnit(u: string): void {
    if (u === this.unit) return;
    this.unit = u;
    setText(this.el.querySelector('.ro-u')!, u);
  }
}

/** Grenzwert-Prüfung für Anzeigen */
export function level(v: number, lim: { lo?: number; hi?: number; loLo?: number; hiHi?: number }): Level {
  if ((lim.loLo !== undefined && v < lim.loLo) || (lim.hiHi !== undefined && v > lim.hiHi)) return 'alarm';
  if ((lim.lo !== undefined && v < lim.lo) || (lim.hi !== undefined && v > lim.hi)) return 'warn';
  return 'ok';
}

/** Balkenanzeige (vertikal) mit Sollwertmarke und Grenzwertmarken */
export class BarGauge {
  readonly el: HTMLElement;
  private fill: HTMLElement;
  private spMark: HTMLElement;
  private ro: HTMLElement;
  constructor(
    labelKey: string,
    private unit: string,
    private min: number,
    private max: number,
    opts: { lo?: number; hi?: number; digits?: number; horizontal?: boolean } = {},
  ) {
    this.fill = h('div', { class: 'bg-fill' });
    this.spMark = h('div', { class: 'bg-sp', style: { display: 'none' } });
    const marks: HTMLElement[] = [];
    for (const m of [opts.lo, opts.hi]) if (m !== undefined) marks.push(h('div', { class: 'bg-lim', style: { bottom: `${this.pct(m)}%` } }));
    this.ro = h('span', { class: 'bg-v' }, '—');
    this.digits = opts.digits ?? 0;
    this.el = h(
      'div',
      { class: 'bargauge' },
      h('div', { class: 'bg-l', 'data-i18n': labelKey }, t(labelKey)),
      h('div', { class: 'bg-track' }, this.fill, ...marks, this.spMark),
      h('div', { class: 'bg-vu' }, this.ro, h('span', { class: 'ro-u' }, unit)),
    );
  }
  private digits: number;
  private pct(v: number): number {
    return Math.max(0, Math.min(100, ((v - this.min) / (this.max - this.min)) * 100));
  }
  update(v: number, sp?: number, lvl: Level = 'ok'): void {
    this.fill.style.height = `${this.pct(v).toFixed(1)}%`;
    setText(this.ro, fmt(v, this.digits));
    if (sp !== undefined && Number.isFinite(sp)) {
      this.spMark.style.display = '';
      this.spMark.style.bottom = `${this.pct(sp).toFixed(1)}%`;
    } else this.spMark.style.display = 'none';
    setClass(this.el, 'warn', lvl === 'warn');
    setClass(this.el, 'alarm', lvl === 'alarm');
  }
  get unitText(): string {
    return this.unit;
  }
}

/** Rundinstrument (270°-Skala) als SVG */
export class RoundGauge {
  readonly el: HTMLElement;
  private needle: SVGLineElement;
  private ro: HTMLElement;
  private bandG: SVGGElement;
  constructor(
    labelKey: string,
    unit: string,
    private min: number,
    private max: number,
    opts: { ticks?: number; digits?: number; bands?: { from: number; to: number; cls: 'warn' | 'alarm' }[]; size?: number } = {},
  ) {
    const S = opts.size ?? 120;
    const c = S / 2;
    const R = S * 0.42;
    const s = svg('svg', { viewBox: `0 0 ${S} ${S}`, class: 'rg-svg' });
    s.append(svg('circle', { cx: c, cy: c, r: R + 4, class: 'rg-face' }));
    this.bandG = svg('g', {});
    s.append(this.bandG);
    for (const b of opts.bands ?? []) this.bandG.append(svg('path', { d: arcPath(c, c, R - 3, this.ang(b.from), this.ang(b.to)), class: `rg-band ${b.cls}` }));
    const n = opts.ticks ?? 10;
    for (let i = 0; i <= n; i++) {
      const a = this.ang(min + ((max - min) * i) / n);
      const major = i % (n >= 10 ? 2 : 1) === 0;
      const r0 = R - (major ? 9 : 5);
      s.append(svg('line', { x1: c + Math.cos(a) * r0, y1: c + Math.sin(a) * r0, x2: c + Math.cos(a) * R, y2: c + Math.sin(a) * R, class: 'rg-tick' }));
      if (major) {
        const v = min + ((max - min) * i) / n;
        const tx = c + Math.cos(a) * (R - 18);
        const ty = c + Math.sin(a) * (R - 18) + 3;
        s.append(svg('text', { x: tx, y: ty, class: 'rg-num', 'text-anchor': 'middle' }, String(Math.round(v * 10) / 10)));
      }
    }
    this.needle = svg('line', { x1: c, y1: c, x2: c, y2: c - R + 6, class: 'rg-needle' });
    s.append(this.needle, svg('circle', { cx: c, cy: c, r: 4, class: 'rg-hub' }));
    s.append(svg('text', { x: c, y: c + R * 0.55, class: 'rg-unit', 'text-anchor': 'middle' }, unit));
    this.ro = h('span', { class: 'rg-v' }, '—');
    this.digits = opts.digits ?? 1;
    this.el = h('div', { class: 'roundgauge' }, h('div', { class: 'rg-l', 'data-i18n': labelKey }, t(labelKey)), s as unknown as HTMLElement, this.ro);
    this.c = c;
    this.R = R;
  }
  private c: number;
  private R: number;
  private digits: number;
  private ang(v: number): number {
    const f = Math.max(-0.02, Math.min(1.02, (v - this.min) / (this.max - this.min)));
    return Math.PI * 0.75 + f * Math.PI * 1.5;
  }
  update(v: number, lvl: Level = 'ok'): void {
    const a = this.ang(v);
    this.needle.setAttribute('x2', (this.c + Math.cos(a) * (this.R - 6)).toFixed(1));
    this.needle.setAttribute('y2', (this.c + Math.sin(a) * (this.R - 6)).toFixed(1));
    setText(this.ro, fmt(v, this.digits));
    setClass(this.el, 'warn', lvl === 'warn');
    setClass(this.el, 'alarm', lvl === 'alarm');
  }
}

function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const x0 = cx + Math.cos(a0) * r;
  const y0 = cy + Math.sin(a0) * r;
  const x1 = cx + Math.cos(a1) * r;
  const y1 = cy + Math.sin(a1) * r;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${large} 1 ${x1.toFixed(1)},${y1.toFixed(1)}`;
}

/** Segmentierte Auswahl (z. B. HAND | AUTO). Zeigt den Ist-Zustand aus der Simulation. */
export class Segmented<T extends string> {
  readonly el: HTMLElement;
  private btns = new Map<T, HTMLButtonElement>();
  constructor(options: { value: T; labelKey: string }[], onPick: (v: T) => void, opts: { small?: boolean; title?: string } = {}) {
    this.el = h('div', { class: `seg ${opts.small ? 'seg-s' : ''}`, role: 'group', title: opts.title ?? '' });
    for (const o of options) {
      const b = h('button', { 'data-i18n': o.labelKey, onclick: () => onPick(o.value) }, t(o.labelKey));
      this.btns.set(o.value, b);
      this.el.append(b);
    }
  }
  update(v: T): void {
    for (const [k, b] of this.btns) {
      setClass(b, 'on', k === v);
      b.setAttribute('aria-pressed', String(k === v));
    }
  }
}

/** Ein/Aus-Schalter mit Zustandsanzeige (Rückmeldung aus der Simulation) */
export class Switch {
  readonly el: HTMLButtonElement;
  private state = false;
  constructor(
    labelKey: string,
    private onToggle: (on: boolean) => void,
    opts: { onKey?: string; offKey?: string; guarded?: boolean } = {},
  ) {
    this.onKey = opts.onKey ?? 'ls.on';
    this.offKey = opts.offKey ?? 'ls.off';
    this.lbl = h('span', { class: 'sw-l', 'data-i18n': labelKey }, t(labelKey));
    this.st = h('span', { class: 'sw-s' }, t(this.offKey));
    this.el = h('button', { class: 'sw', onclick: () => this.click() }, h('span', { class: 'sw-led' }), this.lbl, this.st);
    this.guarded = opts.guarded ?? false;
  }
  private onKey: string;
  private offKey: string;
  private lbl: HTMLElement;
  private st: HTMLElement;
  private guarded: boolean;
  private armedUntil = 0;
  private click(): void {
    if (this.guarded && this.state) {
      // Ausschalten geschützt: erste Betätigung hebt die Schutzklappe
      if (performance.now() > this.armedUntil) {
        this.armedUntil = performance.now() + 4000;
        this.el.classList.add('armed');
        setTimeout(() => this.el.classList.remove('armed'), 4000);
        return;
      }
    }
    this.armedUntil = 0;
    this.el.classList.remove('armed');
    this.onToggle(!this.state);
  }
  update(on: boolean, fault = false): void {
    this.state = on;
    setClass(this.el, 'on', on);
    setClass(this.el, 'fault', fault);
    setText(this.st, t(on ? this.onKey : this.offKey));
  }
}

/**
 * Taster mit Schutzklappe: 1. Klick hebt die Klappe (4 s scharf), 2. Klick löst aus.
 * Für RESA, TUSA, Absperrarmaturen, Netztrennung usw.
 */
export class GuardedButton {
  readonly el: HTMLButtonElement;
  private armedUntil = 0;
  private timer = 0;
  constructor(
    labelKey: string,
    private onFire: () => void,
    opts: { cls?: string; title?: string } = {},
  ) {
    this.el = h(
      'button',
      { class: `guarded ${opts.cls ?? ''}`, title: opts.title ?? t('ls.guardHint'), onclick: () => this.click() },
      h('span', { class: 'g-cover' }),
      h('span', { class: 'g-l', 'data-i18n': labelKey }, t(labelKey)),
    );
  }
  private click(): void {
    const now = performance.now();
    if (now > this.armedUntil) {
      this.armedUntil = now + 4000;
      this.el.classList.add('armed');
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.el.classList.remove('armed'), 4000);
      return;
    }
    this.armedUntil = 0;
    this.el.classList.remove('armed');
    this.onFire();
  }
  setActive(on: boolean): void {
    setClass(this.el, 'active', on);
  }
}

/** Tipptaster: solange gedrückt → down(), beim Loslassen up() (z. B. Steuerstäbe fahren) */
export class HoldButton {
  readonly el: HTMLButtonElement;
  private held = false;
  constructor(label: string, down: () => void, up: () => void, opts: { cls?: string; title?: string } = {}) {
    const start = (e: Event): void => {
      e.preventDefault();
      if (this.held) return;
      this.held = true;
      this.el.classList.add('held');
      down();
    };
    const stop = (): void => {
      if (!this.held) return;
      this.held = false;
      this.el.classList.remove('held');
      up();
    };
    this.el = h('button', { class: `hold ${opts.cls ?? ''}`, title: opts.title ?? '' }, label);
    this.el.addEventListener('pointerdown', start);
    this.el.addEventListener('pointerup', stop);
    this.el.addEventListener('pointerleave', stop);
    this.el.addEventListener('pointercancel', stop);
    this.el.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') start(e);
    });
    this.el.addEventListener('keyup', (e) => {
      if (e.key === ' ' || e.key === 'Enter') stop();
    });
    this.el.addEventListener('blur', stop);
  }
}

/** Sollwertsteller: − [Wert] + mit Direkteingabe; meldet geänderte Werte */
export class Stepper {
  readonly el: HTMLElement;
  private input: HTMLInputElement;
  private editing = false;
  constructor(
    labelKey: string,
    unit: string,
    private step: number,
    private min: number,
    private max: number,
    private onSet: (v: number) => void,
    private digits = 1,
  ) {
    this.input = h('input', { type: 'text', inputmode: 'decimal', class: 'stp-in', 'aria-label': t(labelKey) });
    this.input.addEventListener('focus', () => (this.editing = true));
    this.input.addEventListener('blur', () => {
      this.editing = false;
      this.commit();
    });
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.input.blur();
      if (e.key === 'Escape') {
        this.editing = false;
        this.input.blur();
      }
      e.stopPropagation();
    });
    this.el = h(
      'div',
      { class: 'stepper' },
      h('span', { class: 'stp-l', 'data-i18n': labelKey }, t(labelKey)),
      h('button', { class: 'stp-b', 'aria-label': '−', onclick: () => this.bump(-1) }, '−'),
      this.input,
      h('button', { class: 'stp-b', 'aria-label': '+', onclick: () => this.bump(1) }, '+'),
      h('span', { class: 'ro-u' }, unit),
    );
  }
  private current = 0;
  private bump(d: number): void {
    this.set(this.current + d * this.step);
  }
  private commit(): void {
    const v = parseFloat(this.input.value.replace(',', '.'));
    if (Number.isFinite(v)) this.set(v);
  }
  private set(v: number): void {
    v = Math.max(this.min, Math.min(this.max, v));
    this.current = v;
    this.input.value = fmt(v, this.digits);
    this.onSet(v);
  }
  update(v: number): void {
    if (this.editing) return;
    this.current = v;
    const s = fmt(v, this.digits);
    if (this.input.value !== s) this.input.value = s;
  }
}

/** Stellungsgeber 0–100 % (Handsteuerung von Ventilen) mit Ist-Anzeige */
export class Positioner {
  readonly el: HTMLElement;
  private range: HTMLInputElement;
  private ist: HTMLElement;
  private dragging = false;
  constructor(labelKey: string, onSet: (v: number) => void, opts: { max?: number; unit?: string; digits?: number } = {}) {
    const max = opts.max ?? 100;
    this.scale = max;
    this.range = h('input', { type: 'range', min: 0, max, step: max / 200, class: 'pos-r', 'aria-label': t(labelKey) });
    this.range.addEventListener('pointerdown', () => (this.dragging = true));
    this.range.addEventListener('pointerup', () => (this.dragging = false));
    this.range.addEventListener('input', () => onSet(parseFloat(this.range.value) / max));
    this.range.addEventListener('keydown', (e) => e.stopPropagation());
    this.ist = h('span', { class: 'pos-v' }, '—');
    this.unit = opts.unit ?? '%';
    this.digits = opts.digits ?? 0;
    this.el = h('div', { class: 'positioner' }, h('span', { class: 'stp-l', 'data-i18n': labelKey }, t(labelKey)), this.range, this.ist);
  }
  private scale: number;
  private unit: string;
  private digits: number;
  /** dem: Stellbefehl (0…1), ist: Iststellung (0…1) */
  update(dem: number, ist: number = dem): void {
    if (!this.dragging && document.activeElement !== this.range) this.range.value = String(dem * this.scale);
    setText(this.ist, `${fmt(ist * this.scale, this.digits)} ${this.unit}`);
  }
}

/** Meldeleuchte */
export class Lamp {
  readonly el: HTMLElement;
  constructor(labelKey: string) {
    this.el = h('span', { class: 'lamp' }, h('i'), h('span', { 'data-i18n': labelKey }, t(labelKey)));
  }
  update(on: boolean, lvl: Level | 'on' = 'on'): void {
    setClass(this.el, 'on', on && lvl === 'on');
    setClass(this.el, 'warn', on && lvl === 'warn');
    setClass(this.el, 'alarm', on && lvl === 'alarm');
  }
}

/** Gruppierungsrahmen eines Bedienfelds */
export function box(titleKey: string, ...children: (Node | null | false)[]): HTMLElement {
  return h('section', { class: 'ls-box' }, h('h3', { 'data-i18n': titleKey }, t(titleKey)), ...children);
}

export function row(...children: (Node | null | false)[]): HTMLElement {
  return h('div', { class: 'ls-row' }, ...children);
}
