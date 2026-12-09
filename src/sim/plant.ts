import { PLANT } from './core/constants';
import { BANK_RODS, RODS } from './core/coreLayout';
import { clamp } from './core/math';
import { hLiquid, pSatMPa, satP, type SatProps } from './water/props';
import type { Command } from './commands';
import type { PlantState } from './state';
import { N_LOOPS, N_RCS } from './state';
import { CHARGING_NODE, energyStep, HYD, LETDOWN_NODE, loopNode, L_XO, momentumStep, pressureStep, pumpHeat, sgHeat, updateNodeProps, CORE0 } from './thermal/rcs';
import { sgStep, sgUA } from './thermal/sg';
import { condenserStep, feedwaterStep, fwEnthalpy, reliefFlows, SEC, solveHeader, turbineStep } from './secondary/secondary';
import { chargingEnthalpy, controlStep, CTRL, sprayEnthalpy } from './control/control';
import { protectionStep, reactorTrip, turbineTrip, type SimEvent } from './safety/protection';
import { coreStep } from './neutronics/coreModel';
import { electricalStep } from './electrical/electrical';
import { alarmsStep } from './alarms/alarms';
import { breakFlux } from './safety/breaks';
import { containmentStep } from './safety/containment';
import { eccsStep, mobileFeedFor, newInjection } from './safety/eccs';
import { applyMalf, DIESEL_REPAIR_S, scenarioStep, updateMetrics } from './scenarios';
import { sessionStep } from './session';
import { siCriteria } from './safety/eccs';

/**
 * Anlage: Zeitschritt-Orchestrierung (fester Zeitschritt, deterministisch) und Befehlsverarbeitung.
 *
 * Reihenfolge je Schritt:
 *  1. Befehle → 2. Regelungen/Stellglieder → 3. Impuls Primärkreis → 4. Kern (Kinetik, Brennstab, Gifte, Form)
 *  → 5. Energie Primärkreis (inkl. DE-Wärmeübergang) → 6. Druck/Druckhalter → 7. Sekundärseite (Sammler,
 *  Speisewasser, DE-Bilanz, Turbine/Generator, Kondensator) → 8. Reaktorschutz.
 */

const qNode = new Float64Array(N_RCS);
const extW = new Float64Array(N_RCS);
const extH = new Float64Array(N_RCS);
const sgTs = new Float64Array(N_LOOPS);
const sgUa = new Float64Array(N_LOOPS * 4);
const _s: SatProps = { p: 0, T: 0, hf: 0, hg: 0, vf: 0, vg: 0, uf: 0, ug: 0 };
const inj = newInjection();
/** Masse des Primärkühlmittels im Normalbetrieb (kg) – Normierung der Aktivität */
const M_RCS_REF = 3.0e5;

export class Plant {
  st: PlantState;
  events: SimEvent[] = [];
  private queue: Command[] = [];

  constructor(st: PlantState) {
    this.st = st;
  }

  /** Befehl für den nächsten Schritt einreihen */
  command(cmd: Command): void {
    this.queue.push(cmd);
  }

  /** Ereignisse abholen (und leeren) */
  takeEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** eingereihte Befehle sofort anwenden (z. B. im Pausenmodus) */
  flushCommands(): void {
    for (const c of this.queue) this.apply(c);
    this.queue.length = 0;
  }

  /**
   * Zeitschritt. Bei Lecks und Notkühlung wird intern feiner unterteilt (schnelle Druck- und Massenänderungen):
   * großes Leck bis 0,02 s, sonst 0,05 s.
   */
  step(dt: number): void {
    const r = this.st.rcs;
    const big = r.breakArea > 0.02 && r.p > 0.6;
    const fine = big ? 0.02 : r.breakArea > 0 ? 0.05 : this.st.prot.si || r.siW > 0 ? 0.1 : dt;
    const n = Math.max(1, Math.ceil(dt / fine - 1e-9));
    for (let i = 0; i < n; i++) this.stepInner(dt / n);
  }


