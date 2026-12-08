import { PlantModel } from './plantModel';
import { buildReactorBuilding } from './reactorBuilding';
import { buildTurbineHall, buildCoolingWaterLines } from './turbineHall';
import { buildCoolingTower } from './coolingTower';
import { buildElectrical } from './electrical';
import { buildSiteBuildings } from './siteBuildings';
import { buildControlRoom, type ControlRoomHandles } from './controlRoom3d';
import type { MaterialLibrary } from '../materials/library';
import type { CollisionWorld } from '../cameras/collision';
import type { QualityProfile } from '../quality';

export interface PlantBuild {
  model: PlantModel;
  controlRoom: ControlRoomHandles;
}

/** Baut die komplette Anlage auf. progress(0..1) für den Ladebalken. */
export async function buildPlant(
  mats: MaterialLibrary,
  collision: CollisionWorld,
  quality: QualityProfile,
  progress: (p: number) => void = () => {},
): Promise<PlantBuild> {
  const model = new PlantModel(mats, collision, quality);
  const steps: [number, () => void][] = [
    [0.35, () => buildReactorBuilding(model)],
    [0.6, () => buildTurbineHall(model)],
    [0.7, () => buildCoolingWaterLines(model)],
    [0.78, () => buildCoolingTower(model)],
    [0.86, () => buildElectrical(model)],
    [0.95, () => buildSiteBuildings(model)],
  ];
  for (const [p, fn] of steps) {
    fn();
    progress(p);
    await new Promise((r) => setTimeout(r, 0));
  }
  const controlRoom = buildControlRoom(model);
  model.finalize();
  progress(1);
  return { model, controlRoom };
}

export { PlantModel };
