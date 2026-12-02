import { Vector3 } from './babylon';

// The playable slice of Kolkata, south to north along one avenue (+z is north):
//   College Street  z -150 … 80   book stalls, coffee house, film posters, crossing at z = 0
//   Burrabazar      z   80 … 190  wholesale market, a market lane west at z ≈ 135
//   Howrah Bridge   z  195 … 305  over the Hooghly (water z 198 … 302)
//   Howrah          z  305 … 440  station forecourt, ghat on the river, godowns to the east

export const ROAD_HALF = 6; // avenue road half width
export const WALK_OUT = 10; // pavements run from 6 to 10 m off the centre line
export const SOUTH_END = -150;
export const RIVER_S = 198;
export const RIVER_N = 302;
export const BRIDGE_S = 192;
export const BRIDGE_N = 308;
export const BRIDGE_HALF = 9;
export const CROSS_HALF_LEN = 90; // College Street crossing runs x -90 … 90 at z = 0
export const LANE = { x0: -60, x1: -10, z0: 131.5, z1: 138.5 }; // Burrabazar market lane
export const PLAZA = { x0: -45, x1: 45, z0: 312, z1: 398 }; // Howrah station forecourt
export const NORTH_END = 398;

export const DISTRICTS = [
  { z0: -999, z1: 80, bn: 'কলেজ স্ট্রিট', en: 'College Street' },
  { z0: 80, z1: 192, bn: 'বড়বাজার', en: 'Burrabazar' },
  { z0: 192, z1: 308, bn: 'হাওড়া ব্রিজ', en: 'Howrah Bridge' },
  { z0: 308, z1: 999, bn: 'হাওড়া', en: 'Howrah' },
];

export function districtAt(p: Vector3): { bn: string; en: string } {
  if (p.x < -10 && p.z > LANE.z0 - 1 && p.z < LANE.z1 + 1) return { bn: 'বড়বাজার গলি', en: 'Burrabazar lane' };
  return DISTRICTS.find((d) => p.z >= d.z0 && p.z < d.z1)!;
}

/** Story places. */
export const PLACES = {
  start: new Vector3(-8, 0.2, -46),
  teaStall: new Vector3(-26, 0.18, 8.2),
  bookStalls: new Vector3(34, 0.18, -8.2),
  coffeeHouse: new Vector3(20, 0.18, -8.4),
  taxiStart: new Vector3(3, 1, -40),
  laneFight: new Vector3(-36, 0, 135),
  laneTaxi: new Vector3(3, 1, 128),
  bridgeMid: new Vector3(0, 0, 250),
  forecourt: new Vector3(0, 0, 350),
  godown: new Vector3(34, 0, 334),
  ghat: new Vector3(-32, 0, 314),
  crossing: new Vector3(0, 0, 0),
};

interface Rect { x0: number; x1: number; z0: number; z1: number }
/** Everywhere a person may stand. */
const WALK: Rect[] = [
  { x0: -WALK_OUT, x1: WALK_OUT, z0: SOUTH_END, z1: BRIDGE_S }, // avenue south of the river
  { x0: -BRIDGE_HALF + 0.3, x1: BRIDGE_HALF - 0.3, z0: BRIDGE_S, z1: BRIDGE_N }, // bridge deck
  { x0: -WALK_OUT, x1: WALK_OUT, z0: BRIDGE_N, z1: PLAZA.z0 },
  { x0: PLAZA.x0, x1: PLAZA.x1, z0: PLAZA.z0 - 4, z1: PLAZA.z1 }, // forecourt, ghat top and godown yard
  { x0: -CROSS_HALF_LEN, x1: CROSS_HALF_LEN, z0: -WALK_OUT, z1: WALK_OUT }, // College Street crossing
  { x0: LANE.x0, x1: LANE.x1, z0: LANE.z0, z1: LANE.z1 },
];

function inRect(r: Rect, x: number, z: number): boolean {
  return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
}

/** Height of the walking surface: pavements are 0.18 m kerbs, the traffic podium 0.2 m, the rest road level. */
export function groundY(x: number, z: number): number {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  if (x * x + z * z < 0.8) return 0.2;
  if (z > BRIDGE_S && z < BRIDGE_N) return ax >= 6 && ax <= BRIDGE_HALF ? 0.18 : 0;
  const avenueWalk = ax >= ROAD_HALF && ax <= WALK_OUT && az >= ROAD_HALF && z < PLAZA.z0 - 4;
  const crossWalk = az >= ROAD_HALF && az <= WALK_OUT && ax >= ROAD_HALF && ax <= CROSS_HALF_LEN;
  return avenueWalk || crossWalk ? 0.18 : 0;
}

/** Pull a point back into the walkable street if it has wandered into a building or the river. */
export function clampWalkable(p: Vector3): void {
  if (WALK.some((r) => inRect(r, p.x, p.z))) return;
  let best: [number, number] = [p.x, p.z];
  let bestD = Infinity;
  for (const r of WALK) {
    const x = Math.max(r.x0, Math.min(r.x1, p.x));
    const z = Math.max(r.z0, Math.min(r.z1, p.z));
    const d = (x - p.x) ** 2 + (z - p.z) ** 2;
    if (d < bestD) { bestD = d; best = [x, z]; }
  }
  p.x = best[0];
  p.z = best[1];
}

/** True if the point is on a pavement (bystanders prefer these). */
export function onPavement(x: number, z: number): boolean {
  return groundY(x, z) > 0.1 || (inRect(LANE, x, z)) || (z > PLAZA.z0 - 4 && z < PLAZA.z1 && Math.abs(x) <= PLAZA.x1);
}
