/**
 * Mixamo FBX Walking Animation Loader & Universal Quaternion Retargeter
 *
 * Loads /animations/walking_male.fbx (Male) and /animations/walking_female.fbx (Female),
 * strips horizontal X/Z root motion (in-place walking with natural vertical Y bounce),
 * and retargets every bone track onto:
 *  1. Ready Player Me / Mixamo GLB skeletons (e.g. public/boy.glb, girl.glb)
 *  2. Procedural 7.5-head humanoid rigs (Female & procedural Male fallback)
 */
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import type { Gender } from './config';

export const WALK_FBX_URLS: Record<Gender, string> = {
  male: '/animations/walking.fbx',
  female: '/animations/walking.fbx',
};

export const IDLE_FBX_URLS: Record<Gender, string> = {
  male: '/animations/idle.fbx',
  female: '/animations/idle.fbx',
};

interface SourceBoneRest {
  restLocalQuat: THREE.Quaternion;
  restWorldQuat: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
}

export interface MixamoWalkAsset {
  gender: Gender;
  duration: number;
  clip: THREE.AnimationClip;
  restBones: Map<string, SourceBoneRest>;
}

const assetCache: Record<string, Promise<MixamoWalkAsset | null>> = {};

/** Normalize Mixamo / RPM / Blender bone names to a canonical lowercase key (e.g. "leftupleg"). */
function canonicalizeBoneName(raw: string): string {
  return raw
    .replace(/^mixamorig\d*[:_]?/i, '')
    .replace(/_\d+$/, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

/** Map canonical Mixamo bone names to our procedural humanoid bone names in avatar.ts */
const MIXAMO_TO_PROCEDURAL: Record<string, string> = {
  hips: 'Hips',
  spine: 'Spine',
  spine2: 'Chest',
  neck: 'Neck',
  head: 'Head',
  leftarm: 'LeftUpperArm',
  leftforearm: 'LeftForeArm',
  rightarm: 'RightUpperArm',
  rightforearm: 'RightForeArm',
  leftupleg: 'LeftThigh',
  leftleg: 'LeftShin',
  leftfoot: 'LeftFoot',
  rightupleg: 'RightThigh',
  rightleg: 'RightShin',
  rightfoot: 'RightFoot',
};

/** Procedural arm bones rest hanging down (-Y), whereas Mixamo arms rest in T-pose (±X). */
const PROCEDURAL_ARM_KEYS = new Set(['leftarm', 'leftforearm', 'rightarm', 'rightforearm']);

function loadMixamoFbxAsset(url: string, gender: Gender): Promise<MixamoWalkAsset | null> {
  if (!assetCache[url]) {
    assetCache[url] = new Promise<MixamoWalkAsset | null>((resolve) => {
      const loader = new FBXLoader();
      loader.load(
        url,
        (group) => {
          const clip = group.animations?.[0];
          if (!clip) {
            resolve(null);
            return;
          }
          group.updateMatrixWorld(true);
          const restBones = new Map<string, SourceBoneRest>();
          group.traverse((obj) => {
            if ((obj as THREE.Bone).isBone) {
              const qW = new THREE.Quaternion();
              obj.getWorldQuaternion(qW);
              restBones.set(canonicalizeBoneName(obj.name), {
                restLocalQuat: obj.quaternion.clone(),
                restWorldQuat: qW,
                restLocalPos: obj.position.clone(),
              });
            }
          });
          resolve({
            gender,
            duration: clip.duration,
            clip,
            restBones,
          });
        },
        undefined,
        (err) => {
          console.warn(`[Masjid1000Doa] Failed to load ${url}:`, err);
          resolve(null);
        },
      );
    });
  }
  return assetCache[url]!;
}

/**
 * Loads and caches a Mixamo walking FBX animation for the given gender.
 */
export function loadMixamoWalkAsset(gender: Gender): Promise<MixamoWalkAsset | null> {
  return loadMixamoFbxAsset(WALK_FBX_URLS[gender], gender);
}

/**
 * Loads and caches a Mixamo idle FBX animation for the given gender.
 */
export function loadMixamoIdleAsset(gender: Gender): Promise<MixamoWalkAsset | null> {
  return loadMixamoFbxAsset(IDLE_FBX_URLS[gender], gender);
}

export interface TargetBoneRest {
  bone: THREE.Object3D;
  restLocalQ: THREE.Quaternion;
  restWorldQ: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
}

export type TargetRestMap = Map<string, TargetBoneRest>;

/**
 * Captures the pristine rest pose of every Bone in a skeleton right after load/build,
 * before any idle or procedural animation modifies bone transforms.
 */
export function captureSkeletonRestPose(
  root: THREE.Object3D,
  mode: 'canonical' | 'exact',
): TargetRestMap {
  root.updateMatrixWorld(true);
  const map: TargetRestMap = new Map();
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      const key = mode === 'canonical' ? canonicalizeBoneName(obj.name) : obj.name;
      if (!map.has(key)) {
        const qW = new THREE.Quaternion();
        obj.getWorldQuaternion(qW);
        map.set(key, {
          bone: obj,
          restLocalQ: obj.quaternion.clone(),
          restWorldQ: qW,
          restLocalPos: obj.position.clone(),
        });
      }
    }
  });
  return map;
}

