/**
 * Procedural PBR Fabric & Skin Textures (<= 512px for fast mobile rendering)
 * Generates realistic woven cotton & silk normal maps, traditional Malay
 * gold-threaded songket brocade for samping, subtle skin micro-pores,
 * and a GPU-friendly cloth sway vertex shader modifier via onBeforeCompile.
 */
import * as THREE from 'three';

export interface ClothSwayUniforms {
  uTime: { value: number };
  uMoveSpeed: { value: number };
  uSwayStrength: { value: number };
}

/**
 * Generates a tileable tangent-space normal map representing fine fabric weave + soft drapery folds.
 * Kept in linear color space (NoColorSpace) as required for normal maps.
 */
export function createFabricNormalMap(style: 'cotton' | 'silk'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const weaveFreq = style === 'cotton' ? 0.95 : 1.55;
  const weaveAmp = style === 'cotton' ? 24 : 11;
  const foldAmp = style === 'cotton' ? 14 : 22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Soft vertical cloth drapery folds + crisp micro-weave
      const foldDx =
        Math.cos((x / size) * Math.PI * 2 * 5 + Math.sin((y / size) * Math.PI * 2) * 0.4) * foldAmp;
      const foldDy = Math.sin((y / size) * Math.PI * 2 * 3) * (foldAmp * 0.35);
      const weaveDx = Math.sin(x * weaveFreq) * Math.cos(y * weaveFreq) * weaveAmp;
      const weaveDy = Math.cos(x * weaveFreq) * Math.sin(y * weaveFreq) * weaveAmp;

      const nx = Math.max(0, Math.min(255, Math.round(128 + foldDx + weaveDx)));
      const ny = Math.max(0, Math.min(255, Math.round(128 + foldDy + weaveDy)));
      const idx = (y * size + x) * 4;
      data[idx] = nx;
      data[idx + 1] = ny;
      data[idx + 2] = 246;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle tileable skin micro-texture normal map so skin never looks plastic.
 */
export function createSkinNormalMap(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = (i - x) / size;
    const n1 = Math.sin(x * 1.7 + y * 0.9) * Math.cos(y * 1.9 - x * 0.6);
    const n2 = Math.cos(x * 3.1 - y * 2.7);
    const idx = i * 4;
    data[idx] = Math.round(128 + n1 * 7);
    data[idx + 1] = Math.round(128 + n2 * 7);
    data[idx + 2] = 252;
    data[idx + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates traditional Malay gold-threaded Songket brocade pattern (color-tinted via material.color).
 */
export function createSongketAlbedoTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Neutral bright base so material.color tints the woven ground naturally
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal woven thread lines
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, size, 2);
  }

  // Gold songket geometric diamond & pucuk rebung border
  ctx.strokeStyle = '#f2d372';
  ctx.fillStyle = '#e8c45c';
  ctx.lineWidth = 3;

  // Top & bottom songket hem bands
  ctx.fillRect(0, 20, size, 12);
  ctx.fillRect(0, 42, size, 4);
  ctx.fillRect(0, size - 36, size, 12);
  ctx.fillRect(0, size - 50, size, 4);

  // Repeating diamond bunga tabur across the waist
  const step = 64;
  for (let row = 1; row < 7; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = col * step + (row % 2 === 0 ? step / 2 : 0);
      const cy = row * step + 16;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates traditional Arab Ghutrah woven check pattern (subtle ivory/crimson or ivory/white weave).
 */
export function createGhutrahTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f4f0e8';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(180, 165, 142, 0.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i < size; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Injects gentle spring-like cloth sway on hems, loose sleeves, and veils via onBeforeCompile
 * while preserving full Three.js MeshPhysicalMaterial PBR shading, sheen, and shadows.
 */
export function attachClothSwayShader(
  material: THREE.MeshPhysicalMaterial,
  uniforms: ClothSwayUniforms,
  swayScale = 1.0,
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uMoveSpeed = uniforms.uMoveSpeed;
    shader.uniforms.uSwayStrength = { value: swayScale };

    shader.vertexShader =
      `uniform float uTime;\nuniform float uMoveSpeed;\nuniform float uSwayStrength;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      // Cloth hem & veil sway weighted smoothly toward lower UV edge (vUv.y near 0)
      float hemFactor = clamp(1.0 - uv.y, 0.0, 1.0);
      float swayWeight = hemFactor * hemFactor * uSwayStrength;
      float waveFreq = 2.6 + min(uMoveSpeed, 6.0) * 1.15;
      float waveAmp = (0.006 + min(uMoveSpeed, 6.0) * 0.0055) * swayWeight;
      transformed.x += sin(uTime * waveFreq + position.y * 5.2 + position.z * 4.0) * waveAmp;
      transformed.z += cos(uTime * (waveFreq * 0.85) + position.x * 5.0) * waveAmp - min(uMoveSpeed, 5.0) * 0.008 * swayWeight;
      `,
    );
  };
  material.customProgramCacheKey = () => `mosque-cloth-sway-${swayScale.toFixed(2)}`;
}
