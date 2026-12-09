import { h, setClass, setText, modal } from './dom';
import { t, tr, fmt } from '../app/i18n';
import { SCENARIOS, scenarioById, type Malf } from '../sim/scenarios';
import { BREAK } from '../sim/safety/breaks';
import { SCENARIO_TEXT } from '../app/scenarioText';
import { PROCEDURE_TEXT } from '../app/procedureText';
import { evaluate } from '../app/scenarioEval';
import { ShiftLog } from '../app/shiftLog';
import { settings, difficultyLevel, type Difficulty, type SessionPref } from '../app/settings';
import { ranking, type RankEntry } from '../app/ranking';
import { PROCEDURES, procedureById, computeScore, type ScoreResult } from '../sim/session';
import type { SimFrame } from '../sim/frame';
import type { Command } from '../sim/commands';
import type { StartOptions } from '../sim/protocol';
import type { PageId } from './leitstand/leitstand';

export interface ScenarioHooks {
  start(id: string, opts?: StartOptions): void;
  send(c: Command): void;
  log: ShiftLog;
  onVisibility(v: boolean): void;
  /** Leitstand-Bild öffnen (Hinweise der geführten Übungen) */
  openPage(id: PageId): void;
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

const FREE_STARTS = ['hfp', 'part50', 'hzp', 'hsb'] as const;
const DIFFS: Difficulty[] = ['learn', 'normal', 'hardcore'];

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
  { key: 'malf.fwPumpTrip', malf: { id: 'fwPumpTrip', idx: 0 } },
  { key: 'malf.cwPumpTrip', malf: { id: 'cwPumpTrip', value: 2 } },
];

/** Szenario- oder Übungstitel für Ranglisten */
function exerciseTitle(id: string): string {
  const p = PROCEDURE_TEXT[id];
  if (p) return tr(p.title);
  const s = SCENARIO_TEXT[id];
  return s ? tr(s.title) : id;
}

/** Bewertungsblock: drei Teilnoten als Balken, Gesamt und Punkte, Abzüge */
function scoreBlock(r: ScoreResult): HTMLElement {
  const bar = (key: string, v: number | null): HTMLElement =>
    h(
      'div',
      { class: 'sc-row' },
      h('span', { class: 'sc-l' }, t(key)),
      h('span', { class: 'sc-track' }, h('span', { class: 'sc-fill', style: `width:${v === null ? 0 : Math.round(v)}%` })),
      h('span', { class: 'sc-v mono' }, v === null ? t('scn.sc.na') : fmt(v, 0)),
    );
  const ded = r.deductions.length
    ? h('ul', { class: 'sc-ded small' }, ...r.deductions.map((d) => h('li', {}, h('span', {}, t(`scn.ded.${d.key}`)), h('span', { class: 'mono' }, `−${d.pts}`))))
    : h('p', { class: 'small dim' }, t('scn.ded.none'));
  return h(
    'div',
    { class: 'sc-block' },
    h(
      'div',
      { class: 'sc-total' },
      h('span', { class: 'sc-big mono' }, fmt(r.total, 0)),
      h('span', { class: 'sc-sub' }, h('b', {}, t('scn.sc.total')), h('span', { class: 'dim' }, t('scn.sc.points', { p: r.points, f: fmt(r.factor, 2) }))),
    ),
    bar('scn.sc.safety', r.safety),
    bar('scn.sc.stability', r.stability),
    bar('scn.sc.efficiency', r.efficiency),
    ded,
    h('p', { class: 'small dim' }, t('scn.sc.note')),
  );
}

