import { PLANT } from '../core/constants';
import { BANK_RODS, RODS, type BankId } from '../core/coreLayout';
import { clamp, lag, rateLimit } from '../core/math';
import { hLiquid } from '../water/props';
import { anyEbus } from '../electrical/electrical';
import { cooldownP, ECCS } from '../safety/eccs';
import { loopNode, L_CL, SPRAY_LOOPS } from '../thermal/rcs';
import { SEC } from '../secondary/secondary';
import type { PlantState } from '../state';

/**
 * Regelungen und Stellglieder (Grundstock):
 *  - Steuerstäbe: Fallen nach RESA, Handfahren je Bank, Automatik D-Bank (Kühlmittel-Mitteltemperatur nach
 *    Lastprogramm T_ref = 291 + 18·P_Turbine °C, mit Leistungs-Fehlanpassung), L-Bank-Automatik für die
 *    achsiale Leistungsverteilung.
 *  - Bor: Borieren/Verdünnen mit Zielkonzentration (ideal durchmischt).
 *  - Druckhalter: Heizer (proportional + Zusatz), Sprühen, Abblase-/Sicherheitsventile; Niveau über Einspeisung.
 *  - DE-Niveau: 3-Komponenten-Regelung (Dampf, Speisewasser, Niveau).
 *  - Turbine: Drehzahlregelung (Hochlauf/Synchronisation) und Leistungsregelung mit Rampe und Vordruckbegrenzung.
 *  - Umleitstation: Druckregelung des FD-Sammlers; FD-Abblaseregelventile.
 *  - HKMP: Hochlauf/Auslauf.
 */

export const CTRL = {
  ROD_FRAC_SPEED: PLANT.ROD_SPEED / PLANT.ROD_STROKE,
  /** Stab-Ausfahrsperre unterhalb dieser Reaktorperiode (s) – Annahme */
  PERIOD_BLOCK: 20,
  PERIOD_RELEASE: 40,
  /** Totzone mit Hysterese (K), Fehler für volle Fahrgeschwindigkeit (K), Gewicht Leistungsfehlanpassung (K je 100 %) */
  TAVG_DB_ON: 0.6,
  TAVG_DB_OFF: 0.2,
  TAVG_FULL: 2.5,
  K_MISMATCH: 25,
  /** Gewicht der inversen Reaktorperiode im unteren Leistungsbereich (K·s) – Annahme */
  K_PERIOD: 60,
  BORON_FEED: 7000,
  /** Druckhalter-Ventile (kg/s/MPa) und Ansprechdrücke (MPa) */
  PZR_RELIEF_K: 2.4,
  PZR_RELIEF_OPEN: 16.6,
  PZR_RELIEF_CLOSE: 16.0,
  PZR_SAFETY_K: 8.7,
  PZR_SAFETY_OPEN: 17.2,
  PZR_SAFETY_CLOSE: 16.5,
  SPRAY_MAX: 25,
  PZR_LOSS: 150, // kW
  CHARGING_MAX: 30,
};

/** Stäbe einer Bank */
export function bankRods(bank: BankId): number[] {
  return BANK_RODS[bank];
}

/** Mittlerer Einfahrgrad einer Bank */
export function bankInsertion(st: PlantState, bank: BankId): number {
  const rods = BANK_RODS[bank];
  let s = 0;
  for (const r of rods) s += st.core.rods[r];
  return s / rods.length;
}

/** Turbinenlast-Signal (0…1) für Lastprogramme */
export function turbineLoad(st: PlantState): number {
  return clamp(st.sec.wTurbine / SEC.W_NOM, 0, 1.1);
}

const SEQ: BankId[] = ['S1', 'S2', 'S3', 'S4', 'L'];

function moveBank(st: PlantState, bank: BankId, v: number, dt: number, lo = 0, hi = 1): void {
  for (const r of BANK_RODS[bank]) {
    if (st.core.rodStuck[r] || st.core.rodDrop[r] >= 0) continue;
    st.core.rods[r] = clamp(st.core.rods[r] + v * dt, lo, hi);
  }
}

