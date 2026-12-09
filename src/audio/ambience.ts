import type { SimFrame } from '../sim/frame';
import { SITE } from '../render/plant/layout';
import { settings } from '../app/settings';
import { audio, onAudioUnlock, pinkNoise } from './audio';

/**
 * Prozedurale Umgebungsgeräusche der Anlage (WebAudio, keine Audiodateien).
 *
 * Jede Geräuschquelle hat einen festen Ort auf dem Gelände (Lageplan {@link SITE}) und eine Lautstärke,
 * die aus dem Anlagenzustand folgt. Die Hörposition ist die Kamera:
 *  - Abstandsdämpfung ~ r₀/r (Kugelwelle, −6 dB je Abstandsverdopplung) jenseits eines Nahbereichs r₀,
 *  - Gebäudedämmung: steht die Kamera in einem geschlossenen Bereich (Warte, Sicherheitsbehälter,
 *    Maschinenhaus) und die Quelle nicht, wird sie um ≈ 18–30 dB gedämpft (und umgekehrt).
 *
 * Quellen (Pegel relativ, nicht kalibriert – es geht um Plausibilität, nicht um dB-Werte):
 *  - Maschinentransformator: 100 Hz Magnetostriktion + Oberwellen (doppelte Netzfrequenz), wenn unter Spannung.
 *  - Turbosatz: Wellen- (25 Hz × Drehzahl) und Polfrequenz (50 Hz × Drehzahl), Schaufelton, breitbandiges
 *    Strömungsrauschen ∝ Dampfmenge; beim Abfahren/Auslaufen hörbar sinkende Tonhöhe.
 *  - Frischdampf-Abblase- und Sicherheitsventile (Schalldämpfer auf der Armaturenkammer): lautes Zischen.
 *  - Kühlturm: „Regen“ der Rieselzone, ∝ laufende Kühlwasserpumpen.
 *  - Notstromdiesel: Zündfrequenz ≈ 200 Hz (1500 1/min, 16 Zylinder) mit Brummen.
 *  - Hauptkühlmittelpumpen und Leck-/Abblasestrahl nur im Sicherheitsbehälter.
 *  - Lüftung (Warte, Sicherheitsbehälter) und leiser Wind bzw. Regen im Freien.
 */

export type ListenerZone = 'controlRoom' | 'containment' | 'turbineHall' | 'outdoor';

export interface Listener {
  x: number;
  y: number;
  z: number;
  zone: ListenerZone;
}

interface Graph {
  ctx: AudioContext;
  master: GainNode;
  sources: AudioScheduledSourceNode[];
  hum: GainNode;
  humOsc: OscillatorNode[];
  gen: GainNode;
  genOsc: OscillatorNode[];
  whine: GainNode;
  whineOsc: OscillatorNode;
  flow: GainNode;
  steam: GainNode;
  water: GainNode;
  diesel: GainNode;
  dieselOsc: OscillatorNode;
  rcp: GainNode;
  rcpOsc: OscillatorNode;
  jet: GainNode;
  hvac: GainNode;
  wind: GainNode;
  rain: GainNode;
}

/** Gesamtpegel der Umgebung relativ zur Lautstärke-Einstellung (Hupe bleibt deutlich lauter) */
const AMBIENT_LEVEL = 0.4;
/** Zeitkonstante der Pegeländerungen (s) – vermeidet Knacken */
const TAU = 0.35;

const TURBINE = { x: SITE.turbineHall.x, y: 14, z: SITE.turbineHall.z };
const TRAFO = { x: SITE.transformers.x, y: 6, z: SITE.transformers.z };
/** Abblaseschalldämpfer auf der Armaturenkammer (x −55…−33, Dachhöhe 41 m) */
const VALVES = { x: -49, y: 50, z: 0 };
const TOWER = { x: SITE.coolingTower.x, y: 6, z: SITE.coolingTower.z };
const DIESEL_A = { x: SITE.dieselA.x, y: 6, z: SITE.dieselA.z };
const DIESEL_B = { x: SITE.dieselB.x, y: 6, z: SITE.dieselB.z };

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Abstandsdämpfung (Amplitude): 1 im Nahbereich r₀, darüber r₀/r */
export function distanceGain(l: { x: number; y: number; z: number }, s: { x: number; y: number; z: number }, r0: number): number {
  const d = Math.hypot(l.x - s.x, l.y - s.y, l.z - s.z);
  return d <= r0 ? 1 : r0 / d;
}

