import { h, download } from '../../dom';
import { t } from '../../../app/i18n';
import type { SimFrame } from '../../../sim/frame';
import { formatSimTime } from '../../hud';
import { ShiftLog, type LogEntry } from '../../../app/shiftLog';
import type { AnnunciatorModel } from '../annunciator';
import { Segmented } from '../widgets';
import type { LsContext, Page } from './page';

/** Meldungsliste (kommend/gehend, chronologisch) und Schichtbuch mit Notizen */
export class AlarmsPage implements Page {
  readonly id = 'alarms';
  readonly el: HTMLElement;
  private list: HTMLElement;
  private logList: HTMLElement;
  private filter: Segmented<string>;
  private prio = 3;
  private shownAlarms = -1;
  private shownLog = -1;
  private visible = false;
  private now = 0;

  constructor(
    _ctx: LsContext,
    private annun: AnnunciatorModel,
    private log: ShiftLog,
  ) {
    this.filter = new Segmented(
      [
        { value: '1', labelKey: 'ls.prio1' },
        { value: '2', labelKey: 'ls.prio12' },
        { value: '3', labelKey: 'ls.prioAll' },
      ],
      (v) => {
        this.prio = Number(v);
        this.filter.update(v);
        this.shownAlarms = -1;
        this.render();
      },
      { small: true },
    );
    this.filter.update('3');
    this.list = h('div', { class: 'al-list', role: 'log' });
    this.logList = h('div', { class: 'al-list', role: 'log' });
    const note = h('input', { type: 'text', class: 'note-in', placeholder: t('ls.notePlaceholder'), maxlength: 300 });
    note.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && note.value.trim()) {
        this.log.note(this.now, note.value.trim());
        note.value = '';
      }
    });
    const exp = h('button', { class: 'ls-btn', 'data-i18n': 'ls.exportLog', onclick: () => this.exportLog() }, t('ls.exportLog'));
    this.el = h(
      'div',
      { class: 'ls-page ls-grid-2' },
      h('section', { class: 'ls-box' }, h('h3', { 'data-i18n': 'ls.box.alarmList' }, t('ls.box.alarmList')), h('div', { class: 'ls-row' }, this.filter.el), this.list),
      h('section', { class: 'ls-box' }, h('h3', { 'data-i18n': 'ls.box.shiftLog' }, t('ls.box.shiftLog')), h('div', { class: 'ls-row' }, note, exp), this.logList),
    );
    log.onAdd(() => {
      if (this.visible) this.renderLog();
    });
  }

  show(v: boolean): void {
    this.visible = v;
    if (v) {
      this.shownAlarms = -1;
      this.shownLog = -1;
      this.render();
      this.renderLog();
    }
  }

  update(f: SimFrame): void {
    this.now = f.time;
    if (!this.visible) return;
    if (this.annun.log.length !== this.shownAlarms) this.render();
  }

  private render(): void {
    const log = this.annun.log;
    this.shownAlarms = log.length;
    this.list.textContent = '';
    const rows: HTMLElement[] = [];
    for (let i = log.length - 1; i >= 0 && rows.length < 300; i--) {
      const e = log[i];
      if (e.prio > this.prio) continue;
      rows.push(
        h(
          'div',
          { class: `al-row p${e.prio} ${e.on ? 'come' : 'go'}` },
          h('span', { class: 'al-t' }, formatSimTime(e.t)),
          h('span', { class: 'al-p' }, String(e.prio)),
          h('span', { class: 'al-x' }, t(`alarm.${e.key}`)),
          h('span', { class: 'al-s' }, t(e.on ? 'ls.come' : 'ls.go')),
        ),
      );
    }
    if (!rows.length) rows.push(h('div', { class: 'ls-note' }, t('ls.noAlarms')));
    this.list.append(...rows);
  }

  private renderLog(): void {
    const ent = this.log.entries;
    if (ent.length === this.shownLog) return;
    this.shownLog = ent.length;
    this.logList.textContent = '';
    const rows: HTMLElement[] = [];
    for (let i = ent.length - 1; i >= 0 && rows.length < 400; i--) rows.push(this.logRow(ent[i]));
    if (!rows.length) rows.push(h('div', { class: 'ls-note' }, t('ls.noLog')));
    this.logList.append(...rows);
  }

  private logRow(e: LogEntry): HTMLElement {
    const icon = e.kind === 'cmd' ? '⌨' : e.kind === 'note' ? '✎' : (e.sev ?? 0) >= 3 ? '⚠' : '•';
    return h('div', { class: `al-row log-${e.kind} ${(e.sev ?? 0) >= 3 ? 'p1' : ''}` }, h('span', { class: 'al-t' }, formatSimTime(e.t)), h('span', { class: 'al-p' }, icon), h('span', { class: 'al-x' }, ShiftLog.text(e)));
  }

  private exportLog(): void {
    const lines = [t('ls.box.shiftLog'), t('app.disclaimer'), ''];
    for (const e of this.log.entries) lines.push(`${formatSimTime(e.t)}\t${e.kind}\t${ShiftLog.text(e)}`);
    download('schichtbuch.txt', lines.join('\n'), 'text/plain');
  }

  relabel(): void {
    this.shownAlarms = -1;
    this.shownLog = -1;
    if (this.visible) {
      this.render();
      this.renderLog();
    }
  }
}
