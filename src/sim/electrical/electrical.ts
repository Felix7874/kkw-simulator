import { PLANT } from '../core/constants';
import type { PlantState } from '../state';
import type { SimEvent } from '../safety/protection';

/**
 * Elektrische Energieversorgung – reine Verfügbarkeitslogik, kein Lastfluss.
 *
 *  - Eigenbedarf (Normalschienen) wird versorgt aus dem 380-kV-Netz (über Maschinen-/Eigenbedarfstrafo),
 *    aus dem Reservenetz (Anfahrtrafo) oder – nach Lastabwurf – vom eigenen Generator (Inselbetrieb),
 *    solange die Turbine läuft und die Drehzahl im zulässigen Band liegt.
 *  - Fällt der Eigenbedarf aus, lösen die Motoren über Unterspannung aus (HKMP, Hauptspeisepumpen,
 *    Kühlwasser- und Vakuumpumpen) und müssen nach Spannungswiederkehr von Hand wieder eingeschaltet werden.
 *  - 4 Notstromschienen: versorgt vom Eigenbedarf oder von „ihrem“ Notstromdiesel. Die Diesel starten in
 *    Automatik bei Unterspannung (Startzeit ≈ 10 s, Annahme) und laufen nach Spannungswiederkehr weiter,
 *    bis sie von Hand abgestellt werden.
 *  - Batterien: entladen sich in ≈ 2 h, wenn die zugehörige Notstromschiene spannungslos ist.
 *
 * Verbraucher an den Notstromschienen (im Modell): Volumenregelpumpen (Einspeisung), Zusatzheizer des
 * Druckhalters, Borsäure-Einspeisung, Druckhalter-Entnahme; in M6 zusätzlich Not- und Nachkühlpumpen.
 */

export const ELEC = {
  DIESEL_START_S: 10,
  BATTERY_H: 2,
  BATTERY_CHARGE_H: 8,
  /** zulässiges Drehzahlband für Inselbetrieb (relativ) */
  ISLAND_MIN: 0.94,
  ISLAND_MAX: 1.08,
};

export function electricalStep(st: PlantState, dt: number, events: SimEvent[]): void {
  const e = st.elec;
  const sec = st.sec;
  const genOk = !sec.tTrip && sec.speed > ELEC.ISLAND_MIN && sec.speed < ELEC.ISLAND_MAX;
  const external = e.gridOk || e.reserveOk;
  const island = !external && genOk;
  const normal = external || island;
  if (island && !e.island) events.push({ t: st.t, code: 'elec.island', sev: 2 });
  e.island = island;
  sec.islandLoad = island ? PLANT.P_AUX_NOM * (0.3 + 0.7 * Math.min(1, st.core.n + 0.2)) : 0;
  if (!normal && e.normalBus) {
    // Unterspannung: Motoren lösen aus
    const r = st.rcs;
    r.pumpOn.fill(0);
    sec.fwPumps.fill(0);
    sec.startupPump = false;
    sec.cwPumps = 0;
    sec.vacuumPumps = false;
    events.push({ t: st.t, code: 'elec.normalLoss', sev: 3 });
  } else if (normal && !e.normalBus) events.push({ t: st.t, code: 'elec.normalBack', sev: 0 });
  e.normalBus = normal;
  for (let k = 0; k < 4; k++) {
    // Diesel
    if (e.dieselFail[k]) {
      if (e.diesel[k] !== 0) events.push({ t: st.t, code: 'elec.dieselFail', sev: 2, detail: String(k + 1) });
      e.diesel[k] = 0;
    } else if (e.diesel[k] === 0 && e.dieselAuto[k] && !normal) {
      e.diesel[k] = 1;
      e.dieselTimer[k] = 0;
    }
    if (e.diesel[k] === 1) {
      e.dieselTimer[k] += dt;
      if (e.dieselTimer[k] >= ELEC.DIESEL_START_S) {
        e.diesel[k] = 2;
        events.push({ t: st.t, code: 'elec.dieselOn', sev: 1, detail: String(k + 1) });
      }
    }
    const powered = normal || e.diesel[k] === 2;
    if (!powered && e.ebus[k]) events.push({ t: st.t, code: 'elec.ebusLoss', sev: 3, detail: String(k + 1) });
    e.ebus[k] = powered ? 1 : 0;
    // Batterie
    if (powered) e.battery[k] = Math.min(1, e.battery[k] + dt / (ELEC.BATTERY_CHARGE_H * 3600));
    else e.battery[k] = Math.max(0, e.battery[k] - dt / (ELEC.BATTERY_H * 3600));
  }
}

/** mindestens eine Notstromschiene versorgt */
export function anyEbus(st: PlantState): boolean {
  const b = st.elec.ebus;
  return b[0] === 1 || b[1] === 1 || b[2] === 1 || b[3] === 1;
}
