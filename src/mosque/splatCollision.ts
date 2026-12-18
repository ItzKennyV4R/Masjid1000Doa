/**
 * Multi-Level 2.5D Collision & Stair-Climbing Solver for VIDEO3_1.PLY
 *
 * Supports:
 *  - Level 0 (Ground Prayer Hall, Y = 0.00m): 20cm obstacle grid (partitions, walls, columns)
 *  - Staircase Corridor (Y = 0.00m -> 4.25m): smooth 22-step ramp collared by handrails
 *  - Level 1 (Upper Prayer Hall, Y = 4.25m): 20cm obstacle + balcony/stairwell drop-off grid
 */
import {
  GROUND_COLLISION_DATA,
  SPLAT_GRID_META,
  UPPER_COLLISION_DATA,
} from './splatCollisionData';
import { MOSQUE_STAIR_SPEC } from './splatStairs';

const STAIR_DX = MOSQUE_STAIR_SPEC.endX - MOSQUE_STAIR_SPEC.startX;
const STAIR_DZ = MOSQUE_STAIR_SPEC.endZ - MOSQUE_STAIR_SPEC.startZ;
const STAIR_LEN = Math.hypot(STAIR_DX, STAIR_DZ);
const STAIR_UX = STAIR_DX / STAIR_LEN;
const STAIR_UZ = STAIR_DZ / STAIR_LEN;
const STAIR_RX = -STAIR_UZ;
const STAIR_RZ = STAIR_UX;
const STAIR_HALF_WIDTH = MOSQUE_STAIR_SPEC.width * 0.5;
const GROUND_FLOOR_Y = SPLAT_GRID_META.groundFloorY;
const UPPER_FLOOR_Y = SPLAT_GRID_META.upperFloorY;

function projectToStair(x: number, z: number): { along: number; across: number } {
  const rx = x - MOSQUE_STAIR_SPEC.startX;
  const rz = z - MOSQUE_STAIR_SPEC.startZ;
  return {
    along: rx * STAIR_UX + rz * STAIR_UZ,
    across: rx * STAIR_RX + rz * STAIR_RZ,
  };
}

function unprojectFromStair(along: number, across: number): [number, number] {
  return [
    MOSQUE_STAIR_SPEC.startX + along * STAIR_UX + across * STAIR_RX,
    MOSQUE_STAIR_SPEC.startZ + along * STAIR_UZ + across * STAIR_RZ,
  ];
}

function isInBottomStairEntry(ix: number, iz: number): boolean {
  const { minX, minZ, cellSize } = SPLAT_GRID_META;
  const cx = minX + (ix + 0.5) * cellSize;
  const cz = minZ + (iz + 0.5) * cellSize;
  const { along, across } = projectToStair(cx, cz);
  return along >= -0.75 && along <= 1.25 && Math.abs(across) <= STAIR_HALF_WIDTH + 0.08;
}

function isInTopStairExit(ix: number, iz: number): boolean {
  const { minX, minZ, cellSize } = SPLAT_GRID_META;
  const cx = minX + (ix + 0.5) * cellSize;
  const cz = minZ + (iz + 0.5) * cellSize;
  const { along, across } = projectToStair(cx, cz);
  return along >= STAIR_LEN - 1.05 && along <= STAIR_LEN + 0.95 && Math.abs(across) <= STAIR_HALF_WIDTH;
}

function isSolidInGrid(
  grid: readonly string[],
  ix: number,
  iz: number,
  level: 'ground' | 'upper',
): boolean {
  const { cols, rows } = SPLAT_GRID_META;
  if (ix < 0 || ix >= cols || iz < 0 || iz >= rows) return true;
  if (level === 'ground' && isInBottomStairEntry(ix, iz)) return false;
  if (level === 'upper' && isInTopStairExit(ix, iz)) return false;
  return grid[iz].charCodeAt(ix) === 35; // '#'
}

