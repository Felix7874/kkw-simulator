import { h, setClass, setText, modal } from './dom';
import { t, tr, fmt } from '../app/i18n';
import { SCENARIOS, scenarioById, type Malf } from '../sim/scenarios';
import { BREAK } from '../sim/safety/breaks';
import { SCENARIO_TEXT } from '../app/scenarioText';
import { evaluate } from '../app/scenarioEval';
import { ShiftLog } from '../app/shiftLog';
import type { SimFrame } from '../sim/frame';
import type { Command } from '../sim/commands';

export interface ScenarioHooks {
  start(id: string): void;
  send(c: Command): void;
  log: ShiftLog;
  onVisibility(v: boolean): void;
}

/** Zeit als m:ss bzw. h:mm:ss */
function clock(s: number): string {
  const a = Math.abs(Math.round(s));
  const hh = Math.floor(a / 3600);
  const mm = Math.floor((a % 3600) / 60);
  const ss = a % 60;
  const p = (x: number) => String(x).padStart(2, '0');
  return hh > 0 ? `${hh}:${p(mm)}:${p(ss)}` : `${mm}:${p(ss)}`;
}

const FREE_STARTS = ['hfp', 'part50', 'hzp'] as const;

const MALF_BUTTONS: { key: string; malf: Malf }[] = [
  { key: 'malf.smallLeak', malf: { id: 'loca', idx: 0, value: BREAK.SMALL } },
  { key: 'malf.largeLeak', malf: { id: 'loca', idx: 0, value: BREAK.LARGE } },
  { key: 'malf.sgtr', malf: { id: 'sgtr', idx: 0, value: BREAK.TUBE } },
  { key: 'malf.grid', malf: { id: 'grid', value: 0 } },
  { key: 'malf.gridBack', malf: { id: 'grid', value: 1 } },
  { key: 'malf.diesels', malf: { id: 'dieselFail', idx: -1, value: 1 } },
  { key: 'malf.efwDiesels', malf: { id: 'efwDieselFail', idx: -1, value: 1 } },
  { key: 'malf.hpFail', malf: { id: 'hpFail', idx: -1, value: 1 } },
  { key: 'malf.lpFail', malf: { id: 'lpFail', idx: -1, value: 1 } },
  { key: 'malf.fwLoss', malf: { id: 'fwLoss', value: 1 } },
  { key: 'malf.rcpTrip', malf: { id: 'rcpTrip', idx: 1 } },
  { key: 'malf.porv', malf: { id: 'porvStuck', value: 1 } },
  { key: 'malf.rodDrop', malf: { id: 'rodDrop', idx: 30 } },
  { key: 'malf.turbineTrip', malf: { id: 'turbineTrip' } },
];

/**
 * Szenarien (M6): Auswahlpanel (Störfälle mit Lernziel, Ablauf, Handlungsschritten; freie Starts;
 * Störungen frei aufschalten), Lauf-Anzeige während eines Szenarios und Auswertungsdialog
 * mit Kriterien und Zeitleiste aus dem Schichtbuch.
 */
export class ScenarioPanel {
  readonly el: HTMLElement;
  readonly hud: HTMLElement;
  private open: string | null = null;
  private frame: SimFrame | null = null;
  private hudTitle!: HTMLElement;
  private hudTime!: HTMLElement;
  private hudGoal!: HTMLElement;
  private hudSteps!: HTMLElement;
  private hudHint!: HTMLElement;
  private hudId = '';
  private stepsOpen = false;

  constructor(
    parent: HTMLElement,
    private hooks: ScenarioHooks,
  ) {
    this.el = h('section', { class: 'panel tool-panel scn-panel', 'aria-label': t('scn.title') });
    this.el.style.display = 'none';
    this.hud = h('section', { class: 'scn-hud', 'aria-live': 'polite' });
    this.hud.style.display = 'none';
    parent.append(this.el, this.hud);
    this.build();
    this.buildHud();
  }

  get visible(): boolean {
    return this.el.style.display !== 'none';
  }

  toggle(force?: boolean): void {
    const v = force ?? !this.visible;
    this.el.style.display = v ? '' : 'none';
    this.hooks.onVisibility(v);
  }

  relabel(): void {
    this.el.replaceChildren();
    this.build();
    this.hud.replaceChildren();
    this.buildHud();
    this.hudId = '';
    if (this.frame) this.update(this.frame);
  }

