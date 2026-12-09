import { h, setText, setClass, modalOpen } from './dom';
import { t, fmt, applyI18n } from '../app/i18n';
import { settings } from '../app/settings';
import type { SimFrame } from '../sim/frame';

export interface HudCallbacks {
  onTimeRate: (rate: number) => void;
  onPause: (paused: boolean) => void;
  onStep: () => void;
  onRewind: () => void;
  onScram: () => void;
  onToggleLang: () => void;
  onSettings: () => void;
  onHelp: () => void;
}

interface Kpi {
  root: HTMLElement;
  v: HTMLElement;
}

/** Kopfzeile mit Kennzahlen, Zeitsteuerung und Schnellaktionen. */
export class Hud {
  readonly root: HTMLElement;
  private kpis: Record<string, Kpi> = {};
  private clock: HTMLElement;
  private rateEl: HTMLElement;
  private rateBtns: HTMLButtonElement[] = [];
  private pauseBtn: HTMLButtonElement;
  paused = false;
  rate = 1;
  readonly disclaimer: HTMLElement;
  readonly fpsEl: HTMLElement;
  readonly camHint: HTMLElement;
  readonly alarmStrip: HTMLElement;
  readonly tourCaption: HTMLElement;

  constructor(
    parent: HTMLElement,
    private cb: HudCallbacks,
  ) {
    const kpi = (key: string, labelKey: string): HTMLElement => {
      const v = h('span', { class: 'v' }, '—');
      const root = h('div', { class: 'kpi', title: t(labelKey) }, h('span', { class: 'l', 'data-i18n': labelKey }, t(labelKey)), v);
      this.kpis[key] = { root, v };
      return root;
    };
    this.clock = h('span', { class: 'clock', title: t('hud.simtime') }, 'T+00:00:00');
    this.rateEl = h('span', { class: 'rate' }, '×1');
    this.pauseBtn = h('button', { class: 'tbtn', title: 'Pause (P)', 'aria-label': 'Pause', onclick: () => this.setPaused(!this.paused) }, '❚❚');
    const rates = [1, 10, 100, 1000];
    for (const r of rates) {
      const b = h('button', { class: `tbtn ${r === 1 ? 'on' : ''}`, title: `×${r}`, onclick: () => this.setRate(r) }, `×${r}`);
      this.rateBtns.push(b);
    }
    this.root = h(
      'div',
      { class: 'hud-top' },
      h('div', { class: 'brand' }, h('b', { 'data-i18n': 'app.title' }, t('app.title')), h('span', { 'data-i18n': 'app.subtitle' }, t('app.subtitle'))),
      h(
        'div',
        { class: 'kpis' },
        kpi('power', 'hud.power'),
        kpi('el', 'hud.elpower'),
        kpi('p', 'hud.pressure'),
        kpi('tavg', 'hud.tavg'),
        kpi('ps', 'hud.steamp'),
        kpi('boron', 'hud.boron'),
      ),
      h('div', { class: 'spacer' }),
      h(
        'div',
        { class: 'timebox' },
        h('button', { class: 'tbtn', title: t('hud.rewind'), 'aria-label': t('hud.rewind'), onclick: () => cb.onRewind() }, '⟲'),
        this.pauseBtn,
        h('button', { class: 'tbtn', title: t('hud.step'), 'aria-label': t('hud.step'), onclick: () => cb.onStep() }, '▸|'),
        ...this.rateBtns,
        this.clock,
        this.rateEl,
      ),
      h(
        'div',
        { class: 'hud-actions' },
        h('button', { class: 'tbtn danger', title: t('hud.scram'), onclick: () => cb.onScram() }, t('hud.scram')),
        h('button', { class: 'tbtn', title: t('set.lang'), onclick: () => cb.onToggleLang() }, settings.get('lang') === 'de' ? 'EN' : 'DE'),
        h('button', { class: 'tbtn', title: t('menu.settings'), 'aria-label': t('menu.settings'), onclick: () => cb.onSettings() }, '⚙'),
        h('button', { class: 'tbtn', title: t('menu.help'), 'aria-label': t('menu.help'), onclick: () => cb.onHelp() }, '?'),
      ),
    );
    this.disclaimer = h('div', { class: 'disclaimer-bar photo-keep', 'data-i18n': 'app.disclaimer', role: 'note' }, t('app.disclaimer'));
    this.fpsEl = h('div', { class: 'fps' }, '');
    this.camHint = h('div', { class: 'cam-hint' }, t('cam.orbit.hint'));
    this.alarmStrip = h('div', { class: 'alarm-strip', 'aria-live': 'assertive' });
    this.tourCaption = h('div', { class: 'tour-caption', style: { display: 'none' } });
    parent.append(this.root, this.disclaimer, this.fpsEl, this.camHint, this.alarmStrip, this.tourCaption);

    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select') || modalOpen()) return;
      if (e.code === 'KeyP' && !document.body.classList.contains('photo-mode')) this.setPaused(!this.paused);
    });
  }

  relabel(): void {
    applyI18n(this.root);
    applyI18n(this.disclaimer.parentElement ?? document);
    const langBtn = this.root.querySelector('.hud-actions button:nth-child(2)');
    if (langBtn) langBtn.textContent = settings.get('lang') === 'de' ? 'EN' : 'DE';
    const scramBtn = this.root.querySelector('.hud-actions button:nth-child(1)');
    if (scramBtn) scramBtn.textContent = t('hud.scram');
  }

  private alarmKey = '';
  /** Meldeleiste: RESA-Banner und aktive Meldungen */
  updateAlarms(f: SimFrame): void {
    const active = Object.keys(f.alarms).filter((k) => f.alarms[k]);
    const key = `${f.reactor.trip ? f.reactor.tripCause : ''}|${active.join(',')}|${settings.get('lang')}`;
    if (key === this.alarmKey) return;
    this.alarmKey = key;
    this.alarmStrip.textContent = '';
    if (f.reactor.trip) {
      const c = t(`cause.${f.reactor.tripCause}`);
      this.alarmStrip.append(h('span', { class: 'a blink' }, t('hud.tripBanner', { c })));
    }
    for (const a of active.slice(0, 8)) {
      const sev2 = a === 'dnbrLow' || a === 'fluxHigh' || a === 'pzrRelief' || a === 'subcoolLow';
      this.alarmStrip.append(h('span', { class: `a ${sev2 ? '' : 'p2'}` }, t(`alarm.${a}`)));
    }
  }

  setPaused(p: boolean): void {
    this.syncPaused(p);
    this.cb.onPause(p);
  }

  /** Pausenanzeige an den Zustand der Simulation angleichen (ohne Rückmeldung) */
  syncPaused(p: boolean): void {
    this.paused = p;
    this.pauseBtn.textContent = p ? '▶' : '❚❚';
    setClass(this.pauseBtn, 'on', p);
  }

  setRate(r: number): void {
    this.rate = r;
    const rates = [1, 10, 100, 1000];
    this.rateBtns.forEach((b, i) => setClass(b, 'on', rates[i] === r));
    this.cb.onTimeRate(r);
    if (this.paused) this.setPaused(false);
  }

  update(f: SimFrame | null, actualRate: number): void {
    if (!f) return;
    const k = this.kpis;
    const pw = f.reactor.powerPct;
    setText(k.power.v, '');
    k.power.v.innerHTML = `${fmt(pw, pw < 10 ? 2 : 1)}<small>%</small>`;
    k.el.v.innerHTML = `${fmt(f.turbine.genPowerMW, 0)}<small>MW</small>`;
    k.p.v.innerHTML = `${fmt(f.rcs.pressureBar, 1)}<small>bar</small>`;
    k.tavg.v.innerHTML = `${fmt(f.rcs.tAvg, 1)}<small>°C</small>`;
    k.ps.v.innerHTML = `${fmt(f.secondary.headerPressureBar, 1)}<small>bar</small>`;
    k.boron.v.innerHTML = `${fmt(f.reactor.boronPpm, 0)}<small>ppm</small>`;
    setClass(k.power.root, 'alarm', f.reactor.powerPct > 105);
    setClass(k.p.root, 'warn', f.rcs.pressureBar < 150 || f.rcs.pressureBar > 162);
    setClass(k.p.root, 'alarm', f.rcs.pressureBar < 135 || f.rcs.pressureBar > 166);
    setText(this.clock, formatSimTime(f.time));
    setText(this.rateEl, this.paused ? t('hud.paused') : `×${actualRate >= 10 ? Math.round(actualRate) : actualRate.toFixed(1)}`);
  }
}

export function formatSimTime(s: number): string {
  const d = Math.floor(s / 86400);
  const hh = Math.floor((s % 86400) / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const p = (n: number): string => String(n).padStart(2, '0');
  return `T+${d > 0 ? d + 'd ' : ''}${p(hh)}:${p(mm)}:${p(ss)}`;
}
