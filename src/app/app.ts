import * as THREE from 'three';
import { Engine } from '../render/engine';
import { detectGpu, FpsGovernor, QUALITY_ORDER, type GpuInfo } from '../render/quality';
import { Environment, terrainHeight } from '../render/environment/environment';
import { CameraRig, type CamMode } from '../render/cameras/cameraRig';
import { sharedUniforms } from '../render/materials/library';
import { settings, type QualityLevel } from './settings';
import { t } from './i18n';
import { Hud } from '../ui/hud';
import { h, toast, setText, setClass } from '../ui/dom';
import { openSettings } from '../ui/settingsPanel';

/**
 * Anwendungs-Orchestrierung: verbindet Engine, Umgebung, Kamera, Simulation und UI.
 */
export class App {
  engine!: Engine;
  env!: Environment;
  rig!: CameraRig;
  hud!: Hud;
  gpu!: GpuInfo;
  private governor!: FpsGovernor;
  private toolbar!: HTMLElement;
  private camButtons: Record<CamMode, HTMLButtonElement> = {} as never;

  async init(progress: (p: number, msg: string) => void): Promise<void> {
    const canvas = document.getElementById('viewport') as HTMLCanvasElement;
    const labels = document.getElementById('labels-layer')!;
    const ui = document.getElementById('ui-root')!;

    // Probe-Kontext für GPU-Erkennung
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) throw new Error(t('app.webgl'));
    this.gpu = detectGpu(probe);
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    const q = this.resolveQuality();

    progress(0.1, t('app.loading.geo'));
    this.engine = new Engine(canvas, labels, q);
    this.env = new Environment(this.engine);
    this.rig = new CameraRig(this.engine, canvas);
    this.rig.collision.groundHeight = terrainHeight;
    this.rig.sensitivity = settings.get('mouseSensitivity');
    await nextFrame();

    progress(0.9, t('app.loading.sim'));
    this.hud = new Hud(ui, {
      onTimeRate: () => {},
      onPause: () => {},
      onStep: () => {},
      onRewind: () => {},
      onScram: () => {},
      onToggleLang: () => settings.set('lang', settings.get('lang') === 'de' ? 'en' : 'de'),
      onSettings: () => openSettings({ detected: t('set.quality.detected', { q: t(`set.quality.${this.gpu.tier}`), gpu: this.gpu.renderer }) }),
      onHelp: () => {},
    });
    this.buildToolbar(ui);

    this.governor = new FpsGovernor((fps) => {
      if (settings.get('quality') !== 'auto') return;
      const idx = QUALITY_ORDER.indexOf(this.engine.quality.level);
      if (idx <= 0) return;
      const nq = QUALITY_ORDER[idx - 1];
      this.engine.applyQuality(nq);
      toast(t('set.quality.downgraded', { q: t(`set.quality.${nq}`), fps: Math.round(fps) }), 'warn', 5000);
    });

    settings.on('change', ({ key }) => this.onSetting(key));
    this.applyVisualSettings();

    this.engine.onFrame((dt, time) => {
      sharedUniforms.uTime.value = time;
      this.rig.update(dt);
      this.env.update(dt, time);
      this.governor.tick(dt, settings.get('quality') === 'auto');
      if (settings.get('showFps')) {
        const s = this.engine.stats();
        setText(this.hud.fpsEl, `${Math.round(this.governor.fps)} FPS · ${this.engine.quality.level.toUpperCase()} · ${s.calls} DC · ${(s.triangles / 1000).toFixed(0)}k △`);
      }
    });
    this.engine.start();
    progress(1, '');
  }

  private resolveQuality(): QualityLevel {
    const s = settings.get('quality');
    return s === 'auto' ? this.gpu.tier : s;
  }

  private onSetting(key: string): void {
    switch (key) {
      case 'quality':
        this.engine.applyQuality(this.resolveQuality());
        this.governor.reset();
        break;
      case 'lang':
        this.hud.relabel();
        this.relabelToolbar();
        break;
      case 'timeOfDay':
      case 'weather':
      case 'highContrast':
      case 'showFps':
        this.applyVisualSettings();
        break;
      case 'mouseSensitivity':
        this.rig.sensitivity = settings.get('mouseSensitivity');
        break;
    }
  }

  private applyVisualSettings(): void {
    this.env.weather = settings.get('weather');
    this.env.setTime(settings.get('timeOfDay'));
    document.body.classList.toggle('high-contrast', settings.get('highContrast'));
    this.hud.fpsEl.style.display = settings.get('showFps') ? '' : 'none';
  }

  private buildToolbar(ui: HTMLElement): void {
    const camBtn = (mode: CamMode, ico: string): HTMLButtonElement => {
      const b = h('button', { class: mode === 'orbit' ? 'on' : '', onclick: () => this.rig.setMode(mode) }, h('span', { class: 'ico' }, ico), h('span', { 'data-i18n': `cam.${mode}` }, t(`cam.${mode}`)));
      this.camButtons[mode] = b;
      return b;
    };
    this.toolbar = h('nav', { class: 'toolbar', 'aria-label': 'Werkzeuge' }, camBtn('orbit', '⟳'), camBtn('fly', '✈'), camBtn('walk', '🚶'));
    ui.append(this.toolbar);
    this.rig.on('mode', (m) => {
      (Object.keys(this.camButtons) as CamMode[]).forEach((k) => setClass(this.camButtons[k], 'on', k === m));
      setText(this.hud.camHint, t(`cam.${m}.hint`));
    });
  }

  private relabelToolbar(): void {
    this.toolbar.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n!)));
    setText(this.hud.camHint, t(`cam.${this.rig.mode}.hint`));
  }
}

function nextFrame(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => r()));
}

export { THREE };
