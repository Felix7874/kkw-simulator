/**
 * Anlagendaten der fiktiven Anlage „KKW Auenfeld“ (an Konvoi angelehnt).
 * Status der Werte (Q/Q~/A/K) siehe docs/SOURCES.md, Abschnitt 2/3.
 * Einheiten: SI, außer wenn im Namen angegeben (bar, °C, %, pcm, ppm).
 */

export const PLANT = {
  /** Thermische Nennleistung (W) – Q */
  P_TH_NOM: 3850e6,
  /** Elektrische Bruttoleistung Referenz (W) – K */
  P_EL_NOM: 1410e6,
  /** Eigenbedarf bei Volllast (W) – A */
  P_AUX_NOM: 75e6,
  /** Anzahl Schleifen */
  N_LOOPS: 4,
  /** Kernmassenstrom nominal (kg/s) – Q~ [HÖHNE] */
  W_CORE_NOM: 19640,
  /** Druckhalter-Sollwert (MPa) */
  P_PRIMARY_NOM: 15.8,
  /** Kühlmitteltemperatur-Programm (°C): T_mittel = T0 + (T100 − T0)·P */
  TAVG_0: 291,
  TAVG_100: 309,
  /** Aktive Kernhöhe (m) */
  CORE_HEIGHT: 3.9,
  /** Anzahl axialer Knoten (Kern, Neutronik und Brennstab) */
  NZ: 10,
  /** Brennstäbe gesamt (193 BE × 300) */
  N_RODS_FUEL: 193 * 300,
  /** Brennstab: Außendurchmesser, Hüllwand, Pellet-Ø (m) – A */
  ROD_D: 9.5e-3,
  CLAD_T: 0.64e-3,
  PELLET_D: 8.05e-3,
  /** Stabgitter-Teilung (m) – A (18×18, 12,7 mm) */
  ROD_PITCH: 12.7e-3,
  /** Anteil der Spaltleistung, der im Brennstoff deponiert wird – A */
  FUEL_DEPOSIT: 0.974,
  /** Spaltleitwert (W/m²/K) – A */
  H_GAP: 7500,
  /** Schwermetallmasse (t) – Q~ */
  HM_MASS_T: 103,
  /** HKMP: Förderhöhe (m), Drehzahl (1/min), Auslaufzeitkonstante (s) – A */
  PUMP_HEAD_NOM: 95,
  PUMP_RPM: 1490,
  PUMP_TAU_COAST: 15,
  PUMP_TAU_START: 12,
  PUMP_EFF: 0.82,
  /** Druckhalter: Volumen (m³), Höhe (m), Heizleistung (W) – A */
  PZR_V: 65,
  PZR_H: 11.6,
  PZR_HEATER_BASE: 0.75e6,
  PZR_HEATER_BACKUP: 1.55e6,
  /** Dampferzeuger sekundär: Volumen (m³), Wasserinventar Volllast (kg) – A */
  SG_V: 150,
  SG_WATER_NOM: 58000,
  SG_H: 21.3,
  /** Frischdampf-Sammler-Volumen (m³) – A */
  MS_HEADER_V: 60,
  /** Speisewassertemperatur Volllast (°C) – A */
  T_FW_100: 218,
  /** Nominaler Kondensatordruck (MPa) */
  P_COND_NOM: 0.008,
  /** Generator */
  GEN_POLES: 4,
  GRID_HZ: 50,
  /** Steuerstäbe: Hub (m), Fahrgeschwindigkeit (m/s), Fallzeit (s) – A */
  ROD_STROKE: 3.85,
  ROD_SPEED: 0.02,
  ROD_DROP_TIME: 2.2,
} as const;

