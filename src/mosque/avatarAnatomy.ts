/**
 * Parametric Anatomical Mesh Builders for Masjid 1000 Doa Procedural Avatars.
 *
 * Replaces radially-symmetric LatheGeometry tubes with true 3D human cross-sectional
 * anatomy (sloping trapezius, squared male pectorals / modest female chest drape,
 * lumbar S-curve, shoulder blades, deltoid-bicep-forearm taper, anatomical hips/glutes,
 * quadriceps/calf trouser drape, organic palm, and face-conforming male beard).
 */
import * as THREE from 'three';

/**
 * Helper to build an indexed BufferGeometry from a parametric surface fn(u, v) -> [x, y, z].
 * u in [0, 1] wraps around the circumference (theta = u * 2PI, where theta=0 is +X, PI/2 is +Z front, -PI/2 is -Z back).
 * v in [0, 1] goes from bottom to top.
 */
function buildParametricLoft(
  radialSegs: number,
  heightSegs: number,
  sample: (theta: number, v: number) => [number, number, number],
  uvRepeatX = 1,
  uvRepeatY = 1,
): THREE.BufferGeometry {
  const cols = radialSegs + 1;
  const rows = heightSegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);

  let pIdx = 0;
  let uvIdx = 0;
  for (let iy = 0; iy < rows; iy++) {
    const v = iy / heightSegs;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      const [x, y, z] = sample(theta, v);
      positions[pIdx++] = x;
      positions[pIdx++] = y;
      positions[pIdx++] = z;
      uvs[uvIdx++] = u * uvRepeatX;
      uvs[uvIdx++] = v * uvRepeatY;
    }
  }

  const indices: number[] = [];
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = (iy + 1) * cols + ix;
      const d = c + 1;
      // Outward-facing counter-clockwise winding when theta goes +X -> +Z -> -X -> -Z
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Anatomically sculpted human torso (mounted on Spine bone: y = -0.05m waist to y = 0.458m neck base).
 */
