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

      // 2c. Hazy / streaky oversized blur splats on the 3-panel frosted glass partition
      if (
        nextOpacity > 0 &&
        wx >= -3.4 &&
        wx <= 4.5 &&
        wz >= -5.6 &&
        wz <= -3.7 &&
        wy >= 0.15 &&
        wy <= 2.05
      ) {
        const expectedZ = -4.0 + ((wx - -3.2) / 7.2) * -1.2;
        if (Math.abs(wz - expectedZ) < 0.35 && maxScale > 0.11 && opacity < 0.78) {
          scaleFactor = Math.min(scaleFactor, 0.68);
          nextOpacity *= 0.72;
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