export function rodControl(st: PlantState, dt: number): void {
  const c = st.core;
  const ct = st.ctrl;
  // Fallende Stäbe (Schwerkraft + Dämpfung): Weg ~ (t/T)^1,8
  for (const r of RODS) {
    const i = r.rod;
    if (c.rodDrop[i] < 0 || c.rodStuck[i]) continue;
    c.rodDrop[i] += dt;
    const f = Math.min(1, Math.pow(c.rodDrop[i] / PLANT.ROD_DROP_TIME, 1.8));
    c.rods[i] = Math.max(c.rods[i], f);
  }
  const vmax = CTRL.ROD_FRAC_SPEED;
  ct.tRef = PLANT.TAVG_0 + (PLANT.TAVG_100 - PLANT.TAVG_0) * clamp(turbineLoad(st), 0, 1);
  if (st.prot.reactorTrip) {
    ct.rodDemandSpeed = 0;
    return;
  }
  // Ausfahrsperre bei kurzer Reaktorperiode (Anfahrbereich): verhindert, dass Hand- oder Automatik-
  // fahren die Periode weiter verkürzt (Annahme: Sperre unterhalb 20 s; RESA erst bei 10 s).
  // Eine Fehlfahrt der Stabsteuerung (Szenario) wirkt an der Sperre vorbei.
  // Sperre mit Hysterese: kommt unter 20 s, geht erst über 40 s (sonst „taktet“ das Ausfahren an der
  // Grenze und die Reaktivität wächst in kleinen Schritten weiter)
  const lowPower = c.n < 0.2 && st.scenario.flags.rodRunaway !== 1;
  if (!lowPower || !(c.period > 0) || c.period > CTRL.PERIOD_RELEASE) ct.rodBlock = false;
  else if (c.period < CTRL.PERIOD_BLOCK) ct.rodBlock = true;
  const block = ct.rodBlock;
  // Folgesteuerung Anfahren: erste noch nicht gezogene Gruppe der Reihe S1 → S4 → L ausfahren
  if (ct.rodSeq) {
    const next = SEQ.find((b) => BANK_RODS[b].some((r) => c.rods[r] > 0 && !c.rodStuck[r] && c.rodDrop[r] < 0));
    if (next) {
      ct.rodBank = next;
      ct.rodDir = -1;
    } else {
      ct.rodSeq = false;
      ct.rodBank = 'none';
      ct.rodDir = 0;
    }
  }
  // Handfahren hat Vorrang
  if (ct.rodBank === 'rod' && ct.rodDir !== 0) {
    if (block && ct.rodDir < 0) {
      ct.rodDemandSpeed = 0;
      return;
    }
    const i = ct.rodSel;
    if (i >= 0 && i < c.rods.length && !c.rodStuck[i] && c.rodDrop[i] < 0) c.rods[i] = clamp(c.rods[i] + ct.rodDir * vmax * dt, 0, 1);
    ct.rodDemandSpeed = ct.rodDir;
    return;
  }
  if (ct.rodBank !== 'none' && ct.rodBank !== 'rod' && ct.rodDir !== 0) {
    if (block && ct.rodDir < 0) {
      ct.rodDemandSpeed = 0;
      return;
    }
    moveBank(st, ct.rodBank, ct.rodDir * vmax, dt);
    ct.rodDemandSpeed = ct.rodDir;
    // Endlage erreicht: Fahrbefehl beenden (Selbsthaltung / Folgesteuerung)
    const end = BANK_RODS[ct.rodBank].every((r) => c.rodStuck[r] || c.rodDrop[r] >= 0 || (ct.rodDir < 0 ? c.rods[r] <= 0 : c.rods[r] >= 1));
    if (end && !ct.rodSeq && st.scenario.flags.rodRunaway !== 1) {
      ct.rodBank = 'none';
      ct.rodDir = 0;
    }
    return;
  }
  if (ct.rodAuto) {
    // Temperaturfehler + Leistungs-Fehlanpassung (Neutronenleistung vs. gesamte Dampfabnahme aus
    // Turbine und Umleitstation), gefiltert. Bei kleiner Last nimmt die Umleitstation den Rest ab;
    // mit der reinen Turbinenlast als Bezug pendelt die Regelung nach dem Synchronisieren.
    const steam = clamp((st.sec.wTurbine + st.sec.wBypass) / SEC.W_NOM, 0, 1.1);
    let e = st.rcs.tAvg - ct.tRef + CTRL.K_MISMATCH * (c.n - steam);
    // Leistungsänderungsglied (inverse Periode, 1/s) unterhalb ≈ 30 % Leistung: dort sind Doppler- und
    // Moderatorrückwirkung schwach und die Kühlmitteltemperatur reagiert träge, ohne Dämpfung pendelt
    // die Regelung (Periode 60 s ≙ 1 K Temperaturfehler).
    const wLow = clamp((0.3 - c.n) / 0.2, 0, 1);
    if (wLow > 0 && Number.isFinite(c.period)) e += wLow * CTRL.K_PERIOD * clamp(1 / c.period, -0.05, 0.05);
    ct.tavgErrFilt = lag(ct.tavgErrFilt, e, 2, dt);
    const ef = ct.tavgErrFilt;
    const moving = ct.rodDemandSpeed !== 0;
    const db = moving ? CTRL.TAVG_DB_OFF : CTRL.TAVG_DB_ON;
    let v = 0;
    if (Math.abs(ef) > db) v = clamp(ef / CTRL.TAVG_FULL, -1, 1);
    // Periodenbegrenzung der Automatik im unteren Leistungsbereich: Ausfahrgeschwindigkeit wird
    // zwischen 80 s und 20 s Periode linear auf null zurückgenommen (dämpft Leistungsüberschwinger)
    if (v < 0 && c.n < 0.2 && c.period > 0 && c.period < 80) v *= clamp((c.period - CTRL.PERIOD_BLOCK) / 60, 0, 1);
    if (block && v < 0) v = 0;
    ct.rodDemandSpeed = v;
    if (v !== 0) moveBank(st, 'D', v * vmax, dt);
  } else ct.rodDemandSpeed = 0;
  if (ct.lAuto) {
    const ao = c.ao;
    if (ao > 5) moveBank(st, 'L', 0.5 * vmax, dt, 0, 0.5);
    else if (ao < -5) moveBank(st, 'L', -0.5 * vmax, dt, 0, 0.5);
  }
}

