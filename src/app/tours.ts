import * as THREE from 'three';
import type { Bilingual } from './i18n';
import type { ViewState } from '../render/viz/viewController';
import type { PlantModel } from '../render/plant/plantModel';
import type { TourStop } from '../render/cameras/cameraRig';

/**
 * Geführte Kamerafahrten. Haltepunkte beziehen sich auf Komponenten (Mittelpunkt/Größe aus der
 * Registry) oder feste Koordinaten; jeder Halt kann einen Ansichtszustand setzen.
 */
export interface TourStopDef {
  /** Komponenten-ID oder Weltpunkt */
  focus: string | [number, number, number];
  /** Blickrichtung vom Ziel zur Kamera */
  dir: [number, number, number];
  /** Abstand (m); ohne Angabe aus der Komponentengröße */
  dist?: number;
  travel?: number;
  hold: number;
  caption: Bilingual;
  view?: Partial<ViewState>;
}

export interface TourDef {
  id: string;
  title: Bilingual;
  stops: TourStopDef[];
}

const NONE = { x: { on: false, pos: 0, flip: false }, y: { on: false, pos: 20, flip: false }, z: { on: false, pos: 0, flip: false } };
const CUT_Z = { x: { on: false, pos: 0, flip: false }, y: { on: false, pos: 20, flip: false }, z: { on: true, pos: 0, flip: false } };
const BASE: Partial<ViewState> = { xray: 0, explode: 0, clip: NONE, core: 'off', flow: false, pipeTemp: false, fuelDetail: false };

