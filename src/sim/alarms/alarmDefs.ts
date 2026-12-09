/**
 * Meldungskatalog (Gefahrmeldeanlage / Annunciator).
 *
 * Priorität (angelehnt an übliche Leitwarten-Konventionen):
 *  1 = Gefahrmeldung (rot): Schutzauslösung oder unmittelbarer Handlungsbedarf
 *  2 = Störmeldung (gelb): Grenzwert verletzt, Abweichung
 *  3 = Betriebsmeldung (weiß): Zustandshinweis
 *
 * Gruppen entsprechen den Tafelfeldern der Warte. Die Texte stehen in app/strings.ts unter `alarm.<key>`.
 * Grenzwerte: siehe alarms.ts (alle Annahmen, siehe docs/SOURCES.md).
 */

export type AlarmGroup = 'reactor' | 'primary' | 'sg' | 'turbine' | 'elec' | 'safety' | 'cont';
export type AlarmPrio = 1 | 2 | 3;

export interface AlarmDef {
  key: string;
  prio: AlarmPrio;
  group: AlarmGroup;
}

export const ALARM_GROUPS: AlarmGroup[] = ['reactor', 'primary', 'sg', 'turbine', 'elec', 'safety', 'cont'];

export const ALARMS: AlarmDef[] = [
  // Reaktor
  { key: 'reactorTrip', prio: 1, group: 'reactor' },
  { key: 'stew', prio: 1, group: 'reactor' },
  { key: 'fluxHigh', prio: 1, group: 'reactor' },
  { key: 'periodShort', prio: 1, group: 'reactor' },
  { key: 'dnbrLow', prio: 1, group: 'reactor' },
  { key: 'fuelTempHigh', prio: 2, group: 'reactor' },
  { key: 'aoDev', prio: 2, group: 'reactor' },
  { key: 'tiltHigh', prio: 2, group: 'reactor' },
  { key: 'rodInsertionLimit', prio: 2, group: 'reactor' },
  { key: 'rodDeviation', prio: 2, group: 'reactor' },
  { key: 'xenonTransient', prio: 3, group: 'reactor' },
  { key: 'rodManual', prio: 3, group: 'reactor' },
  { key: 'boronDilution', prio: 3, group: 'reactor' },
  { key: 'boration', prio: 3, group: 'reactor' },
  // Primärkreis
  { key: 'pzrRelief', prio: 1, group: 'primary' },
  { key: 'subcoolLow', prio: 1, group: 'primary' },
  { key: 'flowLow', prio: 1, group: 'primary' },
  { key: 'pzrPressHigh', prio: 2, group: 'primary' },
  { key: 'pzrPressLow', prio: 2, group: 'primary' },
  { key: 'pzrLevelHigh', prio: 2, group: 'primary' },
  { key: 'pzrLevelLow', prio: 2, group: 'primary' },
  { key: 'tavgDev', prio: 2, group: 'primary' },
  { key: 'coreExitTHigh', prio: 2, group: 'primary' },
  { key: 'rcpOff', prio: 2, group: 'primary' },
  { key: 'prtPressHigh', prio: 2, group: 'primary' },
  { key: 'heaterBackup', prio: 3, group: 'primary' },
  { key: 'sprayOn', prio: 3, group: 'primary' },
  { key: 'letdownOff', prio: 3, group: 'primary' },
  // Dampferzeuger / Speisewasser
  { key: 'sgSafety', prio: 1, group: 'sg' },
  { key: 'sgLevelLow', prio: 2, group: 'sg' },
  { key: 'sgLevelHigh', prio: 2, group: 'sg' },
  { key: 'sgLevelDev', prio: 2, group: 'sg' },
  { key: 'sgRelief', prio: 2, group: 'sg' },
  { key: 'msivClosed', prio: 2, group: 'sg' },
  { key: 'steamPHigh', prio: 2, group: 'sg' },
  { key: 'steamPLow', prio: 2, group: 'sg' },
  { key: 'fwPumpOff', prio: 2, group: 'sg' },
  { key: 'efwRunning', prio: 2, group: 'sg' },
  // Turbine / Generator
  { key: 'turbineTrip', prio: 1, group: 'turbine' },
  { key: 'overspeed', prio: 1, group: 'turbine' },
  { key: 'condVacuum', prio: 2, group: 'turbine' },
  { key: 'bypassBlocked', prio: 2, group: 'turbine' },
  { key: 'bypassOpen', prio: 3, group: 'turbine' },
  { key: 'genOffGrid', prio: 3, group: 'turbine' },
  { key: 'cwPumpOff', prio: 3, group: 'turbine' },
  // Elektrotechnik
  { key: 'gridLoss', prio: 1, group: 'elec' },
  { key: 'normalBusLoss', prio: 1, group: 'elec' },
  { key: 'ebusLoss', prio: 1, group: 'elec' },
  { key: 'reserveLoss', prio: 2, group: 'elec' },
  { key: 'island', prio: 2, group: 'elec' },
  { key: 'dieselRunning', prio: 2, group: 'elec' },
  { key: 'dieselFail', prio: 2, group: 'elec' },
  { key: 'batteryLow', prio: 2, group: 'elec' },
  // Sicherheit
  { key: 'coreDamage', prio: 1, group: 'safety' },
  { key: 'siActive', prio: 1, group: 'safety' },
  { key: 'prtRupture', prio: 1, group: 'safety' },
  { key: 'misSync', prio: 1, group: 'safety' },
  { key: 'efwStart', prio: 2, group: 'safety' },
  { key: 'lowPowerBypass', prio: 3, group: 'safety' },
  // M6: Notkühlung
  { key: 'vesselLow', prio: 1, group: 'safety' },
  { key: 'cladHigh', prio: 1, group: 'safety' },
  { key: 'accInject', prio: 2, group: 'safety' },
  { key: 'hpInject', prio: 2, group: 'safety' },
  { key: 'lpInject', prio: 2, group: 'safety' },
  { key: 'fwstLow', prio: 2, group: 'safety' },
  { key: 'sumpMode', prio: 2, group: 'safety' },
  { key: 'eccsFail', prio: 2, group: 'safety' },
  { key: 'efwUnavailable', prio: 1, group: 'safety' },
  { key: 'cooldown', prio: 3, group: 'safety' },
  { key: 'mobileFeed', prio: 3, group: 'safety' },
  // M6: Sicherheitsbehälter
  { key: 'contPress', prio: 2, group: 'cont' },
  { key: 'contPressHigh', prio: 1, group: 'cont' },
  { key: 'contDesign', prio: 1, group: 'cont' },
  { key: 'contTempHigh', prio: 2, group: 'cont' },
  { key: 'contIsolated', prio: 2, group: 'cont' },
  { key: 'h2High', prio: 2, group: 'cont' },
  { key: 'h2Flammable', prio: 1, group: 'cont' },
  { key: 'contActivity', prio: 1, group: 'cont' },
  { key: 'sgActivity', prio: 1, group: 'cont' },
  { key: 'ventOpen', prio: 1, group: 'cont' },
  { key: 'releaseHigh', prio: 1, group: 'cont' },
];

export const ALARM_BY_KEY: Record<string, AlarmDef> = Object.fromEntries(ALARMS.map((a) => [a.key, a]));
