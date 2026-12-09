import * as THREE from 'three';
import { Engine } from '../render/engine';
import { detectGpu, FpsGovernor, QUALITY_ORDER, type GpuInfo } from '../render/quality';
import { Environment, terrainHeight } from '../render/environment/environment';
import { CameraRig, type CamMode } from '../render/cameras/cameraRig';
import { sharedUniforms, MaterialLibrary } from '../render/materials/library';
import { buildPlant, type PlantBuild } from '../render/plant';
import { settings, type QualityLevel } from './settings';
import { t, tr, type Bilingual } from './i18n';
import { Hud } from '../ui/hud';
import { h, toast, setText, setClass, modalOpen } from '../ui/dom';
import { openHelp } from '../ui/helpPanel';
import { openSettings } from '../ui/settingsPanel';
import { SimClient } from '../sim/simClient';
import type { SimEvent } from '../sim/safety/protection';
import type { Command } from '../sim/commands';
import { AnnunciatorModel } from '../ui/leitstand/annunciator';
import { Leitstand } from '../ui/leitstand/leitstand';
import { ShiftLog } from './shiftLog';
import { Horn } from '../audio/horn';
import { Ambience, type ListenerZone } from '../audio/ambience';
import { SITE } from '../render/plant/layout';
import { ControlRoomLive, type BoardData, type LampState } from '../render/plant/controlRoomLive';
import { AState } from '../ui/leitstand/annunciator';
import { PAGE_IDS, type PageId } from '../ui/leitstand/leitstand';
import { ViewController, type Axis } from '../render/viz/viewController';
import { Picker } from '../render/viz/picking';
import { ViewPanel, type ClipPreset } from '../ui/viewPanel';
import { ScenarioPanel } from '../ui/scenarioPanel';
import { SavePanel } from '../ui/savePanel';
import type { LogEntry } from './shiftLog';
import { InfoPanel } from '../ui/infoPanel';
import { liveRows } from '../ui/liveValues';
import type { PlantComponent } from '../render/plant/plantModel';
import { CoreViz } from '../render/viz/coreViz';
import { CoreLegend } from '../ui/coreLegend';
import { FlowViz } from '../render/viz/flowViz';
import { Plumes } from '../render/viz/plumes';
import { TOURS, buildTourStops } from './tours';
import { RPV } from '../render/plant/reactorBuilding';

/**
 * Anwendungs-Orchestrierung: verbindet Engine, Umgebung, Kamera, Simulation und UI.
 */
export class App {
  engine!: Engine;
  env!: Environment;
  rig!: CameraRig;
  hud!: Hud;
  mats!: MaterialLibrary;
  plant!: PlantBuild;
  gpu!: GpuInfo;
  sim!: SimClient;
  leitstand!: Leitstand;
  readonly annun = new AnnunciatorModel();
  readonly log = new ShiftLog();
  readonly horn = new Horn();
  readonly ambience = new Ambience();
  private governor!: FpsGovernor;
  private toolbar!: HTMLElement;
  private lsButton!: HTMLButtonElement;
  private camButtons: Record<CamMode, HTMLButtonElement> = {} as never;
  private crLive!: ControlRoomLive;
  private crHint!: HTMLElement;
  private crTarget: PageId | null = null;
  private crPickT = 0;
  private readonly ray = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2(0, 0);
  view!: ViewController;
  picker!: Picker;
  viewPanel!: ViewPanel;
  scenarios!: ScenarioPanel;
  private scnBtn!: HTMLButtonElement;
  saves!: SavePanel;
  /** Schichtbuch eines geladenen Spielstands (wird nach „ready“ wiederhergestellt) */
  private pendingLog: LogEntry[] | null = null;
  info!: InfoPanel;
  coreViz!: CoreViz;
  flowViz!: FlowViz;
  plumes!: Plumes;
  private readonly bufSize = new THREE.Vector2();
  private legend!: CoreLegend;
  private readonly pointerPx = new THREE.Vector2();
  private viewBtn!: HTMLButtonElement;
  private pointerInside = false;
  private pointerDown = false;
  private hoverT = 0;
  private liveT = 0;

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

