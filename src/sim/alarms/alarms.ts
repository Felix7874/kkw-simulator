import { vesselLevel } from '../frame';
import { ECCS } from '../safety/eccs';
import { CONT } from '../safety/containment';
import { PLANT } from '../core/constants';
import { ASSEMBLIES, BANK_IDS, BANK_RODS } from '../core/coreLayout';
import type { PlantState } from '../state';
import type { SimEvent } from '../safety/protection';
import { ALARM_BY_KEY } from './alarmDefs';

/**
 * Meldungslogik: setzt st.prot.alarms[key] und erzeugt bei kommender Meldung ein Ereignis `alarm.<key>`
 * (Schweregrad aus der Priorität). Gehende Meldungen erkennt die Anzeige selbst.
 * Alle Grenzwerte sind Annahmen in plausibler Größenordnung.
 */

const quad = new Float64Array(4);
const quadN = new Float64Array(4);

/** größte Quadranten-Schieflast (relativ, 0 = symmetrisch) */
export function quadrantTilt(radPower: ArrayLike<number>): number {
  quad.fill(0);
  quadN.fill(0);
  for (const a of ASSEMBLIES) {
    if (a.dx === 0 || a.dy === 0) continue;
    quad[a.quadrant] += radPower[a.index];
    quadN[a.quadrant]++;
  }
  let mean = 0;
  for (let q = 0; q < 4; q++) mean += quad[q] / quadN[q] / 4;
  let mx = 0;
  for (let q = 0; q < 4; q++) mx = Math.max(mx, quad[q] / quadN[q] / mean - 1);
  return mx;
}

/** größte Abweichung eines Einzelstabs vom Mittel seiner Bank */
export function maxRodDeviation(rods: ArrayLike<number>): number {
  let dev = 0;
  for (const b of BANK_IDS) {
    const list = BANK_RODS[b];
    let m = 0;
    for (const i of list) m += rods[i];
    m /= list.length;
    for (const i of list) dev = Math.max(dev, Math.abs(rods[i] - m));
  }
  return dev;
}