/**
 * Dämmung (Amplitude) zwischen Hörort und Quelle: gleiche Zone → 1, sonst durch Wände gedämpft.
 * Warte (schallgedämmt, ≈ 30 dB) < Sicherheitsbehälter (Stahl + Beton, ≈ 30 dB) < Maschinenhaus (≈ 18 dB).
 */
export function zoneGain(listener: ListenerZone, source: ListenerZone): number {
  if (listener === source) return 1;
  const wall = (z: ListenerZone): number => (z === 'controlRoom' ? 0.035 : z === 'containment' ? 0.03 : z === 'turbineHall' ? 0.13 : 1);
  return wall(listener) * wall(source);
}

/**
 * Zielpegel aller Kanäle aus Anlagenzustand und Hörort (rein, ohne WebAudio → testbar).
 * Werte sind Amplituden 0…≈1 vor der Lautstärke-Einstellung.
 */
export function ambienceLevels(f: SimFrame, l: Listener, weather: string): Record<'hum' | 'gen' | 'whine' | 'flow' | 'steam' | 'water' | 'diesel' | 'rcp' | 'jet' | 'hvac' | 'wind' | 'rain', number> {
  const speed = clamp01(f.turbine.speed / 1.1);
  const steamFrac = clamp01(f.turbine.steamFlow / 2100);
  const loadFrac = clamp01(f.turbine.genPowerMW / 1410);
  const energized = f.turbine.breaker || f.elec.gridOk;

  const atTurb = distanceGain(l, TURBINE, 35) * zoneGain(l.zone, 'turbineHall');
  const atTrafo = distanceGain(l, TRAFO, 12) * zoneGain(l.zone, 'outdoor');
  const atValves = distanceGain(l, VALVES, 15) * zoneGain(l.zone, 'outdoor');
  const atTower = distanceGain(l, TOWER, 60) * zoneGain(l.zone, 'outdoor');
  const atDieselA = distanceGain(l, DIESEL_A, 15) * zoneGain(l.zone, 'outdoor');
  const atDieselB = distanceGain(l, DIESEL_B, 15) * zoneGain(l.zone, 'outdoor');
  const inCont = zoneGain(l.zone, 'containment');

  // Frischdampf ins Freie: Abblaseventile (Stellung 0…1) und Sicherheitsventile (offen/zu)
  let valves = 0;
  for (const g of f.sg) valves += 0.6 * g.relief + (g.safety ? 1 : 0);
  // Umleitstation zum Kondensator: im Maschinenhaus hörbar, deutlich gedämpfter
  const bypass = clamp01(f.secondary.bypassFlow / 1000);

  // Notstromdiesel 1/2 im Gebäude A, 3/4 im Gebäude B (vereinfachte Zuordnung)
  const dRun = (i: number): number => (f.elec.diesel[i] > 0 ? 1 : 0);
  const diesel = (dRun(0) + dRun(1)) * 0.5 * atDieselA + (dRun(2) + dRun(3)) * 0.5 * atDieselB;

  let pumps = 0;
  for (const s of f.rcs.pumpSpeed) pumps += clamp01(s);
  pumps /= 4;

  // Strahl im Sicherheitsbehälter: Leck sowie Druckhalter-Abblase-/Sicherheitsventile (Abblasebehälter, ggf. geborsten)
  const jet = Math.min(1.3, Math.sqrt(Math.max(0, f.rcs.breakFlow) / 400) + 0.3 * (f.rcs.porv + f.rcs.pzrSafety) * (f.rcs.prtRupture ? 2 : 1));

  const outdoor = l.zone === 'outdoor' ? 1 : 0;
  return {
    hum: energized ? (0.22 + 0.13 * loadFrac) * atTrafo + 0.05 * atTurb * speed : 0,
    gen: 0.25 * speed * speed * (0.5 + 0.5 * loadFrac) * atTurb,
    whine: 0.05 * speed * speed * atTurb,
    flow: (0.35 * Math.sqrt(steamFrac) * speed + 0.3 * Math.sqrt(bypass)) * atTurb,
    steam: Math.min(1.2, 0.9 * Math.sqrt(valves)) * atValves,
    water: 0.45 * (f.secondary.cwPumps / 4) * atTower,
    diesel: Math.min(0.8, 0.5 * diesel),
    rcp: 0.4 * pumps * inCont,
    jet: jet * inCont,
    hvac: l.zone === 'controlRoom' ? 0.07 : l.zone === 'containment' ? 0.05 : l.zone === 'turbineHall' ? 0.03 : 0,
    wind: outdoor * (weather === 'rain' ? 0.1 : weather === 'cloudy' ? 0.07 : 0.045) * Math.min(1, 0.6 + l.y / 120),
    rain: weather === 'rain' ? (outdoor ? 0.22 : l.zone === 'turbineHall' ? 0.06 : 0.01) : 0,
  };
}

