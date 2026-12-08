import './ui/styles.css';
import { App } from './app/app';
import { t } from './app/i18n';
import { h } from './ui/dom';

/** Ladebildschirm mit Fortschritt und Pflicht-Hinweis. */
function createLoader(): { set: (p: number, msg: string) => void; done: () => void; fail: (e: unknown) => void } {
  const bar = h('div');
  const msg = h('div', { class: 'sub' }, t('app.loading'));
  const trefoil = h('div', {
    class: 'trefoil',
    html: `<svg viewBox="-50 -50 100 100" width="64" height="64"><circle r="48" fill="#ffcc33"/><g fill="#111"><circle r="9"/><path d="M0 -14 L-20 -44 A48 48 0 0 1 20 -44 Z" transform="rotate(0)"/><path d="M0 -14 L-20 -44 A48 48 0 0 1 20 -44 Z" transform="rotate(120)"/><path d="M0 -14 L-20 -44 A48 48 0 0 1 20 -44 Z" transform="rotate(240)"/></g></svg>`,
  });
  const el = h(
    'div',
    { class: 'loader', role: 'progressbar', 'aria-label': t('app.loading') },
    trefoil,
    h('h1', {}, t('app.title')),
    h('div', { class: 'sub' }, t('app.subtitle')),
    h('div', { class: 'bar' }, bar),
    msg,
    h('div', { class: 'disclaimer' }, '⚠ ' + t('app.disclaimer')),
  );
  document.getElementById('ui-root')!.append(el);
  return {
    set: (p, m) => {
      bar.style.width = `${Math.round(p * 100)}%`;
      if (m) msg.textContent = m;
    },
    done: () => {
      el.classList.add('hide');
      setTimeout(() => el.remove(), 700);
    },
    fail: (e) => {
      msg.textContent = String(e instanceof Error ? e.message : e);
      msg.style.color = '#ff6b6b';
      console.error(e);
    },
  };
}

const loader = createLoader();
const app = new App();
(window as unknown as { __app: App }).__app = app;
app
  .init((p, m) => loader.set(p, m))
  .then(() => loader.done())
  .catch((e) => loader.fail(e));