export function boronControl(st: PlantState, dt: number): void {
  const ct = st.ctrl;
  const r = st.rcs;
  const c = st.core;
  if (ct.boronMode === 'borate' && c.boron >= ct.boronTarget - 0.5) ct.boronMode = 'auto';
  if (ct.boronMode === 'dilute' && c.boron <= ct.boronTarget + 0.5) ct.boronMode = 'auto';
  if (ct.boronMode === 'auto' || !anyEbus(st)) {
    r.makeup = 0;
    r.makeupPpm = c.boron;
  } else {
    r.makeup = ct.boronRate;
    r.makeupPpm = ct.boronMode === 'borate' ? CTRL.BORON_FEED : 0;
  }
  // ideale Durchmischung, Entnahme gleich Zuspeisung (inventarneutral)
  if (r.makeup > 0) c.boron += ((r.makeup * (r.makeupPpm - c.boron)) / r.Mtot) * dt;
  // Notkühlwasser (borhaltig, M6)
  if (r.siW > 0) c.boron += ((r.siW * (ECCS.BORON - c.boron)) / Math.max(r.Mtot, 2e4)) * dt;
  c.boron = Math.max(c.boron, 0);
}

export function pzrControl(st: PlantState, dt: number): void {
  const ct = st.ctrl;
  const r = st.rcs;
  const pz = r.pzr;
  // Grundheizer am Eigenbedarf, Zusatzheizer und Volumenregelung an den Notstromschienen
  const normal = st.elec.normalBus;
  const powered = anyEbus(st);
  // Druck
  if (ct.pzrPAuto) {
    const e = r.p - ct.pzrPSp;
    pz.heaterProp = clamp(0.5 - e / 0.2, 0, 1);
    if (e < -0.2) pz.heaterBackup = true;
    else if (e > -0.1) pz.heaterBackup = false;
    pz.spray = clamp((e - 0.1) / 0.4, 0, 1);
  } else {
    pz.heaterProp = clamp(ct.heaterManual * 2, 0, 1);
    pz.heaterBackup = ct.heaterManual > 0.5;
    pz.spray = clamp(ct.sprayManual, 0, 1);
  }
  const heaterOk = pz.level > 12;
  pz.heaterPower = heaterOk ? (normal ? pz.heaterProp * PLANT.PZR_HEATER_BASE : 0) + (pz.heaterBackup && powered ? PLANT.PZR_HEATER_BACKUP : 0) : 0;
  const sDrive = (r.pumpSpeed[SPRAY_LOOPS[0]] ** 2 + r.pumpSpeed[SPRAY_LOOPS[1]] ** 2) / 2;
  pz.sprayW = CTRL.SPRAY_MAX * pz.spray * Math.min(1, sDrive);
  // Abblase-/Sicherheitsventile (Hysterese)
  if (r.p > CTRL.PZR_RELIEF_OPEN) pz.relief = 1;
  else if (r.p < CTRL.PZR_RELIEF_CLOSE && st.scenario.flags.porvStuck !== 1 && st.scenario.flags.porvManual !== 1) pz.relief = 0;
  if (st.scenario.flags.porvManual === 1) pz.relief = 1;
  if (r.p > CTRL.PZR_SAFETY_OPEN) pz.safety = 1;
  else if (r.p < CTRL.PZR_SAFETY_CLOSE) pz.safety = 0;
  pz.reliefW = (CTRL.PZR_RELIEF_K * pz.relief + CTRL.PZR_SAFETY_K * pz.safety) * r.p;
  // Niveau: Einspeisung
  const tAvg = r.tAvg;
  ct.pzrLSp = 28 + (55 - 28) * clamp((tAvg - PLANT.TAVG_0) / (PLANT.TAVG_100 - PLANT.TAVG_0), 0, 1);
  r.letdown = powered && r.p > 1 && !st.prot.si ? ct.letdownSp : 0;
  if (ct.pzrLAuto) {
    const e = ct.pzrLSp - pz.level;
    ct.pzrLI = clamp(ct.pzrLI + 0.02 * e * dt, -15, 25);
    r.charging = clamp(r.letdown + 1.0 * e + ct.pzrLI, 0, CTRL.CHARGING_MAX);
  } else r.charging = clamp(ct.chargingManual, 0, CTRL.CHARGING_MAX);
  if (!powered) r.charging = 0;
  r.chargingT = r.letdown > 2 ? Math.min(r.tCold[1] - 25, 270) : 55;
}