export function alarmsStep(st: PlantState, events: SimEvent[]): void {
  const c = st.core;
  const r = st.rcs;
  const sec = st.sec;
  const e = st.elec;
  const p = st.prot;
  const ct = st.ctrl;
  const a = p.alarms;
  const powerOp = c.n > 0.1;
  const hot = r.tAvg > 260;
  const set = (key: string, on: boolean): void => {
    if (on && !a[key]) {
      const pr = ALARM_BY_KEY[key]?.prio ?? 2;
      events.push({ t: st.t, code: `alarm.${key}`, sev: pr === 1 ? 2 : pr === 2 ? 1 : 0 });
    }
    a[key] = on;
  };
  // Reaktor
  set('reactorTrip', p.reactorTrip);
  set('stew', p.stew);
  set('fluxHigh', c.n > 1.03);
  set('periodShort', c.period > 0 && c.period < 20 && c.n > 1e-9);
  set('dnbrLow', c.n > 0.05 && c.mdnbr < 1.6);
  set('fuelTempHigh', c.tFuelMax > 1800);
  // AO-Band leistungsabhängig: ±10 % bei Volllast, darunter ±10 %/P; unter 50 % keine Grenze (Annahme)
  set('aoDev', c.n > 0.5 && Math.abs(c.ao) > 10 / c.n);
  set('tiltHigh', powerOp && quadrantTilt(c.radPower) > 0.02);
  set('rodInsertionLimit', powerOp && c.rods[BANK_RODS.D[0]] > 0.6);
  set('rodDeviation', !p.reactorTrip && maxRodDeviation(c.rods) > 0.05);
  set('xenonTransient', Math.abs(c.rhoXe) > 3200);
  set('rodManual', !ct.rodAuto);
  set('boronDilution', ct.boronMode === 'dilute');
  set('boration', ct.boronMode === 'borate');
  // Primärkreis
  set('pzrRelief', r.pzr.relief > 0 || r.pzr.safety > 0);
  set('subcoolLow', r.subcool < 15);
  set('flowLow', c.n > 0.05 && r.Wc < 0.9 * PLANT.W_CORE_NOM);
  set('pzrPressHigh', r.p > 16.3);
  set('pzrPressLow', hot && r.p < 15.2);
  set('pzrLevelHigh', r.pzr.level > 75);
  set('pzrLevelLow', hot && r.pzr.level < 20);
  set('tavgDev', powerOp && Math.abs(r.tAvg - ct.tRef) > 3);
  let tHotMax = 0;
  for (let k = 0; k < 4; k++) tHotMax = Math.max(tHotMax, r.tHot[k]);
  set('coreExitTHigh', tHotMax > 332);
  set('rcpOff', hot && (r.pumpOn[0] === 0 || r.pumpOn[1] === 0 || r.pumpOn[2] === 0 || r.pumpOn[3] === 0));
  set('prtPressHigh', r.prtP > 0.3);
  set('heaterBackup', r.pzr.heaterBackup && r.pzr.heaterPower > PLANT.PZR_HEATER_BASE);
  set('sprayOn', r.pzr.spray > 0.05);
  set('letdownOff', hot && r.letdown <= 0);
  // Dampferzeuger / Speisewasser
  let lvlLo = false;
  let lvlHi = false;
  let lvlDev = false;
  let relief = false;
  let safety = false;
  let msiv = false;
  for (const g of st.sg) {
    lvlLo ||= g.levelNR < 35;
    lvlHi ||= g.levelNR > 75;
    lvlDev ||= Math.abs(g.levelNR - ct.sgLSp) > 10;
    relief ||= g.relief > 0.02;
    safety ||= g.safety > 0;
    msiv ||= !g.msiv;
  }
  set('sgSafety', safety);
  set('sgLevelLow', hot && lvlLo);
  set('sgLevelHigh', lvlHi);
  set('sgLevelDev', hot && lvlDev);
  set('sgRelief', relief);
  set('msivClosed', msiv);
  set('steamPHigh', sec.pHeader > 8.0);
  set('steamPLow', hot && sec.pHeader < 5.5);
  set('fwPumpOff', powerOp && sec.fwPumps[0] + sec.fwPumps[1] + sec.fwPumps[2] < 2);
  set('efwRunning', st.sg.some((g) => g.wEfw > 0));
  // Turbine / Generator
  set('turbineTrip', sec.tTrip);
  set('overspeed', sec.speed > 1.05);
  set('condVacuum', sec.pCond > 0.015 && sec.speed > 0.1);
  set('bypassBlocked', hot && !(sec.pCond < 0.03 && sec.cwPumps > 0));
  set('bypassOpen', sec.bypass > 0.05);
  set('genOffGrid', !sec.breaker && sec.speed > 0.9);
  set('cwPumpOff', sec.cwPumps < 4 && sec.speed > 0.1);
  // Elektrotechnik
  set('gridLoss', !e.gridOk);
  set('normalBusLoss', !e.normalBus);
  set('ebusLoss', e.ebus[0] + e.ebus[1] + e.ebus[2] + e.ebus[3] < 4);
  set('reserveLoss', !e.reserveOk);
  set('island', e.island);
  set('dieselRunning', e.diesel[0] + e.diesel[1] + e.diesel[2] + e.diesel[3] > 0);
  set('dieselFail', e.dieselFail[0] + e.dieselFail[1] + e.dieselFail[2] + e.dieselFail[3] > 0);
  set('batteryLow', Math.min(e.battery[0], e.battery[1], e.battery[2], e.battery[3]) < 0.5);
  // Sicherheit
  set('coreDamage', c.damage > 0);
  set('siActive', p.si);
  set('prtRupture', r.prtRupture);
  set('misSync', p.generatorMisSync);
  set('efwStart', p.efwStart);
  set('lowPowerBypass', p.lowPowerBypass);
  // M6: Notkühlung
  const ec = st.eccs;
  const cn = st.cont;
  set('vesselLow', vesselLevel(st) < 70);
  set('cladHigh', c.tCladMax > 600);
  set('accInject', ec.accW.some((w) => w > 0.1));
  set('hpInject', ec.hpW > 0.1);
  set('lpInject', ec.lpW > 0.1);
  set('fwstLow', ec.fwst < 0.2 * ECCS.FWST_M0);
  set('sumpMode', ec.sump);
  set('eccsFail', ec.hpFail.some((x) => x === 1) || ec.lpFail.some((x) => x === 1));
  set('efwUnavailable', p.efwStart && !st.sg.some((g) => g.wEfw > 0) && st.elec.efwDieselFail.some((x) => x === 1));
  set('cooldown', ec.cooldown);
  set('mobileFeed', ec.mobileFeed);
  // M6: Sicherheitsbehälter
  set('contPress', cn.p > 0.103);
  set('contPressHigh', cn.p > 0.3);
  set('contDesign', cn.p > CONT.P_DESIGN);
  set('contTempHigh', cn.T > 60);
  set('contIsolated', cn.isolated);
  set('h2High', cn.h2Pct > 2);
  set('h2Flammable', cn.h2Pct > 4);
  set('contActivity', cn.activity > 1e-3);
  set('sgActivity', st.sg.some((g) => g.activity > 1e-5));
  set('ventOpen', cn.vent > 0);
  set('releaseHigh', cn.released > 1e-3);
}