/** Umgebungsgeräusche: Aufbau des Klanggraphen und Nachführung der Pegel */
export class Ambience {
  private g: Graph | null = null;
  private acc = 1;
  private teardownTimer: ReturnType<typeof setTimeout> | null = null;
  private wanted = false;

  constructor() {
    onAudioUnlock(() => this.refresh());
  }

  /** Einstellungen (Ton, Umgebung, Lautstärke) übernehmen */
  refresh(): void {
    this.wanted = settings.get('sound') && settings.get('ambience');
    if (this.wanted) {
      if (this.teardownTimer) {
        clearTimeout(this.teardownTimer);
        this.teardownTimer = null;
      }
      if (!this.g) this.build();
      if (this.g) this.g.master.gain.setTargetAtTime(settings.get('volume') * AMBIENT_LEVEL, this.g.ctx.currentTime, 0.2);
    } else if (this.g && !this.teardownTimer) {
      // ausblenden, dann alle Quellen stoppen (spart Rechenzeit)
      this.g.master.gain.setTargetAtTime(0, this.g.ctx.currentTime, 0.12);
      this.teardownTimer = setTimeout(() => {
        this.teardownTimer = null;
        this.teardown();
      }, 700);
    }
  }

  /** Pegel nachführen (wird je Bild aufgerufen, intern ~10× pro Sekunde) */
  update(dt: number, f: SimFrame | null, l: Listener): void {
    if (!this.g || !this.wanted || !f) return;
    this.acc += dt;
    if (this.acc < 0.1) return;
    this.acc = 0;
    const g = this.g;
    const now = g.ctx.currentTime;
    const lv = ambienceLevels(f, l, settings.get('weather'));
    const set = (p: AudioParam, v: number, tau = TAU): void => {
      p.setTargetAtTime(v, now, tau);
    };
    set(g.hum.gain, lv.hum);
    set(g.gen.gain, lv.gen);
    set(g.whine.gain, lv.whine);
    set(g.flow.gain, lv.flow);
    set(g.steam.gain, lv.steam, 0.15);
    set(g.water.gain, lv.water, 1.5);
    set(g.diesel.gain, lv.diesel, 0.6);
    set(g.rcp.gain, lv.rcp, 0.8);
    set(g.jet.gain, lv.jet, 0.2);
    set(g.hvac.gain, lv.hvac, 0.6);
    set(g.wind.gain, lv.wind, 1);
    set(g.rain.gain, lv.rain, 1);
    // Tonhöhen folgen Drehzahl bzw. Netzfrequenz (im Inselbetrieb Generatorfrequenz)
    const speed = Math.max(0.02, f.turbine.speed);
    const gridHz = f.turbine.breaker && !f.elec.island ? 50 : f.elec.gridOk ? 50 : 50 * speed;
    [2, 4, 6].forEach((k, i) => set(g.humOsc[i].frequency, gridHz * k, 0.5));
    set(g.genOsc[0].frequency, 25 * speed, 0.3);
    set(g.genOsc[1].frequency, 50 * speed, 0.3);
    set(g.whineOsc.frequency, 25 * speed * 48, 0.3);
    let rcpSpeed = 0;
    for (const s of f.rcs.pumpSpeed) rcpSpeed = Math.max(rcpSpeed, s);
    set(g.rcpOsc.frequency, 24.75 * Math.max(0.05, rcpSpeed), 0.8);
    const dieselOn = f.elec.diesel.some((d) => d > 0);
    set(g.dieselOsc.frequency, dieselOn ? 200 : 60, 1.2);
  }