export function sgLevelControl(st: PlantState, dt: number): void {
  const ct = st.ctrl;
  for (let k = 0; k < 4; k++) {
    const sg = st.sg[k];
    let dem: number;
    if (ct.sgLAuto[k]) {
      const e = ct.sgLSp - sg.levelNR;
      ct.sgLI[k] = clamp(ct.sgLI[k] + 0.15 * e * dt, -300, 300);
      const wsp = Math.max(sg.wSteam + 12 * e + ct.sgLI[k], 0);
      dem = clamp(sg.fwValve + 6.4e-4 * (wsp - sg.wFw) * dt * 5, 0, 1);
    } else dem = clamp(ct.fwValveManual[k], 0, 1);
    sg.fwValve = rateLimit(sg.fwValve, dem, 0.1, dt);
  }
}

export function turbineControl(st: PlantState, dt: number): void {
  const ct = st.ctrl;
  const sec = st.sec;
  if (sec.tTrip || ct.turbineMode === 'off') {
    sec.tValveDem = 0;
    ct.turbineI = 0;
    ct.speedSp = sec.speed;
    if (sec.breaker && sec.pMech < 0.01 * PLANT.P_EL_NOM) sec.breaker = false; // Rückleistungsschutz
    return;
  }
  if (!sec.breaker) {
    if (ct.turbineMode === 'load') {
      // Lastabwurf: Drehzahlregelung übernimmt mit Nenndrehzahl als Sollwert (Eigenbedarf ≈ 5 % Ventilhub)
      ct.turbineMode = 'speed';
      ct.speedTarget = 1;
      ct.speedSp = 1;
      ct.turbineI = Math.min(ct.turbineI, 0.06);
    }
    // Drehzahlsollwert-Rampe 0,5 %/s, Synchronisierschlupf +0,15 %
    let target = ct.speedTarget;
    if (ct.autoSync && target >= 1 && Math.abs(sec.speed - 1) < 0.004) target = 1.0015;
    ct.speedSp = rateLimit(ct.speedSp, target, 0.005, dt);
    // PI-Drehzahlregler: Statik 5 % (Kp = 20), Nachstellzeit ≈ 10 s
    const e = ct.speedSp - sec.speed;
    ct.turbineI = clamp(ct.turbineI + 2 * e * dt, 0, 0.3);
    sec.tValveDem = clamp(ct.turbineI + 20 * e, 0, 0.3);
    if (ct.autoSync && ct.speedTarget >= 1 && st.elec.gridOk && Math.abs(sec.speed - 1) < 0.002 && Math.abs(sec.phase) < (10 * Math.PI) / 180) {
      sec.breaker = true;
      ct.turbineMode = 'load';
      ct.loadSp = 0.02 * PLANT.P_EL_NOM;
      ct.turbineI = sec.tValve;
    }
    return;
  }
  // Leistungsregelung
  ct.turbineMode = 'load';
  ct.loadSp = rateLimit(ct.loadSp, ct.loadTarget, Math.max(ct.loadRate, 0), dt);
  const e = (ct.loadSp - sec.pEl) / PLANT.P_EL_NOM;
  ct.turbineI = clamp(ct.turbineI + 0.25 * e * dt, 0, 1);
  // Vordruckbegrenzung: unter 5,3 MPa Ventil zurücknehmen
  if (sec.pHeader < 5.3) ct.turbineI = clamp(ct.turbineI - 0.3 * (5.3 - sec.pHeader) * dt, 0, 1);
  sec.tValveDem = clamp(ct.turbineI + 0.3 * e, 0, 1);
}