export function buildAnatomicalTorsoGeometry(options: {
  isFemale: boolean;
  isTelekung: boolean;
  radialSegs: number;
  heightSegs?: number;
}): THREE.BufferGeometry {
  const { isFemale, isTelekung, radialSegs, heightSegs = 22 } = options;
  const yMin = isTelekung ? -0.08 : -0.05;
  const yMax = 0.458;

  return buildParametricLoft(
    radialSegs,
    heightSegs,
    (theta, v) => {
      const y = THREE.MathUtils.lerp(yMin, yMax, v);
      const cosT = Math.cos(theta); // +X right, -X left
      const sinT = Math.sin(theta); // +Z front, -Z back
      const front = Math.max(0, sinT);
      const back = Math.max(0, -sinT);
      const absX = Math.abs(cosT);

      if (isTelekung) {
        // Flowing modest telekung cape over real shoulder structure
        const rx =
          v < 0.78
            ? THREE.MathUtils.lerp(0.255, 0.195, v / 0.78)
            : THREE.MathUtils.lerp(0.195, 0.082, smoothstep(0.78, 1.0, v));
        const rz =
          v < 0.78
            ? THREE.MathUtils.lerp(0.215, 0.155, v / 0.78)
            : THREE.MathUtils.lerp(0.155, 0.08, smoothstep(0.78, 1.0, v));
        const drapeFold = (1 - v) * (0.0055 * Math.sin(theta * 7) + 0.003 * Math.cos(theta * 11));
        return [cosT * (rx + drapeFold), y, sinT * (rz + drapeFold) - 0.006 * v];
      }

      // Base anatomical width (rx) and front-to-back depth (rz) along torso height v ∈ [0, 1]
      const waistRx = isFemale ? 0.144 : 0.168;
      const ribRx = isFemale ? 0.156 : 0.186;
      const shoulderRx = isFemale ? 0.188 : 0.222;
      const neckRx = isFemale ? 0.064 : 0.072;

      const waistRz = isFemale ? 0.106 : 0.118;
      const chestRz = isFemale ? 0.128 : 0.136;
      const shoulderRz = isFemale ? 0.108 : 0.12;
      const neckRz = isFemale ? 0.062 : 0.07;

      let rx: number;
      let rz: number;
      if (v < 0.22) {
        // Lower waist / hip transition
        const t = v / 0.22;
        rx = THREE.MathUtils.lerp(waistRx + (isFemale ? 0.016 : 0.008), waistRx, t);
        rz = THREE.MathUtils.lerp(waistRz + 0.008, waistRz, t);
      } else if (v < 0.68) {
        // Waist up through ribcage & chest
        const t = smoothstep(0.22, 0.68, v);
        rx = THREE.MathUtils.lerp(waistRx, ribRx, t);
        rz = THREE.MathUtils.lerp(waistRz, chestRz, t);
      } else if (v < 0.84) {
        // Broad shoulder / clavicle flare
        const t = smoothstep(0.68, 0.84, v);
        rx = THREE.MathUtils.lerp(ribRx, shoulderRx, t);
        rz = THREE.MathUtils.lerp(chestRz, shoulderRz, t);
      } else {
        // Graceful sloping trapezius into neck base
        const t = smoothstep(0.84, 1.0, v);
        rx = THREE.MathUtils.lerp(shoulderRx, neckRx, Math.pow(t, 0.82));
        rz = THREE.MathUtils.lerp(shoulderRz, neckRz, Math.pow(t, 0.9));
      }

      // Superellipse squaring across the chest & shoulders (human torsos are flatter front/back than an ellipse)
      const squareZone = Math.exp(-Math.pow((v - 0.68) / 0.28, 2));
      const p = THREE.MathUtils.lerp(1.95, isFemale ? 1.72 : 1.56, squareZone);
      const sx = Math.sign(cosT) * Math.pow(Math.abs(cosT), 2 / p);
      const sz = Math.sign(sinT) * Math.pow(Math.abs(sinT), 2 / p);

      let x = sx * rx;
      let z = sz * rz;

      // Anatomical front chest / pectoral (male) or modest upper-chest drape (female)
      if (isFemale) {
        const bustY = Math.exp(-Math.pow((v - 0.57) / 0.14, 2));
        const bustTwin = 0.65 + 0.35 * Math.exp(-Math.pow((absX - 0.44) / 0.28, 2));
        z += bustY * bustTwin * Math.pow(front, 1.6) * 0.022;
      } else {
        const pecY = Math.exp(-Math.pow((v - 0.66) / 0.14, 2));
        const pecBroad = 0.72 + 0.28 * Math.exp(-Math.pow((absX - 0.48) / 0.32, 2));
        z += pecY * pecBroad * Math.pow(front, 1.4) * 0.016;
      }

      // Natural anatomical spine S-curve: slight lumbar hollow in lower back, fuller upper back/scapulae
      const lumbarCurve = Math.exp(-Math.pow((v - 0.24) / 0.16, 2));
      z += lumbarCurve * Math.pow(back, 1.6) * 0.018; // pulls lower back slightly inward (+Z)

      const upperBack = Math.exp(-Math.pow((v - 0.7) / 0.16, 2));
      const scapula = Math.exp(-Math.pow((absX - 0.45) / 0.3, 2));
      z -= upperBack * scapula * Math.pow(back, 1.4) * 0.011;

      // Subtle central spine indentation on upper/mid back
      const spineGroove = Math.exp(-Math.pow(cosT / 0.14, 2)) * Math.exp(-Math.pow((v - 0.5) / 0.32, 2));
      z += spineGroove * Math.pow(back, 2.0) * 0.007;

      // Neck shifts slightly rearward as v -> 1 to align seamlessly with anatomical spine & neck
      z -= smoothstep(0.75, 1.0, v) * 0.012;

      // Subtle realistic vertical garment drape folds near waist/hem
      const foldMask = (1 - smoothstep(0.0, 0.55, v)) * 0.0032;
      const fold = foldMask * (Math.sin(theta * 6 + 0.4) + 0.5 * Math.cos(theta * 10));
      x += cosT * fold;
      z += sinT * fold;

      return [x, y, z];
    },
    2,
    1.5,
  );
}

/**
 * Anatomically sculpted arm / sleeve segment (upper arm with deltoid/bicep, or forearm with elbow/wrist taper).
 */