function resolveGridCollision(
  grid: readonly string[],
  level: 'ground' | 'upper',
  startX: number,
  startZ: number,
  radius: number,
): [number, number] {
  const { minX, minZ, cellSize, cols, rows } = SPLAT_GRID_META;
  let x = startX;
  let z = startZ;
  const radCells = Math.ceil(radius / cellSize) + 1;

  for (let iter = 0; iter < 3; iter++) {
    const cix = Math.floor((x - minX) / cellSize);
    const ciz = Math.floor((z - minZ) / cellSize);
    let pushed = false;

    for (let iz = ciz - radCells; iz <= ciz + radCells; iz++) {
      if (iz < 0 || iz >= rows) continue;
      const czMin = minZ + iz * cellSize;
      const czMax = czMin + cellSize;
      for (let ix = cix - radCells; ix <= cix + radCells; ix++) {
        if (ix < 0 || ix >= cols) continue;
        if (!isSolidInGrid(grid, ix, iz, level)) continue;

        const cxMin = minX + ix * cellSize;
        const cxMax = cxMin + cellSize;
        const closestX = x < cxMin ? cxMin : x > cxMax ? cxMax : x;
        const closestZ = z < czMin ? czMin : z > czMax ? czMax : z;
        const dx = x - closestX;
        const dz = z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            x += (dx / dist) * push;
            z += (dz / dist) * push;
          } else {
            const penL = x - cxMin;
            const penR = cxMax - x;
            const penT = z - czMin;
            const penB = czMax - z;
            const m = Math.min(penL, penR, penT, penB);
            if (m === penL) x = cxMin - radius;
            else if (m === penR) x = cxMax + radius;
            else if (m === penT) z = czMin - radius;
            else z = czMax + radius;
          }
          pushed = true;
        }
      }
    }
    if (!pushed) break;
  }

  return [x, z];
}

/**
 * 2.5D multi-level collision + stair climbing solver in default aligned splat space.
 * Returns [resolvedX, resolvedZ, floorY].
 */
export function resolveSplat25DCollision(
  startX: number,
  startZ: number,
  currentY: number,
  radius = 0.42,
): [number, number, number] {
  const { along, across } = projectToStair(startX, startZ);
  const maxAcross = Math.max(0.24, STAIR_HALF_WIDTH - 0.16);

  // 1. UPPER FLOOR (Tingkat Atas, Y = 4.31m)
  if (currentY >= UPPER_FLOOR_Y - 0.20) {
    // Stepping back onto the top of the staircase to go downstairs
    if (
      along >= STAIR_LEN - 1.20 &&
      along <= STAIR_LEN - 0.20 &&
      Math.abs(across) <= STAIR_HALF_WIDTH
    ) {
      const clampedAcross = Math.max(-maxAcross, Math.min(maxAcross, across));
      const [sx, sz] = unprojectFromStair(along, clampedAcross);
      const t = Math.max(0, Math.min(1, along / STAIR_LEN));
      return [sx, sz, GROUND_FLOOR_Y + t * (UPPER_FLOOR_Y - GROUND_FLOOR_Y)];
    }

    // Free exploration across the entire upper prayer hall (with railing, wall & stairwell collision)
    const [ux, uz] = resolveGridCollision(UPPER_COLLISION_DATA, 'upper', startX, startZ, radius);
    return [ux, uz, UPPER_FLOOR_Y];
  }

  // 2. STAIRCASE CORRIDOR (Y = 0.05m <-> 4.31m)
  const onStairsAlready = currentY >= GROUND_FLOOR_Y + 0.30;
  const enteringFromBottom =
    !onStairsAlready && along >= -0.35 && along <= 1.1 && Math.abs(across) <= STAIR_HALF_WIDTH;

  if (onStairsAlready || enteringFromBottom) {
    // Reached top of stairs -> transition smoothly onto the full Upper Prayer Hall!
    if (along >= STAIR_LEN - 0.15) {
      const [ux, uz] = resolveGridCollision(UPPER_COLLISION_DATA, 'upper', startX, startZ, radius);
      return [ux, uz, UPPER_FLOOR_Y];
    }

    // Stepped back off the bottom of stairs -> transition smoothly onto Ground Floor!
    if (along < -0.35 && currentY < GROUND_FLOOR_Y + 0.80) {
      const [gx, gz] = resolveGridCollision(GROUND_COLLISION_DATA, 'ground', startX, startZ, radius);
      return [gx, gz, GROUND_FLOOR_Y];
    }

    const clampedAlong = Math.max(-0.4, Math.min(STAIR_LEN, along));
    const clampedAcross = Math.max(-maxAcross, Math.min(maxAcross, across));
    const [sx, sz] = unprojectFromStair(clampedAlong, clampedAcross);
    const t = Math.max(0, Math.min(1, clampedAlong / STAIR_LEN));
    return [sx, sz, GROUND_FLOOR_Y + t * (UPPER_FLOOR_Y - GROUND_FLOOR_Y)];
  }

  // 3. GROUND FLOOR (Tingkat Bawah, Y = 0.05m)
  const [gx, gz] = resolveGridCollision(GROUND_COLLISION_DATA, 'ground', startX, startZ, radius);
  return [gx, gz, GROUND_FLOOR_Y];
}