  private build(): void {
    const a = audio();
    if (!a) return;
    const { ctx, out } = a;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(out);
    const sources: AudioScheduledSourceNode[] = [];
    const buf = pinkNoise(ctx);
    // zwei gegeneinander versetzte Rauschquellen, damit die Kanäle nicht korreliert klingen
    const noise = [0, 1.7].map((offset) => {
      const n = ctx.createBufferSource();
      n.buffer = buf;
      n.loop = true;
      n.start(0, offset);
      sources.push(n);
      return n;
    });
    const gain = (): GainNode => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(master);
      return g;
    };
    const filter = (src: AudioNode, type: BiquadFilterType, freq: number, q = 0.707): BiquadFilterNode => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = freq;
      b.Q.value = q;
      src.connect(b);
      return b;
    };
    const osc = (type: OscillatorType, freq: number, level: number, dest: AudioNode): OscillatorNode => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = level;
      o.connect(g).connect(dest);
      o.start();
      sources.push(o);
      return o;
    };

    // Transformator: 100/200/300 Hz mit abnehmenden Anteilen
    const hum = gain();
    const humOsc = [osc('sine', 100, 0.6, hum), osc('sine', 200, 0.3, hum), osc('sine', 300, 0.15, hum)];
    // Turbosatz: Wellen- und Polfrequenz (tief, über leichten Tiefpass), Schaufelton, Strömungsrauschen
    const gen = gain();
    const genLp = ctx.createBiquadFilter();
    genLp.type = 'lowpass';
    genLp.frequency.value = 400;
    genLp.connect(gen);
    const genOsc = [osc('sine', 25, 0.7, genLp), osc('triangle', 50, 0.5, genLp)];
    const whine = gain();
    const whineOsc = osc('sine', 1200, 1, whine);
    const flow = gain();
    filter(noise[0], 'bandpass', 320, 0.5).connect(flow);
    const flowHiss = filter(noise[1], 'bandpass', 2500, 0.9);
    const flowHissG = ctx.createGain();
    flowHissG.gain.value = 0.35;
    flowHiss.connect(flowHissG).connect(flow);
    // Frischdampf ins Freie: scharfes Zischen + tiefes Grollen
    const steam = gain();
    filter(filter(noise[0], 'highpass', 900), 'lowpass', 7000).connect(steam);
    const roar = filter(noise[1], 'bandpass', 220, 0.6);
    const roarG = ctx.createGain();
    roarG.gain.value = 0.7;
    roar.connect(roarG).connect(steam);
    // Kühlturm-Rieselzone
    const water = gain();
    filter(filter(noise[1], 'highpass', 300), 'lowpass', 2600).connect(water);
    // Diesel: Zündfrequenz (Sägezahn über Tiefpass) + Brummen
    const diesel = gain();
    const dLp = ctx.createBiquadFilter();
    dLp.type = 'lowpass';
    dLp.frequency.value = 500;
    dLp.connect(diesel);
    const dieselOsc = osc('sawtooth', 200, 0.5, dLp);
    filter(noise[0], 'lowpass', 140).connect(diesel);
    // Hauptkühlmittelpumpen: tiefes Rauschen + Drehklang
    const rcp = gain();
    filter(noise[1], 'lowpass', 220).connect(rcp);
    const rcpOsc = osc('sine', 24.75, 0.5, rcp);
    osc('sine', 24.75 * 7, 0.08, rcp); // Schaufelzahl 7: Laufradton (fest, leise)
    // Leck-/Abblasestrahl im Sicherheitsbehälter: breitbandiges Tosen
    const jet = gain();
    filter(noise[0], 'bandpass', 600, 0.35).connect(jet);
    // Lüftung: tiefes, gleichmäßiges Rauschen
    const hvac = gain();
    filter(noise[1], 'lowpass', 260).connect(hvac);
    // Wind: tiefpassgefiltertes Rauschen, langsam schwankend (LFO auf die Filterfrequenz)
    const wind = gain();
    const wf = filter(noise[0], 'lowpass', 380, 1.2);
    wf.connect(wind);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 160;
    lfo.connect(lfoG).connect(wf.frequency);
    lfo.start();
    sources.push(lfo);
    // Regen: helles Rauschen
    const rain = gain();
    filter(filter(noise[1], 'highpass', 1500), 'lowpass', 9000).connect(rain);

    this.g = { ctx, master, sources, hum, humOsc, gen, genOsc, whine, whineOsc, flow, steam, water, diesel, dieselOsc, rcp, rcpOsc, jet, hvac, wind, rain };
    this.acc = 1; // Pegel sofort beim nächsten Bild setzen
  }

  private teardown(): void {
    const g = this.g;
    if (!g) return;
    this.g = null;
    for (const s of g.sources) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        /* bereits gestoppt */
      }
    }
    g.master.disconnect();
  }
}