/** Verzögerte Neutronen (Keepin, U-235 thermisch), Gruppenanteile auf β_eff skaliert */
export const KINETICS = {
  BETA_I_KEEPIN: [0.000215, 0.001424, 0.001274, 0.002568, 0.000748, 0.000273],
  LAMBDA_I: [0.0124, 0.0305, 0.111, 0.301, 1.14, 3.01],
  /** effektiver Anteil verzögerter Neutronen (Zyklusmitte) – A */
  BETA_EFF: 0.006,
  /** prompte Generationszeit (s) – A */
  LAMBDA_PROMPT: 2.0e-5,
  /** externe Neutronenquelle (relative Einheiten n/s), ergibt n ≈ 1e-10 bei ρ ≈ −5000 pcm – K */
  SOURCE: 2.5e-7,
} as const;

/** β_i mit Σβ_i = β_eff */
export const BETA_I: readonly number[] = (() => {
  const s = KINETICS.BETA_I_KEEPIN.reduce((a, b) => a + b, 0);
  return KINETICS.BETA_I_KEEPIN.map((b) => (b * KINETICS.BETA_EFF) / s);
})();

/** Nachzerfallswärme: 11 Exponentialgruppen, Least-Squares-Fit an Way-Wigner mit T_Betrieb = 1 a (K) */
export const DECAY_HEAT = {
  LAMBDA: [1, 0.158489, 0.0251189, 0.00398107, 0.000630957, 0.0001, 0.0000158489, 0.00000251189, 3.98107e-7, 6.30957e-8, 1e-8],
  ALPHA: [0.0244098, 0.017391, 0.0119106, 0.0082744, 0.0057142, 0.00395685, 0.00273587, 0.00189125, 0.00132867, 0.000723196, 0.000232728],
} as const;
export const DECAY_HEAT_FRACTION = DECAY_HEAT.ALPHA.reduce((a, b) => a + b, 0);

/** Reaktivitätsparameter (pcm) – A, siehe docs/SOURCES.md Abschnitt 3 */
export const REACTIVITY = {
  /** Doppler: ρ_D = −A·(√T_f − √T_f,ref), T in K */
  DOPPLER_A: 168,
  /**
   * Moderatordichte-Koeffizient des Wassers allein (pcm pro kg/m³) bei 0 ppm und Abnahme je ppm.
   * Zusammen mit der dichteproportionalen Borwirkung (−8,5 pcm/ppm · ρ/ρ_ref, d. h. −0,0121 pcm/(kg/m³)/ppm)
   * ergibt sich der effektive Dichtekoeffizient 32,5 − 0,0225·C_B (pcm pro kg/m³).
   */
  ALPHA_RHO_0: 32.5,
  ALPHA_RHO_PER_PPM: 0.0104,
  ALPHA_RHO_MIN: 2.0,
  /** Borwirksamkeit (pcm/ppm) bei Referenzdichte */
  BORON_WORTH: 8.5,
  /** Abbrand: kritische Borkonzentration BOC (HFP, Xe-GG) und Zykluslänge (MWd/tSM) */
  CB_BOC: 1300,
  CYCLE_LENGTH: 12000,
  /** Korrekturfaktor Xe/Sm-Wirksamkeit (Kalibrierung: Xe-GG bei 100 % ≈ −2.700 pcm) */
  POISON_CORR: 1.25,
} as const;

/** Spaltprodukt-Daten (Standardwerte) */
export const POISONS = {
  GAMMA_I: 0.0639,
  GAMMA_XE: 0.00237,
  LAMBDA_I: 2.93e-5,
  LAMBDA_XE: 2.09e-5,
  SIGMA_XE: 2.65e-18, // cm²
  GAMMA_PM: 0.0113,
  LAMBDA_PM: 3.63e-6,
  SIGMA_SM: 4.1e-20, // cm²
  NU: 2.43,
  /** Mittlerer thermischer Fluss bei 100 % (cm⁻²s⁻¹) – A */
  PHI_100: 3.0e13,
} as const;

/** Steuerstab-Bänke (fiktiv): Gesamtwert je Bank (pcm, heiß) */
export const BANK_WORTH: Record<string, number> = {
  D: 1300,
  L: 1000,
  S1: 1900,
  S2: 1900,
  S3: 1900,
  S4: 1500,
};
