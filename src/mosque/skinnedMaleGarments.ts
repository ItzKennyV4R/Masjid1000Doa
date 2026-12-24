/**
 * Anatomically tailored, real-time SkinnedMesh garments for the rigged male GLB (boy.glb).
 *
 * Every garment is authored directly in boy.glb's bind-pose coordinate space and bound to
 * boy.glb's exact THREE.Skeleton with smooth multi-bone weights across Hips, Spine,
 * Shoulders, Arms, Forearms, Thighs, Shins, and Feet.
 *
 * Result:
 *  - Natural adult Malay male proportions matching the reference portraits
 *  - Seamless shoulders, elbows, wrists, waist, and knees (zero ball-joint spheres or gaps)
 *  - Baju Melayu Cekak Musang (with gold buttons, chest pocket, folded Sampin Songket,
 *    straight tailored trousers) and ankle-length flowing Jubah (with Mandarin collar & placket)
 *  - Smooth leg/arm deformation during walking.fbx and all prayer/greeting emotes
 *  - Anatomically sculpted barefoot feet seated flat on the floor (y = 0)
 */
import * as THREE from 'three';
import { OutfitId } from './config';

interface BoneMap {
  hips: number;
  spine: number;
  spine1: number;
  spine2: number;
  neck: number;
  lShoulder: number;
  lArm: number;
  lForeArm: number;
  lHand: number;
  rShoulder: number;
  rArm: number;
  rForeArm: number;
  rHand: number;
  lUpLeg: number;
  lLeg: number;
  lFoot: number;
  lToe: number;
  rUpLeg: number;
  rLeg: number;
  rFoot: number;
  rToe: number;
}

interface JointPositions {
  hips: THREE.Vector3;
  spine: THREE.Vector3;
  spine1: THREE.Vector3;
  spine2: THREE.Vector3;
  neck: THREE.Vector3;
  lShoulder: THREE.Vector3;
  lArm: THREE.Vector3;
  lForeArm: THREE.Vector3;
  lHand: THREE.Vector3;
  rShoulder: THREE.Vector3;
  rArm: THREE.Vector3;
  rForeArm: THREE.Vector3;
  rHand: THREE.Vector3;
  lUpLeg: THREE.Vector3;
  lLeg: THREE.Vector3;
  lFoot: THREE.Vector3;
  rUpLeg: THREE.Vector3;
  rLeg: THREE.Vector3;
  rFoot: THREE.Vector3;
}

export interface SkinnedMaleOutfitMaterials {
  primaryCloth: THREE.Material;
  secondaryCloth: THREE.Material;
  songket: THREE.Material;
  gold: THREE.Material;
  skin: THREE.Material;
  sock: THREE.Material;
}

type WeightEntry = [number, number];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function normalizeWeights(entries: WeightEntry[]): { indices: [number, number, number, number]; weights: [number, number, number, number] } {
  const filtered = entries
    .filter(([idx, w]) => idx >= 0 && w > 1e-4)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  if (filtered.length === 0) {
    return { indices: [0, 0, 0, 0], weights: [1, 0, 0, 0] };
  }

  let sum = 0;
  for (const [, w] of filtered) sum += w;
  const inv = sum > 1e-6 ? 1 / sum : 1;

  const indices: [number, number, number, number] = [0, 0, 0, 0];
  const weights: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < filtered.length; i++) {
    indices[i] = filtered[i][0];
    weights[i] = filtered[i][1] * inv;
  }
  return { indices, weights };
}

function findBoneIndex(skeleton: THREE.Skeleton, pattern: RegExp, exclude?: RegExp): number {
  return skeleton.bones.findIndex((b) => {
    const nm = b.name || '';
    return pattern.test(nm) && (!exclude || !exclude.test(nm));
  });
}

function extractBindPos(skeleton: THREE.Skeleton, index: number, fallback: THREE.Vector3): THREE.Vector3 {
  if (index < 0 || index >= skeleton.boneInverses.length) return fallback.clone();
  const inv = skeleton.boneInverses[index];
  const mat = new THREE.Matrix4().copy(inv).invert();
  return new THREE.Vector3().setFromMatrixPosition(mat);
}