export function bypassControl(st: PlantState, dt: number): void {
  const ct = st.ctrl;
  const sec = st.sec;
  const condOk = sec.pCond < 0.03 && sec.cwPumps > 0;
  let dem: number;
  if (!condOk) dem = 0;
  else if (ct.bypassAuto) {
    let pmax = 0;
    for (const s of st.sg) pmax = Math.max(pmax, s.p);
    const e = pmax - Math.min(ct.bypassSp, cooldownP(st));
    ct.bypassI = clamp(ct.bypassI + 0.25 * e * dt, 0, 1);
    if (e < -0.05) ct.bypassI = Math.max(0, ct.bypassI - 0.05 * dt);
    dem = clamp(ct.bypassI + 1.5 * e, 0, 1);
  } else dem = clamp(ct.bypassManual, 0, 1);
  sec.bypass = rateLimit(sec.bypass, dem, 0.5, dt);
}

export function reliefControl(st: PlantState): void {
  const ct = st.ctrl;
  const pc = cooldownP(st);
  for (let k = 0; k < 4; k++) {
    const sg = st.sg[k];
    // Teilabfahren wirkt nur auf nicht abgesperrte DE (abgesperrter DE mit Heizrohrleck bleibt zu)
    const sp = sg.msiv ? Math.min(ct.reliefSp, pc) : ct.reliefSp;
    sg.relief = ct.reliefAuto ? clamp((sg.p - sp) / 0.3, 0, 1) : clamp(ct.reliefManual[k], 0, 1);
  }
}

export function pumpsStep(st: PlantState, dt: number): void {
  const r = st.rcs;
  for (let k = 0; k < 4; k++) {
    const on = r.pumpOn[k] && st.elec.normalBus;
    const s = r.pumpSpeed[k];
    if (on) r.pumpSpeed[k] = 1 + (s - 1) * Math.exp(-dt / PLANT.PUMP_TAU_START);
    else {
      // Auslauf: hydraulisches Moment ∝ s² (→ s = 1/(1 + t/τ)) plus Lager-/Dichtungsreibung bei kleiner
      // Drehzahl (≈ 0,0015 1/s), damit die Pumpe nach ≈ 2–3 min wirklich steht.
      const s2 = s / (1 + (s * dt) / PLANT.PUMP_TAU_COAST);
      r.pumpSpeed[k] = s2 < 0.25 ? Math.max(0, s2 - 0.0015 * dt) : s2;
    }
    if (r.pumpSpeed[k] < 1e-4) r.pumpSpeed[k] = 0;
  }
}

/** Enthalpie der Einspeisung (kJ/kg) */
export function chargingEnthalpy(st: PlantState): number {
  return hLiquid(st.rcs.p, st.rcs.chargingT);
}
/** Enthalpie des Sprühwassers: kalter Strang der Sprühschleife */
export function sprayEnthalpy(st: PlantState): number {
  return st.rcs.h[loopNode(SPRAY_LOOPS[0], L_CL)];
}

export function controlStep(st: PlantState, dt: number): void {
  rodControl(st, dt);
  boronControl(st, dt);
  pzrControl(st, dt);
  sgLevelControl(st, dt);
  turbineControl(st, dt);
  bypassControl(st, dt);
  reliefControl(st);
  pumpsStep(st, dt);
}