export function buildAnatomicalArmGeometry(options: {
  part: 'upper' | 'lower';
  sleeveWide: number;
  isFemale: boolean;
  radialSegs: number;
  heightSegs?: number;
}): THREE.BufferGeometry {
  const { part, sleeveWide, isFemale, radialSegs, heightSegs = 14 } = options;
  const gScale = isFemale ? 0.9 : 1.0;

  if (part === 'upper') {
    const yMin = -0.295;
    const yMax = 0.048;
    return buildParametricLoft(
      radialSegs,
      heightSegs,
      (theta, v) => {
        const y = THREE.MathUtils.lerp(yMin, yMax, v);
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Elbow (v=0) -> mid bicep/tricep (v=0.48) -> full deltoid cap (v=0.82) -> shoulder seam close (v=1.0)
        let r: number;
        if (v < 0.78) {
          r = THREE.MathUtils.lerp(0.051, 0.068, smoothstep(0.0, 0.78, v));
        } else {
          // Rounded deltoid shoulder dome closing smoothly into the torso socket
          const t = (v - 0.78) / 0.22;
          r = 0.068 * Math.sqrt(Math.max(0.02, 1 - t * t * 0.92));
        }

        // Bicep (+Z) and tricep (-Z) anatomical fullness around mid upper arm
        const midArm = Math.exp(-Math.pow((v - 0.48) / 0.24, 2));
        const rzBoost = midArm * 0.007 * gScale;
        const rx = r * sleeveWide * gScale * 0.96;
        const rz = (r * sleeveWide * gScale + rzBoost) * 1.04;

        // Subtle cloth sleeve crease near elbow
        const crease = Math.exp(-Math.pow((v - 0.12) / 0.1, 2)) * 0.002 * Math.sin(theta * 5);
        return [cosT * (rx + crease), y, sinT * (rz + crease)];
      },
      1,
      1,
    );
  }

  // Lower arm (Forearm: elbow y=+0.025 down to wrist cuff y=-0.245)
  const yMin = -0.245;
  const yMax = 0.025;
  return buildParametricLoft(
    radialSegs,
    heightSegs,
    (theta, v) => {
      const y = THREE.MathUtils.lerp(yMin, yMax, v);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Taper from wrist (v=0) up to fuller upper forearm muscle (v=0.72) and rounded elbow cap (v=1)
      let r: number;
      if (v < 0.72) {
        r = THREE.MathUtils.lerp(0.041, 0.055, smoothstep(0.0, 0.72, v));
      } else {
        const t = (v - 0.72) / 0.28;
        r = THREE.MathUtils.lerp(0.055, 0.049, t);
      }

      const rx = r * sleeveWide * gScale * 0.95;
      const rz = r * sleeveWide * gScale * 1.05;
      return [cosT * rx, y, sinT * rz];
    },
    1,
    1,
  );
}

/**
 * Anatomically sculpted lower garments: pelvis/trouser top, Baju Melayu songket samping,
 * Kurta tunic hem, Baju Kurung/Abaya/Thobe flowing skirt, or peplum over-tunic.
 */
export function buildAnatomicalLowerGarmentGeometry(options: {
  kind: 'pelvis' | 'samping' | 'kurta_hem' | 'skirt' | 'tunic' | 'telekung_tunic';
  isFemale: boolean;
  radialSegs: number;
  heightSegs?: number;
}): THREE.BufferGeometry {
  const { kind, isFemale, radialSegs, heightSegs = 18 } = options;

  let yMin = -0.15;
  let yMax = 0.1;
  let hemRx = 0.19;
  let hipRx = 0.195;
  let waistRx = 0.172;
  let hemRz = 0.14;
  let hipRz = 0.145;
  let waistRz = 0.125;
  let foldAmp = 0.004;
  let uvY = 1.2;

  if (kind === 'pelvis') {
    yMin = -0.15;
    yMax = 0.11;
    waistRx = isFemale ? 0.156 : 0.172;
    hipRx = isFemale ? 0.198 : 0.188;
    hemRx = isFemale ? 0.194 : 0.184;
    waistRz = isFemale ? 0.114 : 0.124;
    hipRz = isFemale ? 0.142 : 0.136;
    hemRz = isFemale ? 0.138 : 0.132;
    foldAmp = 0.002;
    uvY = 0.8;
  } else if (kind === 'samping') {
    yMin = -0.37;
    yMax = 0.085;
    waistRx = 0.184;
    hipRx = 0.205;
    hemRx = 0.214;
    waistRz = 0.136;
    hipRz = 0.152;
    hemRz = 0.16;
    foldAmp = 0.0055;
    uvY = 1.4;
  } else if (kind === 'kurta_hem') {
    yMin = -0.35;
    yMax = 0.09;
    waistRx = 0.18;
    hipRx = 0.202;
    hemRx = 0.214;
    waistRz = 0.132;
    hipRz = 0.148;
    hemRz = 0.158;
    foldAmp = 0.006;
    uvY = 1.3;
  } else if (kind === 'tunic' || kind === 'telekung_tunic') {
    yMin = kind === 'telekung_tunic' ? -0.46 : -0.37;
    yMax = 0.1;
    waistRx = isFemale ? 0.165 : 0.178;
    hipRx = isFemale ? 0.208 : 0.198;
    hemRx = kind === 'telekung_tunic' ? 0.242 : 0.226;
    waistRz = isFemale ? 0.124 : 0.132;
    hipRz = isFemale ? 0.156 : 0.148;
    hemRz = kind === 'telekung_tunic' ? 0.195 : 0.176;
    foldAmp = 0.0075;
    uvY = 1.5;
  } else if (kind === 'skirt') {
    yMin = -0.83;
    yMax = 0.095;
    waistRx = isFemale ? 0.158 : 0.174;
    hipRx = isFemale ? 0.202 : 0.192;
    hemRx = isFemale ? 0.252 : 0.236;
    waistRz = isFemale ? 0.118 : 0.13;
    hipRz = isFemale ? 0.152 : 0.144;
    hemRz = isFemale ? 0.206 : 0.192;
    foldAmp = 0.011;
    uvY = 2.4;
  }

  return buildParametricLoft(
    radialSegs,
    heightSegs,
    (theta, v) => {
      const y = THREE.MathUtils.lerp(yMin, yMax, v);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const back = Math.max(0, -sinT);

      // Hip fullness sits near v = 0.72..0.82 depending on garment length
      const hipV = kind === 'skirt' ? 0.82 : kind === 'pelvis' ? 0.45 : 0.68;
      let rx: number;
      let rz: number;
      if (v < hipV) {
        const t = smoothstep(0.0, hipV, v);
        rx = THREE.MathUtils.lerp(hemRx, hipRx, t);
        rz = THREE.MathUtils.lerp(hemRz, hipRz, t);
      } else {
        const t = smoothstep(hipV, 1.0, v);
        rx = THREE.MathUtils.lerp(hipRx, waistRx, t);
        rz = THREE.MathUtils.lerp(hipRz, waistRz, t);
      }

      // Natural anatomical glute/seat fullness at back (-Z) around hip level
      const seatZone = Math.exp(-Math.pow((v - hipV) / 0.2, 2));
      const seatBump = seatZone * Math.pow(back, 1.5) * (isFemale ? 0.022 : 0.014);

      // Realistic hanging vertical fabric drape pleats growing toward hem (v -> 0)
      const drapeWeight = Math.pow(1 - v, 1.25);
      const drape =
        drapeWeight *
        foldAmp *
        (Math.sin(theta * 6 + 0.3) + 0.55 * Math.sin(theta * 11 - 0.5));

      const x = cosT * (rx + drape);
      const z = sinT * (rz + drape) - seatBump;
      return [x, y, z];
    },
    2,
    uvY,
  );
}

