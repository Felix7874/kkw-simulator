import type { Bilingual } from './i18n';

/**
 * Texte der Störfall-Szenarien (M6): Titel, Kurzbeschreibung, Lernziel, typischer Ablauf im Modell,
 * Handlungsschritte und die zur Auswertung herangezogenen Kriterien (Schlüssel aus scenarioEval.ts).
 * Die Zeitangaben beziehen sich auf das vereinfachte Modell, nicht auf eine reale Anlage.
 */
export interface ScenarioText {
  title: Bilingual;
  short: Bilingual;
  goal: Bilingual;
  course: Bilingual;
  steps: Bilingual[];
  criteria: string[];
}

const b = (de: string, en: string): Bilingual => ({ de, en });

export const SCENARIO_TEXT: Record<string, ScenarioText> = {
  turbineTrip: {
    title: b('Turbinenschnellschluss', 'Turbine trip'),
    short: b('Die Turbine fällt aus Volllast aus – der Reaktor soll weiterlaufen.', 'The turbine trips from full power – the reactor should keep running.'),
    goal: b(
      'Verstehen, wie Steuerstabeinwurf (STEW) und Umleitstation einen Reaktorschnellschluss vermeiden: Die Dampfmenge der Turbine geht in den Kondensator, die Leistung wird abgesenkt.',
      'Understand how partial rod insertion (STEW) and the turbine bypass avoid a reactor trip: steam is dumped to the condenser while reactor power is reduced.',
    ),
    course: b(
      'Schnellschlussventile schließen in 0,2 s. Der Frischdampfdruck steigt, die Umleitstation öffnet, die L-Bank fällt ein (STEW). T-mittel und Druckhalterdruck sinken kurz, die Stabregelung führt den Reaktor in wenigen Minuten auf Nulllast.',
      'Stop valves close within 0.2 s. Main steam pressure rises, the bypass opens and the L bank drops (STEW). Average temperature and pressuriser pressure dip briefly; rod control brings the reactor to zero load within minutes.',
    ),
    steps: [
      b('Meldungen quittieren und STEW bestätigen (Leitstand → Reaktor).', 'Acknowledge alarms and confirm STEW (control room → Reactor).'),
      b('Umleitstation und Frischdampfdruck beobachten (Leitstand → Turbine).', 'Watch the bypass and main steam pressure (control room → Turbine).'),
      b('DE-Füllstände prüfen – Schrumpfen/Schwellen nach dem Lastsprung.', 'Check SG levels – shrink/swell after the load step.'),
      b('Optional: Turbine zurücksetzen, hochfahren und neu synchronisieren.', 'Optional: reset the turbine, run it up and resynchronise.'),
    ],
    criteria: ['noTrip', 'dnb', 'pMax', 'msSafety', 'release'],
  },
  loop: {
    title: b('Notstromfall', 'Loss of offsite power'),
    short: b('380-kV-Netz und Reservenetz fallen aus, der Inselbetrieb versagt.', 'Grid and reserve supply are lost, house-load operation fails.'),
    goal: b(
      'Die Rolle der Notstromdiesel und des Naturumlaufs kennenlernen: Ohne Hauptkühlmittelpumpen muss die Nachzerfallswärme durch Dichteunterschiede zu den Dampferzeugern gelangen.',
      'Learn about emergency diesels and natural circulation: with the main coolant pumps off, decay heat has to reach the steam generators by buoyancy alone.',
    ),
    course: b(
      'Eigenbedarf spannungslos → HKMP, Speise- und Kühlwasserpumpen fallen aus. RESA über Kühlmitteldurchsatz. Nach ≈ 10 s übernehmen die Diesel die Notstromschienen. Kerndurchsatz fällt auf wenige Prozent (Naturumlauf), Dampf wird über die Abblaseregelventile abgegeben, die Notspeisung startet bei niedrigem DE-Füllstand.',
      'Station buses dead → RCPs, feed and circulating water pumps trip. Reactor trip on low flow. After ≈ 10 s the diesels pick up the emergency buses. Core flow drops to a few percent (natural circulation), steam is released via the relief valves, emergency feedwater starts on low SG level.',
    ),
    steps: [
      b('Dieselstart und Notstromschienen prüfen (Leitstand → Elektrik).', 'Check diesel start and emergency buses (control room → Electrical).'),
      b('Naturumlauf beobachten: Kerndurchsatz, ΔT heiß/kalt, Unterkühlung (Leitstand → Primärkreis).', 'Watch natural circulation: core flow, hot/cold ΔT, subcooling (control room → Primary).'),
      b('Notspeisung und DE-Füllstände überwachen; FD-Abblaseregelung auf Automatik lassen.', 'Monitor emergency feedwater and SG levels; keep relief valves in auto.'),
      b('Nach Netzwiederkehr (Leitstand → Elektrik → Netz) Eigenbedarf zuschalten und HKMP wieder starten.', 'After grid restoration (control room → Electrical → Grid) restore station buses and restart RCPs.'),
    ],
    criteria: ['clad', 'dnb', 'pMax', 'msSafety', 'stable'],
  },
  rcpTrip: {
    title: b('Ausfall einer Hauptkühlmittelpumpe', 'Reactor coolant pump trip'),
    short: b('HKMP 2 fällt aus Volllast aus.', 'RCP 2 trips at full power.'),
    goal: b(
      'Zusammenhang Durchsatz – DNB verstehen: Weniger Kühlmittel bei gleicher Leistung bringt den Heißkanal an die Siedekrise, daher löst der Reaktorschutz aus.',
      'Understand flow versus DNB: less coolant at the same power pushes the hot channel towards boiling crisis, so the protection system trips the reactor.',
    ),
    course: b(
      'Die Pumpe läuft aus, ihr Strang wird rückwärts durchströmt. Kerndurchsatz sinkt auf ≈ 75 % → RESA über das Durchsatzkriterium nach ≈ 15–20 s. Danach stabiler Nachkühlbetrieb mit drei Pumpen.',
      'The pump coasts down, its loop sees reverse flow. Core flow drops to ≈ 75 % → reactor trip on low flow after ≈ 15–20 s. Afterwards stable decay-heat removal with three pumps.',
    ),
    steps: [
      b('RESA-Ursache im Meldetableau ablesen.', 'Read the trip cause on the annunciator.'),
      b('Mindest-DNBR und Rückströmung im Strang 2 ansehen (Leitstand → Reaktor/Primärkreis).', 'Look at minimum DNBR and reverse flow in loop 2 (control room → Reactor/Primary).'),
      b('Druckhalterdruck/-füllstand in Automatik stabilisieren lassen.', 'Let pressuriser pressure/level stabilise in auto.'),
    ],
    criteria: ['tripAuto', 'dnb', 'pMax', 'stable'],
  },
  fwLoss: {
    title: b('Ausfall der Hauptspeisewasserversorgung', 'Loss of main feedwater'),
    short: b('Alle Hauptspeisepumpen fallen aus und lassen sich nicht wieder starten.', 'All main feed pumps trip and cannot be restarted.'),
    goal: b(
      'Die Wärmesenke Dampferzeuger erkennen: Ohne Speisewasser dampft das Inventar in Minuten aus. Reaktorschutz und Notspeisesystem müssen rechtzeitig eingreifen.',
      'Recognise the steam generators as the heat sink: without feedwater their inventory boils off within minutes. Reactor protection and emergency feedwater must act in time.',
    ),
    course: b(
      'DE-Füllstände fallen schnell → RESA über DE-Füllstand niedrig nach ≈ 25–30 s, Notspeisepumpen starten und halten den Füllstand bei ≈ 50 %. Primärkreis geht in den Nachwärmebetrieb.',
      'SG levels fall fast → reactor trip on low SG level after ≈ 25–30 s, emergency feed pumps start and hold the level near 50 %. Primary side goes to decay-heat removal.',
    ),
    steps: [
      b('Füllstandsverlauf beobachten (Leitstand → Speisewasser/Trends).', 'Watch level trends (control room → Feedwater/Trends).'),
      b('Notspeisung prüfen: alle 4 Stränge fördern?', 'Check emergency feed: all 4 trains delivering?'),
      b('Frischdampfdruck über Abblaseregelung halten; Überspeisen vermeiden.', 'Hold steam pressure via relief control; avoid overfilling.'),
    ],
    criteria: ['tripAuto', 'pMax', 'sgLevel', 'stable'],
  },
  rodWithdrawal: {
    title: b('Steuerstab-Fehlfahrt beim Anfahren', 'Uncontrolled rod withdrawal at startup'),
    short: b('Die D-Bank fährt aus Nulllast unkontrolliert aus.', 'The D bank withdraws uncontrollably from zero power.'),
    goal: b(
      'Reaktorperiode und prompt-kritische Gefahr verstehen: Der Schutz über die kurze Periode greift, lange bevor nennenswerte Leistung entsteht; Doppler-Rückwirkung wirkt zusätzlich bremsend.',
      'Understand reactor period and the danger of prompt criticality: the short-period protection trips long before significant power develops; Doppler feedback adds a brake.',
    ),
    course: b(
      'Reaktivität steigt mit der Ausfahrgeschwindigkeit, die Periode wird kürzer. Unterhalb von 10 s Periode im Anfahrbereich → RESA nach ≈ 15 s. Die Leistung bleibt im Bereich des Quellbereichs.',
      'Reactivity rises with withdrawal speed and the period shortens. Below 10 s period in the startup range → reactor trip after ≈ 15 s. Power stays in the source range.',
    ),
    steps: [
      b('Periode und Impulsrate beobachten (Leitstand → Reaktor).', 'Watch period and count rate (control room → Reactor).'),
      b('Bei Bedarf Hand-RESA auslösen (Taste RESA, zweimal bestätigen).', 'If needed trigger a manual trip (SCRAM button, confirm twice).'),
      b('Nach dem Ereignis: Stäbe unten? Bor erhöhen vor dem nächsten Anfahrversuch.', 'Afterwards: rods fully in? Raise boron before the next startup attempt.'),
    ],
    criteria: ['tripAuto', 'clad', 'dnb', 'pMax'],
  },
  sbloca: {
    title: b('Kleines Leck im Primärkreis (25 cm²)', 'Small-break LOCA (25 cm²)'),
    short: b('Leck im kalten Strang von Loop 1.', 'Break in the cold leg of loop 1.'),
    goal: b(
      'Notkühlkriterien, Hochdruck-Sicherheitseinspeisung und sekundärseitiges Abfahren verstehen: Der Primärdruck muss unter die Förderhöhe der Pumpen sinken, damit genug Wasser nachgespeist wird.',
      'Understand ECCS actuation, high-pressure injection and secondary-side cooldown: primary pressure must fall below the pumps’ shut-off head so that enough water can be injected.',
    ),
    course: b(
      'Druck und DH-Füllstand fallen, der SB-Druck steigt über 30 mbar → Notkühlsignal nach ≈ 12 s mit RESA, Gebäudeabschluss und Dieselstart. Der Primärdruck stellt sich auf den Sättigungsdruck ein; die HD-Pumpen speisen ab 110 bar ein, das automatische Teilabfahren senkt den Druck mit ≈ 100 K/h weiter. HKMP werden bei geringer Unterkühlung abgeschaltet.',
      'Pressure and pressuriser level fall, containment pressure exceeds 30 mbar → ECCS signal after ≈ 12 s with reactor trip, containment isolation and diesel start. Primary pressure settles at saturation; HP pumps inject below 110 bar and the automatic partial cooldown lowers pressure further at ≈ 100 K/h. RCPs are stopped when subcooling becomes small.',
    ),
    steps: [
      b('Notkühlsignal und Pumpenförderung prüfen (Leitstand → Notkühlung).', 'Check the ECCS signal and pump flow (control room → ECCS).'),
      b('Teilabfahren verfolgen: Frischdampfdruck und Primärdruck fallen gemeinsam.', 'Follow the partial cooldown: steam and primary pressure fall together.'),
      b('RDB-Füllstand, Unterkühlung und Hüllrohrtemperatur überwachen.', 'Monitor vessel level, subcooling and cladding temperature.'),
      b('Flutbehälter-Inhalt im Blick behalten; Sumpfumschaltung erfolgt automatisch.', 'Keep an eye on the flooding tanks; switchover to the sump is automatic.'),
    ],
    criteria: ['clad', 'cont', 'release', 'stable'],
  },
  porvStuck: {
    title: b('Abblaseventil des Druckhalters klemmt offen', 'Stuck-open pressuriser relief valve'),
    short: b('Das DH-Abblaseventil öffnet und schließt nicht mehr (Leck im Dampfraum).', 'The pressuriser relief valve opens and does not reclose (steam-space leak).'),
    goal: b(
      'Eine trügerische Anzeige erkennen: Der Druckhalter-Füllstand steigt, obwohl Kühlmittel verloren geht (vgl. Three Mile Island 1979). Entscheidend sind Unterkühlung, Druck und RDB-Füllstand.',
      'Recognise a misleading indication: pressuriser level rises although coolant is being lost (cf. Three Mile Island 1979). What matters is subcooling, pressure and vessel level.',
    ),
    course: b(
      'Der Druck fällt, RESA nach ≈ 60 s über Primärdruck niedrig. Im Druckhalter siedet das Wasser auf – der Füllstand steigt bis 100 %. Die Berstscheibe des Abblasebehälters spricht an, Dampf strömt in den Sicherheitsbehälter. Notkühlsignal über Primärdruck sehr niedrig.',
      'Pressure falls, reactor trip after ≈ 60 s on low pressure. Water in the pressuriser flashes – level rises to 100 %. The relief tank rupture disc bursts and steam enters the containment. ECCS signal on very low pressure.',
    ),
    steps: [
      b('Füllstand nicht trauen: Unterkühlung und Druck beobachten (Leitstand → Primärkreis).', 'Do not trust the level: watch subcooling and pressure (control room → Primary).'),
      b('Versuchen, das Abblaseventil von Hand zu schließen (es klemmt – Ventil bleibt offen).', 'Try to close the relief valve manually (it is stuck – it stays open).'),
      b('HD-Einspeisung keinesfalls abschalten! Notkühlpumpen in Automatik lassen.', 'Never stop high-pressure injection! Keep ECCS pumps in auto.'),
      b('SB-Druck und Aktivität beobachten.', 'Watch containment pressure and activity.'),
    ],
    criteria: ['clad', 'cont', 'release', 'stable'],
  },
  sgtr: {
    title: b('Dampferzeuger-Heizrohrleck', 'Steam generator tube rupture'),
    short: b('Ein Heizrohr in DE 1 reißt ab – Primärkühlmittel strömt in den Sekundärkreis.', 'One tube in SG 1 ruptures – primary coolant flows into the secondary side.'),
    goal: b(
      'Den betroffenen Dampferzeuger erkennen (Aktivität, steigender Füllstand), absperren und den Primärdruck unter den DE-Druck senken, damit das Leck versiegt und keine Aktivität über die Frischdampf-Abblaseventile entweicht.',
      'Identify the affected steam generator (activity, rising level), isolate it and lower primary pressure below SG pressure so that the leak stops and no activity escapes via the steam relief valves.',
    ),
    course: b(
      'Leckrate ≈ 40 kg/s. Die Volumenregelung gleicht zunächst aus, der DH-Füllstand fällt langsam. RESA nach ≈ 14 min über DH-Füllstand niedrig, danach Notkühlsignal. Ohne Eingriff füllt sich DE 1 und Aktivität gelangt über die Abblaseventile ins Freie.',
      'Leak rate ≈ 40 kg/s. Volume control compensates at first, pressuriser level falls slowly. Reactor trip after ≈ 14 min on low pressuriser level, then ECCS signal. Without action SG 1 fills and activity escapes via its relief valves.',
    ),
    steps: [
      b('Meldung „Aktivität Frischdampf“: betroffenen DE anhand der Aktivität (Leitstand → Notkühlung) bestimmen.', 'Alarm “main steam activity”: identify the affected SG by its activity (control room → ECCS).'),
      b('DE 1 absperren: Frischdampf-Absperrarmatur zu, Speiseventil zu (Leitstand → Speisewasser).', 'Isolate SG 1: close its main steam isolation valve and feed valve (control room → Feedwater).'),
      b('Über die intakten DE abkühlen (Teilabfahren/Abblaseregelung).', 'Cool down via the intact SGs (partial cooldown/relief control).'),
      b('Primärdruck senken (Sprühen), bis er unter dem Druck von DE 1 liegt.', 'Lower primary pressure (spray) until it is below SG 1 pressure.'),
    ],
    criteria: ['clad', 'release', 'sgIso', 'stable'],
  },
  lbloca: {
    title: b('Großes Leck: 2F-Bruch einer Hauptkühlmittelleitung', 'Large-break LOCA: double-ended guillotine break'),
    short: b('Doppelseitiger Abriss des kalten Strangs von Loop 1 – Auslegungsstörfall.', 'Double-ended rupture of the loop 1 cold leg – design-basis accident.'),
    goal: b(
      'Den Auslegungsstörfall in seinen Phasen verstehen: Blowdown, Druckspeicher-Einspeisung, Wiederauffüllen und Fluten, Sumpfumwälzung. Prüfen, ob Akzeptanzkriterien (Hüllrohr < 1 200 °C) und SB-Auslegungsdruck eingehalten werden.',
      'Understand the design-basis accident in its phases: blowdown, accumulator injection, refill and reflood, sump recirculation. Check that acceptance criteria (cladding < 1,200 °C) and containment design pressure are met.',
    ),
    course: b(
      'Primärkreis entleert sich in ≈ 20 s, die Spaltreaktion bricht durch Voids und RESA ab. Ab 25 bar speisen die Druckspeicher ein, ab 10 bar die ND-Pumpen; nach ≈ 1 min ist der Kern wieder geflutet. SB-Druck steigt auf ≈ 4 bar abs. Nach ≈ 30 min Umschaltung auf Sumpfbetrieb mit Nachkühlern.',
      'The primary circuit empties within ≈ 20 s, fission stops due to voids and the trip. Accumulators inject below 25 bar, LP pumps below 10 bar; after ≈ 1 min the core is reflooded. Containment pressure rises to ≈ 4 bar abs. After ≈ 30 min switchover to sump recirculation with RHR coolers.',
    ),
    steps: [
      b('Ablauf in den Trends verfolgen (Leitstand → Trends → Notkühlung).', 'Follow the sequence in the trends (control room → Trends → ECCS).'),
      b('Druckspeicher, HD/ND-Förderung und RDB-Füllstand prüfen (Leitstand → Notkühlung).', 'Check accumulators, HP/LP flow and vessel level (control room → ECCS).'),
      b('SB-Druck und -Temperatur beobachten; Wärme geht in die Strukturen (kein Sprühsystem).', 'Watch containment pressure and temperature; heat goes into structures (no spray system).'),
      b('Zeitraffer ×10/×100 nutzen, um die Sumpfumschaltung zu sehen.', 'Use ×10/×100 to see the sump switchover.'),
    ],
    criteria: ['clad', 'cont', 'h2', 'release'],
  },
  sbo: {
    title: b('Station Blackout (Totalausfall Wechselstrom)', 'Station blackout'),
    short: b('Netz weg, alle Notstrom- und Notstandsdiesel versagen. Nur Batterien bleiben.', 'Grid lost, all emergency and bunkered diesels fail. Only batteries remain.'),
    goal: b(
      'Auslegungsüberschreitender Unfall: Ohne Pumpen dampfen die Dampferzeuger in ≈ 2 h aus, danach heizt sich der Primärkreis auf. Notfallmaßnahmen (sekundärseitiges Druckentlasten und Bespeisen mit mobiler Pumpe, Diesel instandsetzen) müssen rechtzeitig greifen.',
      'Beyond-design-basis accident: without pumps the steam generators boil dry in ≈ 2 h, then the primary circuit heats up. Emergency measures (secondary depressurisation and feeding with a mobile pump, repairing a diesel) must take effect in time.',
    ),
    course: b(
      'RESA über Kühlmitteldurchsatz, Naturumlauf, Abgabe über die Abblaseventile. DE trocken nach ≈ 2 h → Primärdruck steigt, DH-Abblaseventil spricht wiederholt an, Berstscheibe birst. Ohne Gegenmaßnahme Kernfreilegung nach ≈ 3,3 h, Hüllrohr > 1 200 °C nach ≈ 4 h, Wasserstoffbildung.',
      'Reactor trip on low flow, natural circulation, steam release via relief valves. SGs dry after ≈ 2 h → primary pressure rises, the pressuriser relief valve cycles, the rupture disc bursts. Without countermeasures the core uncovers after ≈ 3.3 h, cladding exceeds 1,200 °C after ≈ 4 h, hydrogen forms.',
    ),
    steps: [
      b('Zeitraffer ×100 verwenden; Batterie-Ladezustand im Auge behalten.', 'Use ×100; watch the battery state of charge.'),
      b('Rechtzeitig (vor DE-Austrocknung) FD-Abblaseventile von Hand ganz öffnen: DE-Druck unter 12 bar senken.', 'In time (before SG dry-out) open the steam relief valves fully by hand: bring SG pressure below 12 bar.'),
      b('Mobile DE-Bespeisung einschalten (Leitstand → Notkühlung).', 'Start mobile SG feed (control room → ECCS).'),
      b('Nach 30 min einen Notstromdiesel instandsetzen (Leitstand → Notkühlung → Diesel reparieren).', 'After 30 min repair an emergency diesel (control room → ECCS → repair diesel).'),
      b('Bei H₂ > 4 % und hohem SB-Druck: gefilterte Druckentlastung (Venting) erwägen.', 'With H₂ > 4 % and high containment pressure: consider filtered venting.'),
    ],
    criteria: ['clad', 'h2', 'release', 'heatSink'],
  },
};
