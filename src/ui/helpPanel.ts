import { h, modal } from './dom';
import { t, lang } from '../app/i18n';

type Bi = readonly [string, string];
const tr = (b: Bi): string => (lang() === 'de' ? b[0] : b[1]);

/** Tastenkürzel: [Tasten, Bedeutung] */
const KEYS: { title: Bi; rows: [string | Bi, Bi][] }[] = [
  {
    title: ['Allgemein', 'General'],
    rows: [
      ['H / ?', ['Diese Hilfe', 'This help']],
      ['P', ['Simulation anhalten / fortsetzen', 'Pause / resume simulation']],
      ['L', ['Leitstand (Bedienbilder) öffnen / schließen', 'Open / close control panels']],
      ['N', ['Übungen & Störfälle', 'Exercises & incidents']],
      ['V', ['Ansicht: Röntgen, Schnitte, Explosion, Ebenen', 'View: X-ray, cuts, exploded view, layers']],
      [['Strg/Cmd + S', 'Ctrl/Cmd + S'], ['Spielstände', 'Savegames']],
      ['Esc', ['Dialog, Auswahl, Tour oder Foto-Modus schließen', 'Close dialog, selection, tour or photo mode']],
      [['Tab / Umschalt + Tab', 'Tab / Shift + Tab'], ['Zwischen Bedienelementen wechseln', 'Move between controls']],
    ],
  },
  {
    title: ['3D-Ansicht', '3D view'],
    rows: [
      ['← → ↑ ↓', ['Orbit: um das Ziel drehen', 'Orbit: rotate around target']],
      [['+ / − · Bild↑ / Bild↓', '+ / − · PgUp / PgDn'], ['Orbit: zoomen', 'Orbit: zoom']],
      ['W A S D · Q / E', ['Flug: bewegen · runter / hoch', 'Fly: move · down / up']],
      [['Umschalt', 'Shift'], ['Flug/Rundgang: schneller', 'Fly/walk: faster']],
      [['Leertaste', 'Space'], ['Rundgang: springen', 'Walk: jump']],
      ['E', ['Rundgang in der Warte: anvisierte Tafel öffnen', 'Walk in control room: open targeted panel']],
      [['Maus', 'Mouse'], ['Ziehen drehen/schauen · Rechts ziehen verschieben · Rad zoomen · Doppelklick fokussieren', 'Drag rotate/look · right-drag pan · wheel zoom · double-click focus']],
    ],
  },
  {
    title: ['Leitstand', 'Control panels'],
    rows: [
      ['F1 … F9', ['Bilder: Übersicht, Reaktor, Primärkreis, Speisewasser, Turbine, Elektrik, Sicherheit, Trends, Meldungen', 'Pages: overview, reactor, primary, feedwater, turbine, electrical, safety, trends, alarms']],
      ['Q', ['Meldungen quittieren', 'Acknowledge alarms']],
      ['R', ['Rücksetzen (Ringback)', 'Reset (ringback)']],
      [['Leertaste / Enter', 'Space / Enter'], ['Taster drücken (Halte-Taster: gedrückt halten)', 'Press button (hold buttons: keep pressed)']],
    ],
  },
];

const START: Bi[] = [
  ['Die Anlage startet bei Volllast (100 %). Oben links stehen die wichtigsten Messwerte, oben rechts Zeitraffer, Pause, RESA (Reaktorschnellabschaltung) und Sprache.', 'The plant starts at full power (100 %). Key readings are top left; time acceleration, pause, SCRAM and language are top right.'],
  ['„Leitstand“ (L) öffnet die Bedienbilder: Steuerstäbe, Bor, Druckhalter, Speisewasser, Turbine, Netz, Notkühlung. Im Bild „Übersicht“ ist der ganze Kreislauf als Fließbild zu sehen.', '“Control panels” (L) opens the operating pages: rods, boron, pressurizer, feedwater, turbine, grid, emergency cooling. The “Overview” page shows the whole cycle as a flow diagram.'],
  ['„Übungen“ (N) enthält das geführte Anfahren aus dem heißen, unterkritischen Zustand sowie Störfälle mit Lernziel und Auswertung.', '“Exercises” (N) contains the guided startup from hot subcritical as well as incidents with learning goals and evaluation.'],
  ['Ein Klick auf ein Bauteil zeigt Live-Messwerte, Funktion und Modellgrenzen. „Ansicht“ (V) schneidet Gebäude auf oder macht sie durchsichtig.', 'Click a component to see live values, its function and model limits. “View” (V) cuts buildings open or makes them transparent.'],
  ['„Warte“ bringt die Kamera in den nachgebauten Kontrollraum; dort lassen sich Tafeln und Bildschirme direkt anklicken.', '“Control room” takes the camera into the modelled control room; panels and screens there can be clicked directly.'],
];

