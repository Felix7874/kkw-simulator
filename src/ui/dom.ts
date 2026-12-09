/** Kleine DOM-Helfer (kein Framework). */
import { t } from '../app/i18n';

type Attrs = Record<string, string | number | boolean | EventListener | Partial<CSSStyleDeclaration> | undefined | null>;
type Child = Node | string | number | null | undefined | false | Child[];

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'html') el.innerHTML = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

function append(el: HTMLElement, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, ...children: (SVGElement | string)[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const c of children) el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

/** Setzt textContent nur bei Änderung (vermeidet Layout-Arbeit). */
export function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

export function setClass(el: Element, cls: string, on: boolean): void {
  if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
}

let toastHost: HTMLElement | null = null;
/** Kurzmeldung unten rechts. */
export function toast(msg: string, kind: 'info' | 'warn' | 'alarm' | 'ok' = 'info', ms = 3500): void {
  if (!toastHost) {
    toastHost = h('div', { class: 'toast-host', role: 'status', 'aria-live': 'polite' });
    document.getElementById('ui-root')!.append(toastHost);
  }
  // Alarme werden sofort vorgelesen (role=alert), alles andere höflich über die Live-Region
  const el = h('div', { class: `toast toast-${kind}`, role: kind === 'alarm' ? 'alert' : null }, msg);
  toastHost.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 400);
  }, ms);
}

/** Offene Dialoge (oberster zuletzt) – nur der oberste reagiert auf Escape und hält den Fokus */
const modalStack: { overlay: HTMLElement; close: () => void }[] = [];

/** Ist gerade ein Dialog offen? (Tastenkürzel der Szene sollen dann nicht auslösen) */
export function modalOpen(): boolean {
  return modalStack.length > 0;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function onModalKey(e: KeyboardEvent): void {
  const top = modalStack[modalStack.length - 1];
  if (!top) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    top.close();
  } else if (e.key === 'Tab') {
    // Fokusfalle: Tab/Umschalt+Tab bleiben im Dialog
    const items = [...top.overlay.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (!top.overlay.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }
}

/** Modal-Dialog; gibt Schließen-Funktion zurück. Fokus geht beim Schließen an das vorher fokussierte Element zurück. */
export function modal(title: string, body: HTMLElement, opts: { wide?: boolean; onClose?: () => void; className?: string } = {}): () => void {
  const prevFocus = document.activeElement as HTMLElement | null;
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    overlay.remove();
    const i = modalStack.findIndex((m) => m.overlay === overlay);
    if (i >= 0) modalStack.splice(i, 1);
    if (!modalStack.length) document.removeEventListener('keydown', onModalKey, true);
    opts.onClose?.();
    if (prevFocus?.isConnected) prevFocus.focus();
  };
  const titleId = `modal-title-${modalStack.length}-${Date.now().toString(36)}`;
  const overlay = h(
    'div',
    { class: 'modal-overlay', onclick: (e: Event) => e.target === overlay && close() },
    h(
      'div',
      { class: `modal ${opts.wide ? 'modal-wide' : ''} ${opts.className ?? ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
      h('div', { class: 'modal-head' }, h('h2', { id: titleId }, title), h('button', { class: 'icon-btn', 'aria-label': t('ui.close'), title: t('ui.close'), onclick: close }, '✕')),
      // tabindex: der (ggf. scrollbare) Inhalt ist auch ohne eigene Bedienelemente per Tastatur scrollbar
      h('div', { class: 'modal-body', tabindex: 0 }, body),
    ),
  );
  document.getElementById('ui-root')!.append(overlay);
  if (!modalStack.length) document.addEventListener('keydown', onModalKey, true);
  modalStack.push({ overlay, close });
  (overlay.querySelector('button') as HTMLButtonElement | null)?.focus();
  return close;
}

export function download(filename: string, data: string | Blob, mime = 'application/json'): void {
  const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
  const a = h('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}
