/**
 * Gemeinsamer WebAudio-Kontext für Meldehupe und Umgebungsgeräusche.
 *
 * Browser erlauben Audio erst nach einer Nutzeraktion (Klick, Taste, Berührung). Der Kontext wird deshalb
 * erst nach der ersten Geste erzeugt; vorher liefert {@link audio} `null`. Wer früher etwas abspielen
 * wollte, meldet sich über {@link onAudioUnlock} und wird nach der Geste erneut aufgerufen.
 * Alle Klänge sind prozedural (Oszillatoren, gefiltertes Rauschen) – es gibt keine Audiodateien.
 */

interface AudioOut {
  ctx: AudioContext;
  /** Summenverstärker (alle Klänge laufen hier zusammen) */
  out: GainNode;
}

let core: AudioOut | null = null;
let failed = false;
let unlocked = typeof navigator !== 'undefined' && (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive === true;
const waiters: (() => void)[] = [];
const GESTURES = ['pointerdown', 'keydown', 'touchstart'] as const;

function onGesture(): void {
  if (!unlocked) {
    unlocked = true;
    for (const f of waiters.splice(0)) f();
  }
  // Ein angehaltener Kontext (z. B. nach Tab-Wechsel auf Mobilgeräten) wird bei jeder Geste fortgesetzt
  if (core?.ctx.state === 'suspended') void core.ctx.resume();
}

if (typeof window !== 'undefined') {
  for (const ev of GESTURES) window.addEventListener(ev, onGesture, { capture: true, passive: true });
}

/** Rückruf nach der ersten Nutzeraktion (sofort, falls bereits erfolgt) */
export function onAudioUnlock(f: () => void): void {
  if (unlocked) f();
  else waiters.push(f);
}

/** Audiokontext und Summenausgang – `null` vor der ersten Nutzeraktion oder ohne WebAudio */
export function audio(): AudioOut | null {
  if (!unlocked || failed) return null;
  if (!core) {
    try {
      const ctx = new AudioContext();
      const out = ctx.createGain();
      // Sanfter Begrenzer gegen Übersteuerung, wenn viele Quellen gleichzeitig laut sind
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 6;
      out.connect(comp).connect(ctx.destination);
      core = { ctx, out };
    } catch {
      failed = true;
      return null;
    }
  }
  if (core.ctx.state === 'suspended') void core.ctx.resume();
  return core;
}

let noiseBuf: AudioBuffer | null = null;
/**
 * Rosa Rauschen (−3 dB/Oktave, Filter nach P. Kellet), 4 s, als Schleife abspielbar.
 * Grundlage für Dampf, Wasser, Lüftung und das breitbandige Turbinengeräusch.
 */
export function pinkNoise(ctx: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const fade = Math.floor(ctx.sampleRate * 0.05);
  const len = Math.floor(ctx.sampleRate * 4) + fade;
  const d = new Float32Array(len);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  // Nahtlose Schleife: Anfang mit dem Überhang am Ende überblenden (50 ms), dann den Überhang abschneiden.
  // So folgt auf das letzte Sample der Schleife das (überblendete) erste ohne hörbares Knacken.
  for (let i = 0; i < fade; i++) {
    const a = i / fade;
    d[i] = d[i] * a + d[len - fade + i] * (1 - a);
  }
  const buf = ctx.createBuffer(1, len - fade, ctx.sampleRate);
  buf.copyToChannel(d.subarray(0, len - fade), 0);
  noiseBuf = buf;
  return buf;
}