const A11Y: Bi[] = [
  ['Alle Bedienbilder, Dialoge und Werkzeuge sind per Tastatur erreichbar; Dialoge halten den Fokus und geben ihn beim Schließen zurück.', 'All panels, dialogs and tools are keyboard accessible; dialogs keep focus and return it when closed.'],
  ['Einstellungen ⚙: hoher Kontrast, reduzierte Bewegung (keine Blink- und Strömungsanimationen), Mausempfindlichkeit, Ton und Umgebungsgeräusche.', 'Settings ⚙: high contrast, reduced motion (no blinking or flow animation), mouse sensitivity, sound and ambient sound.'],
  ['Neue Alarme werden zusätzlich über eine Live-Region für Screenreader gemeldet. Die Systemeinstellungen „Bewegung reduzieren“ und „Mehr Kontrast“ werden beim ersten Start übernommen.', 'New alarms are also announced via a live region for screen readers. The system preferences “reduce motion” and “more contrast” are applied on first start.'],
];

/** Hilfe-Dialog: erste Schritte, Tastenkürzel, Barrierefreiheit, Hinweis zur Modellgüte */
export function openHelp(): void {
  const body = h('div', { class: 'help' });
  body.append(
    h('p', { class: 'help-disclaimer' }, '⚠ ' + t('app.disclaimer')),
    h('h3', {}, tr(['Erste Schritte', 'Getting started'])),
    h('ul', {}, START.map((s) => h('li', {}, tr(s)))),
    h('h3', {}, tr(['Tastenkürzel', 'Keyboard shortcuts'])),
    ...KEYS.map((g) =>
      h(
        'table',
        { class: 'help-keys' },
        h('caption', {}, tr(g.title)),
        h('tbody', {}, g.rows.map(([k, d]) => h('tr', {}, h('th', { scope: 'row' }, h('kbd', {}, typeof k === 'string' ? k : tr(k))), h('td', {}, tr(d))))),
      ),
    ),
    h('h3', {}, tr(['Barrierefreiheit', 'Accessibility'])),
    h('ul', {}, A11Y.map((s) => h('li', {}, tr(s)))),
    h('h3', {}, tr(['Über das Modell', 'About the model'])),
    h(
      'p',
      {},
      tr([
        'Fiktive Anlage „KKW Auenfeld“ (Druckwasserreaktor, 4 Schleifen, ≈ 3 850 MWth / 1 410 MWe). Neutronenkinetik mit 6 Gruppen verzögerter Neutronen, Rückwirkungen, Xenon/Samarium, Thermohydraulik und Sicherheitssysteme sind vereinfacht nachgebildet. Jedes Bauteil nennt im Infofenster seine Modellgrenzen; Quellen und Annahmen stehen in docs/SOURCES.md.',
        'Fictional plant “KKW Auenfeld” (pressurized water reactor, 4 loops, ≈ 3,850 MWth / 1,410 MWe). Neutron kinetics with 6 delayed groups, feedbacks, xenon/samarium, thermal hydraulics and safety systems are simplified models. Every component lists its model limits in the info panel; sources and assumptions are in docs/SOURCES.md.',
      ]),
    ),
  );
  modal(t('menu.help'), body, { wide: true });
}