  private build(): void {
    const head = h(
      'div',
      { class: 'panel-head' },
      h('span', {}, t('scn.title')),
      h('button', { class: 'icon-btn', title: t('menu.close'), 'aria-label': t('menu.close'), onclick: () => this.toggle(false) }, '✕'),
    );
    const body = h('div', { class: 'panel-body' });
    this.el.append(head, body);
    body.append(h('div', { class: 'section-title' }, t('scn.incidents')));
    const list = h('div', { class: 'scn-list' });
    for (const def of SCENARIOS) {
      const tx = SCENARIO_TEXT[def.id];
      if (!tx) continue;
      const item = h('div', { class: 'scn-item' });
      const dots = '●'.repeat(def.difficulty) + '○'.repeat(3 - def.difficulty);
      const headBtn = h(
        'button',
        { class: 'scn-item-head', 'aria-expanded': 'false' },
        h('span', { class: 'scn-t' }, tr(tx.title)),
        h('span', { class: 'scn-d', title: t('scn.difficulty') }, dots),
      );
      const detail = h(
        'div',
        { class: 'scn-detail' },
        h('p', { class: 'scn-short' }, tr(tx.short)),
        h('div', { class: 'scn-h' }, t('scn.goal')),
        h('p', {}, tr(tx.goal)),
        h('div', { class: 'scn-h' }, t('scn.course')),
        h('p', { class: 'dim' }, tr(tx.course)),
        h('div', { class: 'scn-h' }, t('scn.steps')),
        h('ol', { class: 'scn-steps' }, ...tx.steps.map((s) => h('li', {}, tr(s)))),
        h('div', { class: 'scn-meta dim small' }, t('scn.duration', { m: Math.round(def.minTime / 60) })),
        h('button', { class: 'btn primary', onclick: () => this.startScenario(def.id) }, `▶ ${t('scn.start')}`),
      );
      detail.style.display = 'none';
      headBtn.addEventListener('click', () => {
        const open = detail.style.display === 'none';
        list.querySelectorAll<HTMLElement>('.scn-detail').forEach((d) => (d.style.display = 'none'));
        list.querySelectorAll<HTMLElement>('.scn-item-head').forEach((b) => b.setAttribute('aria-expanded', 'false'));
        detail.style.display = open ? '' : 'none';
        headBtn.setAttribute('aria-expanded', String(open));
        this.open = open ? def.id : null;
      });
      if (this.open === def.id) {
        detail.style.display = '';
        headBtn.setAttribute('aria-expanded', 'true');
      }
      item.append(headBtn, detail);
      list.append(item);
    }
    body.append(list);
    body.append(h('div', { class: 'section-title' }, t('scn.free')));
    const free = h('div', { class: 'chips' });
    for (const id of FREE_STARTS) free.append(h('button', { class: 'chip', onclick: () => this.startScenario(id) }, t(`scn.freeStart.${id}`)));
    body.append(free);
    body.append(h('div', { class: 'section-title' }, t('scn.malf')), h('p', { class: 'dim small' }, t('scn.malfHint')));
    const malf = h('div', { class: 'chips' });
    for (const m of MALF_BUTTONS) malf.append(h('button', { class: 'chip warn', onclick: () => this.hooks.send({ type: 'malf', malf: m.malf }) }, t(m.key)));
    body.append(malf);
  }

  private startScenario(id: string): void {
    this.hooks.start(id);
    this.toggle(false);
  }

  private buildHud(): void {
    this.hudTitle = h('div', { class: 'scn-hud-title' });
    this.hudTime = h('div', { class: 'scn-hud-time' });
    this.hudGoal = h('div', { class: 'scn-hud-goal' });
    this.hudSteps = h('ol', { class: 'scn-steps small' });
    this.hudHint = h('div', { class: 'scn-hud-hint' });
    const stepsBtn = h('button', { class: 'chip', onclick: () => this.toggleSteps(stepsBtn) }, t('scn.showSteps'));
    this.hudSteps.style.display = this.stepsOpen ? '' : 'none';
    this.hud.append(
      h('div', { class: 'scn-hud-head' }, this.hudTitle, this.hudTime),
      this.hudGoal,
      this.hudSteps,
      this.hudHint,
      h(
        'div',
        { class: 'scn-hud-btns' },
        stepsBtn,
        h('button', { class: 'chip', onclick: () => this.showEvaluation() }, t('scn.evaluate')),
        h('button', { class: 'chip', onclick: () => this.restart() }, t('scn.restart')),
        h('button', { class: 'chip', onclick: () => this.hooks.start('hfp') }, t('scn.end')),
      ),
    );
  }

  private toggleSteps(btn: HTMLElement): void {
    this.stepsOpen = !this.stepsOpen;
    this.hudSteps.style.display = this.stepsOpen ? '' : 'none';
    setText(btn, t(this.stepsOpen ? 'scn.hideSteps' : 'scn.showSteps'));
  }

