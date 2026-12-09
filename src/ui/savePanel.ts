import { h, modal, setText, download, toast } from './dom';
import { t, tr, fmt } from '../app/i18n';
import { settings } from '../app/settings';
import { saveStore, makeMeta, toJson, fromJson, exportFileName, SaveError, type SaveMeta, type SaveRecord } from '../app/savegames';
import { PROCEDURE_TEXT } from '../app/procedureText';
import { SCENARIO_TEXT } from '../app/scenarioText';
import type { PlantState } from '../sim/state';
import type { LogEntry } from '../app/shiftLog';

export interface SaveHooks {
  /** aktuellen Zustand aus dem Worker holen */
  snapshot(): Promise<PlantState>;
  log(): LogEntry[];
  /** Spielstand in die Simulation laden */
  load(rec: SaveRecord): void;
}

function clock(s: number): string {
  const a = Math.max(0, Math.round(s));
  const p = (x: number) => String(x).padStart(2, '0');
  return `${Math.floor(a / 3600)}:${p(Math.floor((a % 3600) / 60))}:${p(a % 60)}`;
}

function exerciseName(m: Pick<SaveMeta, 'scenario' | 'proc'>): string {
  if (m.proc && PROCEDURE_TEXT[m.proc]) return tr(PROCEDURE_TEXT[m.proc].title);
  if (SCENARIO_TEXT[m.scenario]) return tr(SCENARIO_TEXT[m.scenario].title);
  const k = `scn.freeStart.${m.scenario}`;
  const v = t(k);
  return v !== k ? `${t('scn.free')}: ${v}` : t('scn.free');
}

function errText(e: unknown): string {
  if (e instanceof SaveError) {
    const d = e.message.includes(': ') ? e.message.slice(e.message.indexOf(': ') + 2) : '';
    return `${t(e.key)}${d ? ` (${d})` : ''}`;
  }
  return e instanceof Error ? e.message : String(e);
}

/**
 * Spielstände (M7): Speichern im Browser (IndexedDB), Liste mit Laden/Export/Löschen, Import aus
 * *.kkwsave.json. Alles lokal – nichts verlässt den Rechner außer über den Datei-Export.
 */
export class SavePanel {
  private list!: HTMLElement;
  private close: (() => void) | null = null;
  /** laufende Nummer der Listenabfrage (ältere, später eintreffende Ergebnisse verwerfen) */
  private seq = 0;

  constructor(private hooks: SaveHooks) {}

  open(): void {
    if (this.close) return;
    const name = h('input', { type: 'text', class: 'scn-name sv-name', maxlength: '80', 'aria-label': t('save.name'), placeholder: t('save.name') }) as HTMLInputElement;
    void this.hooks.snapshot().then((st) => {
      if (!name.value) name.value = `${exerciseName({ scenario: st.scenario.id, proc: st.session.proc })} · T+${clock(st.t)}`;
    });
    const file = h('input', { type: 'file', accept: '.json,application/json', class: 'sv-file', 'aria-label': t('save.import') }) as HTMLInputElement;
    file.addEventListener('change', () => void this.importFile(file));
    this.list = h('div', { class: 'sv-list' }, h('p', { class: 'dim small' }, t('save.loading')));
    const body = h(
      'div',
      { class: 'sv-body' },
      h('p', { class: 'dim small' }, t('save.note')),
      h(
        'div',
        { class: 'row-wrap sv-actions' },
        name,
        h('button', { class: 'btn primary sv-save', onclick: (e: Event) => void this.saveNow(name.value, e.currentTarget as HTMLButtonElement) }, `💾 ${t('save.save')}`),
        h('button', { class: 'btn', onclick: () => void this.exportNow(name.value) }, `⤓ ${t('save.exportNow')}`),
        h('button', { class: 'btn', onclick: () => file.click() }, `⤒ ${t('save.import')}`),
        file,
      ),
      h('div', { class: 'section-title' }, t('save.list')),
      this.list,
    );
    this.close = modal(t('save.title'), body, { wide: true, onClose: () => (this.close = null) });
    void this.refresh();
  }

  private async current(name: string): Promise<SaveRecord> {
    const st = await this.hooks.snapshot();
    return { meta: makeMeta(st, name), state: st, log: this.hooks.log().slice(-5000) };
  }