export const TOURS: TourDef[] = [
  {
    id: 'overview',
    title: { de: 'Rundflug Anlage', en: 'Plant fly-around' },
    stops: [
      {
        focus: [-60, 10, -40],
        dir: [1, 0.55, 1.1],
        dist: 330,
        travel: 2.5,
        hold: 6,
        view: BASE,
        caption: {
          de: 'KKW Auenfeld (fiktiv): ein Druckwasserreaktor mit vier Kühlkreisläufen, rund 3.850 MW Wärme- und 1.410 MW elektrischer Leistung.',
          en: 'Auenfeld NPP (fictional): a four-loop pressurised water reactor with about 3,850 MW thermal and 1,410 MW electrical output.',
        },
      },
      {
        focus: 'shell',
        dir: [0.8, 0.45, 1],
        travel: 3,
        hold: 6,
        caption: {
          de: 'Reaktorgebäude: Die kugelförmige Stahlhülle (Sicherheitsbehälter) ist von einer bis zu 2 m dicken Betonhülle umgeben.',
          en: 'Reactor building: the spherical steel containment is enclosed by a concrete shell up to 2 m thick.',
        },
      },
      {
        focus: 'turbineHall',
        dir: [0.3, 0.5, 1],
        travel: 3,
        hold: 6,
        caption: {
          de: 'Maschinenhaus: Hier treibt der Frischdampf die Hochdruck- und drei Niederdruckturbinen sowie den Generator an.',
          en: 'Turbine hall: main steam drives the high-pressure and three low-pressure turbines and the generator.',
        },
      },
      {
        focus: 'coolingTower',
        dir: [1, 0.3, 0.6],
        travel: 3.5,
        hold: 6,
        caption: {
          de: 'Naturzug-Nasskühlturm: Er gibt die Abwärme (rund 2.400 MW bei Volllast) an die Luft ab – die sichtbare Schwade ist Wasserdampf.',
          en: 'Natural-draft wet cooling tower: it rejects the waste heat (about 2,400 MW at full load) to the air – the visible plume is water vapour.',
        },
      },
      {
        focus: 'switchyard',
        dir: [0.6, 0.6, 1],
        travel: 3,
        hold: 5,
        caption: {
          de: '380-kV-Schaltanlage: Der Maschinentransformator speist die erzeugte Energie ins Höchstspannungsnetz ein.',
          en: '380 kV switchyard: the main transformer feeds the generated power into the extra-high-voltage grid.',
        },
      },
      {
        focus: 'controlBuilding',
        dir: [0.7, 0.5, -1],
        travel: 3,
        hold: 5,
        caption: {
          de: 'Schaltanlagengebäude mit Hauptwarte: Von hier wird die Anlage rund um die Uhr gesteuert (Taste „Warte“ zum Betreten).',
          en: 'Switchgear building with main control room: the plant is operated from here around the clock (“Control room” button to enter).',
        },
      },
    ],
  },
  {
    id: 'energy',
    title: { de: 'Weg der Energie', en: 'Path of energy' },
    stops: [
      {
        focus: [0, 8.2, 0],
        dir: [0.5, 0.3, 1],
        dist: 9,
        travel: 3,
        hold: 7,
        view: { ...BASE, clip: CUT_Z, core: 'power' },
        caption: {
          de: '1 · Kern: Uranatome werden gespalten. Die Farben zeigen die Leistungsdichte relativ zum Mittelwert – in der Mitte am höchsten.',
          en: '1 · Core: uranium nuclei are split. Colours show power density relative to the average – highest in the centre.',
        },
      },
      {
        focus: 'rpv',
        dir: [0.6, 0.35, 1],
        travel: 2,
        hold: 7,
        view: { ...BASE, clip: CUT_Z, core: 'coolT', flow: true },
        caption: {
          de: '2 · Primärkreis: Wasser unter 158 bar nimmt die Wärme auf und erwärmt sich von etwa 292 auf 326 °C – ohne zu sieden.',
          en: '2 · Primary circuit: water at 158 bar picks up the heat and warms from about 292 to 326 °C – without boiling.',
        },
      },
      {
        focus: 'sg1',
        dir: [1, 0.3, 0.4],
        travel: 3,
        hold: 7,
        view: { ...BASE, xray: 0.85, flow: true },
        caption: {
          de: '3 · Dampferzeuger: In über 4.000 U-Rohren gibt das Primärwasser Wärme an das Speisewasser ab; es entsteht Dampf mit rund 64 bar.',
          en: '3 · Steam generator: in more than 4,000 U-tubes the primary water heats the feedwater, producing steam at about 64 bar.',
        },
      },
      {
        focus: 'msLines',
        dir: [0.4, 0.7, 1],
        travel: 3,
        hold: 6,
        view: { ...BASE, xray: 0.85, flow: true, pipeTemp: true },
        caption: {
          de: '4 · Frischdampf: Vier Leitungen führen etwa 2.100 kg/s Dampf über die Armaturenkammer ins Maschinenhaus.',
          en: '4 · Main steam: four lines carry about 2,100 kg/s of steam through the valve house into the turbine hall.',
        },
      },
      {
        focus: 'hpTurbine',
        dir: [0.3, 0.6, 1],
        travel: 3,
        hold: 7,
        view: { ...BASE, xray: 0.85, flow: true },
        caption: {
          de: '5 · Turbine: Der Dampf entspannt sich in Hoch- und Niederdruckstufen und dreht die Welle mit 1.500 U/min.',
          en: '5 · Turbine: the steam expands through high- and low-pressure stages and spins the shaft at 1,500 rpm.',
        },
      },
      {
        focus: 'condenser',
        dir: [0.5, 0.5, 1],
        travel: 2.5,
        hold: 6,
        view: { ...BASE, xray: 0.9, flow: true },
        caption: {
          de: '6 · Kondensator: Kühlwasser schlägt den Abdampf bei etwa 50 mbar nieder; das Kondensat wird als Speisewasser zurückgepumpt.',
          en: '6 · Condenser: cooling water condenses the exhaust steam at about 50 mbar; the condensate is pumped back as feedwater.',
        },
      },
      {
        focus: 'generator',
        dir: [-0.6, 0.5, 1],
        travel: 2.5,
        hold: 6,
        view: { ...BASE, xray: 0.85 },
        caption: {
          de: '7 · Generator: Er wandelt die mechanische Leistung in elektrische Energie um (Wirkungsgrad der Gesamtanlage ≈ 36 %).',
          en: '7 · Generator: it converts mechanical power into electrical energy (overall plant efficiency ≈ 36 %).',
        },
      },
      {
        focus: 'mainTrafo',
        dir: [0.8, 0.6, 1],
        travel: 3,
        hold: 6,
        view: BASE,
        caption: {
          de: '8 · Netz: Der Maschinentransformator hebt die Spannung auf 380 kV; über die Freileitung geht der Strom ins Verbundnetz.',
          en: '8 · Grid: the main transformer steps the voltage up to 380 kV; the overhead line carries the power into the grid.',
        },
      },
    ],
  },
  {
    id: 'barriers',
    title: { de: 'Sicherheitsbarrieren', en: 'Safety barriers' },
    stops: [
      {
        focus: [0.05, 8.2, -0.006],
        dir: [0.6, 0.15, 1],
        dist: 0.45,
        travel: 3.5,
        hold: 7,
        view: { ...BASE, clip: { ...CUT_Z, z: { on: true, pos: -0.00635, flip: false } }, fuelDetail: true },
        caption: {
          de: 'Barriere 1 und 2: Der keramische UO₂-Brennstoff hält Spaltprodukte zurück; das gasdichte Zirkonium-Hüllrohr umschließt die Tabletten.',
          en: 'Barriers 1 and 2: the ceramic UO₂ fuel retains fission products; the gas-tight zirconium cladding encloses the pellets.',
        },
      },
      {
        focus: 'rpv',
        dir: [0.6, 0.35, 1],
        travel: 3,
        hold: 7,
        view: { ...BASE, clip: CUT_Z },
        caption: {
          de: 'Barriere 3: Reaktordruckbehälter und Primärkreis – ein geschlossener Stahlkreislauf, ausgelegt für 175 bar.',
          en: 'Barrier 3: reactor pressure vessel and primary circuit – a closed steel circuit designed for 175 bar.',
        },
      },
      {
        focus: 'containment',
        dir: [0.7, 0.4, 1],
        travel: 3,
        hold: 7,
        view: { ...BASE, xray: 0.55 },
        caption: {
          de: 'Barriere 4: Der Sicherheitsbehälter aus Stahl (Ø 56 m) hält auch bei einem Leitungsbruch Druck und Radioaktivität zurück.',
          en: 'Barrier 4: the steel containment (Ø 56 m) retains pressure and radioactivity even if a pipe breaks.',
        },
      },
      {
        focus: 'shell',
        dir: [0.8, 0.5, 1],
        travel: 3,
        hold: 7,
        view: BASE,
        caption: {
          de: 'Barriere 5: Die Stahlbetonhülle schützt gegen äußere Einwirkungen und schirmt Strahlung ab. Gestaffelte Barrieren sind der Kern des Sicherheitskonzepts.',
          en: 'Barrier 5: the reinforced concrete shell protects against external hazards and shields radiation. Layered barriers are the core of the safety concept.',
        },
      },
    ],
  },
];

/** Tour-Definition in Kamerahalte umsetzen */
export function buildTourStops(def: TourDef, model: PlantModel, fovDeg: number, apply: (v: Partial<ViewState>) => void): TourStop[] {
  return def.stops.map((s) => {
    let center: THREE.Vector3;
    let radius = 10;
    if (typeof s.focus === 'string') {
      const c = model.components.get(s.focus);
      center = c ? c.center.clone() : new THREE.Vector3();
      radius = c ? Math.min(c.radius, 160) : 10;
    } else center = new THREE.Vector3(...s.focus);
    const dist = s.dist ?? Math.max(radius / Math.sin(THREE.MathUtils.degToRad(fovDeg) / 2), 2) * 0.95;
    const dir = new THREE.Vector3(...s.dir).normalize();
    return {
      pos: center.clone().addScaledVector(dir, dist),
      target: center,
      travel: s.travel ?? 3,
      hold: s.hold,
      caption: s.caption,
      onDepart: s.view ? () => apply(s.view!) : undefined,
    };
  });
}
