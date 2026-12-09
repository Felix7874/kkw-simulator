import { settings } from '../app/settings';
import { audio, onAudioUnlock } from './audio';

/**
 * Meldehupe der Warte (prozedural mit WebAudio, keine Audiodateien).
 * Priorität 1: pulsierender Zweiklang, Priorität 2/3: einfacher Gong-Takt. Nur aktiv, wenn Ton in den
 * Einstellungen eingeschaltet ist (Browser erlauben Audio erst nach einer Nutzeraktion – bis dahin wird
 * die Anforderung gemerkt und danach nachgeholt).
 */
export class Horn {
  private gain: GainNode | null = null;
  private oscs: OscillatorNode[] = [];
  private lfo: OscillatorNode | null = null;
  private prio = 0;
  private requested = 0;
  muted = false;

  constructor() {
    onAudioUnlock(() => {
      this.prio = -1; // erzwingt Neustart mit der gemerkten Anforderung
      this.set(this.requested);
    });
  }

  set(prio: number): void {
    this.requested = prio;
    const want = settings.get('sound') && !this.muted ? prio : 0;
    if (want === this.prio) return;
    this.stop();
    this.prio = want;
    if (want > 0) this.start(want);
  }

  private start(prio: number): void {
    const a = audio();
    if (!a) return;
    try {
      const ctx = a.ctx;
      const vol = settings.get('volume') * (prio === 1 ? 0.12 : 0.06);
      this.gain = ctx.createGain();
      this.gain.gain.value = 0;
      this.gain.connect(a.out);
      // Taktung über LFO auf die Verstärkung
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = prio === 1 ? 2.2 : 0.8;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = vol / 2;
      lfo.connect(lfoGain).connect(this.gain.gain);
      const dc = ctx.createConstantSource();
      dc.offset.value = vol / 2;
      dc.connect(this.gain.gain);
      dc.start();
      lfo.start();
      this.lfo = lfo;
      const freqs = prio === 1 ? [660, 880] : [520];
      for (const f of freqs) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        o.connect(this.gain);
        o.start();
        this.oscs.push(o);
      }
      this.oscs.push(dc as unknown as OscillatorNode);
    } catch {
      /* Audio nicht verfügbar */
    }
  }

  private stop(): void {
    for (const o of this.oscs) {
      try {
        o.stop();
        o.disconnect();
      } catch {
        /* bereits gestoppt */
      }
    }
    this.oscs = [];
    try {
      this.lfo?.stop();
      this.lfo?.disconnect();
      this.gain?.disconnect();
    } catch {
      /* ignorieren */
    }
    this.lfo = null;
    this.gain = null;
  }
}