  private async saveNow(name: string, btn: HTMLButtonElement): Promise<void> {
    if (btn.disabled) return;
    btn.disabled = true;
    const label = btn.textContent ?? '';
    btn.textContent = `⏳ ${t('save.saving')}`;
    try {
      await saveStore.put(await this.current(name));
      toast(t('save.saved'), 'ok', 2200);
      await this.refresh();
    } catch (e) {
      toast(errText(e), 'alarm', 6000);
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  private async exportNow(name: string): Promise<void> {
    const rec = await this.current(name);
    download(exportFileName(rec.meta), toJson(rec));
  }

  private async importFile(input: HTMLInputElement): Promise<void> {
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    try {
      if (f.size > 30 * 1024 * 1024) throw new SaveError('save.err.size');
      const rec = fromJson(await f.text());
      await saveStore.put(rec);
      toast(t('save.imported', { n: rec.meta.name }), 'ok', 3000);
      await this.refresh();
    } catch (e) {
      toast(`${t('save.importFail')}: ${errText(e)}`, 'alarm', 7000);
    }
  }

  private async refresh(): Promise<void> {
    const my = ++this.seq;
    let metas: SaveMeta[];
    try {
      metas = await saveStore.list();
    } catch (e) {
      if (my === this.seq) this.list.replaceChildren(h('p', { class: 'alarm-text' }, errText(e)));
      return;
    }
    if (my !== this.seq) return;
    if (!metas.length) {
      this.list.replaceChildren(h('p', { class: 'dim' }, t('save.empty')));
      return;
    }
    const loc = settings.get('lang') === 'de' ? 'de-DE' : 'en-GB';
    const rows = metas.map((m) => {
      const status = h('span', { class: 'small dim' });
      return h(
        'tr',
        {},
        h('td', {}, h('div', { class: 'sv-n' }, m.name), h('div', { class: 'small dim' }, exerciseName(m))),
        h('td', { class: 'mono' }, `T+${clock(m.simTime)}`),
        h('td', { class: 'mono' }, `${fmt(m.powerPct, 1)} % · ${fmt(m.genMW, 0)} MW`),
        h('td', { class: 'small dim' }, new Date(m.created).toLocaleString(loc, { dateStyle: 'short', timeStyle: 'short' })),
        h(
          'td',
          { class: 'sv-btns' },
          h('button', { class: 'btn primary', onclick: () => void this.loadSave(m.id, status) }, t('save.load')),
          h('button', { class: 'btn', title: t('save.export'), 'aria-label': t('save.export'), onclick: () => void this.exportSave(m.id, status) }, '⤓'),
          h(
            'button',
            {
              class: 'btn danger',
              title: t('save.delete'),
              'aria-label': t('save.delete'),
              onclick: async () => {
                if (!confirm(t('save.deleteConfirm', { n: m.name }))) return;
                await saveStore.remove(m.id).catch((e: unknown) => toast(errText(e), 'alarm'));
                await this.refresh();
              },
            },
            '✕',
          ),
          status,
        ),
      );
    });
    this.list.replaceChildren(
      h(
        'table',
        { class: 'scn-eval sv-table' },
        h('thead', {}, h('tr', {}, h('th', {}, t('save.name')), h('th', {}, t('save.simTime')), h('th', {}, t('save.power')), h('th', {}, t('save.date')), h('th', {}, ''))),
        h('tbody', {}, ...rows),
      ),
    );
  }

  private async loadSave(id: string, status: HTMLElement): Promise<void> {
    setText(status, t('save.loading'));
    try {
      const rec = await saveStore.get(id);
      if (!rec) throw new SaveError('save.err.missing');
      this.hooks.load(rec);
      toast(t('save.loaded', { n: rec.meta.name }), 'ok', 2500);
      this.close?.();
    } catch (e) {
      setText(status, errText(e));
    }
  }

  private async exportSave(id: string, status: HTMLElement): Promise<void> {
    try {
      const rec = await saveStore.get(id);
      if (!rec) throw new SaveError('save.err.missing');
      download(exportFileName(rec.meta), toJson(rec));
    } catch (e) {
      setText(status, errText(e));
    }
  }
}