function resolveSkeleton(skeleton: THREE.Skeleton): { bones: BoneMap; pos: JointPositions } | null {
  const hips = findBoneIndex(skeleton, /hips/i);
  const spine = findBoneIndex(skeleton, /^spine(_|\d|$)/i, /spine1|spine2/i);
  const spine1 = findBoneIndex(skeleton, /spine1/i);
  const spine2 = findBoneIndex(skeleton, /spine2/i);
  const neck = findBoneIndex(skeleton, /neck/i);
  const lShoulder = findBoneIndex(skeleton, /leftshoulder/i);
  const lArm = findBoneIndex(skeleton, /leftarm/i, /forearm|shoulder/i);
  const lForeArm = findBoneIndex(skeleton, /leftforearm/i);
  const lHand = findBoneIndex(skeleton, /lefthand(_|\d|$)/i, /thumb|index|middle|ring|pinky/i);
  const rShoulder = findBoneIndex(skeleton, /rightshoulder/i);
  const rArm = findBoneIndex(skeleton, /rightarm/i, /forearm|shoulder/i);
  const rForeArm = findBoneIndex(skeleton, /rightforearm/i);
  const rHand = findBoneIndex(skeleton, /righthand(_|\d|$)/i, /thumb|index|middle|ring|pinky/i);
  const lUpLeg = findBoneIndex(skeleton, /leftupleg/i);
  const lLeg = findBoneIndex(skeleton, /leftleg/i, /upleg/i);
  const lFoot = findBoneIndex(skeleton, /leftfoot/i);
  const lToe = findBoneIndex(skeleton, /lefttoebase/i);
  const rUpLeg = findBoneIndex(skeleton, /rightupleg/i);
  const rLeg = findBoneIndex(skeleton, /rightleg/i, /upleg/i);
  const rFoot = findBoneIndex(skeleton, /rightfoot/i);
  const rToe = findBoneIndex(skeleton, /righttoebase/i);

  if (hips < 0 || spine < 0 || lArm < 0 || rArm < 0 || lUpLeg < 0 || rUpLeg < 0) {
    return null;
  }

  const bones: BoneMap = {
    hips,
    spine,
    spine1: spine1 >= 0 ? spine1 : spine,
    spine2: spine2 >= 0 ? spine2 : spine1 >= 0 ? spine1 : spine,
    neck: neck >= 0 ? neck : spine2 >= 0 ? spine2 : spine,
    lShoulder: lShoulder >= 0 ? lShoulder : spine2,
    lArm,
    lForeArm: lForeArm >= 0 ? lForeArm : lArm,
    lHand: lHand >= 0 ? lHand : lForeArm >= 0 ? lForeArm : lArm,
    rShoulder: rShoulder >= 0 ? rShoulder : spine2,
    rArm,
    rForeArm: rForeArm >= 0 ? rForeArm : rArm,
    rHand: rHand >= 0 ? rHand : rForeArm >= 0 ? rForeArm : rArm,
    lUpLeg,
    lLeg: lLeg >= 0 ? lLeg : lUpLeg,
    lFoot: lFoot >= 0 ? lFoot : lLeg >= 0 ? lLeg : lUpLeg,
    lToe: lToe >= 0 ? lToe : lFoot >= 0 ? lFoot : lLeg,
    rUpLeg,
    rLeg: rLeg >= 0 ? rLeg : rUpLeg,
    rFoot: rFoot >= 0 ? rFoot : rLeg >= 0 ? rLeg : rUpLeg,
    rToe: rToe >= 0 ? rToe : rFoot >= 0 ? rFoot : rLeg,
  };

  const pos: JointPositions = {
    hips: extractBindPos(skeleton, bones.hips, new THREE.Vector3(0, 0.967, 0.007)),
    spine: extractBindPos(skeleton, bones.spine, new THREE.Vector3(0, 1.089, -0.002)),
    spine1: extractBindPos(skeleton, bones.spine1, new THREE.Vector3(0, 1.231, -0.011)),
    spine2: extractBindPos(skeleton, bones.spine2, new THREE.Vector3(0, 1.393, -0.023)),
    neck: extractBindPos(skeleton, bones.neck, new THREE.Vector3(0, 1.576, -0.035)),
    lShoulder: extractBindPos(skeleton, bones.lShoulder, new THREE.Vector3(0.055, 1.534, -0.035)),
    lArm: extractBindPos(skeleton, bones.lArm, new THREE.Vector3(0.165, 1.457, -0.034)),
    lForeArm: extractBindPos(skeleton, bones.lForeArm, new THREE.Vector3(0.276, 1.212, -0.033)),
    lHand: extractBindPos(skeleton, bones.lHand, new THREE.Vector3(0.353, 1.022, 0.033)),
    rShoulder: extractBindPos(skeleton, bones.rShoulder, new THREE.Vector3(-0.055, 1.534, -0.036)),
    rArm: extractBindPos(skeleton, bones.rArm, new THREE.Vector3(-0.165, 1.457, -0.036)),
    rForeArm: extractBindPos(skeleton, bones.rForeArm, new THREE.Vector3(-0.276, 1.212, -0.034)),
    rHand: extractBindPos(skeleton, bones.rHand, new THREE.Vector3(-0.353, 1.022, 0.034)),
    lUpLeg: extractBindPos(skeleton, bones.lUpLeg, new THREE.Vector3(0.106, 0.899, 0.012)),
    lLeg: extractBindPos(skeleton, bones.lLeg, new THREE.Vector3(0.126, 0.504, -0.011)),
    lFoot: extractBindPos(skeleton, bones.lFoot, new THREE.Vector3(0.152, 0.138, -0.046)),
    rUpLeg: extractBindPos(skeleton, bones.rUpLeg, new THREE.Vector3(-0.106, 0.899, 0.013)),
    rLeg: extractBindPos(skeleton, bones.rLeg, new THREE.Vector3(-0.126, 0.504, -0.013)),
    rFoot: extractBindPos(skeleton, bones.rFoot, new THREE.Vector3(-0.152, 0.138, -0.044)),
  };

  return { bones, pos };
}

interface LoftRing {
  y: number;
  cx?: number;
  cz: number;
  rx: number;
  rzFront: number;
  rzBack: number;
  /** Slight superellipse squareness (>0 gives broader chest/shoulders) */
  squareness?: number;
  /** Subtle vertical cloth fold amplitude */
  foldAmp?: number;
  foldFreq?: number;
  v: number;
}

