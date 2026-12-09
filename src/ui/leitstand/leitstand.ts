import './leitstand.css';
import { h, setText, setClass, modalOpen } from '../dom';
import { t, fmt, applyI18n } from '../../app/i18n';
import type { SimFrame } from '../../sim/frame';
import type { Command } from '../../sim/commands';
import type { ShiftLog } from '../../app/shiftLog';
import type { SimClient } from '../../sim/simClient';
import type { Horn } from '../../audio/horn';
import { formatSimTime } from '../hud';
import { AnnunciatorModel, AnnunciatorView } from './annunciator';
import { Mimic } from './mimic';
import { makeFaceplate, type Faceplate } from './faceplate';
import { Readout, GuardedButton, level } from './widgets';
import type { LsContext, Page } from './pages/page';
import { ReactorPage } from './pages/reactor';
import { PrimaryPage } from './pages/primary';
import { FeedwaterPage } from './pages/feedwater';
import { TurbinePage } from './pages/turbine';
import { ElectricalPage } from './pages/electrical';
import { TrendPage } from './pages/trends';
import { AlarmsPage } from './pages/alarms';
import { SafetyPage } from './pages/safety';

/** Übersichtsbild: Fließbild der Gesamtanlage */
class OverviewPage implements Page {
  readonly id = 'overview';
  readonly el: HTMLElement;
  private mimic: Mimic;
  constructor(ctx: LsContext) {
    this.mimic = new Mimic((id, r) => ctx.faceplate(id, r));
    this.el = h('div', { class: 'ls-page ls-overview' }, h('div', { class: 'mimic-wrap' }, this.mimic.el as unknown as HTMLElement), h('div', { class: 'ls-note', 'data-i18n': 'ls.mimicHint' }, t('ls.mimicHint')));
  }
  update(f: SimFrame): void {
    this.mimic.update(f);
  }
}

export const PAGE_IDS = ['overview', 'reactor', 'primary', 'feedwater', 'turbine', 'electrical', 'safety', 'trends', 'alarms'] as const;
export type PageId = (typeof PAGE_IDS)[number];

export interface LeitstandDeps {
  send: (c: Command) => void;
  sim: SimClient;
  annun: AnnunciatorModel;
  log: ShiftLog;
  horn: Horn;
  onVisibility?: (visible: boolean) => void;
}

/**
 * 2D-Leitstand: Vollbild-Überlagerung mit Meldetableau (oben), Bildauswahl, Bedienbildern und
 * einer festen Seitenleiste mit Hauptkennwerten, RESA/TUSA und Quittiertasten.
 */
export class Leitstand {
  readonly el: HTMLElement;
  visible = false;
  private pages = new Map<PageId, Page>();
  private tabs = new Map<PageId, HTMLButtonElement>();
  private current: PageId = 'overview';
  private body: HTMLElement;
  private annunView: AnnunciatorView;
  private side: Record<string, Readout> = {};
  private clock: HTMLElement;
  private tripBanner: HTMLElement;
  private fp: { plate: Faceplate; el: HTMLElement } | null = null;
  private frame: SimFrame | null = null;
  private lastUpdate = 0;
  private ackBtn: HTMLButtonElement;
  private hornBtn: HTMLButtonElement;

