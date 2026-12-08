import { PLANT } from '../core/constants';
import { BANK_RODS, RODS } from '../core/coreLayout';
import type { PlantState } from '../state';

/**
 * Reaktorschutz (vereinfachter Grundstock, M6 erweitert):
 *  RESA (Reaktorschnellabschaltung) bei
 *   - Neutronenfluss > 109 %
 *   - Reaktorperiode < 10 s (Anfahrbereich)
 *   - Druckhalterdruck < 132 bar bzw. > 170 bar
 *   - Druckhalterfüllstand < 10 %
 *   - Kühlmitteldurchsatz < 85 % (bei Leistung > 10 %)
 *   - DE-Füllstand (Schmalbereich) < 20 %
 *   - Heißkanal-DNBR < 1,3 (berechnet)
 *   - Hand-RESA
 *  Turbinenschnellschluss (TUSA) bei RESA, Überdrehzahl > 110 %, Kondensatorvakuum schlecht, DE-Füllstand > 85 %.
 *  STEW (Steuerstabeinwurf, L-Bank) bei TUSA aus Leistung > 30 %, wenn die Umleitstation verfügbar ist.
 */

export interface SimEvent {
  t: number;
  code: string;
  /** 0 Info, 1 Warnung, 2 Alarm, 3 Auslösung */
  sev: number;
  detail?: string;
}

export const PROT = {
  FLUX_HIGH: 1.09,
  PERIOD_SHORT: 10,
  P_LOW: 13.2,
  P_HIGH: 17.0,
  PZR_LEVEL_LOW: 10,
  FLOW_LOW: 0.85,
  SG_LEVEL_LOW: 20,
  SG_LEVEL_HIGH: 85,
  DNBR_LOW: 1.3,
  OVERSPEED: 1.1,
  P_COND_TRIP: 0.025,
};

export function reactorTrip(st: PlantState, cause: string, events: SimEvent[]): void {
  if (st.prot.reactorTrip) return;
  st.prot.reactorTrip = true;
  st.prot.tripCause = cause;
  st.prot.tripTime = st.t;
  for (const r of RODS) if (st.core.rodDrop[r.rod] < 0) st.core.rodDrop[r.rod] = 0;
  events.push({ t: st.t, code: 'trip.reactor', sev: 3, detail: cause });
  turbineTrip(st, 'reactorTrip', events);
}

export function turbineTrip(st: PlantState, cause: string, events: SimEvent[]): void {
  if (st.sec.tTrip) return;
  const loadBefore = st.sec.wTurbine / 2100;
  st.sec.tTrip = true;
  st.prot.turbineTripCause = cause;
  events.push({ t: st.t, code: 'trip.turbine', sev: 3, detail: cause });
  // Umleitstation vorsteuern
  st.ctrl.bypassI = Math.min(1, loadBefore * 1.2);
  // STEW
  const condOk = st.sec.pCond < 0.03 && st.sec.cwPumps > 0;
  if (!st.prot.reactorTrip && st.core.n > 0.3) {
    if (condOk) {
      st.prot.stew = true;
      for (const r of BANK_RODS.L) if (st.core.rodDrop[r] < 0) st.core.rodDrop[r] = 0;
      events.push({ t: st.t, code: 'stew', sev: 2 });
    } else reactorTrip(st, 'turbineTripNoBypass', events);
  }
}

export function protectionStep(st: PlantState, events: SimEvent[]): void {
  const c = st.core;
  const r = st.rcs;
  const p = st.prot;
  const a = p.alarms;
  const powerOp = c.n > 0.1;
  const hot = r.tAvg > 260;
  const check = (cond: boolean, cause: string) => {
    if (cond && !p.reactorTrip) reactorTrip(st, cause, events);
  };
  check(c.n > PROT.FLUX_HIGH, 'fluxHigh');
  check(c.period > 0 && c.period < PROT.PERIOD_SHORT && c.n > 1e-9 && c.n < 0.2, 'periodShort');
  check(hot && !p.lowPowerBypass && r.p < PROT.P_LOW, 'pressureLow');
  check(r.p > PROT.P_HIGH, 'pressureHigh');
  check(hot && !p.lowPowerBypass && r.pzr.level < PROT.PZR_LEVEL_LOW, 'pzrLevelLow');
  check(powerOp && r.Wc < PROT.FLOW_LOW * PLANT.W_CORE_NOM, 'flowLow');
  check(hot && st.sg.some((s) => s.levelNR < PROT.SG_LEVEL_LOW), 'sgLevelLow');
  check(c.n > 0.05 && c.mdnbr < PROT.DNBR_LOW, 'dnbrLow');
  if (st.scenario.flags.manualTrip === 1) {
    st.scenario.flags.manualTrip = 0;
    check(true, 'manual');
  }
  // Turbine
  const sec = st.sec;
  if (!sec.tTrip) {
    if (sec.speed > PROT.OVERSPEED) turbineTrip(st, 'overspeed', events);
    else if (sec.speed > 0.1 && sec.pCond > PROT.P_COND_TRIP) turbineTrip(st, 'vacuumLow', events);
    else if (sec.tValve > 0 && st.sg.some((s) => s.levelNR > PROT.SG_LEVEL_HIGH)) turbineTrip(st, 'sgLevelHigh', events);
  }
  // Notspeisewasser-Anregung
  if (!p.efwStart && hot && st.sg.some((s) => s.levelNR < PROT.SG_LEVEL_LOW)) {
    p.efwStart = true;
    for (let k = 0; k < 4; k++) sec.efw[k] = 1;
    events.push({ t: st.t, code: 'efw.start', sev: 2 });
  }
  // Warnungen (für Annunciator; Flanken als Ereignis)
  const setAlarm = (key: string, on: boolean, sev = 1) => {
    if (on && !a[key]) events.push({ t: st.t, code: `alarm.${key}`, sev });
    a[key] = on;
  };
  setAlarm('pzrPressHigh', r.p > 16.3);
  setAlarm('pzrPressLow', hot && r.p < 15.2);
  setAlarm('pzrLevelHigh', r.pzr.level > 75);
  setAlarm('pzrLevelLow', hot && r.pzr.level < 20);
  setAlarm('tavgDev', powerOp && Math.abs(r.tAvg - st.ctrl.tRef) > 3);
  setAlarm('sgLevelDev', st.sg.some((s) => Math.abs(s.levelNR - st.ctrl.sgLSp) > 10) && hot);
  setAlarm('fluxHigh', c.n > 1.03, 2);
  setAlarm('dnbrLow', c.n > 0.05 && c.mdnbr < 1.6, 2);
  setAlarm('aoDev', powerOp && Math.abs(c.ao) > 10);
  setAlarm('rodInsertionLimit', powerOp && st.core.rods[BANK_RODS.D[0]] > 0.6);
  setAlarm('pzrRelief', r.pzr.relief > 0 || r.pzr.safety > 0, 2);
  setAlarm('sgRelief', st.sg.some((s) => s.relief > 0.02 || s.safety > 0), 1);
  setAlarm('condVacuum', sec.pCond > 0.015 && sec.speed > 0.1);
  setAlarm('subcoolLow', r.subcool < 15, 2);
  setAlarm('xenonTransient', Math.abs(c.rhoXe) > 3200);
}