/**
 * Anatomically sculpted leg / trouser segment (thigh with quadriceps/hamstring, shin with knee & calf curve).
 */
export function buildAnatomicalLegGeometry(options: {
  part: 'thigh' | 'shin';
  isFemale: boolean;
  radialSegs: number;
  heightSegs?: number;
}): THREE.BufferGeometry {
  const { part, isFemale, radialSegs, heightSegs = 14 } = options;

  if (part === 'thigh') {
    const yMin = -0.435;
    const yMax = 0.025;
    return buildParametricLoft(
      radialSegs,
      heightSegs,
      (theta, v) => {
        const y = THREE.MathUtils.lerp(yMin, yMax, v);
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const front = Math.max(0, sinT);
        const back = Math.max(0, -sinT);

        // Knee (v=0) up to full upper thigh (v=1)
        const baseR = THREE.MathUtils.lerp(0.072, isFemale ? 0.105 : 0.106, smoothstep(0.0, 0.92, v));
        // Quadriceps curve in front (+Z) and hamstring fullness in back (-Z)
        const quad = Math.exp(-Math.pow((v - 0.52) / 0.3, 2)) * Math.pow(front, 1.5) * 0.01;
        const ham = Math.exp(-Math.pow((v - 0.68) / 0.25, 2)) * Math.pow(back, 1.5) * 0.008;

        const rx = baseR * 0.98;
        const rz = baseR * 1.05;
        return [cosT * rx, y, sinT * rz + quad - ham];
      },
      1,
      1.2,
    );
  }

  // Shin (ankle y=-0.405 up to knee cap y=+0.03)
  const yMin = -0.405;
  const yMax = 0.03;
  return buildParametricLoft(
    radialSegs,
    heightSegs,
    (theta, v) => {
      const y = THREE.MathUtils.lerp(yMin, yMax, v);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const front = Math.max(0, sinT);
      const back = Math.max(0, -sinT);

      // Tailored trouser ankle cuff (v=0) -> calf fullness (v=0.65) -> knee joint (v=1)
      const baseR = THREE.MathUtils.lerp(0.064, 0.075, smoothstep(0.0, 0.85, v));
      const calf = Math.exp(-Math.pow((v - 0.64) / 0.22, 2)) * Math.pow(back, 1.5) * 0.013;
      const kneeCap = Math.exp(-Math.pow((v - 0.94) / 0.12, 2)) * Math.pow(front, 1.6) * 0.006;

      return [cosT * baseR * 0.96, y, sinT * baseR * 1.04 + kneeCap - calf];
    },
    1,
    1.2,
  );
}

