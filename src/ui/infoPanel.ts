import { h, setText } from './dom';
import { t, tr } from '../app/i18n';
import type { PlantComponent } from '../render/plant/plantModel';
import type { SimFrame } from '../sim/frame';
import { liveRows } from './liveValues';
import { modelLimits } from '../app/modelLimits';

type Tab = 'function' | 'live' | 'limits';

/**
 * Infopanel rechts: Name, KKS, Ebene, Beschreibung, Live-Messwerte und Modellgrenzen der
 * gewählten Komponente. Live-Werte werden vom Aufrufer mit ~4 Hz nachgeführt (update).
 */
export class InfoPanel {
  readonly el: HTMLElement;
  private comp: PlantComponent | null = null;
  private tab: Tab = 'live';
  private liveBody: HTMLTableSectionElement | null = null;
  private liveCells: HTMLTableCellElement[] = [];
  private lastRowCount = -1;

  constructor(
    parent: HTMLElement,
    private cb: { onFocus(c: PlantComponent): void; onClose(): void },
  ) {
    this.el = h('section', { class: 'panel info-panel', 'aria-live': 'polite' });
    this.el.style.display = 'none';
    parent.append(this.el);
  }

  get current(): PlantComponent | null {
    return this.comp;
  }

  show(c: PlantComponent | null, f: SimFrame | null): void {
    this.comp = c;
    if (!c) {
      this.el.style.display = 'none';
      return;
    }
    // ohne eigene Messwerte gleich die Beschreibung zeigen
    if (f && this.tab === 'live' && !liveRows(c.def.id, f).length) this.tab = 'function';
    else if (f && this.tab === 'function' && liveRows(c.def.id, f).length) this.tab = 'live';
    this.render(f);
    this.el.style.display = '';
  }

  relabel(f: SimFrame | null): void {
    if (this.comp) this.render(f);
  }

  private render(f: SimFrame | null): void {
    const c = this.comp!;
    this.el.replaceChildren();
    this.liveBody = null;
    this.liveCells = [];
    this.lastRowCount = -1;
    const head = h(
      'div',
      { class: 'panel-head' },
      h('span', {}, t(`layer.${c.layer}`)),
      h(
        'span',
        {},
        h('button', { class: 'icon-btn', title: t('info.focus'), 'aria-label': t('info.focus'), onclick: () => this.cb.onFocus(c) }, '◎'),
        h('button', { class: 'icon-btn', title: t('menu.close'), 'aria-label': t('menu.close'), onclick: () => this.cb.onClose() }, '✕'),
      ),
    );
    const body = h('div', { class: 'panel-body' });
    body.append(h('h3', {}, tr(c.def.name)), h('div', { class: 'kks' }, c.def.kks));
    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    const tabIds: Tab[] = ['live', 'function', 'limits'];
    for (const id of tabIds) {
      tabs.append(
        h(
          'button',
          {
            class: id === this.tab ? 'on' : '',
            role: 'tab',
            'aria-selected': String(id === this.tab),
            onclick: () => {
              this.tab = id;
              this.render(f);
            },
          },
          t(`info.${id}`),
        ),
      );
    }
    body.append(tabs);
    if (this.tab === 'function') body.append(h('p', {}, tr(c.def.desc)));
    else if (this.tab === 'limits') body.append(h('div', { class: 'limits' }, tr(modelLimits(c.def.id))), h('p', { class: 'dim small' }, t('app.disclaimer')));
    else {
      const table = h('table', {});
      this.liveBody = h('tbody', {});
      table.append(this.liveBody);
      body.append(table);
      this.update(f);
    }
    body.append(h('p', { class: 'dim small' }, t('info.hint')));
    this.el.append(head, body);
  }

  /** Live-Tabelle nachführen (nur Textänderungen, Zeilen bleiben bestehen) */
  update(f: SimFrame | null): void {
    if (!this.comp || !this.liveBody || !f) return;
    const rows = liveRows(this.comp.def.id, f);
    if (rows.length !== this.lastRowCount) {
      this.lastRowCount = rows.length;
      this.liveBody.replaceChildren();
      this.liveCells = [];
      if (!rows.length) {
        this.liveBody.append(h('tr', {}, h('td', { class: 'dim' }, t('info.noLive'))));
        return;
      }
      for (const r of rows) {
        const v = h('td', { class: 'v' });
        this.liveCells.push(v);
        this.liveBody.append(h('tr', {}, h('td', {}, r[0]), v));
      }
    }
    rows.forEach((r, i) => setText(this.liveCells[i], r[2] ? `${r[1]} ${r[2]}` : r[1]));
  }
}
