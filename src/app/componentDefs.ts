import type { Bilingual } from './i18n';

export type LayerId = 'primary' | 'secondary' | 'cooling' | 'electrical' | 'safety' | 'structure' | 'core' | 'environment';

export const LAYERS: LayerId[] = ['primary', 'secondary', 'cooling', 'electrical', 'safety', 'core', 'structure', 'environment'];

export interface ComponentDef {
  id: string;
  /** Anlagenkennzeichen nach KKS (vereinfacht, Blocknummer 1) */
  kks: string;
  name: Bilingual;
  layer: LayerId;
  desc: Bilingual;
}

/**
 * Komponentenkatalog. KKS-Kennzeichen sind an die Systematik des Kraftwerk-Kennzeichensystems
 * angelehnt (vereinfacht, nicht verbindlich – siehe docs/SOURCES.md).
 */
const defs: ComponentDef[] = [
  // ---------- Reaktorgebäude / Primärkreis ----------
  {
    id: 'shell',
    kks: '1UJB',
    name: { de: 'Reaktorgebäude (Stahlbetonhülle)', en: 'Reactor building (concrete shell)' },
    layer: 'structure',
    desc: {
      de: 'Bis zu 2 m starke Stahlbetonhülle um den Sicherheitsbehälter. Schützt gegen Einwirkungen von außen (Flugzeugabsturz, Explosionsdruckwelle) und schirmt Strahlung ab. Der Ringraum zwischen Hülle und Stahlkugel wird auf Unterdruck gehalten und abgesaugt.',
      en: 'Up to 2 m thick reinforced concrete shell around the containment. Protects against external hazards (aircraft crash, blast wave) and shields radiation. The annulus between shell and steel sphere is kept at negative pressure and exhausted.',
    },
  },
  {
    id: 'containment',
    kks: '1UJA',
    name: { de: 'Sicherheitsbehälter (Stahlkugel)', en: 'Containment (steel sphere)' },
    layer: 'structure',
    desc: {
      de: 'Gasdichte Stahlkugel mit ca. 56 m Durchmesser und 30 mm Wandstärke. Sie umschließt den gesamten Primärkreis und muss bei einem Kühlmittelverlust-Störfall den entstehenden Dampfdruck aufnehmen (Volldruck-Containment). Letzte Barriere gegen die Freisetzung radioaktiver Stoffe.',
      en: 'Gas-tight steel sphere, approx. 56 m diameter, 30 mm wall. Encloses the entire primary circuit and must withstand the steam pressure of a loss-of-coolant accident (full-pressure containment). Last barrier against release of radioactivity.',
    },
  },
  {
    id: 'rpv',
    kks: '1JAA10',
    name: { de: 'Reaktordruckbehälter (RDB)', en: 'Reactor pressure vessel (RPV)' },
    layer: 'primary',
    desc: {
      de: 'Zylindrischer Behälter aus Feinkornbaustahl mit austenitischer Plattierung, ca. 5 m Innendurchmesser, 25 cm Wandstärke, Auslegung 175 bar. Enthält Kern und Kerneinbauten. Kühlmittel tritt über vier Eintrittsstutzen ein, strömt im Ringraum (Downcomer) nach unten, durch den Kern nach oben und verlässt den RDB über vier Austrittsstutzen.',
      en: 'Cylindrical fine-grained steel vessel with austenitic cladding, approx. 5 m inner diameter, 25 cm wall, design pressure 175 bar. Contains core and internals. Coolant enters through four inlet nozzles, flows down the downcomer, up through the core and leaves through four outlet nozzles.',
    },
  },
  {
    id: 'rpvHead',
    kks: '1JAA10 BB002',
    name: { de: 'RDB-Deckel', en: 'RPV closure head' },
    layer: 'primary',
    desc: {
      de: 'Abnehmbarer Deckel des RDB, mit Stiftschrauben am Flansch befestigt. Trägt die 61 Steuerstab-Antriebsgehäuse. Wird beim Brennelementwechsel abgehoben.',
      en: 'Removable vessel head, bolted to the flange with studs. Carries the 61 control rod drive housings. Lifted off for refuelling.',
    },
  },
  {
    id: 'core',
    kks: '1JAB',
    name: { de: 'Reaktorkern (193 Brennelemente)', en: 'Reactor core (193 fuel assemblies)' },
    layer: 'core',
    desc: {
      de: '193 Brennelemente 18×18-24 mit je 300 Brennstäben (UO₂-Tabletten in Zirkonium-Hüllrohren) und 24 Führungsrohren, aktive Höhe 3,9 m. 61 Brennelemente enthalten Steuerelemente (Ag-In-Cd-Absorber). Wasser dient als Kühlmittel und Moderator; Borsäure im Wasser kompensiert die Überschussreaktivität.',
      en: '193 fuel assemblies 18×18-24 with 300 fuel rods each (UO₂ pellets in zirconium cladding) and 24 guide tubes, active height 3.9 m. 61 assemblies hold control assemblies (Ag-In-Cd absorber). Water is coolant and moderator; boric acid compensates excess reactivity.',
    },
  },
  {
    id: 'coreBarrel',
    kks: '1JAB10',
    name: { de: 'Kernbehälter & Einbauten', en: 'Core barrel & internals' },
    layer: 'core',
    desc: {
      de: 'Der Kernbehälter trägt den Kern und trennt den abwärts gerichteten Ringraumstrom vom aufwärts gerichteten Kernstrom. Oberes Kerngerüst mit Führungseinsätzen für die Steuerelemente.',
      en: 'The core barrel supports the core and separates the downward downcomer flow from the upward core flow. Upper core structure with guide inserts for the control assemblies.',
    },
  },
  {
    id: 'crdm',
    kks: '1JDA',
    name: { de: 'Steuerstabantriebe (61)', en: 'Control rod drives (61)' },
    layer: 'core',
    desc: {
      de: 'Elektromagnetische Klinkenschrittheber bewegen die Steuerelemente schrittweise. Bei Reaktorschnellabschaltung (RESA) werden die Magnetspulen stromlos – die Steuerelemente fallen durch Schwerkraft in ca. 2–3 s in den Kern.',
      en: 'Electromagnetic latch-type jack drives move the control assemblies step by step. On reactor trip (SCRAM) the coils are de-energised – the rods drop into the core by gravity within approx. 2–3 s.',
    },
  },
  ...[1, 2, 3, 4].map(
    (i): ComponentDef => ({
      id: `sg${i}`,
      kks: `1JEA${i}0`,
      name: { de: `Dampferzeuger ${i}`, en: `Steam generator ${i}` },
      layer: 'primary',
      desc: {
        de: 'U-Rohr-Dampferzeuger (Höhe ≈ 21 m): Das Primärkühlmittel strömt durch mehrere tausend U-förmige Heizrohre und gibt seine Wärme an das Speisewasser der Sekundärseite ab, das dabei verdampft (≈ 64 bar, ≈ 280 °C). Die Heizrohre bilden die Barriere zwischen Primär- und Sekundärkreis.',
        en: 'U-tube steam generator (height ≈ 21 m): primary coolant flows through several thousand U-shaped tubes and transfers its heat to the secondary feedwater, which boils (≈ 64 bar, ≈ 280 °C). The tubes form the barrier between primary and secondary circuit.',
      },
    }),
  ),
  ...[1, 2, 3, 4].map(
    (i): ComponentDef => ({
      id: `mcp${i}`,
      kks: `1JEB${i}0`,
      name: { de: `Hauptkühlmittelpumpe ${i}`, en: `Reactor coolant pump ${i}` },
      layer: 'primary',
      desc: {
        de: 'Einstufige Kreiselpumpe mit Schwungrad (Auslaufzeit für Notkühlung bei Netzausfall). Fördert ca. 4.900 kg/s Kühlmittel je Schleife. Die Pumpenwärme (≈ 8 MW je Pumpe) dient beim Anfahren zum Aufheizen des Primärkreises.',
        en: 'Single-stage centrifugal pump with flywheel (coast-down for cooling on loss of power). Delivers approx. 4,900 kg/s of coolant per loop. Pump heat (≈ 8 MW per pump) is used to heat up the primary circuit during start-up.',
      },
    }),
  ),
  ...[1, 2, 3, 4].map(
    (i): ComponentDef => ({
      id: `loop${i}`,
      kks: `1JEC${i}0`,
      name: { de: `Hauptkühlmittelleitung Schleife ${i}`, en: `Main coolant line loop ${i}` },
      layer: 'primary',
      desc: {
        de: 'Heißer Strang (RDB → Dampferzeuger), Pumpenbogen und kalter Strang (Pumpe → RDB), Innendurchmesser ca. 750 mm. Strömungsrichtung und -geschwindigkeit werden im Daten-Overlay „Strömung“ live dargestellt.',
        en: 'Hot leg (RPV → steam generator), crossover leg and cold leg (pump → RPV), approx. 750 mm inner diameter. Flow direction and velocity are shown live in the “Flow” data overlay.',
      },
    }),
  ),
  {
    id: 'pzr',
    kks: '1JEF10',
    name: { de: 'Druckhalter', en: 'Pressurizer' },
    layer: 'primary',
    desc: {
      de: 'Behälter mit Wasser- und Dampfpolster im Sättigungszustand (≈ 345 °C bei 158 bar). Elektrische Heizstäbe erhöhen, Sprühen mit kaltem Kühlmittel senkt den Druck. Abblase- und Sicherheitsventile schützen vor Überdruck und entlasten in den Abblasetank.',
      en: 'Vessel with water and steam cushion at saturation (≈ 345 °C at 158 bar). Electric heaters raise pressure, spraying cold coolant lowers it. Relief and safety valves protect against overpressure and discharge into the relief tank.',
    },
  },
  {
    id: 'prt',
    kks: '1JEG10',
    name: { de: 'Druckhalter-Abblasetank', en: 'Pressurizer relief tank' },
    layer: 'primary',
    desc: {
      de: 'Nimmt den Dampf der Druckhalter-Abblase- und Sicherheitsventile auf und kondensiert ihn in einer Wasservorlage. Berstscheiben schützen den Tank selbst.',
      en: 'Receives steam from the pressurizer relief and safety valves and condenses it in a water pool. Rupture discs protect the tank itself.',
    },
  },
  ...[1, 2, 3, 4, 5, 6, 7, 8].map(
    (i): ComponentDef => ({
      id: `acc${i}`,
      kks: `1JNG${i}0`,
      name: { de: `Druckspeicher ${i}`, en: `Accumulator ${i}` },
      layer: 'safety',
      desc: {
        de: 'Passiver Notkühlbehälter mit Borwasser unter Stickstoffpolster (≈ 25 bar). Speist selbsttätig über Rückschlagklappen ein, sobald der Primärdruck darunter fällt – ohne Strom oder Signal. Je Schleife einer heiß- und einer kaltseitig.',
        en: 'Passive emergency cooling tank with borated water under nitrogen (≈ 25 bar). Injects automatically via check valves once primary pressure falls below – without power or signal. One hot-leg and one cold-leg accumulator per loop.',
      },
    }),
  ),
  ...[1, 2, 3, 4].map(
    (i): ComponentDef => ({
      id: `flood${i}`,
      kks: `1JNK${i}0`,
      name: { de: `Flutbehälter ${i}`, en: `Borated water storage tank ${i}` },
      layer: 'safety',
      desc: {
        de: 'Vorrat an hochboriertem Wasser (≈ 2.200 ppm) für die Sicherheitseinspeisung und Nachkühlung. Vier Stränge, jeder für sich ausreichend (Redundanz 4 × 50 %).',
        en: 'Stock of highly borated water (≈ 2,200 ppm) for safety injection and residual heat removal. Four trains, redundancy 4 × 50 %.',
      },
    }),
  ),
  {
    id: 'eccs',
    kks: '1JND/1JNA',
    name: { de: 'Not- und Nachkühlsystem (Pumpen)', en: 'Emergency core cooling / RHR pumps' },
    layer: 'safety',
    desc: {
      de: 'Vier Stränge mit Hochdruck-Sicherheitseinspeisepumpen (Nullförderhöhe ≈ 110 bar) und Niederdruck-Nachkühlpumpen (≈ 10 bar) mit Nachwärmekühlern. Einspeisung in heiße und kalte Stränge. Nach einem Leck wird später aus dem Gebäudesumpf umgewälzt.',
      en: 'Four trains with high-pressure safety injection pumps (shut-off head ≈ 110 bar) and low-pressure residual heat removal pumps (≈ 10 bar) with RHR coolers. Injection into hot and cold legs. After a leak, recirculation from the building sump follows.',
    },
  },
  {
    id: 'recomb',
    kks: '1JMT',
    name: { de: 'H₂-Rekombinatoren', en: 'Hydrogen recombiners' },
    layer: 'safety',
    desc: {
      de: 'Passive autokatalytische Rekombinatoren bauen Wasserstoff, der bei Hüllrohr-Wasser-Reaktion entstehen kann, flammenlos zu Wasserdampf ab und verhindern zündfähige Gemische.',
      en: 'Passive autocatalytic recombiners convert hydrogen (from cladding–water reaction) flamelessly into steam and prevent flammable mixtures.',
    },
  },
  {
    id: 'spray',
    kks: '1JMQ (fiktiv)',
    name: { de: 'Sicherheitsbehälter-Sprühsystem (Lernsystem)', en: 'Containment spray (training system)' },
    layer: 'safety',
    desc: {
      de: 'Hinweis: Deutsche KWU-Anlagen besitzen nach unserem Kenntnisstand kein Containment-Sprühsystem. Es ist hier als optionales, gekennzeichnetes Lernsystem enthalten, um die Wirkung von Sprühkühlung auf Druck und Temperatur zu zeigen.',
      en: 'Note: German KWU plants, to our knowledge, have no containment spray system. It is included here as an optional, clearly marked training system to show the effect of spray cooling on pressure and temperature.',
    },
  },
  {
    id: 'vent',
    kks: '1TL (vereinf.)',
    name: { de: 'Gefilterte Druckentlastung', en: 'Filtered containment venting' },
    layer: 'safety',
    desc: {
      de: 'Notfallmaßnahme: kontrolliertes Ablassen von Dampf/Gas aus dem Sicherheitsbehälter über Venturiwäscher und Metallfaserfilter, um ein Versagen durch Überdruck zu verhindern. Rückhaltung von Aerosolen und Jod.',
      en: 'Accident management measure: controlled venting of steam/gas from the containment through venturi scrubber and metal fibre filter, preventing overpressure failure. Retains aerosols and iodine.',
    },
  },
  {
    id: 'pool',
    kks: '1FAK10',
    name: { de: 'Brennelement-Lagerbecken', en: 'Spent fuel pool' },
    layer: 'core',
    desc: {
      de: 'Wassergefülltes, mit Edelstahl ausgekleidetes Becken innerhalb des Sicherheitsbehälters (KWU-Bauart). Bestrahlte Brennelemente klingen hier ab; das bläuliche Leuchten ist Tscherenkow-Strahlung schneller Elektronen im Wasser. Kühlung über das Beckenkühlsystem.',
      en: 'Water-filled, stainless-steel lined pool inside the containment (KWU design). Spent fuel decays here; the bluish glow is Cherenkov radiation of fast electrons in water. Cooled by the pool cooling system.',
    },
  },
  {
    id: 'refuel',
    kks: '1FAB10',
    name: { de: 'Lademaschine', en: 'Refuelling machine' },
    layer: 'core',
    desc: {
      de: 'Fahrbare Brücke über Reaktorbecken und Lagerbecken. Setzt Brennelemente unter Wasser um (Wasser schirmt die Strahlung ab). Brennelementwechsel ca. alle 12 Monate, etwa ein Viertel des Kerns.',
      en: 'Travelling bridge over reactor cavity and fuel pool. Moves fuel assemblies under water (water shields radiation). Refuelling approx. every 12 months, about a quarter of the core.',
    },
  },
  {
    id: 'polarCrane',
    kks: '1UJA PR',
    name: { de: 'Rundlaufkran', en: 'Polar crane' },
    layer: 'structure',
    desc: {
      de: 'Kran auf einer Ringbahn im Sicherheitsbehälter, z. B. zum Abheben des RDB-Deckels und für Wartungsarbeiten.',
      en: 'Crane running on a circular rail inside the containment, e.g. for lifting the RPV head and maintenance.',
    },
  },
  {
    id: 'internals',
    kks: '1UJA20',
    name: { de: 'Innenbauwerk & Splitterschutz', en: 'Internal structures & missile shield' },
    layer: 'structure',
    desc: {
      de: 'Stahlbeton-Innenbauwerk: biologischer Schild um den RDB, Splitterschutzzylinder und Raumtrennwände um Dampferzeuger und Pumpen, Beckenflur.',
      en: 'Reinforced concrete internals: biological shield around the RPV, missile shield cylinder and compartment walls around steam generators and pumps, operating floor.',
    },
  },
  // ---------- Maschinenhaus ----------
  {
    id: 'turbineHall',
    kks: '1UMA',
    name: { de: 'Maschinenhaus', en: 'Turbine hall' },
    layer: 'structure',
    desc: {
      de: 'Stahlskelettbau, radial zum Reaktorgebäude angeordnet (Turbinenachse zeigt vom Reaktor weg – Schutz bei Turbinenzerknall). Enthält Turbosatz, Kondensatoren, Speisewasseranlage und Vorwärmer.',
      en: 'Steel frame building arranged radially to the reactor building (turbine axis points away from the reactor – protection against turbine missiles). Houses turbo-generator, condensers, feedwater plant and preheaters.',
    },
  },
  {
    id: 'hpTurbine',
    kks: '1MAA10',
    name: { de: 'Hochdruckturbine', en: 'High-pressure turbine' },
    layer: 'secondary',
    desc: {
      de: 'Zweiflutige HD-Turbine. Frischdampf (≈ 64 bar, Sattdampf) entspannt hier auf ≈ 11 bar; der nasse Abdampf wird im Wasserabscheider-Zwischenüberhitzer getrocknet und überhitzt.',
      en: 'Double-flow HP turbine. Main steam (≈ 64 bar, saturated) expands to ≈ 11 bar; the wet exhaust is dried and reheated in the moisture separator reheater.',
    },
  },
  ...[1, 2, 3].map(
    (i): ComponentDef => ({
      id: `lpTurbine${i}`,
      kks: `1MAB${i}0`,
      name: { de: `Niederdruckturbine ${i}`, en: `Low-pressure turbine ${i}` },
      layer: 'secondary',
      desc: {
        de: 'Zweiflutige ND-Turbine, Abdampf in den darunterliegenden Kondensator (≈ 0,08 bar). Die großen Endschaufeln (> 5 m Laufraddurchmesser) erlauben 1.500 min⁻¹ bei 50 Hz mit 4-poligem Generator.',
        en: 'Double-flow LP turbine exhausting into the condenser below (≈ 0.08 bar). Large last-stage blades (> 5 m wheel diameter) allow 1,500 rpm at 50 Hz with a 4-pole generator.',
      },
    }),
  ),
  {
    id: 'generator',
    kks: '1MKA10',
    name: { de: 'Generator', en: 'Generator' },
    layer: 'electrical',
    desc: {
      de: 'Wasserstoff-/wassergekühlter Vierpol-Synchrongenerator (27 kV). Vor dem Schließen des Generatorschalters müssen Frequenz, Spannung und Phasenlage mit dem Netz übereinstimmen (Synchronisation).',
      en: 'Hydrogen/water-cooled four-pole synchronous generator (27 kV). Before closing the generator breaker, frequency, voltage and phase angle must match the grid (synchronisation).',
    },
  },
  {
    id: 'condenser',
    kks: '1MAG10',
    name: { de: 'Kondensatoren', en: 'Condensers' },
    layer: 'cooling',
    desc: {
      de: 'Rohrbündel-Wärmetauscher unter den ND-Turbinen. Kühlwasser aus dem Kühlturm kondensiert den Abdampf; das erzeugte Vakuum bestimmt maßgeblich den Wirkungsgrad. Wetter und Kühlwassertemperatur wirken direkt auf die Leistung.',
      en: 'Tube bundle heat exchangers below the LP turbines. Cooling water from the cooling tower condenses the exhaust steam; the vacuum strongly affects efficiency. Weather and cooling water temperature directly influence output.',
    },
  },
  {
    id: 'msr',
    kks: '1LBA (WZÜ)',
    name: { de: 'Wasserabscheider-Zwischenüberhitzer', en: 'Moisture separator reheaters' },
    layer: 'secondary',
    desc: {
      de: 'Trennen Wassertröpfchen aus dem HD-Abdampf ab und überhitzen ihn mit Frischdampf, bevor er in die ND-Turbinen strömt (Schutz der Schaufeln vor Erosion, höherer Wirkungsgrad).',
      en: 'Remove water droplets from the HP exhaust and reheat it with live steam before it enters the LP turbines (blade erosion protection, higher efficiency).',
    },
  },
  {
    id: 'msLines',
    kks: '1LBA10-40',
    name: { de: 'Frischdampfleitungen & -armaturen', en: 'Main steam lines & valves' },
    layer: 'secondary',
    desc: {
      de: 'Vier Frischdampfleitungen führen vom Dampferzeuger durch die Armaturenkammer (Frischdampf-Absperrventile, Abblaseregelventile, Sicherheitsventile) zur Turbine. Bei Bedarf schließen die Absperrventile in wenigen Sekunden.',
      en: 'Four main steam lines run from the steam generators through the valve compartment (main steam isolation, relief control and safety valves) to the turbine. Isolation valves close within seconds when required.',
    },
  },
  {
    id: 'valveHouse',
    kks: '1UJE',
    name: { de: 'Armaturenkammer (Frischdampf/Speisewasser)', en: 'Main steam / feedwater valve compartment' },
    layer: 'structure',
    desc: {
      de: 'Bunkerartiges Bauwerk zwischen Reaktorgebäude und Maschinenhaus. Hier sitzen die Frischdampf-Absperrventile, Abblaseregel- und Sicherheitsventile (mit Abblaseschalldämpfern auf dem Dach) sowie die Speisewasser-Absperrarmaturen – getrennt nach Strängen.',
      en: 'Bunker-like structure between reactor building and turbine hall housing the main steam isolation, relief control and safety valves (with relief silencers on the roof) and the feedwater isolation valves, separated by train.',
    },
  },
  {
    id: 'bypass',
    kks: '1MAN10',
    name: { de: 'Frischdampf-Umleitstation', en: 'Turbine bypass station' },
    layer: 'secondary',
    desc: {
      de: 'Leitet Frischdampf an der Turbine vorbei direkt in den Kondensator, z. B. beim Anfahren, bei Lastabwurf oder Turbinenschnellschluss. Regelt so den Frischdampfdruck.',
      en: 'Routes main steam past the turbine directly into the condenser, e.g. during start-up, load rejection or turbine trip, thereby controlling main steam pressure.',
    },
  },
  {
    id: 'fwTank',
    kks: '1LAA10',
    name: { de: 'Speisewasserbehälter', en: 'Feedwater tank' },
    layer: 'secondary',
    desc: {
      de: 'Großer Behälter mit Entgaser auf der obersten Bühne; Vorrat und Vordruck für die Speisewasserpumpen.',
      en: 'Large tank with deaerator on the top floor; storage and suction head for the feedwater pumps.',
    },
  },
  {
    id: 'fwPumps',
    kks: '1LAC10-30',
    name: { de: 'Speisewasserpumpen', en: 'Feedwater pumps' },
    layer: 'secondary',
    desc: {
      de: 'Drei drehzahlgeregelte Hauptspeisewasserpumpen (je 50 %) fördern das vorgewärmte Speisewasser (≈ 218 °C) in die Dampferzeuger. Die Speisewasserregelung hält die DE-Füllstände.',
      en: 'Three variable-speed main feedwater pumps (50 % each) deliver preheated feedwater (≈ 218 °C) to the steam generators. Feedwater control maintains SG levels.',
    },
  },
  {
    id: 'preheaters',
    kks: '1LCH/1LAD',
    name: { de: 'Vorwärmer', en: 'Feedwater heaters' },
    layer: 'secondary',
    desc: {
      de: 'ND- und HD-Vorwärmer erwärmen Kondensat und Speisewasser mit Anzapfdampf aus den Turbinen (regenerative Speisewasservorwärmung, steigert den Wirkungsgrad).',
      en: 'LP and HP heaters warm condensate and feedwater with turbine extraction steam (regenerative feed heating, improves efficiency).',
    },
  },
  {
    id: 'efw',
    kks: '1LAR',
    name: { de: 'Notspeisegebäude', en: 'Emergency feedwater building' },
    layer: 'safety',
    desc: {
      de: 'Vier unabhängige, dieselgetriebene Notspeisestränge mit eigenen Deionatbecken speisen die Dampferzeuger, wenn die normale Speisewasserversorgung ausfällt – auch bei Ausfall des Netzes.',
      en: 'Four independent diesel-driven emergency feedwater trains with their own demineralised water pools feed the steam generators if normal feedwater fails – even without grid.',
    },
  },
  {
    id: 'cwPipes',
    kks: '1PAB',
    name: { de: 'Hauptkühlwasserleitungen', en: 'Circulating water lines' },
    layer: 'cooling',
    desc: {
      de: 'Leitungen mit ca. 3 m Durchmesser zwischen Kühlturm, Kühlwasserpumpen und Kondensatoren. Durchsatz in der Größenordnung von 40–50 m³/s.',
      en: 'Pipes of approx. 3 m diameter between cooling tower, circulating water pumps and condensers. Flow in the order of 40–50 m³/s.',
    },
  },
  {
    id: 'coolingTower',
    kks: '1URA10',
    name: { de: 'Naturzug-Nasskühlturm', en: 'Natural-draught wet cooling tower' },
    layer: 'cooling',
    desc: {
      de: 'Hyperbolische Stahlbetonschale (≈ 165 m). Das warme Kühlwasser rieselt über Einbauten, ein Teil verdunstet und kühlt den Rest. Die aufsteigende feuchte Luft bildet die sichtbare Schwade – reiner Wasserdampf, keine Radioaktivität.',
      en: 'Hyperbolic concrete shell (≈ 165 m). Warm cooling water trickles over fill, part evaporates and cools the rest. The rising moist air forms the visible plume – pure water vapour, no radioactivity.',
    },
  },
  {
    id: 'intake',
    kks: '1UQA',
    name: { de: 'Einlaufbauwerk / Nebenkühlwasser', en: 'Intake structure / service water' },
    layer: 'cooling',
    desc: {
      de: 'Entnahme von Flusswasser über Rechen und Siebbandmaschinen für das Nebenkühlwasser (Kühlung von Sicherheitssystemen) und das Zusatzwasser des Kühlturms.',
      en: 'River water intake through trash racks and band screens for service water (cooling of safety systems) and cooling tower make-up.',
    },
  },
  // ---------- Elektrik ----------
  {
    id: 'mainTrafo',
    kks: '1BAT10',
    name: { de: 'Maschinentransformatoren', en: 'Main transformers' },
    layer: 'electrical',
    desc: {
      de: 'Drei Einphasen-Transformatoren setzen die Generatorspannung (27 kV) auf 380 kV Netzspannung herauf.',
      en: 'Three single-phase transformers step up the generator voltage (27 kV) to the 380 kV grid.',
    },
  },
  {
    id: 'auxTrafo',
    kks: '1BBT10/20',
    name: { de: 'Eigenbedarfs- und Reservetransformatoren', en: 'Unit auxiliary & standby transformers' },
    layer: 'electrical',
    desc: {
      de: 'Versorgen die Eigenbedarfsschienen (10 kV) der Anlage: im Betrieb aus der Generatorableitung, sonst über den Reservenetzanschluss (110 kV).',
      en: 'Supply the unit auxiliary buses (10 kV): in operation from the generator bus, otherwise via the standby grid connection (110 kV).',
    },
  },
  {
    id: 'switchyard',
    kks: '0ADA',
    name: { de: '380-kV-Schaltanlage', en: '380 kV switchyard' },
    layer: 'electrical',
    desc: {
      de: 'Freiluftschaltanlage mit Sammelschienen, Leistungsschaltern und Trennern. Verbindet den Block mit dem Höchstspannungsnetz.',
      en: 'Outdoor switchyard with busbars, circuit breakers and disconnectors. Connects the unit to the extra-high-voltage grid.',
    },
  },
  {
    id: 'powerLine',
    kks: '0AEA',
    name: { de: 'Hochspannungs-Freileitung', en: 'High-voltage overhead line' },
    layer: 'electrical',
    desc: {
      de: '380-kV-Freileitung (Donaumast-Bauweise) zum Verbundnetz. Bei Netzausfall muss der Block auf Eigenbedarf abfangen oder Notstrom bereitstellen.',
      en: '380 kV overhead line (Danube-type towers) to the interconnected grid. On grid loss the unit must island to house load or start emergency power.',
    },
  },
  {
    id: 'dieselA',
    kks: '1XJA10/20',
    name: { de: 'Notstromdieselgebäude A (Diesel 1+2)', en: 'Emergency diesel building A (D1+D2)' },
    layer: 'electrical',
    desc: {
      de: 'Je Strang ein Notstromdiesel (≈ 7 MW), räumlich getrennt. Startet bei Spannungsausfall automatisch, ist nach ≈ 10 s lastbereit; danach schaltet ein Lastprogramm die Verbraucher stufenweise zu.',
      en: 'One emergency diesel per train (≈ 7 MW), physically separated. Starts automatically on loss of voltage, ready for load after ≈ 10 s; a load sequencer then connects consumers step by step.',
    },
  },
  {
    id: 'dieselB',
    kks: '1XJA30/40',
    name: { de: 'Notstromdieselgebäude B (Diesel 3+4)', en: 'Emergency diesel building B (D3+D4)' },
    layer: 'electrical',
    desc: {
      de: 'Zweites, räumlich getrenntes Dieselgebäude für die Stränge 3 und 4 (Schutz gegen übergreifende Einwirkungen wie Brand).',
      en: 'Second, physically separated diesel building for trains 3 and 4 (protection against common-cause hazards like fire).',
    },
  },
  // ---------- Gebäude ----------
  {
    id: 'controlBuilding',
    kks: '1UBA',
    name: { de: 'Schaltanlagengebäude mit Hauptwarte', en: 'Switchgear building with main control room' },
    layer: 'structure',
    desc: {
      de: 'Enthält Leittechnik, Schaltanlagen, Batterien und die Hauptwarte. Von hier wird die gesamte Anlage gefahren. Klicken Sie auf die Warte, um den Leitstand zu öffnen.',
      en: 'Contains I&C, switchgear, batteries and the main control room, from where the whole plant is operated. Click the control room to open the control panel.',
    },
  },
  {
    id: 'controlRoom',
    kks: '1UCA10',
    name: { de: 'Hauptwarte (Leitstand)', en: 'Main control room' },
    layer: 'structure',
    desc: {
      de: 'Pulte für Reaktor, Primär- und Sekundärkreis, Elektrik und Sicherheitssysteme, Wandtafel mit Blockschaltbild, Alarmfeld. Schichtpersonal: Schichtleiter, Reaktorfahrer, Turbinenfahrer.',
      en: 'Desks for reactor, primary and secondary circuits, electrical and safety systems, mimic wall panel, annunciators. Shift staff: shift supervisor, reactor operator, turbine operator.',
    },
  },
  {
    id: 'auxBuilding',
    kks: '1UKA',
    name: { de: 'Reaktorhilfsanlagengebäude', en: 'Reactor auxiliary building' },
    layer: 'structure',
    desc: {
      de: 'Volumenregel- und Chemikalieneinspeisesystem (Borierung/Deborierung), Kühlmittelreinigung, Abwasser- und Abgasbehandlung, Lüftungsanlagen.',
      en: 'Chemical and volume control system (boration/dilution), coolant purification, liquid and gaseous waste treatment, ventilation.',
    },
  },
  {
    id: 'stack',
    kks: '1UKH',
    name: { de: 'Fortluftkamin', en: 'Vent stack' },
    layer: 'structure',
    desc: {
      de: 'Abgabe der gefilterten, überwachten Fortluft aus dem Kontrollbereich. Emissionen werden kontinuierlich gemessen und bilanziert.',
      en: 'Discharge of filtered, monitored exhaust air from the controlled area. Emissions are measured and balanced continuously.',
    },
  },
  {
    id: 'office',
    kks: '0UYA',
    name: { de: 'Büro- und Sozialgebäude', en: 'Office and staff building' },
    layer: 'structure',
    desc: { de: 'Verwaltung, Umkleiden, Kantine, Zugang zum Kontrollbereich über Strahlenschutzschleusen.', en: 'Administration, changing rooms, canteen, access to the controlled area through radiation protection checkpoints.' },
  },
  {
    id: 'site',
    kks: '0UZ',
    name: { de: 'Anlagengelände & Sicherung', en: 'Site & security' },
    layer: 'environment',
    desc: { de: 'Doppelter Sicherungszaun mit Wachgebäude, Straßen, Parkplätze.', en: 'Double security fence with gatehouse, roads, car parks.' },
  },
];

export const COMPONENT_DEFS: Record<string, ComponentDef> = Object.fromEntries(defs.map((d) => [d.id, d]));