/**
 * Anatomically sculpted human neck with trapezius base flare and sternocleidomastoid contour.
 */
export function buildAnatomicalNeckGeometry(isFemale: boolean, radialSegs: number): THREE.BufferGeometry {
  const yMin = -0.025;
  const yMax = 0.108;
  const baseR = isFemale ? 0.051 : 0.059;

  return buildParametricLoft(
    radialSegs,
    10,
    (theta, v) => {
      const y = THREE.MathUtils.lerp(yMin, yMax, v);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Smooth flare at base (v -> 0) into trapezius/collarbone, slight narrow waist mid-neck, gentle flare at skull base
      const baseFlare = Math.pow(1 - smoothstep(0.0, 0.42, v), 1.6) * 0.018;
      const skullFlare = smoothstep(0.75, 1.0, v) * 0.005;
      const rx = baseR + baseFlare * 1.15 + skullFlare;
      const rz = (baseR + baseFlare * 0.85 + skullFlare) * 1.04;

      // Natural slight forward neck posture
      const zShift = -0.015 + v * 0.006;
      return [cosT * rx, y, sinT * rz + zShift];
    },
    1,
    1,
  );
}

/**
 * Organic rounded human palm (replaces blocky BoxGeometry).
 */
export function buildSculptedPalmGeometry(): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(1, 12, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    // Taper slightly toward wrist (+Y) and flatten front/back (Z)
    const wristTaper = ny > 0 ? 1 - ny * 0.18 : 1 - Math.abs(ny) * 0.08;
    const x = nx * 0.036 * wristTaper;
    const y = ny * 0.041;
    // Slight hollow on inner palm (+Z) and rounded back of hand (-Z)
    const hollow = nz > 0 ? -0.002 * Math.exp(-(nx * nx + ny * ny) * 2.5) : 0;
    const z = nz * 0.015 + hollow;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a clean, face-conforming trimmed beard & moustache shell directly on top of
 * the sculpted male head surface so it never floats or clips through the cheeks.
 */
export function buildConformingBeardGeometry(headGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = headGeo.attributes.position;
  const norm = headGeo.attributes.normal;
  const index = headGeo.index;
  if (!index) return new THREE.BufferGeometry();

  const outPositions: number[] = [];
  const outNormals: number[] = [];
  const outIndices: number[] = [];
  const vertMap = new Map<number, number>();

  const isBeardVertex = (x: number, y: number, z: number): boolean => {
    // Chin & jawline beard region (below mouth y≈0.065, wrapping along lower jaw to sideburns)
    const inJawline =
      z > 0.008 &&
      y >= 0.012 &&
      y <= 0.095 &&
      y <= 0.056 + Math.abs(x) * 0.42 &&
      // Leave mouth opening clear
      !(Math.abs(x) < 0.022 && y > 0.054 && y < 0.072);

    // Neat upper-lip moustache band
    const inMoustache =
      z > 0.064 &&
      Math.abs(x) <= 0.026 &&
      y >= 0.071 &&
      y <= 0.083 - Math.abs(x) * 0.14;

    return inJawline || inMoustache;
  };

  const addVertex = (origIdx: number): number => {
    const existing = vertMap.get(origIdx);
    if (existing !== undefined) return existing;
    const x = pos.getX(origIdx);
    const y = pos.getY(origIdx);
    const z = pos.getZ(origIdx);
    const nx = norm.getX(origIdx);
    const ny = norm.getY(origIdx);
    const nz = norm.getZ(origIdx);
    // Offset slightly outward (+2.2mm) so beard sits cleanly on skin surface
    const offset = 0.0022;
    const newIdx = outPositions.length / 3;
    outPositions.push(x + nx * offset, y + ny * offset, z + nz * offset);
    outNormals.push(nx, ny, nz);
    vertMap.set(origIdx, newIdx);
    return newIdx;
  };

  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    const okA = isBeardVertex(pos.getX(a), pos.getY(a), pos.getZ(a));
    const okB = isBeardVertex(pos.getX(b), pos.getY(b), pos.getZ(b));
    const okC = isBeardVertex(pos.getX(c), pos.getY(c), pos.getZ(c));
    if (okA && okB && okC) {
      outIndices.push(addVertex(a), addVertex(b), addVertex(c));
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(outPositions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNormals, 3));
  geo.setIndex(outIndices);
  geo.computeVertexNormals();
  return geo;
}