  constructor(
    parent: HTMLElement,
    private deps: LeitstandDeps,
  ) {
    const ctx: LsContext = {
      send: deps.send,
      get trend() {
        return deps.sim.trend;
      },
      get trendLong() {
        return deps.sim.trendLong;
      },
      faceplate: (id, r) => this.openFaceplate(id, r),
    };
    const pages: Page[] = [
      new OverviewPage(ctx),
      new ReactorPage(ctx),
      new PrimaryPage(ctx),
      new FeedwaterPage(ctx),
      new TurbinePage(ctx),
      new ElectricalPage(ctx),
      new SafetyPage(ctx),
      new TrendPage(ctx),
      new AlarmsPage(ctx, deps.annun, deps.log),
    ];
    this.body = h('div', { class: 'ls-body' });
    const nav = h('nav', { class: 'ls-tabs', role: 'tablist' });
    PAGE_IDS.forEach((id, i) => {
      const p = pages[i];
      this.pages.set(id, p);
      p.el.style.display = 'none';
      this.body.append(p.el);
      const b = h('button', { role: 'tab', 'data-i18n': `ls.page.${id}`, title: `F${i + 1}`, onclick: () => this.show(id) }, t(`ls.page.${id}`));
      this.tabs.set(id, b);
      nav.append(b);
    });
    this.clock = h('span', { class: 'ls-clock' }, '');
    this.annunView = new AnnunciatorView(deps.annun, { compact: true });
    this.tripBanner = h('div', { class: 'ls-trip', style: { display: 'none' } });
    // Seitenleiste
    const R = (k: string, lbl: string, unit: string, d = 1): HTMLElement => (this.side[k] = new Readout(lbl, unit, d)).el;
    const scram = new GuardedButton('ls.scram', () => deps.send({ type: 'trip' }), { cls: 'big danger' });
    const tusa = new GuardedButton('ls.turbineTrip', () => deps.send({ type: 'turbineTrip' }), { cls: 'danger' });
    this.ackBtn = h('button', { class: 'ls-btn ack', 'data-i18n': 'ls.ack', title: 'Q', onclick: () => deps.annun.acknowledge() }, t('ls.ack'));
    this.hornBtn = h('button', { class: 'ls-btn', 'data-i18n': 'ls.hornOff', onclick: () => this.toggleHorn() }, t('ls.hornOff'));
    const resetBtn = h('button', { class: 'ls-btn', 'data-i18n': 'ls.reset', title: 'R', onclick: () => deps.annun.resetRingback() }, t('ls.reset'));
    const side = h(
      'aside',
      { class: 'ls-side' },
      R('power', 'ls.neutronPower', '%', 1),
      R('pth', 'ls.thermalPower', 'MW', 0),
      R('gen', 'ls.genPower', 'MW', 0),
      R('p', 'ls.pzrPressure', 'bar', 1),
      R('tavg', 'ls.tavgTref', '°C', 1),
      R('pzrL', 'ls.pzrLevel', '%', 1),
      R('ps', 'ls.headerP', 'bar', 1),
      R('sgL', 'ls.sgLevelMean', '%', 1),
      R('boron', 'ls.boronConc', 'ppm', 0),
      R('period', 'ls.period', 's', 0),
      h('div', { class: 'ls-side-btns' }, scram.el, tusa.el, this.ackBtn, this.hornBtn, resetBtn),
    );
    const close = h('button', { class: 'icon-btn ls-close', 'aria-label': t('ls.close'), title: `${t('ls.close')} (L)`, onclick: () => this.close() }, '✕');
    this.el = h(
      'div',
      { class: 'leitstand', role: 'dialog', 'aria-label': t('ls.title'), style: { display: 'none' } },
      h('div', { class: 'ls-head' }, h('b', { 'data-i18n': 'ls.title' }, t('ls.title')), nav, this.clock, close),
      this.annunView.el,
      this.tripBanner,
      h('div', { class: 'ls-main' }, this.body, side),
    );
    parent.append(this.el);
    this.el.addEventListener('click', (e) => {
      if (this.fp && !this.fp.el.contains(e.target as Node) && !(e.target as Element).closest('[data-fp]')) this.closeFaceplate();
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    deps.annun.onChange(() => this.updateAckState());
    this.show('overview');
  }

  private onKey(e: KeyboardEvent): void {
    const tgt = e.target as HTMLElement;
    if (tgt?.closest?.('input, textarea, select') || modalOpen()) return;
    if (e.code === 'KeyL' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      this.toggle();
      e.preventDefault();
      return;
    }
    if (!this.visible) return;
    if (e.key === 'Escape') {
      if (this.fp) this.closeFaceplate();
      else this.close();
    } else if (/^F[1-9]$/.test(e.key)) {
      this.show(PAGE_IDS[Number(e.key.slice(1)) - 1]);
      e.preventDefault();
    } else if (e.code === 'KeyQ') this.deps.annun.acknowledge();
    else if (e.code === 'KeyR') this.deps.annun.resetRingback();
  }

  private toggleHorn(): void {
    this.deps.horn.muted = !this.deps.horn.muted;
    setClass(this.hornBtn, 'on', this.deps.horn.muted);
    this.deps.horn.set(this.deps.annun.unackedPrio());
  }

  private updateAckState(): void {
    const p = this.deps.annun.unackedPrio();
    setClass(this.ackBtn, 'pending', p > 0);
    this.deps.horn.set(p);
  }

  open(page?: PageId): void {
    if (page) this.show(page);
    if (this.visible) return;
    this.visible = true;
    this.el.style.display = '';
    this.pages.get(this.current)?.show?.(true);
    if (this.frame) this.render(this.frame, true);
    this.deps.onVisibility?.(true);
  }

  close(): void {
    if (!this.visible) return;
    this.visible = false;
    this.el.style.display = 'none';
    this.closeFaceplate();
    this.pages.get(this.current)?.show?.(false);
    this.deps.onVisibility?.(false);
  }

  toggle(): void {
    if (this.visible) this.close();
    else this.open();
  }

  show(id: PageId): void {
    const prev = this.pages.get(this.current);
    if (prev) {
      prev.el.style.display = 'none';
      prev.show?.(false);
    }
    this.current = id;
    const p = this.pages.get(id)!;
    p.el.style.display = '';
    if (this.visible) p.show?.(true);
    for (const [k, b] of this.tabs) {
      setClass(b, 'on', k === id);
      b.setAttribute('aria-selected', String(k === id));
    }
    this.closeFaceplate();
    if (this.frame) p.update(this.frame);
  }

  private openFaceplate(id: string, anchor: DOMRect): void {
    this.closeFaceplate();
    const plate = makeFaceplate(id, this.deps.send, (pg) => this.show(pg as PageId));
    if (!plate) return;
    const el = h('div', { class: 'faceplate', role: 'dialog', 'aria-label': plate.title }, h('div', { class: 'fp-head' }, h('b', {}, plate.title), h('button', { class: 'icon-btn', 'aria-label': t('ls.close'), onclick: () => this.closeFaceplate() }, '✕')), plate.el);
    this.el.append(el);
    const host = this.el.getBoundingClientRect();
    const w = 270;
    let x = anchor.right - host.left + 10;
    if (x + w > host.width - 10) x = anchor.left - host.left - w - 10;
    const y = Math.min(Math.max(10, anchor.top - host.top - 20), host.height - 360);
    el.style.left = `${Math.max(10, x)}px`;
    el.style.top = `${Math.max(10, y)}px`;
    this.fp = { plate, el };
    if (this.frame) plate.update(this.frame);
  }

  private closeFaceplate(): void {
    this.fp?.el.remove();
    this.fp = null;
  }

  /** neuer Frame aus der Simulation (wird intern auf ≈ 10 Hz gedrosselt) */
  update(f: SimFrame): void {
    this.frame = f;
    if (!this.visible) return;
    const now = performance.now();
    if (now - this.lastUpdate < 90) {
      // gedrosselt: den jeweils neuesten Frame nachträglich darstellen (sonst bleibt bei
      // gebündelt eintreffenden Frames ein älterer Stand stehen)
      if (!this.trailing)
        this.trailing = window.setTimeout(
          () => {
            this.trailing = 0;
            if (this.visible && this.frame) {
              this.lastUpdate = performance.now();
              this.render(this.frame, false);
            }
          },
          90 - (now - this.lastUpdate),
        );
      return;
    }
    this.lastUpdate = now;
    this.render(f, false);
  }
  private trailing = 0;

  private render(f: SimFrame, _force: boolean): void {
    setText(this.clock, formatSimTime(f.time));
    const s = this.side;
    const r = f.reactor;
    s.power.update(r.powerPct, level(r.powerPct, { hi: 103, hiHi: 109 }), r.powerPct < 1 ? 4 : r.powerPct < 10 ? 2 : 1);
    s.pth.update(r.thermalMW);
    s.gen.update(f.turbine.genPowerMW);
    s.p.update(f.rcs.pressureBar, level(f.rcs.pressureBar, { lo: 152, hi: 163, loLo: 132, hiHi: 170 }));
    s.tavg.text(`${fmt(f.rcs.tAvg, 1)} / ${fmt(f.rcs.tRef, 1)}`, r.powerPct > 10 ? level(Math.abs(f.rcs.tAvg - f.rcs.tRef), { hi: 3 }) : 'ok');
    s.pzrL.update(f.rcs.pzrLevel, level(f.rcs.pzrLevel, { lo: 20, hi: 75, loLo: 10 }));
    s.ps.update(f.secondary.headerPressureBar);
    const sgl = f.sg.reduce((a, g) => a + g.levelNR, 0) / f.sg.length;
    s.sgL.update(sgl, level(Math.min(...f.sg.map((g) => g.levelNR)), { lo: 35, loLo: 20 }));
    s.boron.update(r.boronPpm);
    if (!Number.isFinite(r.periodS) || Math.abs(r.periodS) > 9999) s.period.text('∞');
    else s.period.update(r.periodS, r.periodS > 0 && r.periodS < 20 ? 'alarm' : 'ok');
    if (r.trip) {
      this.tripBanner.style.display = '';
      setText(this.tripBanner, `${t('ls.tripped')} – ${t('ls.firstOut')}: ${t(`cause.${r.tripCause}`)} (${formatSimTime(f.prot.tripTime)})`);
    } else this.tripBanner.style.display = 'none';
    this.pages.get(this.current)?.update(f);
    this.fp?.plate.update(f);
  }

  relabel(): void {
    applyI18n(this.el);
    this.annunView.relabel();
    for (const p of this.pages.values()) p.relabel?.();
  }
}
