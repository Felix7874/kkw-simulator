import { Emitter } from './events';

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
export type Lang = 'de' | 'en';
export type Difficulty = 'learn' | 'normal' | 'hardcore';
export type Weather = 'clear' | 'cloudy' | 'rain' | 'fog';
export type SessionPref = 'guided' | 'expert';

export interface Settings {
  lang: Lang;
  quality: QualityLevel | 'auto';
  difficulty: Difficulty;
  /** Übungsmodus: geführt (Checkliste mit Hinweisen) oder Experte (ohne Checkliste) */
  sessionMode: SessionPref;
  timeOfDay: number; // Stunden 0..24
  autoTimeOfDay: boolean; // Tageszeit folgt Simulationszeit
  weather: Weather;
  sound: boolean;
  /** Umgebungsgeräusche der Anlage (nur mit eingeschaltetem Ton) */
  ambience: boolean;
  volume: number; // 0..1
  showFps: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  mouseSensitivity: number;
}

const DEFAULTS: Settings = {
  lang: 'de',
  quality: 'auto',
  difficulty: 'learn',
  sessionMode: 'guided',
  timeOfDay: 15.5,
  autoTimeOfDay: false,
  weather: 'clear',
  sound: false,
  ambience: true,
  volume: 0.6,
  showFps: true,
  reducedMotion: false,
  highContrast: false,
  mouseSensitivity: 1,
};

const KEY = 'kkw-sim.settings.v1';

class SettingsStore extends Emitter<{ change: { key: keyof Settings; settings: Settings } }> {
  private data: Settings;

  constructor() {
    super();
    let loaded: Partial<Settings> = {};
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
      if (raw) loaded = JSON.parse(raw) as Partial<Settings>;
    } catch {
      /* ignorieren – Standardwerte */
    }
    this.data = { ...DEFAULTS, ...loaded };
    if (!loaded.lang && typeof navigator !== 'undefined' && !navigator.language.startsWith('de')) {
      this.data.lang = 'en';
    }
    // Systemeinstellungen „Bewegung reduzieren“ / „Mehr Kontrast“ als Vorgabe übernehmen (bis der Nutzer selbst wählt)
    if (typeof matchMedia === 'function') {
      if (loaded.reducedMotion === undefined && matchMedia('(prefers-reduced-motion: reduce)').matches) this.data.reducedMotion = true;
      if (loaded.highContrast === undefined && matchMedia('(prefers-contrast: more)').matches) this.data.highContrast = true;
    }
  }

  get<K extends keyof Settings>(key: K): Settings[K] {
    return this.data[key];
  }

  all(): Readonly<Settings> {
    return this.data;
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    if (this.data[key] === value) return;
    this.data[key] = value;
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* Speicher voll oder deaktiviert */
    }
    this.emit('change', { key, settings: this.data });
  }
}

export const settings = new SettingsStore();

/** Schwierigkeitsgrad als Zahl für den Simulationskern (1 Einsteiger … 3 Experte) */
export function difficultyLevel(d: Difficulty = settings.get('difficulty')): 1 | 2 | 3 {
  return d === 'hardcore' ? 3 : d === 'normal' ? 2 : 1;
}