/**
 * Übungen & Störfälle (M6/M7): Auswahlpanel (Übungsmodus und Schwierigkeit, geführte Übungen,
 * Störfall-Szenarien, freie Starts, Störungen frei aufschalten), Lauf-Anzeige mit Checkliste und
 * Live-Bewertung sowie Auswertungsdialoge mit Score und lokaler Rangliste.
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
  private hudScore!: HTMLElement;
  private hudAlert!: HTMLElement;
  private stepsBtn!: HTMLElement;
  private hudId = '';
  private stepsOpen = false;
  private procItems: HTMLElement[] = [];
  private procKey = '';
  /** Sitzung, deren Abschluss-Auswertung schon gezeigt wurde (Übung + Startzeit) */
  private doneShown = '';
  private evalOpen = false;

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
    this.procKey = '';
    if (this.frame) this.update(this.frame);
  }

  private opts(): StartOptions {
    return { mode: settings.get('sessionMode'), difficulty: difficultyLevel() };
  }

  /** aufklappbarer Eintrag (Übung oder Szenario) */
  private item(id: string, title: string, dots: string, detail: HTMLElement, list: HTMLElement): HTMLElement {
    const item = h('div', { class: 'scn-item' });
    const headBtn = h('button', { class: 'scn-item-head', 'aria-expanded': 'false' }, h('span', { class: 'scn-t' }, title), h('span', { class: 'scn-d', title: t('scn.difficulty') }, dots));
    detail.style.display = 'none';
    headBtn.addEventListener('click', () => {
      const open = detail.style.display === 'none';
      this.el.querySelectorAll<HTMLElement>('.scn-detail').forEach((d) => (d.style.display = 'none'));
      this.el.querySelectorAll<HTMLElement>('.scn-item-head').forEach((b) => b.setAttribute('aria-expanded', 'false'));
      detail.style.display = open ? '' : 'none';
      headBtn.setAttribute('aria-expanded', String(open));
      this.open = open ? id : null;
    });
    if (this.open === id) {
      detail.style.display = '';
      headBtn.setAttribute('aria-expanded', 'true');
    }
    item.append(headBtn, detail);
    list.append(item);
    return item;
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

    // Übungsmodus und Schwierigkeit (gelten für Übungen und Szenarien)
    body.append(h('div', { class: 'section-title' }, t('scn.session')));
    const modeDesc = h('p', { class: 'dim small scn-mode-d' });
    const diffDesc = h('p', { class: 'dim small scn-mode-d' });
    const modeChips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': t('scn.session') });
    const diffChips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': t('set.difficulty') });
    const paint = (): void => {
      const m = settings.get('sessionMode');
      const d = settings.get('difficulty');
      modeChips.querySelectorAll<HTMLElement>('button').forEach((b) => {
        setClass(b, 'on', b.dataset.v === m);
        b.setAttribute('aria-checked', String(b.dataset.v === m));
      });
      diffChips.querySelectorAll<HTMLElement>('button').forEach((b) => {
        setClass(b, 'on', b.dataset.v === d);
        b.setAttribute('aria-checked', String(b.dataset.v === d));
      });
      setText(modeDesc, t(`scn.mode.${m}.d`));
      setText(diffDesc, t(`set.diff.${d}.d`));
    };
    for (const m of ['guided', 'expert'] as SessionPref[])
      modeChips.append(h('button', { class: 'chip', role: 'radio', 'data-v': m, onclick: () => (settings.set('sessionMode', m), paint()) }, t(`scn.mode.${m}`)));
    for (const d of DIFFS)
      diffChips.append(h('button', { class: 'chip', role: 'radio', 'data-v': d, onclick: () => (settings.set('difficulty', d), paint()) }, `${'●'.repeat(difficultyLevel(d))} ${t(`set.diff.${d}`)}`));
    body.append(modeChips, modeDesc, diffChips, diffDesc);
    paint();

    // Geführte Übungen
    body.append(h('div', { class: 'section-title' }, t('scn.procedures')));
    const plist = h('div', { class: 'scn-list' });
    for (const def of PROCEDURES) {
      const tx = PROCEDURE_TEXT[def.id];
      if (!tx) continue;
      const detail = h(
        'div',
        { class: 'scn-detail' },
        h('p', { class: 'scn-short' }, tr(tx.short)),
        h('div', { class: 'scn-h' }, t('scn.goal')),
        h('p', {}, tr(tx.goal)),
        h('div', { class: 'scn-h' }, t('scn.checklist')),
        h('ol', { class: 'scn-steps' }, ...def.steps.map((s) => h('li', {}, tr(tx.steps[s.id]?.title ?? s.id)))),
        h('div', { class: 'scn-meta dim small' }, t('scn.procRef', { m: Math.round(def.refTime / 60) })),
        h('button', { class: 'btn primary', onclick: () => this.startScenario(def.id) }, `▶ ${t('scn.procStart')}`),
      );
      this.item(def.id, tr(tx.title), '●●○', detail, plist);
    }
    body.append(plist);

    // Störfälle
    body.append(h('div', { class: 'section-title' }, t('scn.incidents')));
    const list = h('div', { class: 'scn-list' });
    for (const def of SCENARIOS) {
      const tx = SCENARIO_TEXT[def.id];
      if (!tx) continue;
      const dots = '●'.repeat(def.difficulty) + '○'.repeat(3 - def.difficulty);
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
      this.item(def.id, tr(tx.title), dots, detail, list);
    }
    body.append(list);
    body.append(h('div', { class: 'chips scn-rank-btn' }, h('button', { class: 'chip', onclick: () => this.showRanking() }, `🏆 ${t('scn.rank')}`)));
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
    this.hooks.start(id, this.opts());
    this.toggle(false);
  }

  private buildHud(): void {
    this.hudTitle = h('div', { class: 'scn-hud-title' });
    this.hudTime = h('div', { class: 'scn-hud-time' });
    this.hudGoal = h('div', { class: 'scn-hud-goal' });
    this.hudSteps = h('ol', { class: 'scn-steps small' });
    this.hudHint = h('div', { class: 'scn-hud-hint' });
    this.hudAlert = h('div', { class: 'scn-hud-alert', role: 'alert' });
    this.hudScore = h('div', { class: 'scn-hud-score mono', title: t('scn.scoreTitle') });
    this.stepsBtn = h('button', { class: 'chip', onclick: () => this.toggleSteps() }, t(this.stepsOpen ? 'scn.hideSteps' : 'scn.showSteps'));
    this.hudSteps.style.display = this.stepsOpen ? '' : 'none';
    this.hud.append(
      h('div', { class: 'scn-hud-head' }, this.hudTitle, this.hudTime),
      this.hudGoal,
      this.hudAlert,
      this.hudSteps,
      this.hudHint,
      this.hudScore,
      h(
        'div',
        { class: 'scn-hud-btns' },
        this.stepsBtn,
        h('button', { class: 'chip', onclick: () => this.showEvaluation() }, t('scn.evaluate')),
        h('button', { class: 'chip', onclick: () => this.restart() }, t('scn.restart')),
        h('button', { class: 'chip', onclick: () => this.hooks.start('hfp') }, t('scn.end')),
      ),
    );
  }

  private toggleSteps(): void {
    this.stepsOpen = !this.stepsOpen;
    this.hudSteps.style.display = this.stepsOpen ? '' : 'none';
    setText(this.stepsBtn, t(this.stepsOpen ? 'scn.hideSteps' : 'scn.showSteps'));
  }

  private restart(): void {
    if (!this.frame) return;
    const s = this.frame.session;
    this.hooks.start(s.proc || this.frame.scenario.id, { mode: s.mode === 'expert' ? 'expert' : 'guided', difficulty: s.difficulty });
  }

  /** Bewertung der laufenden Sitzung */
  private score(f: SimFrame): ScoreResult {
    const s = f.session;
    if (s.proc) return computeScore(s, { kind: 'startup', now: f.time });
    const tx = SCENARIO_TEXT[f.scenario.id];
    if (tx && f.scenario.t0 >= 0) {
      const res = evaluate(tx.criteria, f.scenario.metrics, f);
      return computeScore(s, { kind: 'scenario', now: f.time, criteria: { ok: res.filter((r) => r.ok).length, n: res.length } });
    }
    return computeScore(s, { kind: 'free', now: f.time });
  }

  /** pro Frame: Lauf-Anzeige nachführen */
  update(f: SimFrame): void {
    this.frame = f;
    const ses = f.session;
    const proc = ses.proc ? procedureById(ses.proc) : undefined;
    if (proc) {
      this.updateProc(f);
      return;
    }
    const sc = f.scenario;
    const def = scenarioById(sc.id);
    const tx = SCENARIO_TEXT[sc.id];
    const active = !!def && !!tx && sc.t0 >= 0;
    this.hud.style.display = active ? '' : 'none';
    if (!active) return;
    if (this.hudId !== sc.id) {
      this.hudId = sc.id;
      this.procKey = '';
      setText(this.hudTitle, tr(tx.title));
      setText(this.hudGoal, tr(tx.short));
      this.hudSteps.replaceChildren(...tx.steps.map((s) => h('li', {}, tr(s))));
      setText(this.hudAlert, '');
      this.stepsBtn.style.display = ses.mode === 'expert' ? 'none' : '';
      if (ses.mode === 'expert' && this.stepsOpen) this.toggleSteps();
    }
    const el = f.time - sc.t0;
    setText(this.hudTime, el < 0 ? t('scn.countdown', { s: Math.ceil(-el) }) : `T+${clock(el)}`);
    setClass(this.hudTime, 'pre', el < 0);
    const ready = el >= def.minTime;
    setText(this.hudHint, ready ? t('scn.evalReady') : el >= 0 ? t('scn.evalAfter', { m: Math.ceil((def.minTime - el) / 60) }) : '');
    setClass(this.hudHint, 'ready', ready);
    this.paintScore(f);
  }

  private paintScore(f: SimFrame): void {
    const r = this.score(f);
    const v = (x: number | null): string => (x === null ? '–' : fmt(x, 0));
    setText(this.hudScore, `${t('scn.sc.hud', { s: v(r.safety), st: v(r.stability), e: v(r.efficiency) })}  ·  ${t('scn.sc.total')} ${fmt(r.total, 0)}`);
  }

  /** Lauf-Anzeige einer geführten Übung: Checkliste, Hinweis zum aktuellen Schritt, Zusatzstörungen */
  private updateProc(f: SimFrame): void {
    const ses = f.session;
    const def = procedureById(ses.proc)!;
    const tx = PROCEDURE_TEXT[def.id];
    this.hud.style.display = '';
    const key = `${def.id}|${ses.t0}|${ses.mode}`;
    const expert = ses.mode === 'expert';
    if (this.procKey !== key) {
      this.procKey = key;
      this.hudId = '';
      setText(this.hudTitle, tr(tx.title));
      setText(this.hudGoal, tr(tx.short));
      this.procItems = def.steps.map((s) => h('li', { class: 'pc-step' }, h('span', { class: 'pc-t' }, tr(tx.steps[s.id]?.title ?? s.id)), h('span', { class: 'pc-time mono' })));
      this.hudSteps.replaceChildren(...this.procItems);
      setClass(this.hudSteps, 'pc-list', true);
      this.stepsBtn.style.display = expert ? 'none' : '';
      if (expert === this.stepsOpen) this.toggleSteps();
    }
    const el = f.time - ses.t0;
    setText(this.hudTime, `T+${clock(el)}`);
    setClass(this.hudTime, 'pre', false);
    def.steps.forEach((_s, i) => {
      const li = this.procItems[i];
      const done = ses.stepT[i] >= 0;
      setClass(li, 'done', done);
      setClass(li, 'cur', i === ses.step && ses.done < 0);
      li.setAttribute('aria-label', `${tr(tx.steps[def.steps[i].id]?.title ?? '')}: ${done ? t('scn.stepDone') : i === ses.step ? t('scn.stepCurrent') : ''}`);
      setText(li.lastElementChild as HTMLElement, done ? `T+${clock(ses.stepT[i] - ses.t0)}` : '');
    });
    // Hinweis / Fortschritt
    const cur = def.steps[ses.step];
    const stx = cur ? tx.steps[cur.id] : undefined;
    this.hudHint.replaceChildren();
    setClass(this.hudHint, 'ready', ses.done >= 0);
    if (ses.done >= 0) setText(this.hudHint, t('scn.goalReached', { t: clock(ses.done - ses.t0) }));
    else if (expert) setText(this.hudHint, t('scn.progress', { i: ses.step + 1, n: def.steps.length }));
    else if (stx) {
      this.hudHint.append(h('b', {}, `${ses.step + 1}/${def.steps.length} · ${tr(stx.title)}`), h('span', { class: 'pc-hint' }, tr(stx.hint)));
      if (stx.page) {
        const pg = stx.page;
        this.hudHint.append(h('button', { class: 'chip pc-open', onclick: () => this.hooks.openPage(pg) }, `↗ ${t('scn.openPage')}: ${t(`ls.page.${pg}`)}`));
      }
    }
    // Zusatzstörungen (Grad 2/3): Hinweis bleibt sichtbar, bis die Ursache behoben ist
    this.hudAlert.replaceChildren();
    const fwOk = f.secondary.fwPumps.filter((p) => p).length >= 2;
    for (const [bit, d] of Object.entries(tx.disturb)) {
      const b = Number(bit);
      if (!(ses.disturb & b)) continue;
      const fixed = b === 1 ? fwOk : f.secondary.cwPumps >= 4;
      if (fixed) continue;
      this.hudAlert.append(
        h('div', {}, h('b', {}, `⚠ ${t('scn.disturb')}: `), tr(d.text), expert ? null : h('button', { class: 'chip pc-open', onclick: () => this.hooks.openPage(d.page) }, `↗ ${t(`ls.page.${d.page}`)}`)),
      );
    }
    this.paintScore(f);
    // Ziel erreicht: Auswertung einmal automatisch öffnen
    const doneKey = `${key}|${ses.done}`;
    if (ses.done >= 0 && this.doneShown !== doneKey && !this.evalOpen) {
      this.doneShown = doneKey;
      this.showEvaluation();
    }
  }

  /** Auswertungsdialog: Übung (Checkliste) oder Szenario (Kriterien), jeweils mit Score und Rangliste */
  showEvaluation(): void {
    const f = this.frame;
    if (!f) return;
    if (f.session.proc) {
      this.showProcEvaluation(f);
      return;
    }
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
    const score = this.score(f);
    const body = h(
      'div',
      { class: 'scn-eval-body' },
      h('p', { class: `scn-score ${ok === res.length ? 'all' : ok >= res.length / 2 ? 'part' : 'low'}` }, t('scn.score', { ok, n: res.length })),
      table,
      facts,
      h('div', { class: 'section-title' }, t('scn.scoreTitle')),
      scoreBlock(score),
      this.rankForm(sc.id, f, score, el >= scenarioById(sc.id)!.minTime),
      h('div', { class: 'section-title' }, t('scn.timeline')),
      this.timeline(sc.t0),
      h('p', { class: 'dim small' }, t('scn.evalNote')),
    );
    this.openEval(`${t('scn.evaluation')}: ${tr(tx.title)}`, body);
  }

  private showProcEvaluation(f: SimFrame): void {
    const ses = f.session;
    const def = procedureById(ses.proc)!;
    const tx = PROCEDURE_TEXT[def.id];
    const score = this.score(f);
    const m = ses.score;
    const status =
      ses.done >= 0
        ? h('p', { class: 'scn-score all' }, t('scn.goalReached', { t: clock(ses.done - ses.t0) }))
        : h('p', { class: 'scn-score part' }, t('scn.goalOpen', { i: ses.step, n: def.steps.length }));
    const table = h(
      'table',
      { class: 'scn-eval' },
      h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, t('scn.stepCol')), h('th', {}, t('scn.stepTime')))),
      h(
        'tbody',
        {},
        ...def.steps.map((s, i) => {
          const done = ses.stepT[i] >= 0;
          return h(
            'tr',
            { class: done ? 'ok' : 'open' },
            h('td', { class: 'mark', 'aria-label': done ? t('scn.stepDone') : '' }, done ? '✔' : '·'),
            h('td', {}, tr(tx.steps[s.id]?.title ?? s.id)),
            h('td', { class: 'mono' }, done ? `T+${clock(ses.stepT[i] - ses.t0)}` : '–'),
          );
        }),
      ),
    );
    const facts = h(
      'div',
      { class: 'scn-facts small dim' },
      t('scn.procFacts', {
        trips: m.trips,
        tt: m.turbineTrips,
        p1: m.p1Alarms,
        per: m.periodMin < 1e8 ? `${fmt(m.periodMin, 0)} s` : '–',
        e: fmt(m.energyMWh, 0),
      }),
    );
    const body = h(
      'div',
      { class: 'scn-eval-body' },
      status,
      h('div', { class: 'section-title' }, t('scn.scoreTitle')),
      scoreBlock(score),
      this.rankForm(def.id, f, score, ses.done >= 0),
      h('div', { class: 'section-title' }, t('scn.checklist')),
      table,
      facts,
      h('div', { class: 'section-title' }, t('scn.timeline')),
      this.timeline(ses.t0),
    );
    this.openEval(`${t('scn.evaluation')}: ${tr(tx.title)}`, body);
  }

  private openEval(title: string, body: HTMLElement): void {
    this.evalOpen = true;
    const close = modal(title, body, { wide: true, onClose: () => (this.evalOpen = false) });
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

  private timeline(t0: number): HTMLElement {
    const timeline = h('ol', { class: 'scn-timeline' });
    const entries = this.hooks.log.entries.filter((e) => e.t >= t0 - 1 && (e.kind !== 'event' || (e.sev ?? 0) >= 1 || e.key.startsWith('ev.malf') || e.key.startsWith('ev.proc')));
    for (const e of entries.slice(0, 80)) {
      timeline.append(h('li', { class: `k-${e.kind} s${e.sev ?? 0}` }, h('span', { class: 'mono' }, `T+${clock(e.t - t0)}`), h('span', {}, ShiftLog.text(e))));
    }
    if (!entries.length) timeline.append(h('li', { class: 'dim' }, t('scn.noEvents')));
    return timeline;
  }

  /** Formular „In Rangliste eintragen“ (einmal je Auswertung) */
  private rankForm(id: string, f: SimFrame, r: ScoreResult, enabled: boolean): HTMLElement {
    const ses = f.session;
    const name = h('input', { type: 'text', class: 'scn-name', maxlength: '24', value: ranking.playerName, placeholder: t('scn.anon'), 'aria-label': t('scn.rankName') }) as HTMLInputElement;
    const msg = h('span', { class: 'small dim' }, enabled ? '' : t(ses.proc ? 'scn.rankAfterGoal' : 'scn.rankAfterTime'));
    const top = h('div', { class: 'scn-rank-top' }, this.rankTable(ranking.forId(id).slice(0, 5), false));
    const btn = h('button', { class: 'btn primary' }, t('scn.rankSave')) as HTMLButtonElement;
    btn.disabled = !enabled;
    btn.addEventListener('click', () => {
      ranking.playerName = name.value.trim();
      const e: RankEntry = {
        id,
        name: name.value.trim() || t('scn.anon'),
        mode: ses.mode,
        difficulty: ses.difficulty,
        points: r.points,
        total: Math.round(r.total),
        safety: Math.round(r.safety),
        stability: r.stability === null ? null : Math.round(r.stability),
        efficiency: r.efficiency === null ? null : Math.round(r.efficiency),
        simTime: Math.round(f.time - ses.t0),
        date: new Date().toISOString(),
      };
      const rank = ranking.add(e);
      setText(msg, rank > 0 ? t('scn.rankSaved', { r: rank }) : t('scn.rankNotTop'));
      btn.disabled = true;
      top.replaceChildren(this.rankTable(ranking.forId(id).slice(0, 5), false, e));
    });
    return h('div', { class: 'scn-rank-form' }, h('div', { class: 'section-title' }, t('scn.rank')), h('div', { class: 'row-wrap' }, name, btn, msg), top);
  }

  private rankTable(list: RankEntry[], withEx: boolean, mark?: RankEntry): HTMLElement {
    if (!list.length) return h('p', { class: 'dim small' }, t('scn.rankEmpty'));
    const dl = (d: 1 | 2 | 3): string => '●'.repeat(d) + '○'.repeat(3 - d);
    return h(
      'table',
      { class: 'scn-eval scn-rank' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', {}, t('scn.rankCol.pos')),
          withEx ? h('th', {}, t('scn.rankCol.ex')) : null,
          h('th', {}, t('scn.rankName')),
          h('th', {}, t('scn.rankCol.pts')),
          h('th', {}, `${t('scn.sc.safety')} / ${t('scn.sc.stability')} / ${t('scn.sc.efficiency')}`),
          h('th', {}, t('scn.rankCol.mode')),
          h('th', {}, t('scn.rankCol.date')),
        ),
      ),
      h(
        'tbody',
        {},
        ...list.map((e, i) =>
          h(
            'tr',
            { class: e === mark ? 'me' : '' },
            h('td', { class: 'mono' }, String(i + 1)),
            withEx ? h('td', {}, exerciseTitle(e.id)) : null,
            h('td', {}, e.name),
            h('td', { class: 'mono' }, String(e.points)),
            h('td', { class: 'mono dim' }, [e.safety, e.stability, e.efficiency].map((v) => (v === null ? '–' : String(v))).join(' / ')),
            h('td', { class: 'small' }, `${t(`scn.mode.${e.mode === 'expert' ? 'expert' : 'guided'}`)} ${dl(e.difficulty)}`),
            h('td', { class: 'small dim' }, new Date(e.date).toLocaleDateString(settings.get('lang') === 'de' ? 'de-DE' : 'en-GB')),
          ),
        ),
      ),
    );
  }

  /** Ranglisten-Dialog: alle Übungen, beste Einträge zuerst */
  showRanking(): void {
    const ids = [...new Set(ranking.all().map((e) => e.id))];
    const body = h('div', { class: 'scn-eval-body' }, h('p', { class: 'dim small' }, t('scn.rankLocal')));
    if (!ids.length) body.append(h('p', { class: 'dim' }, t('scn.rankEmpty')));
    for (const id of ids) body.append(h('div', { class: 'section-title' }, exerciseTitle(id)), this.rankTable(ranking.forId(id).slice(0, 10), false));
    const close = modal(t('scn.rank'), body, { wide: true });
    body.append(
      h(
        'div',
        { class: 'scn-hud-btns' },
        h('button', { class: 'btn', onclick: () => close() }, t('menu.close')),
        ids.length
          ? h(
              'button',
              {
                class: 'btn danger',
                onclick: () => {
                  if (confirm(t('scn.rankClearConfirm'))) {
                    ranking.clear();
                    close();
                  }
                },
              },
              t('scn.rankClear'),
            )
          : null,
      ),
    );
  }
}
