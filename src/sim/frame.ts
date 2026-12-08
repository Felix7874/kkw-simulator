/** Vorläufige Frame-Struktur (wird in M3 vollständig definiert). */
export interface SimFrame {
  time: number;
  reactor: { powerPct: number; boronPpm: number };
  rcs: { pressureBar: number; tAvg: number };
  secondary: { headerPressureBar: number };
  turbine: { genPowerMW: number };
}
