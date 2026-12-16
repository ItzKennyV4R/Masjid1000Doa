/**
 * Procedural Canvas Textures for Masjid 1000 Doa (مسجد الخيرية)
 * All textures are <= 1024px (512px for repeated tiles) for smooth phone performance.
 * Generates:
 *  - Emerald & gold Islamic prayer carpet with directional saf rows
 *  - Glazed geometric Islamic tiled wall (zellige star pattern)
 *  - Warm cream limestone plaster wall
 *  - Carved warm walnut wooden entrance door
 *  - Gold calligraphy plaque (مسجد الخيرية)
 *  - Sunlit courtyard travertine stone
 *  - Warm twilight-gold / serene sky dome
 *  - Soft radial contact shadow
 */
import * as THREE from 'three';

function finishTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Rich emerald-green Islamic prayer carpet with subtle woven texture & gold saf arch motifs */
export function createPrayerCarpetTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep serene mosque emerald base
  ctx.fillStyle = '#114b3c';
  ctx.fillRect(0, 0, size, size);

  // Subtle plush carpet weave noise
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y, size, 1.5);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = 'rgba(0,0,0,0.022)';
    ctx.fillRect(x, 0, 1, size);
  }

  // Gold saf band at top & bottom of each prayer row
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(0, 14, size, 6);
  ctx.fillRect(0, 26, size, 2.5);
  ctx.fillStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.fillRect(0, size - 14, size, 4);

  // Two subtle prayer-mat pointed arch outlines per tile
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.42)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 2; i++) {
    const cx = size * (0.25 + i * 0.5);
    const left = cx - 102;
    const right = cx + 102;
    ctx.beginPath();
    ctx.moveTo(left, size - 36);
    ctx.lineTo(left, 165);
    ctx.quadraticCurveTo(left + 12, 86, cx, 54);
    ctx.quadraticCurveTo(right - 12, 86, right, 165);
    ctx.lineTo(right, size - 36);
    ctx.closePath();
    ctx.stroke();

    // Inner small gold diamond medallion
    ctx.fillStyle = 'rgba(212, 175, 55, 0.25)';
    ctx.beginPath();
    ctx.moveTo(cx, 128);
    ctx.lineTo(cx + 16, 152);
    ctx.lineTo(cx, 176);
    ctx.lineTo(cx - 16, 152);
    ctx.closePath();
    ctx.fill();
  }

  return finishTexture(canvas, 8, 9, maxAnisotropy);
}

/** Glazed Islamic geometric zellige tiled dado wall (teal, ivory, and gold 8-pointed stars) */
export function createTiledWallTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#efe8d8';
  ctx.fillRect(0, 0, size, size);

  const cells = 4;
  const step = size / cells;

  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const cx = (gx + 0.5) * step;
      const cy = (gy + 0.5) * step;

      // Subtle grout square
      ctx.strokeStyle = 'rgba(130, 118, 96, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx * step + 1, gy * step + 1, step - 2, step - 2);

      // Outer 8-pointed teal star (two overlapping rotated squares)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#17545e';
      const r = step * 0.34;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-r, -r, r * 2, r * 2);

      // Gold geometric trim border
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-r, -r, r * 2, r * 2);
      ctx.rotate(-Math.PI / 4);
      ctx.strokeRect(-r, -r, r * 2, r * 2);

      // Inner warm ivory rosette
      ctx.fillStyle = '#f5efe2';
      ctx.beginPath();
      ctx.arc(0, 0, step * 0.16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#c89e32';
      ctx.beginPath();
      ctx.arc(0, 0, step * 0.065, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Top & bottom glazed gold trim band
  ctx.fillStyle = '#123e46';
  ctx.fillRect(0, 0, size, 12);
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(0, 12, size, 5);
  ctx.fillRect(0, size - 8, size, 8);

  return finishTexture(canvas, 6, 1.5, maxAnisotropy);
}

/** Warm cream limestone & plaster wall with subtle mineral grain */
export function createPlasterWallTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f3ece0';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = (i * 173) % size;
    const y = (i * 257) % size;
    const r = 10 + (i % 24);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(182,162,130,0.08)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finishTexture(canvas, 4, 2, maxAnisotropy);
}

/** Rich carved dark walnut wood texture for the mosque entrance doors */
export function createCarvedWoodTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#5a361f');
  grad.addColorStop(0.5, '#6d4428');
  grad.addColorStop(1, '#52301b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Wood grain streaks
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,175,0.045)' : 'rgba(26,12,4,0.09)';
    ctx.fillRect((i * 19) % size, 0, 2 + (i % 4), size);
  }

  // Carved geometric recessed panel frame with brass inlay
  ctx.strokeStyle = '#3c2111';
  ctx.lineWidth = 10;
  ctx.strokeRect(36, 36, size - 72, size - 72);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(52, 52, size - 104, size - 104);

  // Subtle octagonal wood carving center
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(-72, -72, 144, 144);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-72, -72, 144, 144);
  ctx.restore();

  return finishTexture(canvas, 1, 2, maxAnisotropy);
}

/** Ornate gold calligraphy plaque above the Mihrab: مسجد الخيرية */
export function createCalligraphyPlaqueTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Deep emerald plaque with gold border
  ctx.fillStyle = '#0d362c';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 996, 228);
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, 972, 204);

  ctx.fillStyle = '#efd27a';
  ctx.font = '700 108px "Amiri", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('مسجد الخيرية', 512, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Warm sunlit courtyard stone tiles */
export function createCourtyardMarbleTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e8dfd1';
  ctx.fillRect(0, 0, size, size);

  const step = size / 4;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(175,155,125,0.11)';
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      ctx.strokeStyle = 'rgba(142, 128, 108, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * step, y * step, step, step);
    }
  }

  return finishTexture(canvas, 10, 10, maxAnisotropy);
}

/** Serene warm golden-hour exterior sky dome */
export function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1f456e');
  grad.addColorStop(0.38, '#5a8ab5');
  grad.addColorStop(0.68, '#d9c5a7');
  grad.addColorStop(0.84, '#f3d9ae');
  grad.addColorStop(1.0, '#e8dcc8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft sunlit cloud haze
  ctx.fillStyle = 'rgba(255, 248, 232, 0.24)';
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.ellipse(45 + i * 52, 130 + (i % 3) * 14, 48, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft radial contact shadow under avatars */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 14, 18, 0.44)');
  grad.addColorStop(0.55, 'rgba(10, 14, 18, 0.16)');
  grad.addColorStop(1, 'rgba(10, 14, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