  private stepInner(dt: number): void {
    const st = this.st;
    this.flushCommands();
    scenarioStep(st, this.events);
    const r = st.rcs;
    electricalStep(st, dt, this.events);
    controlStep(st, dt);
    momentumStep(r, dt);
    coreStep(st, dt);
    // Wärme je Knoten (kW)
    qNode.fill(0);
    for (let j = 0; j < st.core.qCool.length; j++) qNode[CORE0 + j] = st.core.qCool[j] / 1e3;
    let qp = 0;
    for (let k = 0; k < N_LOOPS; k++) {
      const q = pumpHeat(r, k);
      qNode[loopNode(k, L_XO)] += q / 1e3;
      qp += q;
    }
    r.pumpHeat = qp;
    // äußere Massenströme
    extW.fill(0);
    extH.fill(0);
    const chW = r.charging + r.makeup;
    if (chW > 0) {
      extW[CHARGING_NODE] += chW;
      extH[CHARGING_NODE] = chargingEnthalpy(st);
    }
    extW[LETDOWN_NODE] -= r.letdown + r.makeup;
    // Leck (kritische Ausströmung in den Sicherheitsbehälter)
    r.breakW = 0;
    let hBreak = 0;
    if (r.breakArea > 0) {
      const i = r.breakNode;
      const g = breakFlux(r.p, r.T[i], r.rho[i], r.alpha[i], st.cont.p);
      r.breakW = Math.min(g * r.breakArea, (Math.max(0, r.Mtot - 300) * 0.2) / dt);
      hBreak = r.h[i];
    }
    // Heizrohrleck primär → sekundär (heißseitiger DE-Eintritt)
    let tubeW = 0;
    for (let k = 0; k < N_LOOPS; k++) {
      const sg = st.sg[k];
      if (sg.tubeLeakArea <= 0) {
        sg.tubeLeakW = 0;
        continue;
      }
      const i = loopNode(k, 1);
      sg.tubeLeakW = breakFlux(r.p, r.T[i], r.rho[i], r.alpha[i], sg.p) * sg.tubeLeakArea;
      tubeW += sg.tubeLeakW;
    }
    // Not- und Nachkühlung
    const wSump = eccsStep(st, dt, inj, this.events);
    for (let i = 0; i < N_RCS; i++) {
      const w = inj.w[i];
      if (w <= 0) continue;
      const w0 = Math.max(extW[i], 0);
      extH[i] = w0 > 0 ? (extH[i] * w0 + inj.h[i] * w) / (w0 + w) : inj.h[i];
      extW[i] += w;
    }
    const netExt = r.charging - r.letdown + r.siW - r.breakW - tubeW;
    // DE-Wärmeübergang
    for (let k = 0; k < N_LOOPS; k++) {
      sgUA(st.sg[k], r.W[k], HYD.W0, sgUa, k * 4);
      sgTs[k] = st.sg[k].T;
    }
    energyStep(r, dt, { q: qNode, sgTs, sgUA: sgUa, extW, extH, through: inj.through });
    const pz = r.pzr;
    const backW = pressureStep(r, dt, {
      pFloor: r.breakArea > 1e-4 ? st.cont.p : 0,
      netExt,
      sprayW: pz.sprayW,
      sprayH: sprayEnthalpy(st),
      reliefW: pz.reliefW,
      heat: pz.heaterPower / 1e3 - CTRL.PZR_LOSS,
    });
    updateNodeProps(r);
    this.prtStep(dt);
    // Sicherheitsbehälter: Leck, Abblasen nach Bersten der PRT-Berstscheibe, Sumpfansaugung
    const c = st.core;
    const aRcs = 1 + 50 * clamp((c.tCladMax - 850) / 300, 0, 1) + 5000 * c.damage;
    containmentStep(
      st,
      dt,
      {
        wBreak: r.breakW,
        hBreak,
        wRelief: r.prtRupture ? pz.reliefW : 0,
        hRelief: satP(r.p, _s).hg,
        wSump: wSump + backW,
        aRcs,
        mRcs: M_RCS_REF,
      },
      this.events,
    );
    // Sekundärseite
    const sec = st.sec;
    const condOk = sec.pCond < 0.03 && sec.cwPumps > 0;
    for (const sg of st.sg) reliefFlows(sg);
    solveHeader(st.sg, sec, condOk, dt);
    feedwaterStep(st.sg, sec, dt, st.elec.normalBus);
    const hEfw = hLiquid(7, SEC.EFW_T);
    for (let k = 0; k < N_LOOPS; k++) {
      const sg = st.sg[k];
      // Notspeisepumpen werden von eigenen Notstandsdieseln angetrieben; mobile Einspeisung (Notfallmaßnahme)
      if (st.elec.efwDieselFail[k]) sg.wEfw = 0;
      // Notspeise-Füllstandsregelung (Schmalbereich ≈ 50 %, Annahme): Drosselung oberhalb von 40 %
      else if (sg.wEfw > 0) sg.wEfw *= clamp((60 - sg.levelNR) / 20, 0, 1);
      sg.wEfw += mobileFeedFor(st, k);
      sgStep(sg, dt, { Q: sgHeat[k], hFw: fwEnthalpy(sg.p, sg.tFw), hEfw, hLeak: r.h[loopNode(k, 1)] });
      // Aktivität im Sekundärkreis (über Heizrohrleck) und Abgabe über Abblase-/Sicherheitsventile
      if (sg.tubeLeakW > 0) sg.activity += (sg.tubeLeakW * dt * aRcs) / M_RCS_REF;
      if (sg.activity > 0) {
        const out = Math.min(sg.activity, (sg.activity * (sg.wRelief + sg.wSafety) * dt) / Math.max(sg.M, 1e3));
        sg.activity -= out;
        st.cont.released += out;
      }
    }
    turbineStep(sec, dt, st.elec.gridOk);
    sec.pNet = sec.pEl - PLANT.P_AUX_NOM * (0.3 + 0.7 * Math.min(1, st.core.n + 0.2));
    condenserStep(sec, dt);
    protectionStep(st, this.events);
    alarmsStep(st, this.events);
    updateMetrics(st, dt);
    sessionStep(st, dt, this.events);
    st.t += dt;
    st.steps++;
  }