    progress(0.2, t('app.loading.plant'));
    const eq = this.engine.quality;
    this.mats = new MaterialLibrary(eq.textureSize, eq.anisotropy);
    this.plant = await buildPlant(this.mats, this.rig.collision, eq, (p) => progress(0.2 + p * 0.65, t('app.loading.plant')));
    this.engine.scene.add(this.plant.model.root);
    await nextFrame();

    progress(0.9, t('app.loading.sim'));
    this.sim = new SimClient();
    this.hud = new Hud(ui, {
      onTimeRate: (r) => this.sim.setRate(r),
      onPause: (p) => this.sim.setPaused(p),
      onStep: () => this.sim.step(1),
      onRewind: () => this.sim.rewind(60),
      onScram: () => this.send({ type: 'trip' }),
      onToggleLang: () => settings.set('lang', settings.get('lang') === 'de' ? 'en' : 'de'),
      onSettings: () => openSettings({ detected: t('set.quality.detected', { q: t(`set.quality.${this.gpu.tier}`), gpu: this.gpu.renderer }) }),
      onHelp: () => openHelp(),
    });
    this.leitstand = new Leitstand(ui, {
      send: (c) => this.send(c),
      sim: this.sim,
      annun: this.annun,
      log: this.log,
      horn: this.horn,
      onVisibility: (v) => {
        this.rig.setInputEnabled(!v);
        this.engine.renderInterval = v ? 0.25 : 0;
        setClass(this.lsButton, 'on', v);
      },
    });
    this.crLive = new ControlRoomLive(this.plant.controlRoom);
    this.initViz(ui);
    this.initTourUi();
    this.initControlRoomPicking(canvas, ui);
    this.sim.onFrame((f) => {
      if (this.sim.paused !== this.hud.paused) this.hud.syncPaused(this.sim.paused);
      this.annun.update(f.alarms, f.time);
      this.hud.update(f, this.sim.actualRate);
      this.hud.updateAlarms(f);
      this.leitstand.update(f);
      this.scenarios.update(f);
    });
    this.buildToolbar(ui);
    this.sim.onEvent((e) => {
      this.annun.onEvents([e]);
      this.log.event(e);
      this.onSimEvent(e);
    });
    this.sim.onReady(() => {
      this.annun.reset();
      this.log.clear();
      if (this.pendingLog) {
        this.log.restore(this.pendingLog);
        this.pendingLog = null;
      }
    });
    this.sim.start('hfp');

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
      const cp = this.engine.camera.position;
      // Innenbeleuchtung in der Warte und im Sicherheitsbehälter (Kugel r = 28 m um y = 24 m)
      const inCr = ControlRoomLive.contains(cp);
      const inCont = Math.hypot(cp.x, cp.y - 24, cp.z) < 27.5;
      this.env.interior = inCr || inCont;
      this.env.update(dt, time);
      this.updateNightLights();
      this.view.update(dt, this.engine.camera);
      this.coreViz.update(dt, this.sim.frame);
      this.engine.renderer.getDrawingBufferSize(this.bufSize);
      this.flowViz.update(dt, this.sim.frame, this.engine.camera, this.bufSize.y);
      this.plumes.update(dt, this.sim.frame);
      if (!this.leitstand.visible) {
        this.crLive.tick(dt, this.engine.camera.position, this.boardData());
        this.updateControlRoomPick(dt);
        this.updateHover(dt);
      }
      this.updateLiveText(dt);
      this.ambience.update(dt, this.sim.frame, { x: cp.x, y: cp.y, z: cp.z, zone: this.listenerZone(inCr, inCont, cp) });
      this.governor.tick(dt, settings.get('quality') === 'auto');
      if (settings.get('showFps')) {
        const s = this.engine.stats();
        setText(this.hud.fpsEl, `${Math.round(this.governor.fps)} FPS · ${this.engine.quality.level.toUpperCase()} · ${s.calls} DC · ${(s.triangles / 1000).toFixed(0)}k △`);
      }
    });
    this.engine.start();
    progress(1, '');
  }

  /** Hörort für die Umgebungsgeräusche (Leitstand-Bilder gelten als Warte) */
  private listenerZone(inCr: boolean, inCont: boolean, p: THREE.Vector3): ListenerZone {
    if (inCr || this.leitstand.visible) return 'controlRoom';
    if (inCont) return 'containment';
    const th = SITE.turbineHall;
    if (Math.abs(p.x - th.x) < th.length / 2 && Math.abs(p.z - th.z) < th.width / 2 && p.y < th.height) return 'turbineHall';
    return 'outdoor';
  }

  /** Bedienbefehl: ins Schichtbuch und an die Simulation */
  send(c: Command): void {
    this.log.command(this.sim.frame?.time ?? 0, c);
    this.sim.command(c);
  }

  /** Ereignisse der Simulation als Meldung anzeigen */
  private onSimEvent(e: SimEvent): void {
    if (e.code.startsWith('alarm.')) return; // Meldungen erscheinen im Meldetableau
    const d = e.detail ? t(`cause.${e.detail}`) !== `cause.${e.detail}` ? t(`cause.${e.detail}`) : e.detail : '';
    const kind = e.sev >= 3 ? 'alarm' : e.sev === 2 ? 'warn' : 'info';
    toast(t(`ev.${e.code}`, { d }), kind, e.sev >= 3 ? 8000 : 4000);
  }

  private lastNight = -1;
  /** Nachtbeleuchtung (Laternen, Fenster, Warte) an den Sonnenstand koppeln */
  private updateNightLights(): void {
    const nf = Math.round(this.env.nightFactor * 50) / 50;
    if (nf === this.lastNight) return;
    this.lastNight = nf;
    for (const m of this.plant.model.nightLights) {
      m.userData.baseEmissive ??= m.emissiveIntensity;
      m.emissiveIntensity = (m.userData.baseEmissive as number) * (0.08 + 0.92 * nf);
    }
    this.mats.get('window').emissiveIntensity = 1.1 * nf;
    // Schwaden nachts dunkler (nur vom Streulicht beleuchtet)
    this.plumes.setLight(new THREE.Color(1, 1, 1).lerp(new THREE.Color(0.1, 0.12, 0.16), nf));
  }

  // ───────── 3D-Warte: Live-Tafeln und Anklicken ─────────
  private board: BoardData | null = null;
  /** Datenquelle der Live-Tafeln (Frame, Schreiberdaten, Meldezustände) */
  private boardData(): BoardData | null {
    const f = this.sim.frame;
    if (!f) return null;
    if (!this.board) {
      const annun = this.annun;
      const sim = this.sim;
      this.board = {
        frame: f,
        get trend() {
          return sim.trend;
        },
        alarm(key: string): LampState {
          const s = annun.state[key];
          return s === AState.Off ? 0 : s === AState.Ack ? 1 : s === AState.Ringback ? 3 : 2;
        },
        recentAlarms(n: number) {
          return annun.log.slice(-n).reverse();
        },
      };
    }
    this.board.frame = f;
    return this.board;
  }

  private initControlRoomPicking(canvas: HTMLCanvasElement, ui: HTMLElement): void {
    this.crHint = h('div', { class: 'cr-hint', role: 'status' });
    this.crHint.style.display = 'none';
    const cross = h('div', { class: 'crosshair', 'aria-hidden': 'true' });
    cross.style.display = 'none';
    ui.append(this.crHint, cross);
    this.rig.on('mode', (m) => (cross.style.display = m === 'walk' ? '' : 'none'));
    let down: [number, number] | null = null;
    let wasLocked = false;
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.pointerInside = true;
      this.pointerPx.set(e.clientX, e.clientY);
    });
    canvas.addEventListener('pointerleave', () => {
      this.pointerInside = false;
      this.picker.setHover(null);
    });
    canvas.addEventListener('pointerdown', (e) => {
      down = [e.clientX, e.clientY];
      wasLocked = document.pointerLockElement === canvas;
      this.pointerDown = true;
      if (this.rig.touring) this.rig.stopTour(); // eigene Kamerabewegung beendet die Tour
    });
    window.addEventListener('pointerup', () => (this.pointerDown = false));
    canvas.addEventListener('pointerup', (e) => {
      if (!down || e.button !== 0) return;
      const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]);
      down = null;
      if (this.rig.mode === 'walk' && !wasLocked) return; // erster Klick fängt nur die Maus
      if (moved > 5) return;
      this.crPickT = 1; // sofort neu prüfen
      this.updateControlRoomPick(0);
      if (this.crTarget) {
        this.leitstand.open(this.crTarget);
        return;
      }
      if (this.rig.mode !== 'walk') this.select(this.pickAtPointer());
    });
    canvas.addEventListener('dblclick', () => {
      if (this.rig.mode === 'walk' || this.crTarget) return;
      const c = this.pickAtPointer();
      if (c) {
        this.select(c);
        this.focusComponent(c);
      }
    });
    window.addEventListener('keydown', (e) => {
      // Strg+S: Spielstände (auch im Leitstand)
      if (e.code === 'KeyS' && (e.ctrlKey || e.metaKey) && !e.altKey) {
        e.preventDefault();
        if (!modalOpen()) this.saves.open();
        return;
      }
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select') || this.leitstand.visible || modalOpen()) return;
      if ((e.code === 'KeyH' || e.key === '?') && !e.ctrlKey && !e.metaKey) openHelp();
      else if (e.code === 'KeyV' && !e.ctrlKey && !e.metaKey) this.viewPanel.toggle();
      else if (e.code === 'KeyN' && !e.ctrlKey && !e.metaKey) this.scenarios.toggle();
      else if (e.code === 'Escape' && document.body.classList.contains('photo-mode')) this.setPhotoMode(false);
      else if (e.code === 'KeyP' && document.body.classList.contains('photo-mode')) this.savePhoto();
      else if (e.code === 'Escape' && this.rig.touring) this.rig.stopTour();
      else if (e.code === 'Escape' && this.picker.selected) this.select(null);
    });
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyE' || !this.crTarget || this.leitstand.visible || this.rig.mode === 'fly' || modalOpen()) return;
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
      this.leitstand.open(this.crTarget);
    });
  }

  /** Zielt die Kamera (Rundgang: Bildmitte, sonst Mauszeiger) auf eine Tafel/einen Bildschirm? */
  private updateControlRoomPick(dt: number): void {
    this.crPickT += dt;
    if (this.crPickT < 0.15) return;
    this.crPickT = 0;
    const cam = this.engine.camera;
    let target: PageId | null = null;
    if (ControlRoomLive.contains(cam.position)) {
      const ndc = this.rig.mode === 'walk' ? new THREE.Vector2(0, 0) : this.pointer;
      this.ray.setFromCamera(ndc, cam);
      this.ray.far = 9;
      const hit = this.ray.intersectObjects(this.crLive.pickables, false)[0];
      const page = hit?.object.userData.crPage as string | undefined;
      if (page && (PAGE_IDS as readonly string[]).includes(page)) target = page as PageId;
    }
    if (target === this.crTarget) return;
    this.crTarget = target;
    if (target) {
      this.crHint.textContent = t('cr.hint', { p: t(`ls.page.${target}`) });
      this.crHint.style.display = '';
    } else this.crHint.style.display = 'none';
    this.engine.renderer.domElement.style.cursor = target && this.rig.mode !== 'walk' ? 'pointer' : '';
  }

  // ───────── Ansicht, Auswahl, Infopanel (M5) ─────────
  private initViz(ui: HTMLElement): void {
    this.view = new ViewController(this.plant.model);
    this.picker = new Picker(this.plant.model, this.view, this.engine.scene);
    this.coreViz = new CoreViz(this.plant.model);
    const lvl = this.engine.quality.level;
    this.flowViz = new FlowViz(this.plant.model, this.engine.scene, lvl === 'low' ? 0.5 : lvl === 'medium' ? 0.75 : 1);
    this.plumes = new Plumes(this.plant.model, this.engine.scene, lvl === 'low' ? 160 : lvl === 'medium' ? 280 : 420);
    this.legend = new CoreLegend(ui);
    this.view.onChange(() => {
      this.picker.syncHelpers();
      const st = this.view.state;
      if (st.core !== this.coreViz.mode) this.coreViz.setMode(st.core);
      this.coreViz.setFuelDetail(st.fuelDetail);
      this.flowViz.setFlow(st.flow);
      this.flowViz.setPipeTemp(st.pipeTemp);
      this.legend.setMode(st.core);
      this.legend.setPipes(st.flow || st.pipeTemp);
    });
    this.viewPanel = new ViewPanel(ui, {
      view: this.view,
      onPreset: (p) => this.applyPreset(p),
      tours: TOURS.map((x) => ({ id: x.id, title: x.title })),
      onTour: (id) => this.startTour(id),
      onPhoto: () => this.setPhotoMode(true),
      onVisibility: (v) => {
        if (this.viewBtn) setClass(this.viewBtn, 'on', v);
        if (v && this.scenarios?.visible) this.scenarios.toggle(false);
      },
    });
    this.scenarios = new ScenarioPanel(ui, {
      start: (id, opts) => this.sim.start(id, opts),
      openPage: (id) => this.leitstand.open(id),
      send: (c) => this.send(c),
      log: this.log,
      onVisibility: (v) => {
        if (this.scnBtn) setClass(this.scnBtn, 'on', v);
        if (v && this.viewPanel.visible) this.viewPanel.toggle(false);
      },
    });
    this.saves = new SavePanel({
      snapshot: () => this.sim.save(),
      log: () => this.log.entries,
      load: (rec) => {
        this.pendingLog = rec.log;
        this.sim.load(rec.state);
      },
    });
    this.info = new InfoPanel(ui, {
      onFocus: (c) => this.focusComponent(c),
      onClose: () => this.select(null),
    });
  }

  private tourCaption: Bilingual | null = null;
  startTour(id: string): void {
    const def = TOURS.find((x) => x.id === id);
    if (!def) return;
    this.viewPanel.toggle(false);
    this.select(null);
    this.rig.playTour(buildTourStops(def, this.plant.model, this.engine.camera.fov, (v) => this.view.apply(v)));
  }

  private initTourUi(): void {
    const el = this.hud.tourCaption;
    this.rig.on('tourCaption', (c) => {
      this.tourCaption = c;
      this.renderTourCaption();
    });
    this.rig.on('tourEnd', () => {
      this.tourCaption = null;
      el.style.display = 'none';
      this.view.reset();
    });
    el.classList.add('photo-keep');
  }

  private renderTourCaption(): void {
    const el = this.hud.tourCaption;
    const c = this.tourCaption;
    if (!c) {
      el.style.display = 'none';
      return;
    }
    const [i, n] = this.rig.tourProgress;
    el.replaceChildren(
      h('div', {}, tr(c)),
      h(
        'div',
        { class: 'tour-ctrl' },
        h('span', { class: 'dim small' }, `${i}/${n}`),
        h('button', { class: 'chip', onclick: () => this.rig.stopTour() }, t('view.tourStop')),
      ),
    );
    el.style.display = '';
  }

  private pickAtPointer(): PlantComponent | null {
    if (ControlRoomLive.contains(this.engine.camera.position)) return null;
    return this.picker.pick(this.pointer, this.engine.camera);
  }

  /** Hover-Auswahl unter dem Mauszeiger (~10 Hz, nicht während Drehen/Ziehen) */
  private updateHover(dt: number): void {
    this.hoverT += dt;
    if (this.hoverT < 0.1) return;
    this.hoverT = 0;
    if (!this.pointerInside || this.pointerDown || this.rig.mode === 'walk' || this.rig.touring || this.crTarget) {
      if (this.picker.hover && (this.rig.mode === 'walk' || this.crTarget)) this.picker.setHover(null);
      return;
    }
    this.picker.setHover(this.pickAtPointer());
    this.engine.renderer.domElement.style.cursor = this.picker.hover ? 'pointer' : '';
    // Tooltip über einer Heatmap-Zelle
    const hit = this.picker.lastHit;
    if (hit && hit.object === this.coreViz.heat && hit.instanceId !== undefined) {
      const c = this.coreViz.cell(hit.instanceId);
      const dz = (RPV.coreTop - RPV.coreBottom) / this.coreViz.nz;
      this.legend.showCell(this.pointerPx.x, this.pointerPx.y, c.assembly, c.node * dz, (c.node + 1) * dz, c.value);
    } else this.legend.hideCell();
  }

  select(c: PlantComponent | null): void {
    this.picker.setSelected(c);
    this.info.show(c, this.sim.frame);
  }

  focusComponent(c: PlantComponent): void {
    const box = this.picker.worldBox(c, new THREE.Box3());
    const center = box.getCenter(new THREE.Vector3());
    const r = box.getSize(new THREE.Vector3()).length() / 2;
    // Komponente steckt in einem Gebäude → Röntgen einschalten, sonst sieht man nur die Wand
    const v = this.view;
    if (v.state.xray < 0.45 && !v.clipActive && v.explodeFactor < 0.3 && v.state.layers.structure && v.enclosingStructures(c).length) v.setXray(0.75);
    this.rig.focusOn(center, Math.min(r, 120));
  }

  /** Live-Werte in Beschriftungen (2 Hz) und Infopanel (4 Hz) */
  private updateLiveText(dt: number): void {
    this.liveT += dt;
    if (this.liveT < 0.25) return;
    this.liveT = 0;
    const f = this.sim.frame;
    if (!f) return;
    this.info.update(f);
    for (const c of this.plant.model.components.values()) {
      if (!c.label?.visible || !c.liveEl) continue;
      const rows = liveRows(c.def.id, f).slice(0, 2);
      setText(c.liveEl, rows.map((r) => (r[2] ? `${r[1]} ${r[2]}` : r[1])).join(' · '));
    }
  }

  /** Schnitt-Vorlagen: halbiert die Anlage bei z = 0 (durch die RDB-Achse) und fliegt passend hin */
  private applyPreset(p: ClipPreset): void {
    const off = (a: Axis) => ({ on: false, pos: this.view.state.clip[a].pos, flip: false });
    if (p === 'none') {
      this.view.apply({ clip: { x: off('x'), y: off('y'), z: off('z') } });
      return;
    }
    // BE-Vorlage: Schnitt genau durch eine Stabreihe der Mittelreihe (Stabteilung 12,7 mm), damit die UO₂-Tabletten sichtbar werden
    const pos = p === 'fa' ? -0.00635 : 0;
    this.view.apply({ clip: { x: off('x'), y: off('y'), z: { on: true, pos, flip: false } }, xray: 0, explode: 0, fuelDetail: p === 'fa' || this.view.state.fuelDetail });
    const dir = new THREE.Vector3(0.45, 0.35, 1);
    if (p === 'rb') this.rig.focusOn(new THREE.Vector3(0, 18, 0), 30, { dir });
    else if (p === 'rpv') this.rig.focusOn(new THREE.Vector3(0, 11, 0), 7.5, { dir });
    else this.rig.focusOn(new THREE.Vector3(0, 8.1, 0), 2.6, { dir: new THREE.Vector3(0.6, 0.25, 1) });
  }

  setPhotoMode(on: boolean): void {
    document.body.classList.toggle('photo-mode', on);
    if (on) {
      this.viewPanel.toggle(false);
      toast(t('cam.photo.hint'), 'info', 3500);
    }
  }

  private savePhoto(): void {
    const url = this.engine.capture(2);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kkw-auenfeld-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.png`;
    a.click();
    toast(t('cam.photo.saved'), 'ok', 2000);
  }

  /** In der 3D-Warte absetzen (Rundgang) */
  enterControlRoom(): void {
    const cr = this.plant.controlRoom;
    this.rig.teleportWalk(cr.spawn, cr.lookAt);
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
        this.leitstand.relabel();
        this.crLive.invalidate();
        this.plant.model.relabel();
        this.viewPanel.relabel();
        this.scenarios.relabel();
        this.info.relabel(this.sim.frame);
        this.legend.relabel();
        this.renderTourCaption();
        this.crTarget = null;
        break;
      case 'sound':
      case 'volume':
      case 'ambience':
        this.horn.set(this.annun.unackedPrio());
        this.ambience.refresh();
        break;
      case 'timeOfDay':
      case 'weather':
      case 'highContrast':
      case 'reducedMotion':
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
    document.body.classList.toggle('reduced-motion', settings.get('reducedMotion'));
    this.rig.reducedMotion = settings.get('reducedMotion');
    this.hud.fpsEl.style.display = settings.get('showFps') ? '' : 'none';
  }

  private buildToolbar(ui: HTMLElement): void {
    const camBtn = (mode: CamMode, ico: string): HTMLButtonElement => {
      const b = h('button', { class: mode === 'orbit' ? 'on' : '', 'aria-pressed': String(mode === 'orbit'), onclick: () => this.rig.setMode(mode) }, h('span', { class: 'ico', 'aria-hidden': 'true' }, ico), h('span', { 'data-i18n': `cam.${mode}` }, t(`cam.${mode}`)));
      this.camButtons[mode] = b;
      return b;
    };
    const crBtn = h('button', { onclick: () => this.enterControlRoom() }, h('span', { class: 'ico', 'aria-hidden': 'true' }, '▦'), h('span', { 'data-i18n': 'cam.controlRoom' }, t('cam.controlRoom')));
    this.lsButton = h('button', { 'data-tip': 'ls.title|L', onclick: () => this.leitstand.toggle() }, h('span', { class: 'ico', 'aria-hidden': 'true' }, '◫'), h('span', { 'data-i18n': 'ls.short' }, t('ls.short')));
    this.viewBtn = h('button', { 'data-tip': 'view.shortcut|', onclick: () => this.viewPanel.toggle() }, h('span', { class: 'ico', 'aria-hidden': 'true' }, '◩'), h('span', { 'data-i18n': 'menu.view' }, t('menu.view')));
    this.scnBtn = h('button', { 'data-tip': 'scn.title|N', onclick: () => this.scenarios.toggle() }, h('span', { class: 'ico', 'aria-hidden': 'true' }, '⚠'), h('span', { 'data-i18n': 'scn.short' }, t('scn.short')));
    const saveBtn = h('button', { 'data-tip': 'save.title|ui.ctrlS', onclick: () => this.saves.open() }, h('span', { class: 'ico', 'aria-hidden': 'true' }, '💾'), h('span', { 'data-i18n': 'save.short' }, t('save.short')));
    this.toolbar = h('nav', { class: 'toolbar', 'aria-label': t('ui.tools') }, camBtn('orbit', '⟳'), camBtn('fly', '✈'), camBtn('walk', '🚶'), crBtn, this.lsButton, this.viewBtn, this.scnBtn, saveBtn);
    ui.append(this.toolbar);
    this.relabelTips();
    this.relabelCanvas();
    this.rig.on('mode', (m) => {
      (Object.keys(this.camButtons) as CamMode[]).forEach((k) => {
        setClass(this.camButtons[k], 'on', k === m);
        this.camButtons[k].setAttribute('aria-pressed', String(k === m));
      });
      setText(this.hud.camHint, t(`cam.${m}.hint`));
    });
  }

  /** Beschriftung der 3D-Fläche für Screenreader (Bedienhinweis per Tastatur) */
  private relabelCanvas(): void {
    const canvas = document.getElementById('viewport');
    canvas?.setAttribute('aria-label', t('ui.canvas'));
    const desc = document.getElementById('viewport-desc');
    if (desc) desc.textContent = t('ui.canvasDesc');
  }

  /** Tooltips „Titel (Taste)“ der Werkzeugleiste in der aktuellen Sprache */
  private relabelTips(): void {
    this.toolbar.querySelectorAll<HTMLElement>('[data-tip]').forEach((el) => {
      const [key, kbd] = el.dataset.tip!.split('|');
      el.title = kbd ? `${t(key)} (${kbd.startsWith('ui.') ? t(kbd) : kbd})` : t(key);
    });
    this.toolbar.setAttribute('aria-label', t('ui.tools'));
  }

  private relabelToolbar(): void {
    this.toolbar.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n!)));
    this.relabelTips();
    this.relabelCanvas();
    setText(this.hud.camHint, t(`cam.${this.rig.mode}.hint`));
  }
}

function nextFrame(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => r()));
}

export { THREE };