/**
 * Retargets a Mixamo walking FBX clip onto a custom GLB skeleton (e.g. boy.glb / girl.glb).
 * Uses exact world-basis similarity transform so flipped rest axes (such as RPM Hips_01)
 * rotate in the exact same world direction as Mixamo.
 */
export function buildRetargetedCustomWalkClip(
  asset: MixamoWalkAsset,
  targetBones: TargetRestMap,
  clipName = 'walk',
): THREE.AnimationClip | null {
  if (targetBones.size === 0) return null;

  const newTracks: THREE.KeyframeTrack[] = [];
  const qSrcRestLInv = new THREE.Quaternion();
  const qConvert = new THREE.Quaternion();
  const qConvertInv = new THREE.Quaternion();
  const qAnim = new THREE.Quaternion();
  const qDeltaSrc = new THREE.Quaternion();
  const qDeltaDst = new THREE.Quaternion();
  const qDst = new THREE.Quaternion();

  for (const track of asset.clip.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx <= 0) continue;
    const rawBoneName = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);
    const key = canonicalizeBoneName(rawBoneName);

    const srcRest = asset.restBones.get(key);
    const dstInfo = targetBones.get(key);
    if (!srcRest || !dstInfo) continue;

    if (prop === 'quaternion' && track instanceof THREE.QuaternionKeyframeTrack) {
      qSrcRestLInv.copy(srcRest.restLocalQuat).invert();
      qConvert.copy(dstInfo.restWorldQ).invert().multiply(srcRest.restWorldQuat);
      qConvertInv.copy(qConvert).invert();

      const srcVals = track.values;
      const dstVals = new Float32Array(srcVals.length);

      for (let i = 0; i < srcVals.length; i += 4) {
        qAnim.set(srcVals[i], srcVals[i + 1], srcVals[i + 2], srcVals[i + 3]);
        // Local delta in source bone space
        qDeltaSrc.copy(qSrcRestLInv).multiply(qAnim);
        // Similarity transform into destination bone local space
        qDeltaDst.copy(qConvert).multiply(qDeltaSrc).multiply(qConvertInv);
        qDst.copy(dstInfo.restLocalQ).multiply(qDeltaDst).normalize();

        dstVals[i] = qDst.x;
        dstVals[i + 1] = qDst.y;
        dstVals[i + 2] = qDst.z;
        dstVals[i + 3] = qDst.w;
      }

      newTracks.push(
        new THREE.QuaternionKeyframeTrack(
          `${dstInfo.bone.name}.quaternion`,
          Array.from(track.times),
          Array.from(dstVals),
        ),
      );
    } else if (prop === 'position' && key === 'hips' && track instanceof THREE.VectorKeyframeTrack) {
      // Lock X/Z root motion in-place; preserve subtle vertical Y bounce scaled from Mixamo cm to target units
      const srcVals = track.values;
      let meanY = 0;
      const count = srcVals.length / 3;
      for (let i = 0; i < srcVals.length; i += 3) {
        meanY += srcVals[i + 1];
      }
      meanY /= Math.max(1, count);

      // Compute world-up direction expressed in target Hips's parent local space
      const parentWorldQ = new THREE.Quaternion();
      if (dstInfo.bone.parent) {
        dstInfo.bone.parent.getWorldQuaternion(parentWorldQ);
      }
      const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(parentWorldQ.clone().invert());
      const parentWorldScale = new THREE.Vector3(1, 1, 1);
      if (dstInfo.bone.parent) {
        dstInfo.bone.parent.getWorldScale(parentWorldScale);
      }
      const invParentScale = 1 / Math.max(0.001, Math.abs(parentWorldScale.y));

      const dstVals = new Float32Array(srcVals.length);
      for (let i = 0; i < srcVals.length; i += 3) {
        const dyMeters = THREE.MathUtils.clamp((srcVals[i + 1] - meanY) * 0.01, -0.045, 0.045);
        const dyLocal = dyMeters * invParentScale;
        dstVals[i] = dstInfo.restLocalPos.x + localUp.x * dyLocal;
        dstVals[i + 1] = dstInfo.restLocalPos.y + localUp.y * dyLocal;
        dstVals[i + 2] = dstInfo.restLocalPos.z + localUp.z * dyLocal;
      }

      newTracks.push(
        new THREE.VectorKeyframeTrack(
          `${dstInfo.bone.name}.position`,
          Array.from(track.times),
          Array.from(dstVals),
        ),
      );
    }
  }

  if (newTracks.length === 0) return null;
  return new THREE.AnimationClip(clipName, asset.duration, newTracks);
}

/**
 * Retargets a Mixamo walking FBX clip onto our procedural 7.5-head humanoid skeleton
 * (used for Female by default and procedural Male fallback).
 */