  /** Abblasebehälter: Kondensation des Druckhalter-Abblasedampfs in Wasservorlage */
  private prtStep(dt: number): void {
    const r = this.st.rcs;
    const w = r.pzr.reliefW;
    if (w <= 0 && r.prtT <= 40.01) return;
    const hg = satP(r.p, _s).hg;
    const cpw = 4.18;
    // Energiebilanz Wasservorlage (ideal durchmischt), Wärmeabfuhr über Kühler (≈ 1 MW)
    const Ein = w * hg * dt;
    const hW = cpw * r.prtT;
    r.prtM += w * dt;
    const hNew = (hW * (r.prtM - w * dt) + Ein - 1000 * dt * (r.prtT > 40 ? 1 : 0)) / r.prtM;
    r.prtT = Math.max(40, hNew / cpw);
    // Stickstoffpolster (isochor erwärmt) + Dampfdruck der Vorlage
    r.prtP = (0.1 * (r.prtT + 273.15)) / 313.15 + Math.max(0, pSatMPa(r.prtT) - pSatMPa(40));
    if (r.prtP > 0.6 && !r.prtRupture) {
      r.prtRupture = true;
      this.events.push({ t: this.st.t, code: 'prt.rupture', sev: 3 });
    }
  }

  apply(c: Command): void {
    const st = this.st;
    const ct = st.ctrl;
    const sec = st.sec;
    switch (c.type) {
      case 'trip':
        reactorTrip(st, 'manual', this.events);
        break;
      case 'resetTrip':
        // Rücksetzen nur, wenn alle Stäbe unten sind; Stäbe bleiben eingefahren
        if (st.prot.reactorTrip && st.t - st.prot.tripTime > 5) {
          st.prot.reactorTrip = false;
          st.prot.tripCause = '';
          st.prot.stew = false;
          st.core.rodDrop.fill(-1);
          this.events.push({ t: st.t, code: 'trip.reset', sev: 0 });
        }
        break;
      case 'rodAuto':
        ct.rodAuto = c.on;
        break;
      case 'lAuto':
        ct.lAuto = c.on;
        break;
      case 'rodSeq':
        ct.rodSeq = c.on;
        if (!c.on) {
          ct.rodBank = 'none';
          ct.rodDir = 0;
        }
        break;
      case 'rodMove':
        ct.rodSeq = false;
        ct.rodBank = c.bank;
        if (c.rod !== undefined) ct.rodSel = clamp(Math.round(c.rod), 0, RODS.length - 1);
        ct.rodDir = clamp(Math.round(c.dir), -1, 1);
        if (c.dir !== 0 && (c.bank === 'D' || c.bank === 'rod')) ct.rodAuto = false;
        if (c.dir !== 0 && c.bank === 'L') ct.lAuto = false;
        break;
      case 'boron':
        ct.boronMode = c.mode;
        if (c.rate !== undefined) ct.boronRate = clamp(c.rate, 0.5, 15);
        if (c.target !== undefined) ct.boronTarget = clamp(c.target, 0, 3000);
        break;
      case 'pzrPressAuto':
        ct.pzrPAuto = c.on;
        break;
      case 'pzrPressSp':
        ct.pzrPSp = clamp(c.bar / 10, 13, 16.5);
        break;
      case 'heater':
        ct.pzrPAuto = false;
        ct.heaterManual = clamp(c.value, 0, 1);
        break;
      case 'spray':
        ct.pzrPAuto = false;
        ct.sprayManual = clamp(c.value, 0, 1);
        break;
      case 'porv':
        st.scenario.flags.porvManual = c.open ? 1 : 0;
        if (!c.open && st.scenario.flags.porvStuck !== 1) st.rcs.pzr.relief = 0;
        break;
      case 'pzrLevelAuto':
        ct.pzrLAuto = c.on;
        break;
      case 'charging':
        ct.pzrLAuto = false;
        ct.chargingManual = clamp(c.value, 0, CTRL.CHARGING_MAX);
        break;
      case 'letdown':
        ct.letdownSp = clamp(c.value, 0, 20);
        break;
      case 'pump':
        if (c.loop >= 0 && c.loop < N_LOOPS) st.rcs.pumpOn[c.loop] = c.on ? 1 : 0;
        this.events.push({ t: st.t, code: c.on ? 'pump.start' : 'pump.stop', sev: 0, detail: String(c.loop + 1) });
        break;
      case 'turbineMode':
        ct.turbineMode = c.mode;
        break;
      case 'speedTarget':
        ct.speedTarget = clamp(c.value, 0, 1.05);
        if (ct.turbineMode === 'off' && !sec.tTrip) ct.turbineMode = 'speed';
        break;
      case 'loadTarget':
        ct.loadTarget = clamp(c.mw, 0, 1.08 * PLANT.P_EL_NOM / 1e6) * 1e6;
        if (c.rateMWmin !== undefined) ct.loadRate = (clamp(c.rateMWmin, 1, 200) * 1e6) / 60;
        break;
      case 'breaker':
        if (c.close && !sec.breaker) {
          const ok = Math.abs(sec.speed - 1) < 0.002 && Math.abs(sec.phase) < (15 * Math.PI) / 180 && st.elec.gridOk;
          if (ok) {
            sec.breaker = true;
            ct.turbineMode = 'load';
            ct.loadSp = Math.max(sec.pEl, 0.02 * PLANT.P_EL_NOM);
            ct.turbineI = sec.tValve;
            this.events.push({ t: st.t, code: 'gen.sync', sev: 0 });
          } else {
            st.prot.generatorMisSync = true;
            this.events.push({ t: st.t, code: 'gen.misSync', sev: 3 });
            turbineTrip(st, 'misSync', this.events);
          }
        } else if (!c.close) sec.breaker = false;
        break;
      case 'autoSync':
        ct.autoSync = c.on;
        break;
      case 'turbineTrip':
        turbineTrip(st, 'manual', this.events);
        break;
      case 'turbineReset':
        if (sec.tTrip && !st.prot.reactorTrip) {
          sec.tTrip = false;
          st.prot.turbineTripCause = '';
          ct.turbineMode = 'off';
          this.events.push({ t: st.t, code: 'turbine.reset', sev: 0 });
        } else if (sec.tTrip && st.prot.reactorTrip) {
          // nach RESA: Rücksetzen erlaubt, sobald Reaktor-RESA zurückgesetzt wurde
        }
        break;
      case 'bypassAuto':
        ct.bypassAuto = c.on;
        break;
      case 'bypassSp':
        ct.bypassSp = clamp(c.bar / 10, 1, 8.5);
        break;
      case 'bypassManual':
        ct.bypassAuto = false;
        ct.bypassManual = clamp(c.value, 0, 1);
        break;
      case 'sgLevelAuto':
        if (c.sg >= 0 && c.sg < 4) {
          ct.sgLAuto[c.sg] = c.on ? 1 : 0;
          ct.fwValveManual[c.sg] = st.sg[c.sg].fwValve;
        }
        break;
      case 'sgLevelSp':
        ct.sgLSp = clamp(c.value, 30, 80);
        break;
      case 'fwValve':
        if (c.sg >= 0 && c.sg < 4) {
          ct.sgLAuto[c.sg] = 0;
          ct.fwValveManual[c.sg] = clamp(c.value, 0, 1);
        }
        break;
      case 'fwPump':
        if (c.on && st.scenario.flags.fwBlocked === 1) break;
        if (c.idx >= 0 && c.idx < 3) sec.fwPumps[c.idx] = c.on ? 1 : 0;
        break;
      case 'startupPump':
        if (c.on && st.scenario.flags.fwBlocked === 1) break;
        sec.startupPump = c.on;
        break;
      case 'efw':
        if (c.train >= 0 && c.train < 4) sec.efw[c.train] = c.on ? 1 : 0;
        break;
      case 'msiv':
        if (c.sg >= 0 && c.sg < 4) st.sg[c.sg].msiv = c.open;
        break;
      case 'reliefAuto':
        ct.reliefAuto = c.on;
        break;
      case 'reliefManual':
        if (c.sg >= 0 && c.sg < 4) {
          ct.reliefAuto = false;
          ct.reliefManual[c.sg] = clamp(c.value, 0, 1);
        }
        break;
      case 'cwPumps':
        sec.cwPumps = clamp(Math.round(c.n), 0, 4);
        break;
      case 'vacuum':
        sec.vacuumPumps = c.on;
        break;
      case 'grid':
        if (st.elec.gridOk !== c.ok) this.events.push({ t: st.t, code: c.ok ? 'elec.gridBack' : 'elec.gridLoss', sev: c.ok ? 0 : 3 });
        st.elec.gridOk = c.ok;
        if (!c.ok) sec.breaker = false;
        break;
      case 'reserveGrid':
        st.elec.reserveOk = c.ok;
        break;
      case 'diesel': {
        const e = st.elec;
        const k = c.train;
        if (k < 0 || k > 3) break;
        if (c.action === 'start' && e.diesel[k] === 0 && !e.dieselFail[k]) {
          e.diesel[k] = 1;
          e.dieselTimer[k] = 0;
        } else if (c.action === 'stop') {
          e.diesel[k] = 0;
          e.dieselAuto[k] = 0;
        } else if (c.action === 'auto') e.dieselAuto[k] = 1;
        else if (c.action === 'manual') e.dieselAuto[k] = 0;
        break;
      }
      case 'lowPowerBypass':
        st.prot.lowPowerBypass = c.on;
        break;
      case 'flag':
        st.scenario.flags[c.key] = c.value;
        break;
      case 'rodStuck':
        if (c.rod >= 0 && c.rod < RODS.length) st.core.rodStuck[c.rod] = c.on ? 1 : 0;
        break;
      case 'rodDrop':
        if (c.rod >= 0 && c.rod < RODS.length && st.core.rodDrop[c.rod] < 0) {
          st.core.rodDrop[c.rod] = 0;
          this.events.push({ t: st.t, code: 'rod.dropped', sev: 2, detail: RODS[c.rod].name });
        }
        break;
      case 'tilt':
        if (c.quadrant >= 0 && c.quadrant < 4) st.core.tilt[c.quadrant] = clamp(c.value, -0.02, 0.02);
        break;
      // ---- M6: Sicherheitssysteme ----
      case 'siReset':
        // Rücksetzen nur, wenn die Anregekriterien nicht mehr anstehen
        if (st.prot.si && !siCriteria(st)) {
          st.prot.si = false;
          this.events.push({ t: st.t, code: 'si.reset', sev: 0 });
        }
        break;
      case 'eccsPump':
        if (c.train >= 0 && c.train < 4) (c.kind === 'hp' ? st.eccs.hpMode : st.eccs.lpMode)[c.train] = c.mode;
        break;
      case 'accIso':
        if (c.loop >= 0 && c.loop < 4) st.eccs.accIso[c.loop] = c.iso ? 1 : 0;
        break;
      case 'vent': {
        const v = clamp(c.value, 0, 1);
        if (v > 0 && st.cont.vent === 0) this.events.push({ t: st.t, code: 'cont.vent', sev: 3 });
        st.cont.vent = v;
        break;
      }
      case 'cooldown':
        st.eccs.cooldown = c.on;
        if (c.on) st.eccs.cooldownT = Math.max(...st.sg.map((g) => g.T));
        break;
      case 'mobileFeed':
        st.eccs.mobileFeed = c.on;
        if (c.on) this.events.push({ t: st.t, code: 'eccs.mobileFeed', sev: 1 });
        break;
      case 'dieselRepair': {
        const tf = st.scenario.flags.dieselFailT ?? -1e9;
        if (c.train >= 0 && c.train < 4 && st.elec.dieselFail[c.train] && st.t - tf >= DIESEL_REPAIR_S) {
          st.elec.dieselFail[c.train] = 0;
          this.events.push({ t: st.t, code: 'elec.dieselRepaired', sev: 0, detail: String(c.train + 1) });
        }
        break;
      }
      case 'malf':
        applyMalf(st, c.malf, this.events);
        break;
    }
    void BANK_RODS;
  }
}
