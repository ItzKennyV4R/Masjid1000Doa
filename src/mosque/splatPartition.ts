/**
 * Crisp 3D Architectural Frosted Glass Partition for Masjid Al-Khairiah (VIDEO3_1.spz)
 *
 * Replaces the blurry/hazy scanned glass partition & whiteboard with a clean,
 * crisp white-framed U-shaped frosted glass divider featuring:
 *  - Stepped matte-white floor plinth, corner posts, vertical mullions, and top rail
 *  - Semi-transparent frosted glass panes etched with Islamic pointed arches & geometric lattice
 *  - Alternating crimson-red octagonal medallions bearing "محمد" (Muhammad) and "الله" (Allah)
 *
 * Measured directly from VIDEO3_1.PLY top-down orthographic coordinates:
 *   P0 (-3.40, -6.52) -> P1 (-3.12, -3.96) -> P2 (+4.34, -5.16) -> P3 (+4.05, -7.45)
 */
import * as THREE from 'three';

export interface GlassPartitionPatch {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Generates a high-resolution semi-transparent frosted glass panel texture with:
 *  - Frosted cool mist glass translucency (lets green carpet & stairs show softly behind)
 *  - Islamic pointed arch & subtle geometric lattice filigree
 *  - Centered crimson-red octagonal frame with bold Arabic "محمد" or "الله" calligraphy
 */
function createPartitionGlassTexture(calligraphy: 'muhammad' | 'allah'): THREE.CanvasTexture {
  const w = 512;
  const h = 896;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. Semi-transparent frosted glass gradient base (subtle vertical glass sheen)
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0.0, 'rgba(182, 204, 206, 0.56)');
  bg.addColorStop(0.45, 'rgba(164, 190, 194, 0.48)');
  bg.addColorStop(1.0, 'rgba(148, 178, 184, 0.58)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal glass highlight streak
  const sheen = ctx.createLinearGradient(0, 0, w * 0.85, h * 0.6);
  sheen.addColorStop(0.0, 'rgba(255, 255, 255, 0.14)');
  sheen.addColorStop(0.35, 'rgba(255, 255, 255, 0.03)');
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.12)');
  sheen.addColorStop(0.7, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // 2. Subtle frosted Islamic geometric lattice pattern across the entire glass
  ctx.strokeStyle = 'rgba(235, 244, 245, 0.28)';
  ctx.lineWidth = 1.6;
  const step = 48;
  for (let y = 24; y < h; y += step) {
    for (let x = 24; x < w; x += step) {
      // Interlocking 8-point geometric rosette
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, y - 22);
      ctx.lineTo(x + 22, y);
      ctx.lineTo(x, y + 22);
      ctx.lineTo(x - 22, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // 3. Outer delicate etched border frame
  ctx.strokeStyle = 'rgba(242, 248, 248, 0.52)';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, w - 60, h - 60);

  // 4. Islamic ogee pointed arch silhouette framing the upper medallion
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 250, 250, 0.58)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(46, h - 46);
  ctx.lineTo(46, 290);
  ctx.bezierCurveTo(46, 175, 165, 130, w / 2, 74);
  ctx.bezierCurveTo(w - 165, 130, w - 46, 175, w - 46, 290);
  ctx.lineTo(w - 46, h - 46);
  ctx.closePath();
  ctx.stroke();

  // Inner arch accent line
  ctx.strokeStyle = 'rgba(235, 210, 178, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(62, h - 62);
  ctx.lineTo(62, 296);
  ctx.bezierCurveTo(62, 190, 175, 148, w / 2, 94);
  ctx.bezierCurveTo(w - 175, 148, w - 62, 190, w - 62, 296);
  ctx.lineTo(w - 62, h - 62);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // 5. Centered Octagonal Red-Framed Medallion (matching reference photo!)
  const cx = w / 2;
  const cy = h * 0.42;
  const octR = 144;

  const drawOctagon = (radius: number) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const px = cx + Math.cos(a) * radius;
      const py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // Frosted pale backing inside the octagon so the red calligraphy pops crisply
  drawOctagon(octR);
  ctx.fillStyle = 'rgba(222, 232, 234, 0.78)';
  ctx.fill();

  // Outer bold crimson-red octagonal frame
  drawOctagon(octR);
  ctx.strokeStyle = '#b42326';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Inner thin crimson-red octagon accent
  drawOctagon(octR - 14);
  ctx.strokeStyle = 'rgba(180, 35, 38, 0.72)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 6. Bold Crimson-Red Arabic Calligraphy ("محمد" or "الله")
  const text = calligraphy === 'muhammad' ? 'مُحَمَّد' : 'الله';
  ctx.save();
  ctx.fillStyle = '#b42326';
  ctx.strokeStyle = 'rgba(110, 16, 18, 0.45)';
  ctx.lineWidth = 3;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.font =
    calligraphy === 'muhammad'
      ? '700 118px "Aref Ruqaa", "Amiri", serif'
      : '700 132px "Aref Ruqaa", "Amiri", serif';
  ctx.strokeText(text, cx, cy + 6);
  ctx.fillText(text, cx, cy + 6);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

interface PartitionSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  panels: number;
  startKind: 'muhammad' | 'allah';
}

const SEGMENTS: PartitionSegment[] = [
  // West return (2 panels: Muhammad, Allah — matching reference left side!)
  { ax: -3.40, az: -6.52, bx: -3.12, bz: -3.96, panels: 2, startKind: 'muhammad' },
  // Front run (6 panels alternating Muhammad, Allah, Muhammad, Allah, Muhammad, Allah)
  { ax: -3.12, az: -3.96, bx: 4.34, bz: -5.16, panels: 6, startKind: 'muhammad' },
  // East return (2 panels: Allah, Muhammad)
  { ax: 4.34, az: -5.16, bx: 4.05, bz: -7.45, panels: 2, startKind: 'allah' },
];

export function buildGlassPartitionMesh(
  offsetX: number,
  offsetY: number,
  offsetZ: number,
  maxAnisotropy = 8,
): GlassPartitionPatch {
  const group = new THREE.Group();
  group.name = 'CrispFrostedGlassPartition';

  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xf0ede6,
    roughness: 0.42,
    metalness: 0.04,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xe9e5dc,
    roughness: 0.5,
    metalness: 0.02,
  });
  disposables.push(frameMat, plinthMat);

  const texMuhammad = createPartitionGlassTexture('muhammad');
  const texAllah = createPartitionGlassTexture('allah');
  texMuhammad.anisotropy = Math.min(16, maxAnisotropy);
  texAllah.anisotropy = Math.min(16, maxAnisotropy);
  disposables.push(texMuhammad, texAllah);

  const makeGlassMat = (map: THREE.CanvasTexture) =>
    new THREE.MeshPhysicalMaterial({
      map,
      transparent: true,
      opacity: 0.94,
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

  const glassMatM = makeGlassMat(texMuhammad);
  const glassMatA = makeGlassMat(texAllah);
  disposables.push(glassMatM, glassMatA);

  const totalHeight = 1.96;
  const plinthH = 0.095;
  const plinthThick = 0.16;
  const topRailH = 0.075;
  const postW = 0.068;
  const postD = 0.082;
  const glassH = totalHeight - plinthH - topRailH;
  const glassCenterY = plinthH + glassH * 0.5;

  for (const seg of SEGMENTS) {
    const dx = seg.bx - seg.ax;
    const dz = seg.bz - seg.az;
    const len = Math.hypot(dx, dz);
    const angleY = Math.atan2(-dz, dx);

    const segGroup = new THREE.Group();
    segGroup.position.set(
      (seg.ax + seg.bx) * 0.5 - offsetX,
      -offsetY,
      (seg.az + seg.bz) * 0.5 - offsetZ,
    );
    segGroup.rotation.y = angleY;

    // 1. Stepped matte-white floor plinth
    const plinthGeo = new THREE.BoxGeometry(len + plinthThick * 0.7, plinthH, plinthThick);
    disposables.push(plinthGeo);
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = plinthH * 0.5;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    segGroup.add(plinth);

    // 2. Top matte-white rail
    const topGeo = new THREE.BoxGeometry(len + postW, topRailH, postD);
    disposables.push(topGeo);
    const topRail = new THREE.Mesh(topGeo, frameMat);
    topRail.position.y = totalHeight - topRailH * 0.5;
    topRail.castShadow = true;
    segGroup.add(topRail);

    // 3. Vertical mullions (posts at ends + between each panel)
    const postGeo = new THREE.BoxGeometry(postW, totalHeight, postD);
    disposables.push(postGeo);
    const panelSpan = len / seg.panels;
    for (let i = 0; i <= seg.panels; i++) {
      const px = -len * 0.5 + i * panelSpan;
      const post = new THREE.Mesh(postGeo, frameMat);
      post.position.set(px, totalHeight * 0.5, 0);
      post.castShadow = true;
      segGroup.add(post);
    }

    // 4. Frosted glass panels with alternating Muhammad / Allah red octagonal medallions
    const paneW = Math.max(0.1, panelSpan - postW * 0.85);
    const paneGeo = new THREE.PlaneGeometry(paneW, glassH);
    disposables.push(paneGeo);

    for (let i = 0; i < seg.panels; i++) {
      const cx = -len * 0.5 + (i + 0.5) * panelSpan;
      const isMuhammad =
        seg.startKind === 'muhammad' ? i % 2 === 0 : i % 2 === 1;
      const pane = new THREE.Mesh(paneGeo, isMuhammad ? glassMatM : glassMatA);
      pane.position.set(cx, glassCenterY, 0);
      pane.renderOrder = 3;
      segGroup.add(pane);
    }

    group.add(segGroup);
  }

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
