import * as THREE from 'three';

/**
 * Sehr einfache Kollisionswelt für den First-Person-Rundgang:
 * - Hindernisse: achsparallele Boxen und vertikale Zylinder
 * - Begehbare Flächen: Oberseiten von Boxen (Böden, Bühnen, Treppenstufen) + Gelände
 * Der Spieler ist ein vertikaler Zylinder (Radius, Höhe).
 */
export interface BoxCollider {
  type: 'box';
  min: THREE.Vector3;
  max: THREE.Vector3;
  walkable: boolean;
}
export interface CylCollider {
  type: 'cyl';
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
  /** Innenraum begehbar (Wandstärke t): Kollision nur mit der Ringwand */
  hollow?: { thickness: number; doors: { angle: number; width: number; y1: number }[] };
}
export type Collider = BoxCollider | CylCollider;

export class CollisionWorld {
  readonly colliders: Collider[] = [];
  groundHeight: (x: number, z: number) => number = () => 0;

  addBox(min: THREE.Vector3, max: THREE.Vector3, walkable = true): void {
    this.colliders.push({ type: 'box', min: min.clone(), max: max.clone(), walkable });
  }

  /** Box aus Mittelpunkt und Größe (Weltkoordinaten) */
  addBoxCS(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, walkable = true): void {
    this.addBox(new THREE.Vector3(cx - sx / 2, cy - sy / 2, cz - sz / 2), new THREE.Vector3(cx + sx / 2, cy + sy / 2, cz + sz / 2), walkable);
  }

  addCylinder(c: Omit<CylCollider, 'type'>): void {
    this.colliders.push({ type: 'cyl', ...c });
  }

  /** Höchste begehbare Fläche unter (x, z) unterhalb von yMax. */
  floorAt(x: number, z: number, yMax: number, radius: number): number {
    let best = this.groundHeight(x, z);
    for (const c of this.colliders) {
      if (c.type === 'box') {
        if (!c.walkable) continue;
        if (x + radius * 0.5 < c.min.x || x - radius * 0.5 > c.max.x || z + radius * 0.5 < c.min.z || z - radius * 0.5 > c.max.z) continue;
        if (c.max.y <= yMax && c.max.y > best) best = c.max.y;
      }
    }
    return best;
  }

  /**
   * Horizontale Kollisionsauflösung (Zylinder gegen Hindernisse).
   * feetY/headY: vertikale Ausdehnung des Spielers. stepHeight: übersteigbare Kante.
   */
  resolve(pos: THREE.Vector3, radius: number, feetY: number, headY: number, stepHeight: number): void {
    for (let iter = 0; iter < 3; iter++) {
      for (const c of this.colliders) {
        if (c.type === 'box') {
          if (headY < c.min.y || feetY + stepHeight > c.max.y) continue; // über- oder untergehbar
          const cx = THREE.MathUtils.clamp(pos.x, c.min.x, c.max.x);
          const cz = THREE.MathUtils.clamp(pos.z, c.min.z, c.max.z);
          const dx = pos.x - cx;
          const dz = pos.z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 < radius * radius) {
            if (d2 > 1e-8) {
              const d = Math.sqrt(d2);
              pos.x += (dx / d) * (radius - d);
              pos.z += (dz / d) * (radius - d);
            } else {
              // innerhalb: entlang kürzester Achse herausschieben
              const pushes = [c.max.x - pos.x + radius, pos.x - c.min.x + radius, c.max.z - pos.z + radius, pos.z - c.min.z + radius];
              const k = pushes.indexOf(Math.min(...pushes));
              if (k === 0) pos.x = c.max.x + radius;
              else if (k === 1) pos.x = c.min.x - radius;
              else if (k === 2) pos.z = c.max.z + radius;
              else pos.z = c.min.z - radius;
            }
          }
        } else {
          if (headY < c.y0 || feetY + stepHeight > c.y1) continue;
          const dx = pos.x - c.x;
          const dz = pos.z - c.z;
          const d = Math.hypot(dx, dz) || 1e-6;
          if (!c.hollow) {
            if (d < c.r + radius) {
              pos.x = c.x + (dx / d) * (c.r + radius);
              pos.z = c.z + (dz / d) * (c.r + radius);
            }
          } else {
            const inner = c.r - c.hollow.thickness;
            if (d > inner - radius && d < c.r + radius) {
              // Tür?
              const ang = Math.atan2(dz, dx);
              const inDoor = c.hollow.doors.some((door) => {
                let da = Math.abs(ang - door.angle);
                if (da > Math.PI) da = 2 * Math.PI - da;
                return da * d < door.width / 2 - radius * 0.5 && headY <= door.y1 + 0.2;
              });
              if (inDoor) continue;
              const mid = (inner + c.r) / 2;
              const target = d < mid ? inner - radius : c.r + radius;
              pos.x = c.x + (dx / d) * target;
              pos.z = c.z + (dz / d) * target;
            }
          }
        }
      }
    }
  }
}