export function buildRetargetedProceduralWalkClip(
  asset: MixamoWalkAsset,
  dstBones: TargetRestMap,
  clipName = 'walk',
): THREE.AnimationClip | null {
  if (dstBones.size === 0) return null;

  const newTracks: THREE.KeyframeTrack[] = [];
  const qRefInv = new THREE.Quaternion();
  const qConvert = new THREE.Quaternion();
  const qConvertInv = new THREE.Quaternion();
  const qAnim = new THREE.Quaternion();
  const qDeltaSrc = new THREE.Quaternion();
  const qDeltaDst = new THREE.Quaternion();
  const qDst = new THREE.Quaternion();

  for (const track of asset.clip.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx <= 0) continue;
    const rawBoneName = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);
    const key = canonicalizeBoneName(rawBoneName);

    const procName = MIXAMO_TO_PROCEDURAL[key];
    if (!procName) continue;

    const srcRest = asset.restBones.get(key);
    const dstInfo = dstBones.get(procName);
    if (!srcRest || !dstInfo) continue;

    if (prop === 'quaternion' && track instanceof THREE.QuaternionKeyframeTrack) {
      const srcVals = track.values;

      if (PROCEDURAL_ARM_KEYS.has(key)) {
        // Procedural arms hang straight down at rest, while Mixamo rests in T-pose.
        // Use the walk cycle's mean arm pose as the neutral hanging reference so arms swing
        // naturally forward/backward from the sides instead of rotating 80° inward across the chest.
        let mx = 0, my = 0, mz = 0, mw = 0;
        const q0 = new THREE.Quaternion(srcVals[0], srcVals[1], srcVals[2], srcVals[3]);
        for (let i = 0; i < srcVals.length; i += 4) {
          let x = srcVals[i], y = srcVals[i + 1], z = srcVals[i + 2], w = srcVals[i + 3];
          if (x * q0.x + y * q0.y + z * q0.z + w * q0.w < 0) {
            x = -x; y = -y; z = -z; w = -w;
          }
          mx += x; my += y; mz += z; mw += w;
        }
        const qMeanL = new THREE.Quaternion(mx, my, mz, mw).normalize();
        const qMeanDelta = srcRest.restLocalQuat.clone().invert().multiply(qMeanL);
        const qMeanW = srcRest.restWorldQuat.clone().multiply(qMeanDelta);

        qRefInv.copy(qMeanL).invert();
        qConvert.copy(dstInfo.restWorldQ).invert().multiply(qMeanW);
        qConvertInv.copy(qConvert).invert();
      } else {
        qRefInv.copy(srcRest.restLocalQuat).invert();
        qConvert.copy(dstInfo.restWorldQ).invert().multiply(srcRest.restWorldQuat);
        qConvertInv.copy(qConvert).invert();
      }

      // Gently damp forearm & spine amplitudes slightly for modest attire
      const damp = key === 'hips' ? 0.85 : key === 'leftfoot' || key === 'rightfoot' ? 0.75 : 1.0;

      const dstVals = new Float32Array(srcVals.length);
      for (let i = 0; i < srcVals.length; i += 4) {
        qAnim.set(srcVals[i], srcVals[i + 1], srcVals[i + 2], srcVals[i + 3]);
        qDeltaSrc.copy(qRefInv).multiply(qAnim);
        if (damp < 1.0) {
          qDeltaSrc.slerp(new THREE.Quaternion(), 1 - damp);
        }
        qDeltaDst.copy(qConvert).multiply(qDeltaSrc).multiply(qConvertInv);
        qDst.copy(dstInfo.restLocalQ).multiply(qDeltaDst).normalize();

        dstVals[i] = qDst.x;
        dstVals[i + 1] = qDst.y;
        dstVals[i + 2] = qDst.z;
        dstVals[i + 3] = qDst.w;
      }

      newTracks.push(
        new THREE.QuaternionKeyframeTrack(
          `${procName}.quaternion`,
          Array.from(track.times),
          Array.from(dstVals),
        ),
      );
    } else if (prop === 'position' && key === 'hips' && track instanceof THREE.VectorKeyframeTrack) {
      const srcVals = track.values;
      let meanY = 0;
      const count = srcVals.length / 3;
      for (let i = 0; i < srcVals.length; i += 3) {
        meanY += srcVals[i + 1];
      }
      meanY /= Math.max(1, count);

      const dstVals = new Float32Array(srcVals.length);
      for (let i = 0; i < srcVals.length; i += 3) {
        const dy = THREE.MathUtils.clamp((srcVals[i + 1] - meanY) * 0.008, -0.035, 0.035);
        dstVals[i] = dstInfo.restLocalPos.x;
        dstVals[i + 1] = dstInfo.restLocalPos.y + dy;
        dstVals[i + 2] = dstInfo.restLocalPos.z;
      }

      newTracks.push(
        new THREE.VectorKeyframeTrack(
          `${procName}.position`,
          Array.from(track.times),
          Array.from(dstVals),
        ),
      );
    }
  }

  if (newTracks.length === 0) return null;
  return new THREE.AnimationClip(clipName, asset.duration, newTracks);
}
