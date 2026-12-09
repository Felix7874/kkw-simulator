import { h, modal } from './dom';
import { t } from '../app/i18n';
import { settings, type QualityLevel, type Weather, type Difficulty } from '../app/settings';

export function openSettings(info: { detected: string }): void {
  const body = h('div', { class: 'settings' });
  const sel = <T extends string>(labelKey: string, value: T, options: [T, string][], onChange: (v: T) => void): HTMLElement => {
    const s = h('select', { 'aria-label': t(labelKey) }) as HTMLSelectElement;
    for (const [v, l] of options) s.append(h('option', { value: v, selected: v === value }, l));
    s.addEventListener('change', () => onChange(s.value as T));
    return h('div', { class: 'row' }, h('label', {}, t(labelKey)), s);
  };
  const toggle = (labelKey: string, value: boolean, onChange: (v: boolean) => void): HTMLElement => {
    const inp = h('input', { type: 'checkbox', checked: value, 'aria-label': t(labelKey) }) as HTMLInputElement;
    inp.addEventListener('change', () => onChange(inp.checked));
    return h('div', { class: 'row' }, h('label', {}, t(labelKey)), h('label', { class: 'switch' }, inp, h('span')));
  };
  const range = (labelKey: string, value: number, min: number, max: number, step: number, fmtv: (v: number) => string, onChange: (v: number) => void): HTMLElement => {
    const val = h('span', { class: 'val' }, fmtv(value));
    const inp = h('input', { type: 'range', min, max, step, value, 'aria-label': t(labelKey) }) as HTMLInputElement;
    inp.addEventListener('input', () => {
      val.textContent = fmtv(+inp.value);
      onChange(+inp.value);
    });
    return h('div', { class: 'row' }, h('label', {}, t(labelKey)), inp, val);
  };

  const diffHint = h('div', { class: 'set-hint', 'aria-live': 'polite' }, t(`set.diff.${settings.get('difficulty')}.d`));
  body.append(
    h('div', { class: 'section-title' }, t('set.quality')),
    sel<QualityLevel | 'auto'>(
      'set.quality',
      settings.get('quality'),
      [
        ['auto', t('set.quality.auto')],
        ['low', t('set.quality.low')],
        ['medium', t('set.quality.medium')],
        ['high', t('set.quality.high')],
        ['ultra', t('set.quality.ultra')],
      ],
      (v) => settings.set('quality', v),
    ),
    h('div', { class: 'row', style: { color: 'var(--text-dim)', fontSize: '11px' } }, info.detected),
    toggle('set.fps', settings.get('showFps'), (v) => settings.set('showFps', v)),
    h('div', { class: 'section-title' }, t('set.time') + ' / ' + t('set.weather')),
    range('set.time', settings.get('timeOfDay'), 0, 24, 0.25, (v) => `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, '0')}`, (v) => settings.set('timeOfDay', v)),
    toggle('set.autotime', settings.get('autoTimeOfDay'), (v) => settings.set('autoTimeOfDay', v)),
    sel<Weather>(
      'set.weather',
      settings.get('weather'),
      [
        ['clear', t('set.weather.clear')],
        ['cloudy', t('set.weather.cloudy')],
        ['rain', t('set.weather.rain')],
        ['fog', t('set.weather.fog')],
      ],
      (v) => settings.set('weather', v),
    ),
    h('div', { class: 'section-title' }, t('set.difficulty')),
    sel<Difficulty>(
      'set.difficulty',
      settings.get('difficulty'),
      [
        ['learn', t('set.diff.learn')],
        ['normal', t('set.diff.normal')],
        ['hardcore', t('set.diff.hardcore')],
      ],
      (v) => {
        settings.set('difficulty', v);
        diffHint.textContent = t(`set.diff.${v}.d`);
      },
    ),
    diffHint,
    h('div', { class: 'section-title' }, t('set.sound')),
    toggle('set.sound', settings.get('sound'), (v) => settings.set('sound', v)),
    toggle('set.ambience', settings.get('ambience'), (v) => settings.set('ambience', v)),
    range('set.volume', settings.get('volume'), 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`, (v) => settings.set('volume', v)),
    h('div', { class: 'section-title' }, t('set.a11y')),
    toggle('set.contrast', settings.get('highContrast'), (v) => settings.set('highContrast', v)),
    toggle('set.motion', settings.get('reducedMotion'), (v) => settings.set('reducedMotion', v)),
    range('set.mouse', settings.get('mouseSensitivity'), 0.2, 3, 0.1, (v) => v.toFixed(1), (v) => settings.set('mouseSensitivity', v)),
    h('div', { class: 'section-title' }, t('set.lang')),
    sel<'de' | 'en'>(
      'set.lang',
      settings.get('lang'),
      [
        ['de', 'Deutsch'],
        ['en', 'English'],
      ],
      (v) => settings.set('lang', v),
    ),
  );
  modal(t('menu.settings'), body);
}
