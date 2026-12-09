import type { Bilingual } from './i18n';
import type { PageId } from '../ui/leitstand/leitstand';

/**
 * Texte der geführten Übungen (M7): Titel, Kurzbeschreibung, Lernziel, Schritte mit Hinweis und
 * zugehörigem Leitstand-Bild. Die Bedingungen der Schritte stehen im Simulationskern (src/sim/session.ts).
 * Zahlenwerte beziehen sich auf das vereinfachte Modell, nicht auf eine reale Anlage.
 */
export interface ProcStepText {
  title: Bilingual;
  hint: Bilingual;
  page?: PageId;
}

export interface ProcedureText {
  title: Bilingual;
  short: Bilingual;
  goal: Bilingual;
  steps: Record<string, ProcStepText>;
  /** Hinweise zu Zusatzstörungen (Bit der Störungsmaske → Text, Bild) */
  disturb: Record<number, { text: Bilingual; page: PageId }>;
}

const b = (de: string, en: string): Bilingual => ({ de, en });

export const PROCEDURE_TEXT: Record<string, ProcedureText> = {
  startup: {
    title: b('Anfahren: heiß unterkritisch → Volllast', 'Startup: hot subcritical → full power'),
    short: b(
      'Reaktor kritisch machen, Turbine synchronisieren und die Anlage auf 1 410 MW hochfahren.',
      'Take the reactor critical, synchronise the turbine and raise the plant to 1,410 MW.',
    ),
    goal: b(
      'Den Ablauf eines Anfahrvorgangs verstehen: Abschaltgruppen ziehen, Kritikalität mit sicherer Periode erreichen, Nullleistung verlassen, Turbine hochfahren und synchronisieren, Last führen, Speisepumpen zuschalten und die Borsäure an den Leistungsdefekt anpassen.',
      'Understand a startup sequence: withdraw the shutdown banks, reach criticality with a safe period, leave zero power, run up and synchronise the turbine, raise load, start the feed pumps and adapt the boron concentration to the power defect.',
    ),
    steps: {
      sBanks: {
        title: b('Abschaltgruppen S1–S4 ausfahren', 'Withdraw shutdown banks S1–S4'),
        hint: b(
          'Reaktor (F2) → „Folgesteuerung S1–S4, L ausfahren“ einschalten – oder Bank wählen und AUSFAHREN halten (mit Selbsthaltung fährt sie bis zur Endlage). Mit 1 657 ppm Bor bleibt der Reaktor unterkritisch. Zeitraffer ×10 spart Zeit.',
          'Reactor (F2) → switch on “Sequence: withdraw S1–S4, L” – or select a bank and hold WITHDRAW (with latching it runs to the end stop). With 1,657 ppm boron the reactor stays subcritical. Time ×10 saves time.',
        ),
        page: 'reactor',
      },
      lBank: {
        title: b('L-Bank ausfahren', 'Withdraw L bank'),
        hint: b(
          'Die Folgesteuerung zieht anschließend die L-Bank. Die Reaktivität ρ steigt, bleibt aber negativ; die Neutronenleistung steigt nur durch Quellmultiplikation.',
          'The sequence then withdraws the L bank. Reactivity ρ rises but stays negative; neutron power only rises through source multiplication.',
        ),
        page: 'reactor',
      },
      critical: {
        title: b('D-Bank ausfahren bis kritisch', 'Withdraw D bank to criticality'),
        hint: b(
          'Bank D wählen und schrittweise ausfahren (Zeitraffer ≤ ×10). Bei ρ ≈ 0 wird die Periode positiv und die Leistung steigt um Dekaden. Periode nicht unter 30 s: Bei 20 s greift die Ausfahrsperre, bei 10 s löst RESA aus.',
          'Select bank D and withdraw step by step (time ≤ ×10). At ρ ≈ 0 the period turns positive and power rises by decades. Keep the period above 30 s: the withdrawal block acts at 20 s, the reactor trips at 10 s.',
        ),
        page: 'reactor',
      },
      power5: {
        title: b('Leistung 3–15 % einstellen und 1 min halten', 'Set 3–15 % power and hold for 1 min'),
        hint: b(
          'Ab ≈ 1–3 % bremst die Doppler-Rückwirkung den Anstieg. D-Bank vorsichtig weiter ziehen bis ≈ 5–8 %, dann mit kurzem Einfahren ρ ≈ 0 einstellen. Die Umleitstation führt den Dampf in den Kondensator.',
          'From ≈ 1–3 % the Doppler feedback slows the rise. Carefully withdraw D further to ≈ 5–8 %, then trim ρ ≈ 0 with a short insertion. The turbine bypass dumps the steam to the condenser.',
        ),
        page: 'reactor',
      },
      turbine: {
        title: b('Turbine auf 1 500 min⁻¹ hochfahren', 'Run the turbine up to 1,500 rpm'),
        hint: b(
          'Turbine (F5) → Drehzahlsollwert 100 % (1 500 min⁻¹) und „Automatische Synchronisierung“ EIN. Der Hochlauf dauert einige Minuten.',
          'Turbine (F5) → speed target 100 % (1,500 rpm) and “Automatic synchroniser” ON. The run-up takes a few minutes.',
        ),
        page: 'turbine',
      },
      sync: {
        title: b('Generator synchronisieren', 'Synchronise the generator'),
        hint: b(
          'Die Synchronisierautomatik schließt den Generatorschalter bei gleicher Frequenz und Phasenlage. Danach übernimmt die Leistungsregelung (Mindestlast ≈ 2 %).',
          'The synchroniser closes the generator breaker once frequency and phase match. Load control then takes over (minimum load ≈ 2 %).',
        ),
        page: 'turbine',
      },
      rodAuto: {
        title: b('Stabregelung (D-Bank) auf Automatik', 'Switch rod control (D bank) to automatic'),
        hint: b(
          'Reaktor (F2) → „D-Bank (T-mittel)“ AUTO. Die Regelung führt T-mittel dem Lastprogramm 291 → 309 °C nach; die Reaktorleistung folgt damit der Dampfabnahme.',
          'Reactor (F2) → “D bank (T avg)” AUTO. The controller keeps T avg on the load programme 291 → 309 °C, so reactor power follows the steam demand.',
        ),
        page: 'reactor',
      },
      load150: {
        title: b('Last auf 150 MW anheben (≤ 20 MW/min)', 'Raise load to 150 MW (≤ 20 MW/min)'),
        hint: b(
          'Turbine (F5) → Leistungssollwert 150 MW, Gradient 20 MW/min. Unter ≈ 20 % Leistung ist die Temperaturrückwirkung schwach – langsam fahren.',
          'Turbine (F5) → load target 150 MW, ramp 20 MW/min. Below ≈ 20 % power the temperature feedback is weak – go slowly.',
        ),
        page: 'turbine',
      },
      fwPumps: {
        title: b('Hauptspeisepumpen 1 und 2 starten', 'Start main feed pumps 1 and 2'),
        hint: b(
          'DE / Speisewasser (F4) → Speisepumpe 1 und 2 EIN. Die Anfahrpumpe reicht nur bis ≈ 15 % Last; sonst sinken die DE-Füllstände bis zum RESA.',
          'SG / feedwater (F4) → feed pumps 1 and 2 ON. The startup pump only covers ≈ 15 % load; otherwise SG levels fall until the reactor trips.',
        ),
        page: 'feedwater',
      },
      dilute: {
        title: b('Deborieren auf ≈ 1 610 ppm', 'Dilute to ≈ 1,610 ppm'),
        hint: b(
          'Reaktor (F2) → Borsäure: Zielkonzentration 1 610 ppm, Einspeiserate 10 kg/s, „Verdünnen“. Die Stabregelung fährt D ein, um die zugeführte Reaktivität auszugleichen; beim Lastanstieg wandert D wieder heraus (Leistungsdefekt). Ohne Deborieren ist D bei ≈ 60 % Last ganz gezogen.',
          'Reactor (F2) → boron: target 1,610 ppm, feed rate 10 kg/s, “Dilute”. Rod control inserts D to offset the added reactivity; as load rises D moves out again (power defect). Without dilution D is fully withdrawn at ≈ 60 % load.',
        ),
        page: 'reactor',
      },
      load100: {
        title: b('Last auf 1 410 MW anheben (≤ 30 MW/min)', 'Raise load to 1,410 MW (≤ 30 MW/min)'),
        hint: b(
          'Turbine (F5) → Leistungssollwert 1 410 MW, Gradient 30 MW/min. D-Bank beobachten: Geht sie gegen 0 %, weiter deborieren; steckt sie tiefer als ≈ 40 %, etwas borieren. Ab 50 % Leistung gilt das AO-Band.',
          'Turbine (F5) → load target 1,410 MW, ramp 30 MW/min. Watch the D bank: if it approaches 0 %, dilute further; if it is deeper than ≈ 40 %, borate a little. Above 50 % power the AO band applies.',
        ),
        page: 'turbine',
      },
      stable: {
        title: b('Volllast 5 min stabil halten', 'Hold full power stable for 5 min'),
        hint: b(
          'T-mittel ±1,5 K vom Sollwert, Druckhalterdruck ±3 bar, DE-Füllstände ±5 % vom Sollwert. Auf Meldungen reagieren.',
          'T avg within ±1.5 K of setpoint, pressuriser pressure ±3 bar, SG levels ±5 % of setpoint. Respond to alarms.',
        ),
        page: 'overview',
      },
    },
    disturb: {
      1: {
        text: b('Speisepumpe ausgefallen – Reservepumpe 3 starten (F4), sonst reicht die Speisewassermenge oberhalb ≈ 50 % nicht.', 'Feed pump tripped – start standby pump 3 (F4), otherwise feedwater is insufficient above ≈ 50 %.'),
        page: 'feedwater',
      },
      2: {
        text: b('Zwei Kühlwasserpumpen ausgefallen – Kondensatordruck steigt. Pumpen wieder zuschalten (F5 Turbine).', 'Two cooling-water pumps tripped – condenser pressure rises. Restart them (F5 Turbine).'),
        page: 'turbine',
      },
    },
  },
};