function buildSkinnedVerticalLoft(
  rings: LoftRing[],
  radialSegs: number,
  weightFn: (x: number, y: number, z: number, angle: number) => WeightEntry[],
  capTop = false,
  capBottom = false,
): THREE.BufferGeometry {
  const rowStride = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const cx = ring.cx ?? 0;
    const sq = ring.squareness ?? 0;
    const foldAmp = ring.foldAmp ?? 0;
    const foldFreq = ring.foldFreq ?? 7;

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // +Z is front (sinT > 0), -Z is back (sinT < 0)
      const rz = sinT >= 0 ? ring.rzFront : ring.rzBack;
      const fold = foldAmp > 0 ? Math.sin(theta * foldFreq + ring.y * 2.5) * foldAmp : 0;
      const sqBoost = 1 + sq * Math.pow(Math.sin(2 * theta), 2);

      const x = cx + cosT * (ring.rx * sqBoost + fold);
      const z = ring.cz + sinT * (rz * sqBoost + fold);
      const y = ring.y;

      positions.push(x, y, z);
      uvs.push(u, ring.v);

      const nw = normalizeWeights(weightFn(x, y, z, theta));
      skinIndices.push(...nw.indices);
      skinWeights.push(...nw.weights);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    const rowA = r * rowStride;
    const rowB = (r + 1) * rowStride;
    for (let s = 0; s < radialSegs; s++) {
      const a = rowA + s;
      const b = rowA + s + 1;
      const c = rowB + s;
      const d = rowB + s + 1;
      // Rings ordered bottom -> top; outward normals
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capBottom && rings.length > 0) {
    const ring = rings[0];
    const centerIdx = positions.length / 3;
    const cx = ring.cx ?? 0;
    positions.push(cx, ring.y, ring.cz);
    uvs.push(0.5, 0);
    const nw = normalizeWeights(weightFn(cx, ring.y, ring.cz, 0));
    skinIndices.push(...nw.indices);
    skinWeights.push(...nw.weights);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, s, s + 1);
    }
  }

  if (capTop && rings.length > 0) {
    const last = rings.length - 1;
    const ring = rings[last];
    const centerIdx = positions.length / 3;
    const cx = ring.cx ?? 0;
    positions.push(cx, ring.y, ring.cz);
    uvs.push(0.5, 1);
    const nw = normalizeWeights(weightFn(cx, ring.y, ring.cz, 0));
    skinIndices.push(...nw.indices);
    skinWeights.push(...nw.weights);
    const rowStart = last * rowStride;
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, rowStart + s + 1, rowStart + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface TubeSample {
  center: THREE.Vector3;
  rx: number;
  rz: number;
  v: number;
  weights: WeightEntry[];
}

function buildSkinnedTube(samples: TubeSample[], radialSegs: number, capStart = false, capEnd = false): THREE.BufferGeometry {
  const rowStride = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  // Compute stable parallel-transport frames along the limb centerline
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[Math.max(0, i - 1)].center;
    const next = samples[Math.min(samples.length - 1, i + 1)].center;
    tangents.push(new THREE.Vector3().subVectors(next, prev).normalize());
  }

  const refFront = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i < samples.length; i++) {
    const samp = samples[i];
    const t = tangents[i];
    const side = new THREE.Vector3().crossVectors(refFront, t);
    if (side.lengthSq() < 1e-5) side.set(1, 0, 0);
    else side.normalize();
    const front = new THREE.Vector3().crossVectors(t, side).normalize();
    const nw = normalizeWeights(samp.weights);

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const px = samp.center.x + side.x * cosT * samp.rx + front.x * sinT * samp.rz;
      const py = samp.center.y + side.y * cosT * samp.rx + front.y * sinT * samp.rz;
      const pz = samp.center.z + side.z * cosT * samp.rx + front.z * sinT * samp.rz;

      positions.push(px, py, pz);
      uvs.push(u, samp.v);
      skinIndices.push(...nw.indices);
      skinWeights.push(...nw.weights);
    }
  }

  for (let i = 0; i < samples.length - 1; i++) {
    const rowA = i * rowStride;
    const rowB = (i + 1) * rowStride;
    for (let s = 0; s < radialSegs; s++) {
      const a = rowA + s;
      const b = rowA + s + 1;
      const c = rowB + s;
      const d = rowB + s + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  if (capStart && samples.length > 0) {
    const samp = samples[0];
    const cIdx = positions.length / 3;
    positions.push(samp.center.x, samp.center.y, samp.center.z);
    uvs.push(0.5, 0);
    const nw = normalizeWeights(samp.weights);
    skinIndices.push(...nw.indices);
    skinWeights.push(...nw.weights);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(cIdx, s + 1, s);
    }
  }

  if (capEnd && samples.length > 0) {
    const last = samples.length - 1;
    const samp = samples[last];
    const cIdx = positions.length / 3;
    positions.push(samp.center.x, samp.center.y, samp.center.z);
    uvs.push(0.5, 1);
    const nw = normalizeWeights(samp.weights);
    skinIndices.push(...nw.indices);
    skinWeights.push(...nw.weights);
    const rowStart = last * rowStride;
    for (let s = 0; s < radialSegs; s++) {
      indices.push(cIdx, rowStart + s, rowStart + s + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createRigidSkinnedPatch(
  baseGeo: THREE.BufferGeometry,
  offset: THREE.Vector3,
  weights: WeightEntry[],
): THREE.BufferGeometry {
  const geo = baseGeo.clone();
  geo.translate(offset.x, offset.y, offset.z);
  const count = geo.attributes.position.count;
  const nw = normalizeWeights(weights);
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    si[i * 4] = nw.indices[0];
    si[i * 4 + 1] = nw.indices[1];
    si[i * 4 + 2] = nw.indices[2];
    si[i * 4 + 3] = nw.indices[3];
    sw[i * 4] = nw.weights[0];
    sw[i * 4 + 1] = nw.weights[1];
    sw[i * 4 + 2] = nw.weights[2];
    sw[i * 4 + 3] = nw.weights[3];
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return geo;
}

function makeBoundMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  skeleton: THREE.Skeleton,
  bindMatrix: THREE.Matrix4,
): THREE.SkinnedMesh {
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(skeleton, bindMatrix);
  return mesh;
}

function buildSleeveSamples(
  shoulderPos: THREE.Vector3,
  armPos: THREE.Vector3,
  foreArmPos: THREE.Vector3,
  handPos: THREE.Vector3,
  spine2Idx: number,
  shoulderIdx: number,
  armIdx: number,
  foreArmIdx: number,
  handIdx: number,
  isJubah: boolean,
): TubeSample[] {
  // Start slightly inside the torso shoulder so the sleeve blends seamlessly into the shirt
  const shoulderBridge = shoulderPos.clone().lerp(armPos, 0.52);
  shoulderBridge.y -= 0.015;
  const wristStop = foreArmPos.clone().lerp(handPos, 0.96);

  const rMult = isJubah ? 1.07 : 1.0;

  return [
    {
      center: shoulderBridge,
      rx: 0.072 * rMult,
      rz: 0.078 * rMult,
      v: 0.0,
      weights: [
        [spine2Idx, 0.55],
        [shoulderIdx, 0.35],
        [armIdx, 0.1],
      ],
    },
    {
      center: armPos.clone().lerp(shoulderBridge, 0.2),
      rx: 0.068 * rMult,
      rz: 0.074 * rMult,
      v: 0.12,
      weights: [
        [spine2Idx, 0.22],
        [shoulderIdx, 0.38],
        [armIdx, 0.4],
      ],
    },
    {
      center: armPos.clone().lerp(foreArmPos, 0.14),
      rx: 0.064 * rMult,
      rz: 0.066 * rMult,
      v: 0.24,
      weights: [
        [shoulderIdx, 0.15],
        [armIdx, 0.85],
      ],
    },
    {
      center: armPos.clone().lerp(foreArmPos, 0.48),
      rx: 0.059 * rMult,
      rz: 0.060 * rMult,
      v: 0.42,
      weights: [[armIdx, 1.0]],
    },
    {
      center: armPos.clone().lerp(foreArmPos, 0.82),
      rx: 0.055 * rMult,
      rz: 0.056 * rMult,
      v: 0.56,
      weights: [
        [armIdx, 0.72],
        [foreArmIdx, 0.28],
      ],
    },
    {
      center: foreArmPos.clone(),
      rx: 0.053 * rMult,
      rz: 0.054 * rMult,
      v: 0.64,
      weights: [
        [armIdx, 0.42],
        [foreArmIdx, 0.58],
      ],
    },
    {
      center: foreArmPos.clone().lerp(wristStop, 0.25),
      rx: 0.051 * rMult,
      rz: 0.052 * rMult,
      v: 0.74,
      weights: [
        [armIdx, 0.12],
        [foreArmIdx, 0.88],
      ],
    },
    {
      center: foreArmPos.clone().lerp(wristStop, 0.65),
      rx: 0.047 * rMult,
      rz: 0.047 * rMult,
      v: 0.88,
      weights: [[foreArmIdx, 1.0]],
    },
    {
      center: wristStop,
      rx: 0.044 * rMult,
      rz: 0.044 * rMult,
      v: 1.0,
      weights: [
        [foreArmIdx, 0.78],
        [handIdx, 0.22],
      ],
    },
  ];
}

function buildTrouserLegSamples(
  upLegPos: THREE.Vector3,
  legPos: THREE.Vector3,
  footPos: THREE.Vector3,
  hipsIdx: number,
  upLegIdx: number,
  legIdx: number,
  footIdx: number,
): TubeSample[] {
  const hipTop = upLegPos.clone();
  hipTop.y += 0.065;
  const ankleStop = legPos.clone().lerp(footPos, 0.96);

  return [
    {
      center: hipTop,
      rx: 0.098,
      rz: 0.104,
      v: 0.0,
      weights: [
        [hipsIdx, 0.7],
        [upLegIdx, 0.3],
      ],
    },
    {
      center: upLegPos.clone(),
      rx: 0.094,
      rz: 0.100,
      v: 0.1,
      weights: [
        [hipsIdx, 0.3],
        [upLegIdx, 0.7],
      ],
    },
    {
      center: upLegPos.clone().lerp(legPos, 0.32),
      rx: 0.086,
      rz: 0.090,
      v: 0.28,
      weights: [[upLegIdx, 1.0]],
    },
    {
      center: upLegPos.clone().lerp(legPos, 0.72),
      rx: 0.077,
      rz: 0.080,
      v: 0.45,
      weights: [
        [upLegIdx, 0.8],
        [legIdx, 0.2],
      ],
    },
    {
      center: legPos.clone(),
      rx: 0.074,
      rz: 0.076,
      v: 0.56,
      weights: [
        [upLegIdx, 0.45],
        [legIdx, 0.55],
      ],
    },
    {
      center: legPos.clone().lerp(ankleStop, 0.32),
      rx: 0.071,
      rz: 0.073,
      v: 0.72,
      weights: [
        [upLegIdx, 0.12],
        [legIdx, 0.88],
      ],
    },
    {
      center: legPos.clone().lerp(ankleStop, 0.72),
      rx: 0.066,
      rz: 0.067,
      v: 0.88,
      weights: [[legIdx, 1.0]],
    },
    {
      center: ankleStop,
      rx: 0.062,
      rz: 0.063,
      v: 1.0,
      weights: [
        [legIdx, 0.85],
        [footIdx, 0.15],
      ],
    },
  ];
}

function buildBareFootGeometry(
  footPos: THREE.Vector3,
  sideSign: number,
  legIdx: number,
  footIdx: number,
  toeIdx: number,
): THREE.BufferGeometry {
  // Anatomically sculpted barefoot mesh seated flat on y = 0.002
  const cx = footPos.x;
  const ankleZ = footPos.z;

  // Build ankle-to-heel vertical cuff + sculpted foot profile along Z (heel -> toes)
  const zRings = [
    { z: ankleZ - 0.048, yBot: 0.012, yTop: 0.056, rx: 0.032, v: 0.0, footW: 0.92, toeW: 0.0 },
    { z: ankleZ - 0.025, yBot: 0.002, yTop: 0.098, rx: 0.037, v: 0.18, footW: 0.82, toeW: 0.0 },
    { z: ankleZ + 0.005, yBot: 0.002, yTop: 0.155, rx: 0.040, v: 0.32, footW: 0.55, toeW: 0.0 },
    { z: ankleZ + 0.048, yBot: 0.006, yTop: 0.062, rx: 0.041, v: 0.52, footW: 0.88, toeW: 0.12 },
    { z: ankleZ + 0.105, yBot: 0.002, yTop: 0.044, rx: 0.045, v: 0.74, footW: 0.55, toeW: 0.45 },
    { z: ankleZ + 0.150, yBot: 0.002, yTop: 0.031, rx: 0.044, v: 0.9, footW: 0.18, toeW: 0.82 },
    { z: ankleZ + 0.174, yBot: 0.006, yTop: 0.021, rx: 0.030, v: 1.0, footW: 0.05, toeW: 0.95 },
  ];

  const radialSegs = 14;
  const rowStride = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < zRings.length; r++) {
    const zr = zRings[r];
    const cy = (zr.yBot + zr.yTop) * 0.5;
    const ry = (zr.yTop - zr.yBot) * 0.5;

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Flatten bottom of sole cleanly against the mosque carpet
      const flatSin = sinT < 0 ? Math.max(-0.92, sinT * 1.08) : sinT;
      // Subtle big-toe medial fullness
      const medialShift = r >= 4 ? -sideSign * 0.005 : 0;
      const x = cx + medialShift + cosT * zr.rx;
      const y = Math.max(0.002, cy + flatSin * ry);
      const z = zr.z;

      positions.push(x, y, z);
      uvs.push(u, zr.v);

      const legW = r === 2 && sinT > 0.3 ? 0.55 : r <= 2 && y > 0.09 ? 0.35 : 0.0;
      const nw = normalizeWeights([
        [legIdx, legW],
        [footIdx, Math.max(0, zr.footW - legW)],
        [toeIdx, zr.toeW],
      ]);
      skinIndices.push(...nw.indices);
      skinWeights.push(...nw.weights);
    }
  }

  for (let r = 0; r < zRings.length - 1; r++) {
    const rowA = r * rowStride;
    const rowB = (r + 1) * rowStride;
    for (let s = 0; s < radialSegs; s++) {
      const a = rowA + s;
      const b = rowA + s + 1;
      const c = rowB + s;
      const d = rowB + s + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Cap heel (start) and toe tip (end)
  const heelCenterIdx = positions.length / 3;
  const first = zRings[0];
  positions.push(cx, (first.yBot + first.yTop) * 0.5, first.z - 0.008);
  uvs.push(0.5, 0);
  const nwHeel = normalizeWeights([[footIdx, 1]]);
  skinIndices.push(...nwHeel.indices);
  skinWeights.push(...nwHeel.weights);
  for (let s = 0; s < radialSegs; s++) {
    indices.push(heelCenterIdx, s, s + 1);
  }

  const toeCenterIdx = positions.length / 3;
  const last = zRings[zRings.length - 1];
  positions.push(cx - sideSign * 0.005, (last.yBot + last.yTop) * 0.5, last.z + 0.008);
  uvs.push(0.5, 1);
  const nwToe = normalizeWeights([[toeIdx, 1]]);
  skinIndices.push(...nwToe.indices);
  skinWeights.push(...nwToe.weights);
  const lastRow = (zRings.length - 1) * rowStride;
  for (let s = 0; s < radialSegs; s++) {
    indices.push(toeCenterIdx, lastRow + s + 1, lastRow + s);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds all real-time SkinnedMesh garment pieces for the rigged male GLB.
 * Returns null if the GLB skeleton does not contain standard humanoid bones.
 */
export function buildSkinnedMaleOutfitMeshes(
  baseSkinnedMesh: THREE.SkinnedMesh,
  outfit: OutfitId,
  materials: SkinnedMaleOutfitMaterials,
  isOutdoors: boolean,
  indoorFootwear: 'barefoot' | 'socks',
  isRemoteLod = false,
): THREE.SkinnedMesh[] | null {
  const skeleton = baseSkinnedMesh.skeleton;
  if (!skeleton) return null;

  const resolved = resolveSkeleton(skeleton);
  if (!resolved) return null;

  const { bones, pos } = resolved;
  const bindMatrix = baseSkinnedMesh.bindMatrix;
  const meshes: THREE.SkinnedMesh[] = [];

  const torsoSeg = isRemoteLod ? 18 : 32;
  const limbSeg = isRemoteLod ? 10 : 16;
  const isJubah = outfit === 'thobe';

  // Spine weight helper for upper-body vertices
  const torsoWeightFn = (x: number, y: number, _z: number): WeightEntry[] => {
    const wHips = 1 - smoothstep(pos.hips.y, pos.spine.y + 0.04, y);
    const wSpine =
      smoothstep(pos.hips.y - 0.04, pos.spine.y, y) *
      (1 - smoothstep(pos.spine.y + 0.02, pos.spine1.y + 0.02, y));
    const wSpine1 =
      smoothstep(pos.spine.y, pos.spine1.y, y) *
      (1 - smoothstep(pos.spine1.y + 0.02, pos.spine2.y + 0.02, y));
    const wSpine2 =
      smoothstep(pos.spine1.y, pos.spine2.y, y) *
      (1 - smoothstep(pos.neck.y - 0.03, pos.neck.y + 0.03, y));
    const wNeck = smoothstep(pos.neck.y - 0.045, pos.neck.y + 0.015, y);

    // Subtle shoulder influence on outer upper chest/shoulders for smooth arm motion
    const shoulderZone =
      smoothstep(pos.spine2.y + 0.02, pos.lArm.y + 0.02, y) *
      (1 - smoothstep(pos.neck.y - 0.02, pos.neck.y + 0.02, y));
    const outerX = smoothstep(0.09, 0.18, Math.abs(x));
    const wSh = shoulderZone * outerX * 0.35;

    const entries: WeightEntry[] = [
      [bones.hips, wHips],
      [bones.spine, wSpine],
      [bones.spine1, wSpine1],
      [bones.spine2, Math.max(0, wSpine2 - wSh)],
      [bones.neck, wNeck],
    ];
    if (wSh > 0.01) {
      entries.push([x >= 0 ? bones.lShoulder : bones.rShoulder, wSh]);
    }
    return entries;
  };

  // Lower-robe / sampin weight helper: smoothly blends hips -> left/right thighs & shins
  const lowerRobeWeightFn = (x: number, y: number): WeightEntry[] => {
    // Above hip crease: follow hips & spine
    if (y >= pos.hips.y - 0.02) {
      const t = smoothstep(pos.hips.y - 0.02, pos.spine.y, y);
      return [
        [bones.hips, 1 - t * 0.45],
        [bones.spine, t * 0.45],
      ];
    }

    // Left vs right leg blend across X (center seam blends 50/50 smoothly)
    const rightFactor = smoothstep(-0.12, 0.12, -x);
    const leftFactor = 1 - rightFactor;

    // Below hip crease: smoothly transition from Hips -> UpLeg -> Leg
    const hipWeight = 1 - smoothstep(pos.lUpLeg.y - 0.12, pos.hips.y - 0.02, y);
    const hipKeep = 1 - hipWeight;
    const kneeBlend = smoothstep(pos.lLeg.y + 0.12, pos.lLeg.y - 0.14, y);
    const legShare = 1 - hipKeep;

    return [
      [bones.hips, hipKeep],
      [bones.lUpLeg, legShare * leftFactor * (1 - kneeBlend * 0.65)],
      [bones.rUpLeg, legShare * rightFactor * (1 - kneeBlend * 0.65)],
      [bones.lLeg, legShare * leftFactor * (kneeBlend * 0.65)],
      [bones.rLeg, legShare * rightFactor * (kneeBlend * 0.65)],
    ];
  };

  // 1. TORSO (or full-length JUBAH from ankle to collar in one continuous mesh!)
  const zAt = (y: number) => {
    const t = clamp01((y - pos.hips.y) / (pos.neck.y - pos.hips.y));
    return THREE.MathUtils.lerp(pos.hips.z, pos.neck.z, t);
  };

  if (isJubah) {
    // Continuous ankle-length flowing Jubah (matches reference Image 1)
    const jubahRings: LoftRing[] = [
      { y: 0.145, cz: -0.028, rx: 0.255, rzFront: 0.195, rzBack: 0.195, foldAmp: 0.008, foldFreq: 8, v: 0.0 },
      { y: 0.32, cz: -0.020, rx: 0.240, rzFront: 0.182, rzBack: 0.180, foldAmp: 0.007, foldFreq: 8, v: 0.12 },
      { y: 0.52, cz: -0.010, rx: 0.222, rzFront: 0.168, rzBack: 0.166, foldAmp: 0.006, foldFreq: 8, v: 0.26 },
      { y: 0.72, cz: -0.002, rx: 0.204, rzFront: 0.154, rzBack: 0.152, foldAmp: 0.005, foldFreq: 7, v: 0.40 },
      { y: 0.90, cz: 0.004, rx: 0.188, rzFront: 0.140, rzBack: 0.136, foldAmp: 0.003, foldFreq: 7, v: 0.52 },
      { y: 1.04, cz: zAt(1.04), rx: 0.174, rzFront: 0.132, rzBack: 0.122, foldAmp: 0.002, foldFreq: 6, v: 0.62 },
      { y: 1.18, cz: zAt(1.18), rx: 0.178, rzFront: 0.136, rzBack: 0.122, squareness: 0.03, v: 0.72 },
      { y: 1.32, cz: zAt(1.32), rx: 0.192, rzFront: 0.142, rzBack: 0.126, squareness: 0.05, v: 0.82 },
      { y: 1.44, cz: zAt(1.44), rx: 0.214, rzFront: 0.138, rzBack: 0.122, squareness: 0.06, v: 0.90 },
      { y: 1.51, cz: zAt(1.51), rx: 0.175, rzFront: 0.112, rzBack: 0.102, squareness: 0.04, v: 0.95 },
      { y: 1.555, cz: pos.neck.z + 0.004, rx: 0.088, rzFront: 0.082, rzBack: 0.078, v: 0.98 },
      { y: 1.598, cz: pos.neck.z + 0.006, rx: 0.068, rzFront: 0.068, rzBack: 0.066, v: 1.0 },
    ];

    const jubahGeo = buildSkinnedVerticalLoft(
      jubahRings,
      torsoSeg,
      (x, y, z) => (y < pos.hips.y + 0.02 ? lowerRobeWeightFn(x, y) : torsoWeightFn(x, y, z)),
      false,
      false,
    );
    meshes.push(makeBoundMesh(jubahGeo, materials.primaryCloth, skeleton, bindMatrix));

    // Subtle tonal Mandarin placket & 3 buttons on chest (matches Image 1)
    const placketGeo = createRigidSkinnedPatch(
      new THREE.BoxGeometry(0.032, 0.26, 0.012),
      new THREE.Vector3(0, 1.41, zAt(1.41) + 0.136),
      [
        [bones.spine2, 0.85],
        [bones.spine1, 0.15],
      ],
    );
    meshes.push(makeBoundMesh(placketGeo, materials.secondaryCloth, skeleton, bindMatrix));

    for (const by of [1.565, 1.495, 1.435, 1.375]) {
      const bz = by > 1.54 ? pos.neck.z + 0.074 : zAt(by) + 0.143;
      const btnGeo = createRigidSkinnedPatch(
        new THREE.SphereGeometry(0.0055, 8, 8),
        new THREE.Vector3(0, by, bz),
        by > 1.54
          ? [
              [bones.neck, 0.6],
              [bones.spine2, 0.4],
            ]
          : [[bones.spine2, 1]],
      );
      meshes.push(makeBoundMesh(btnGeo, materials.secondaryCloth, skeleton, bindMatrix));
    }
  } else {
    // Baju Melayu Cekak Musang shirt (matches reference Image 2)
    const shirtRings: LoftRing[] = [
      { y: 0.94, cz: pos.hips.z, rx: 0.168, rzFront: 0.128, rzBack: 0.122, v: 0.0 },
      { y: 1.03, cz: zAt(1.03), rx: 0.160, rzFront: 0.124, rzBack: 0.116, v: 0.15 },
      { y: 1.15, cz: zAt(1.15), rx: 0.168, rzFront: 0.130, rzBack: 0.118, squareness: 0.03, v: 0.35 },
      { y: 1.28, cz: zAt(1.28), rx: 0.184, rzFront: 0.138, rzBack: 0.124, squareness: 0.05, v: 0.56 },
      { y: 1.41, cz: zAt(1.41), rx: 0.208, rzFront: 0.140, rzBack: 0.124, squareness: 0.06, v: 0.76 },
      { y: 1.48, cz: zAt(1.48), rx: 0.212, rzFront: 0.128, rzBack: 0.116, squareness: 0.06, v: 0.86 },
      { y: 1.535, cz: zAt(1.535), rx: 0.152, rzFront: 0.100, rzBack: 0.094, v: 0.93 },
      { y: 1.56, cz: pos.neck.z + 0.004, rx: 0.078, rzFront: 0.076, rzBack: 0.072, v: 0.97 },
      { y: 1.602, cz: pos.neck.z + 0.006, rx: 0.068, rzFront: 0.068, rzBack: 0.066, v: 1.0 },
    ];

    const shirtGeo = buildSkinnedVerticalLoft(shirtRings, torsoSeg, torsoWeightFn, false, false);
    meshes.push(makeBoundMesh(shirtGeo, materials.primaryCloth, skeleton, bindMatrix));

    // Cekak Musang vertical placket
    const placketGeo = createRigidSkinnedPatch(
      new THREE.BoxGeometry(0.028, 0.22, 0.012),
      new THREE.Vector3(0, 1.43, zAt(1.43) + 0.135),
      [
        [bones.spine2, 0.85],
        [bones.spine1, 0.15],
      ],
    );
    meshes.push(makeBoundMesh(placketGeo, materials.primaryCloth, skeleton, bindMatrix));

    // 2 collar gold buttons + 3 chest gold buttons (Butang Baju Melayu, matches Image 2)
    for (const by of [1.584, 1.562, 1.495, 1.435, 1.375]) {
      const bz = by > 1.55 ? pos.neck.z + 0.074 : zAt(by) + 0.142;
      const btnGeo = createRigidSkinnedPatch(
        new THREE.SphereGeometry(0.0055, 8, 8),
        new THREE.Vector3(0, by, bz),
        by > 1.55
          ? [
              [bones.neck, 0.6],
              [bones.spine2, 0.4],
            ]
          : [[bones.spine2, 1]],
      );
      meshes.push(makeBoundMesh(btnGeo, materials.gold, skeleton, bindMatrix));
    }

    // Tailored left chest pocket (matches Image 2)
    const pocketGeo = createRigidSkinnedPatch(
      new THREE.BoxGeometry(0.068, 0.076, 0.008),
      new THREE.Vector3(0.088, 1.395, zAt(1.395) + 0.128),
      [
        [bones.spine2, 0.85],
        [bones.spine1, 0.15],
      ],
    );
    meshes.push(makeBoundMesh(pocketGeo, materials.primaryCloth, skeleton, bindMatrix));

    // Sampin Songket (folded waistband + mid-knee wrapped songket skirt, matches Image 2)
    const sampinRings: LoftRing[] = [
      { y: 0.565, cz: -0.002, rx: 0.214, rzFront: 0.160, rzBack: 0.154, foldAmp: 0.004, foldFreq: 6, v: 0.0 },
      { y: 0.68, cz: 0.002, rx: 0.205, rzFront: 0.154, rzBack: 0.148, foldAmp: 0.003, foldFreq: 6, v: 0.26 },
      { y: 0.80, cz: 0.006, rx: 0.196, rzFront: 0.148, rzBack: 0.142, v: 0.54 },
      { y: 0.91, cz: 0.008, rx: 0.186, rzFront: 0.142, rzBack: 0.136, v: 0.78 },
      // Folded sampin waistband (ikatan sampin)
      { y: 0.975, cz: 0.007, rx: 0.190, rzFront: 0.146, rzBack: 0.138, v: 0.90 },
      { y: 1.015, cz: 0.004, rx: 0.188, rzFront: 0.144, rzBack: 0.136, v: 0.97 },
      { y: 1.032, cz: 0.002, rx: 0.168, rzFront: 0.130, rzBack: 0.122, v: 1.0 },
    ];
    const sampinGeo = buildSkinnedVerticalLoft(
      sampinRings,
      torsoSeg,
      (x, y) => lowerRobeWeightFn(x, y),
      false,
      false,
    );
    meshes.push(makeBoundMesh(sampinGeo, materials.songket, skeleton, bindMatrix));

    // Tailored straight trousers (pelvis + left & right legs)
    const trouserMat = outfit === 'baju_melayu' ? materials.primaryCloth : materials.secondaryCloth;
    const pelvisRings: LoftRing[] = [
      { y: 0.83, cz: 0.008, rx: 0.172, rzFront: 0.130, rzBack: 0.126, v: 0.0 },
      { y: 0.91, cz: 0.008, rx: 0.174, rzFront: 0.132, rzBack: 0.128, v: 0.5 },
      { y: 0.98, cz: 0.005, rx: 0.166, rzFront: 0.126, rzBack: 0.120, v: 1.0 },
    ];
    const pelvisGeo = buildSkinnedVerticalLoft(
      pelvisRings,
      torsoSeg,
      (x, y) => lowerRobeWeightFn(x, y),
      false,
      false,
    );
    meshes.push(makeBoundMesh(pelvisGeo, trouserMat, skeleton, bindMatrix));

    const leftLegGeo = buildSkinnedTube(
      buildTrouserLegSamples(pos.lUpLeg, pos.lLeg, pos.lFoot, bones.hips, bones.lUpLeg, bones.lLeg, bones.lFoot),
      limbSeg,
      false,
      false,
    );
    const rightLegGeo = buildSkinnedTube(
      buildTrouserLegSamples(pos.rUpLeg, pos.rLeg, pos.rFoot, bones.hips, bones.rUpLeg, bones.rLeg, bones.rFoot),
      limbSeg,
      false,
      false,
    );
    meshes.push(makeBoundMesh(leftLegGeo, trouserMat, skeleton, bindMatrix));
    meshes.push(makeBoundMesh(rightLegGeo, trouserMat, skeleton, bindMatrix));
  }

  // 2. SEAMLESS LONG SLEEVES (Left & Right)
  const leftSleeveGeo = buildSkinnedTube(
    buildSleeveSamples(
      pos.lShoulder,
      pos.lArm,
      pos.lForeArm,
      pos.lHand,
      bones.spine2,
      bones.lShoulder,
      bones.lArm,
      bones.lForeArm,
      bones.lHand,
      isJubah,
    ),
    limbSeg,
    true,
    false,
  );
  const rightSleeveGeo = buildSkinnedTube(
    buildSleeveSamples(
      pos.rShoulder,
      pos.rArm,
      pos.rForeArm,
      pos.rHand,
      bones.spine2,
      bones.rShoulder,
      bones.rArm,
      bones.rForeArm,
      bones.rHand,
      isJubah,
    ),
    limbSeg,
    true,
    false,
  );
  meshes.push(makeBoundMesh(leftSleeveGeo, materials.primaryCloth, skeleton, bindMatrix));
  meshes.push(makeBoundMesh(rightSleeveGeo, materials.primaryCloth, skeleton, bindMatrix));

  // 3. ANATOMICALLY SCULPTED BAREFOOT / SOCK FEET (indoors inside the mosque)
  if (!isOutdoors) {
    const footMat = indoorFootwear === 'socks' ? materials.sock : materials.skin;
    const leftFootGeo = buildBareFootGeometry(pos.lFoot, 1, bones.lLeg, bones.lFoot, bones.lToe);
    const rightFootGeo = buildBareFootGeometry(pos.rFoot, -1, bones.rLeg, bones.rFoot, bones.rToe);
    meshes.push(makeBoundMesh(leftFootGeo, footMat, skeleton, bindMatrix));
    meshes.push(makeBoundMesh(rightFootGeo, footMat, skeleton, bindMatrix));
  }

  return meshes;
}