  private restart(): void {
    if (this.frame) this.hooks.start(this.frame.scenario.id);
  }

  /** pro Frame: Lauf-Anzeige nachführen */
  update(f: SimFrame): void {
    this.frame = f;
    const sc = f.scenario;
    const def = scenarioById(sc.id);
    const tx = SCENARIO_TEXT[sc.id];
    const active = !!def && !!tx && sc.t0 >= 0;
    this.hud.style.display = active ? '' : 'none';
    if (!active) return;
    if (this.hudId !== sc.id) {
      this.hudId = sc.id;
      setText(this.hudTitle, tr(tx.title));
      setText(this.hudGoal, tr(tx.short));
      this.hudSteps.replaceChildren(...tx.steps.map((s) => h('li', {}, tr(s))));
    }
    const el = f.time - sc.t0;
    setText(this.hudTime, el < 0 ? t('scn.countdown', { s: Math.ceil(-el) }) : `T+${clock(el)}`);
    setClass(this.hudTime, 'pre', el < 0);
    const ready = el >= def.minTime;
    setText(this.hudHint, ready ? t('scn.evalReady') : el >= 0 ? t('scn.evalAfter', { m: Math.ceil((def.minTime - el) / 60) }) : '');
    setClass(this.hudHint, 'ready', ready);
  }

  /** Auswertungsdialog: Kriterien und Zeitleiste */
  showEvaluation(): void {
    const f = this.frame;
    if (!f) return;
    const sc = f.scenario;
    const tx = SCENARIO_TEXT[sc.id];
    if (!tx) return;
    const res = evaluate(tx.criteria, sc.metrics, f);
    const ok = res.filter((r) => r.ok).length;
    const el = f.time - sc.t0;
    const table = h(
      'table',
      { class: 'scn-eval' },
      h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, t('scn.criterion')), h('th', {}, t('scn.value')), h('th', {}, t('scn.limit')))),
      h(
        'tbody',
        {},
        ...res.map((r) =>
          h(
            'tr',
            { class: r.ok ? 'ok' : 'fail' },
            h('td', { class: 'mark', 'aria-label': r.ok ? t('scn.passed') : t('scn.failed') }, r.ok ? '✔' : '✘'),
            h('td', {}, tr(r.label)),
            h('td', { class: 'mono' }, tr(r.value)),
            h('td', { class: 'mono dim' }, tr(r.limit)),
          ),
        ),
      ),
    );
    const timeline = h('ol', { class: 'scn-timeline' });
    const entries = this.hooks.log.entries.filter((e) => e.t >= sc.t0 - 1 && (e.kind !== 'event' || (e.sev ?? 0) >= 1 || e.key.startsWith('ev.malf')));
    for (const e of entries.slice(0, 60)) {
      timeline.append(
        h('li', { class: `k-${e.kind} s${e.sev ?? 0}` }, h('span', { class: 'mono' }, `T+${clock(e.t - sc.t0)}`), h('span', {}, ShiftLog.text(e))),
      );
    }
    if (!entries.length) timeline.append(h('li', { class: 'dim' }, t('scn.noEvents')));
    const m = sc.metrics;
    const facts = h(
      'div',
      { class: 'scn-facts small dim' },
      t('scn.facts', {
        t: clock(Math.max(0, el)),
        trip: m.tTrip >= 0 ? `${fmt(m.tTrip, 1)} s` : '–',
        si: m.tSi >= 0 ? `${fmt(m.tSi, 1)} s` : '–',
        mass: fmt(m.massLost / 1000, 1),
        unc: fmt(m.uncovered, 0),
      }),
    );
    const body = h(
      'div',
      { class: 'scn-eval-body' },
      h('p', { class: `scn-score ${ok === res.length ? 'all' : ok >= res.length / 2 ? 'part' : 'low'}` }, t('scn.score', { ok, n: res.length })),
      table,
      facts,
      h('div', { class: 'section-title' }, t('scn.timeline')),
      timeline,
      h('p', { class: 'dim small' }, t('scn.evalNote')),
    );
    const close = modal(`${t('scn.evaluation')}: ${tr(tx.title)}`, body, { wide: true });
    body.append(
      h(
        'div',
        { class: 'scn-hud-btns' },
        h('button', { class: 'btn', onclick: () => close() }, t('scn.continue')),
        h('button', { class: 'btn', onclick: () => (close(), this.restart()) }, t('scn.restart')),
        h('button', { class: 'btn primary', onclick: () => (close(), this.hooks.start('hfp')) }, t('scn.end')),
      ),
    );
  }
}
