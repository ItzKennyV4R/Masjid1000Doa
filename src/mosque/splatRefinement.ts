/**
 * Post-Load Gaussian Splat Refinement Pass for VIDEO3_1.spz / VIDEO3_1.PLY
 *
 * Cleans up blurry oversized "floater" splats, hazy glass-partition streaks,
 * and specific floor/wall scan artifacts while preserving all sharp architectural
 * details (tiles, calligraphy, prayer carpet, and furnishings).
 */
import type { SplatMesh } from '@sparkjsdev/spark';
import { DEFAULT_SPLAT_TRANSFORM } from './config';

export function refineMosqueSplats(splatMesh: SplatMesh): void {
  const packed = splatMesh.packedSplats;
  if (!packed || typeof packed.forEachSplat !== 'function') return;

  const offX = DEFAULT_SPLAT_TRANSFORM.offsetX;
  const offY = DEFAULT_SPLAT_TRANSFORM.offsetY;
  const offZ = DEFAULT_SPLAT_TRANSFORM.offsetZ;

  let modified = false;

  packed.forEachSplat((index, center, scales, quaternion, opacity, color) => {
    if (opacity <= 0.005) return;

    // Convert raw Z-up PLY/SPZ local coords to default aligned mosque world coords
    const wx = center.x + offX;
    const wy = center.z + offY;
    const wz = -center.y + offZ;

    const maxScale = Math.max(scales.x, scales.y, scales.z);
    const minScale = Math.min(scales.x, scales.y, scales.z);

    let nextOpacity = opacity;
    let scaleFactor = 1.0;

    // 1. Global floater & smudge cleanup: remove giant wispy clouds and stretched needle smears
    if (
      (maxScale > 0.21 && opacity < 0.55) ||
      (maxScale > 0.36 && minScale < 0.012 && opacity < 0.72)
    ) {
      nextOpacity = 0;
    } else if (maxScale > 0.15 && opacity < 0.72) {
      // Gently tighten oversized translucent blur splats so edges stay crisp without punching holes
      scaleFactor = 0.76;
    }

    // 2. Targeted corner cleanup (ground floor: tiled wall, telekung corner & frosted glass partition)
    if (nextOpacity > 0 && wy >= 0.05 && wy <= 2.35) {
      // 2a. Dark floating smudge blob on the carpet corner beside the frosted glass partition
      if (
        wx >= 3.2 &&
        wx <= 4.3 &&
        wz >= -7.5 &&
        wz <= -4.9 &&
        wy >= 0.1 &&
        wy <= 0.68 &&
        color.r < 0.2 &&
        color.g < 0.2 &&
        color.b < 0.2
      ) {
        nextOpacity = 0;
      }

      // 2b. Blurry grey smudge floating in front of the left star-tiled wall
      if (
        nextOpacity > 0 &&
        wx >= -1.5 &&
        wx <= 2.8 &&
        wz >= -8.78 &&
        wz <= -8.25 &&
        wy >= 0.85 &&
        wy <= 2.25 &&
        maxScale > 0.09 &&
        opacity < 0.78
      ) {
        nextOpacity = 0;
      }

      // 2c. Remove blurry/hazy splat glass partition & leaning whiteboard along the exact
      //     U-shaped footprint (P0->P1->P2->P3) so our crisp 3D glass partition replaces it cleanly
      if (nextOpacity > 0 && wy >= 0.045 && wy <= 2.08 && wx >= -3.9 && wx <= 4.75 && wz >= -7.65 && wz <= -3.65) {
        const distSeg = (ax: number, az: number, bx: number, bz: number): number => {
          const abx = bx - ax;
          const abz = bz - az;
          const lenSq = abx * abx + abz * abz;
          const t = Math.max(0, Math.min(1, ((wx - ax) * abx + (wz - az) * abz) / lenSq));
          return Math.hypot(wx - (ax + abx * t), wz - (az + abz * t));
        };
        const dWest = distSeg(-3.4, -6.52, -3.12, -3.96);
        const dFront = distSeg(-3.12, -3.96, 4.34, -5.16);
        const dEast = distSeg(4.34, -5.16, 4.05, -7.45);
        // Slightly wider clearance on the outer West side near P1 to also remove the leaning whiteboard
        const isWhiteboard =
          wx >= -3.55 && wx <= -2.95 && wz >= -4.95 && wz <= -3.75 && wy <= 0.96;
        if (dWest < 0.24 || dFront < 0.24 || dEast < 0.24 || isWhiteboard) {
          nextOpacity = 0;
        }
      }
    }

    if (nextOpacity !== opacity || scaleFactor !== 1.0) {
      if (scaleFactor !== 1.0) {
        scales.multiplyScalar(scaleFactor);
      }
      packed.setSplat(index, center, scales, quaternion, nextOpacity, color);
      modified = true;
    }
  });

  if (modified) {
    packed.needsUpdate = true;
  }
}
