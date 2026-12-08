/**
 * Lageplan der fiktiven Anlage (Meter). Koordinaten: x = Ost, z = Süd, y = oben, Geländeoberkante y = 0.
 * Anordnung angelehnt an KWU-Anlagen: Maschinenhaus radial zum Reaktorgebäude, Schaltanlagengebäude
 * mit Warte angrenzend, Reaktorhilfsanlagengebäude, getrennte Notstromdieselgebäude, Kühlturm,
 * Flusswasserentnahme, 380-kV-Schaltanlage mit Freileitung.
 */
export const SITE = {
  reactor: {
    x: 0,
    z: 0,
    /** Stahlkugel (Sicherheitsbehälter) */
    sphereRadius: 28,
    sphereCenterY: 24,
    /** Stahlbetonhülle */
    shellInnerRadius: 30.2,
    shellThickness: 1.8,
    shellCylTop: 24,
    shellBottom: -6,
  },
  turbineHall: { x: -118, z: 0, length: 116, width: 50, height: 42, floor: 0, operatingFloor: 14 },
  controlBuilding: { x: 0, z: -66, w: 56, d: 30, h: 30, controlRoomY: 12 },
  auxBuilding: { x: 62, z: 28, w: 46, d: 44, h: 26 },
  fuelBuilding: { x: 44, z: -26, w: 26, d: 26, h: 34 },
  dieselA: { x: 78, z: -62, w: 40, d: 20, h: 14 },
  dieselB: { x: -40, z: 78, w: 40, d: 20, h: 14 },
  feedwaterEmergency: { x: 52, z: 70, w: 28, d: 22, h: 16 },
  transformers: { x: -194, z: 22 },
  switchyard: { x: -300, z: -40, w: 120, d: 90 },
  coolingTower: { x: -60, z: -270, baseRadius: 56, topRadius: 34, throatRadius: 31, throatY: 125, height: 165 },
  intake: { x: 20, z: 190 },
  office: { x: 110, z: 130 },
  river: { z: 255, width: 150, level: -4 },
  fence: { minX: -380, maxX: 170, minZ: -360, maxZ: 168 },
  gate: { x: 120, z: 168 },
  powerLine: { z: -40 },
  /** Höhen im Reaktorgebäude */
  levels: {
    /** Unterkante Kern (aktive Zone) */
    coreBottom: 6.2,
    /** RDB-Flansch */
    rpvFlange: 14.6,
    /** Hauptkühlmittelleitungen (Stutzenmitte) */
    loopY: 12.6,
    /** Beckenflur / Flutraum-Oberkante */
    poolFloor: 25,
  },
} as const;

/** Winkel der vier Hauptkühlmittelschleifen um den RDB (rad, um die y-Achse). */
export const LOOP_ANGLES = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75] as const;
