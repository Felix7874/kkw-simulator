import { settings, type Lang } from './settings';
import { STRINGS } from './strings';

export type StringKey = keyof typeof STRINGS;

/**
 * Übersetzung. Jeder Eintrag in STRINGS ist ein Paar [Deutsch, Englisch].
 * Platzhalter: {name} wird durch params.name ersetzt.
 */
export function t(key: StringKey | string, params?: Record<string, string | number>): string {
  const entry = (STRINGS as Record<string, readonly [string, string]>)[key];
  const lang = settings.get('lang');
  let s = entry ? entry[lang === 'de' ? 0 : 1] : key;
  if (params) {
    for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  }
  return s;
}

/** Zweisprachiger Inline-Text, z. B. für Szenario-Beschreibungen: tr({de:'…', en:'…'}) */
export interface Bilingual {
  de: string;
  en: string;
}
export function tr(b: Bilingual | string): string {
  if (typeof b === 'string') return b;
  return settings.get('lang') === 'de' ? b.de : b.en;
}

export function lang(): Lang {
  return settings.get('lang');
}

/** Elemente mit data-i18n="key" (und optional data-i18n-attr="title") aktualisieren. */
export function applyI18n(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n!;
    const attr = el.dataset.i18nAttr;
    if (attr) el.setAttribute(attr, t(key));
    else el.textContent = t(key);
  });
  document.documentElement.lang = settings.get('lang');
}

/** Zahlenformat passend zur Sprache. */
export function fmt(v: number, digits = 1): string {
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString(settings.get('lang') === 'de' ? 'de-DE' : 'en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
