/**
 * Skeletal AnimationClip Library for Masjid 1000 Doa Humanoid Rig.
 * Generates smooth keyframe AnimationClips for Three.js AnimationMixer with
 * crossfading support across locomotion (idle, walk, run) and all 8 modest
 * emotes/prayer postures (wave, doa, sitting, qiyam, ruku, sujud, salam, clap).
 */
import * as THREE from 'three';

export type AnimationStateName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'wave'
  | 'doa'
  | 'sitting'
  | 'qiyam'
  | 'ruku'
  | 'sujud'
  | 'salam'
  | 'clap';

const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();

function makeQuatTrack(
  boneName: string,
  times: number[],
  eulers: Array<[number, number, number]>,
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  for (const [rx, ry, rz] of eulers) {
    _euler.set(rx, ry, rz, 'XYZ');
    _quat.setFromEuler(_euler);
    values.push(_quat.x, _quat.y, _quat.z, _quat.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function makePosTrack(
  boneName: string,
  times: number[],
  positions: Array<[number, number, number]>,
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of positions) {
    values.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

/**
 * Builds the complete reusable clip map for the 7.5-head humanoid skeleton.
 * Hip resting height is 0.90m (7.5-head proportion for ~1.72m character).
 */
export function buildHumanoidAnimationClips(): Record<AnimationStateName, THREE.AnimationClip> {
  const H = 0.9; // Resting Hip Y

  // 1. IDLE — Subtle natural breathing, gentle pelvic weight shift & relaxed arm posture
  const idle = new THREE.AnimationClip('idle', 3.6, [
    makePosTrack('Hips', [0, 1.8, 3.6], [
      [0, H, 0],
      [0.012, H - 0.008, 0],
      [0, H, 0],
    ]),
    makeQuatTrack('Hips', [0, 1.8, 3.6], [
      [0, 0, 0.012],
      [0, 0, -0.012],
      [0, 0, 0.012],
    ]),
    makeQuatTrack('Spine', [0, 1.8, 3.6], [
      [0.015, 0, -0.008],
      [-0.018, 0, 0.008],
      [0.015, 0, -0.008],
    ]),
    makeQuatTrack('Chest', [0, 1.8, 3.6], [
      [0.018, 0, 0],
      [-0.028, 0, 0],
      [0.018, 0, 0],
    ]),
    makeQuatTrack('Neck', [0, 1.8, 3.6], [
      [-0.01, 0, 0],
      [0.012, 0, 0],
      [-0.01, 0, 0],
    ]),
    makeQuatTrack('Head', [0, 1.8, 3.6], [
      [-0.012, 0, 0],
      [0.014, 0, 0],
      [-0.012, 0, 0],
    ]),
    makeQuatTrack('LeftUpperArm', [0, 1.8, 3.6], [
      [0.04, 0, 0.11],
      [0.07, 0, 0.14],
      [0.04, 0, 0.11],
    ]),
    makeQuatTrack('RightUpperArm', [0, 1.8, 3.6], [
      [0.04, 0, -0.11],
      [0.07, 0, -0.14],
      [0.04, 0, -0.11],
    ]),
    makeQuatTrack('LeftForeArm', [0, 1.8, 3.6], [
      [-0.14, 0, 0],
      [-0.18, 0, 0],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('RightForeArm', [0, 1.8, 3.6], [
      [-0.14, 0, 0],
      [-0.18, 0, 0],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('LeftThigh', [0, 3.6], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('RightThigh', [0, 3.6], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('LeftShin', [0, 3.6], [
      [0.02, 0, 0],
      [0.02, 0, 0],
    ]),
    makeQuatTrack('RightShin', [0, 3.6], [
      [0.02, 0, 0],
      [0.02, 0, 0],
    ]),
  ]);

  // 2. WALK — Natural bipedal stride with knee lift, ankle roll & opposite arm swing
  const wt = [0, 0.25, 0.5, 0.75, 1.0];
  const walk = new THREE.AnimationClip('walk', 1.0, [
    makePosTrack('Hips', wt, [
      [0, H - 0.02, 0],
      [0, H + 0.025, 0],
      [0, H - 0.02, 0],
      [0, H + 0.025, 0],
      [0, H - 0.02, 0],
    ]),
    makeQuatTrack('Hips', wt, [
      [0.03, 0.05, 0.025],
      [0.03, 0, 0],
      [0.03, -0.05, -0.025],
      [0.03, 0, 0],
      [0.03, 0.05, 0.025],
    ]),
    makeQuatTrack('Spine', wt, [
      [0.03, -0.04, 0],
      [0.03, 0, 0],
      [0.03, 0.04, 0],
      [0.03, 0, 0],
      [0.03, -0.04, 0],
    ]),
    makeQuatTrack('Neck', wt, [
      [-0.015, 0.01, 0],
      [-0.015, 0, 0],
      [-0.015, -0.01, 0],
      [-0.015, 0, 0],
      [-0.015, 0.01, 0],
    ]),
    makeQuatTrack('Head', wt, [
      [-0.015, 0.015, 0],
      [-0.015, 0, 0],
      [-0.015, -0.015, 0],
      [-0.015, 0, 0],
      [-0.015, 0.015, 0],
    ]),
    makeQuatTrack('LeftThigh', wt, [
      [-0.42, 0, 0],
      [0.02, 0, 0],
      [0.36, 0, 0],
      [-0.14, 0, 0],
      [-0.42, 0, 0],
    ]),
    makeQuatTrack('LeftShin', wt, [
      [0.14, 0, 0],
      [0.06, 0, 0],
      [0.42, 0, 0],
      [0.58, 0, 0],
      [0.14, 0, 0],
    ]),
    makeQuatTrack('RightThigh', wt, [
      [0.36, 0, 0],
      [-0.14, 0, 0],
      [-0.42, 0, 0],
      [0.02, 0, 0],
      [0.36, 0, 0],
    ]),
    makeQuatTrack('RightShin', wt, [
      [0.42, 0, 0],
      [0.58, 0, 0],
      [0.14, 0, 0],
      [0.06, 0, 0],
      [0.42, 0, 0],
    ]),
    makeQuatTrack('LeftUpperArm', wt, [
      [0.32, 0, 0.1],
      [0.04, 0, 0.1],
      [-0.28, 0, 0.1],
      [0.04, 0, 0.1],
      [0.32, 0, 0.1],
    ]),
    makeQuatTrack('RightUpperArm', wt, [
      [-0.28, 0, -0.1],
      [0.04, 0, -0.1],
      [0.32, 0, -0.1],
      [0.04, 0, -0.1],
      [-0.28, 0, -0.1],
    ]),
    makeQuatTrack('LeftForeArm', wt, [
      [-0.16, 0, 0],
      [-0.22, 0, 0],
      [-0.42, 0, 0],
      [-0.24, 0, 0],
      [-0.16, 0, 0],
    ]),
    makeQuatTrack('RightForeArm', wt, [
      [-0.42, 0, 0],
      [-0.24, 0, 0],
      [-0.16, 0, 0],
      [-0.22, 0, 0],
      [-0.42, 0, 0],
    ]),
  ]);

  // 3. RUN — Forward torso lean, higher knee drive, bent pumping arms
  const rt = [0, 0.17, 0.34, 0.51, 0.68];
  const run = new THREE.AnimationClip('run', 0.68, [
    makePosTrack('Hips', rt, [
      [0, H - 0.05, 0],
      [0, H + 0.045, 0],
      [0, H - 0.05, 0],
      [0, H + 0.045, 0],
      [0, H - 0.05, 0],
    ]),
    makeQuatTrack('Spine', rt, [
      [0.18, -0.09, 0],
      [0.16, 0, 0],
      [0.18, 0.09, 0],
      [0.16, 0, 0],
      [0.18, -0.09, 0],
    ]),
    makeQuatTrack('Neck', rt, [
      [-0.06, 0.02, 0],
      [-0.05, 0, 0],
      [-0.06, -0.02, 0],
      [-0.05, 0, 0],
      [-0.06, 0.02, 0],
    ]),
    makeQuatTrack('Head', rt, [
      [-0.08, 0.03, 0],
      [-0.07, 0, 0],
      [-0.08, -0.03, 0],
      [-0.07, 0, 0],
      [-0.08, 0.03, 0],
    ]),
    makeQuatTrack('LeftThigh', rt, [
      [-0.75, 0, 0],
      [-0.08, 0, 0],
      [0.58, 0, 0],
      [-0.36, 0, 0],
      [-0.75, 0, 0],
    ]),
    makeQuatTrack('LeftShin', rt, [
      [0.32, 0, 0],
      [0.18, 0, 0],
      [0.98, 0, 0],
      [1.15, 0, 0],
      [0.32, 0, 0],
    ]),
    makeQuatTrack('RightThigh', rt, [
      [0.58, 0, 0],
      [-0.36, 0, 0],
      [-0.75, 0, 0],
      [-0.08, 0, 0],
      [0.58, 0, 0],
    ]),
    makeQuatTrack('RightShin', rt, [
      [0.98, 0, 0],
      [1.15, 0, 0],
      [0.32, 0, 0],
      [0.18, 0, 0],
      [0.98, 0, 0],
    ]),
    makeQuatTrack('LeftUpperArm', rt, [
      [0.62, 0, 0.14],
      [0.05, 0, 0.14],
      [-0.58, 0, 0.14],
      [0.05, 0, 0.14],
      [0.62, 0, 0.14],
    ]),
    makeQuatTrack('RightUpperArm', rt, [
      [-0.58, 0, -0.14],
      [0.05, 0, -0.14],
      [0.62, 0, -0.14],
      [0.05, 0, -0.14],
      [-0.58, 0, -0.14],
    ]),
    makeQuatTrack('LeftForeArm', rt, [
      [-1.05, 0, 0],
      [-1.15, 0, 0],
      [-1.25, 0, 0],
      [-1.15, 0, 0],
      [-1.05, 0, 0],
    ]),
    makeQuatTrack('RightForeArm', rt, [
      [-1.25, 0, 0],
      [-1.15, 0, 0],
      [-1.05, 0, 0],
      [-1.15, 0, 0],
      [-1.25, 0, 0],
    ]),
  ]);

  // 4. WAVE — Friendly greeting wave with right arm raised
  const wave = new THREE.AnimationClip('wave', 2.4, [
    makeQuatTrack('RightUpperArm', [0, 0.35, 1.95, 2.4], [
      [0.04, 0, -0.11],
      [-0.18, 0, -2.45],
      [-0.18, 0, -2.45],
      [0.04, 0, -0.11],
    ]),
    makeQuatTrack('RightForeArm', [0, 0.35, 0.7, 1.05, 1.4, 1.75, 2.4], [
      [-0.14, 0, 0],
      [-0.25, 0, -0.35],
      [-0.25, 0, 0.32],
      [-0.25, 0, -0.35],
      [-0.25, 0, 0.32],
      [-0.25, 0, -0.25],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('Neck', [0, 2.4], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Head', [0, 0.4, 1.9, 2.4], [
      [0, 0, 0],
      [-0.04, 0.06, -0.06],
      [-0.04, -0.05, 0.05],
      [0, 0, 0],
    ]),
  ]);

  // 5. DOA — Both hands lifted gently forward, palms cupped upward in supplication
  const doa = new THREE.AnimationClip('doa', 3.4, [
    makeQuatTrack('Spine', [0, 0.55, 2.8, 3.4], [
      [0, 0, 0],
      [0.08, 0, 0],
      [0.08, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Neck', [0, 0.55, 2.8, 3.4], [
      [0, 0, 0],
      [0.06, 0, 0],
      [0.06, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Head', [0, 0.55, 2.8, 3.4], [
      [0, 0, 0],
      [0.2, 0, 0],
      [0.22, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('LeftUpperArm', [0, 0.55, 2.8, 3.4], [
      [0.04, 0, 0.11],
      [-0.58, 0.25, 0.12],
      [-0.6, 0.25, 0.12],
      [0.04, 0, 0.11],
    ]),
    makeQuatTrack('RightUpperArm', [0, 0.55, 2.8, 3.4], [
      [0.04, 0, -0.11],
      [-0.58, -0.25, -0.12],
      [-0.6, -0.25, -0.12],
      [0.04, 0, -0.11],
    ]),
    makeQuatTrack('LeftForeArm', [0, 0.55, 2.8, 3.4], [
      [-0.14, 0, 0],
      [-1.02, 0.35, -0.25],
      [-1.02, 0.35, -0.25],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('RightForeArm', [0, 0.55, 2.8, 3.4], [
      [-0.14, 0, 0],
      [-1.02, -0.35, 0.25],
      [-1.02, -0.35, 0.25],
      [-0.14, 0, 0],
    ]),
  ]);

  // 6. QIYAM — Upright standing prayer posture with right hand folded gently over left wrist
  const qiyam = new THREE.AnimationClip('qiyam', 3.6, [
    makeQuatTrack('Neck', [0, 0.5, 3.0, 3.6], [
      [0, 0, 0],
      [0.04, 0, 0],
      [0.04, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Head', [0, 0.5, 3.0, 3.6], [
      [0, 0, 0],
      [0.14, 0, 0],
      [0.14, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('LeftUpperArm', [0, 0.5, 3.0, 3.6], [
      [0.04, 0, 0.11],
      [-0.36, 0.28, 0.18],
      [-0.36, 0.28, 0.18],
      [0.04, 0, 0.11],
    ]),
    makeQuatTrack('RightUpperArm', [0, 0.5, 3.0, 3.6], [
      [0.04, 0, -0.11],
      [-0.4, -0.3, -0.18],
      [-0.4, -0.3, -0.18],
      [0.04, 0, -0.11],
    ]),
    makeQuatTrack('LeftForeArm', [0, 0.5, 3.0, 3.6], [
      [-0.14, 0, 0],
      [-1.25, 0.58, -0.35],
      [-1.25, 0.58, -0.35],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('RightForeArm', [0, 0.5, 3.0, 3.6], [
      [-0.14, 0, 0],
      [-1.32, -0.62, 0.35],
      [-1.32, -0.62, 0.35],
      [-0.14, 0, 0],
    ]),
  ]);

  // 7. RUKU — 90-degree horizontal bow with flat back and hands resting on knees
  const ruku = new THREE.AnimationClip('ruku', 3.4, [
    makePosTrack('Hips', [0, 0.65, 2.7, 3.4], [
      [0, H, 0],
      [0, H - 0.04, -0.12],
      [0, H - 0.04, -0.12],
      [0, H, 0],
    ]),
    makeQuatTrack('Spine', [0, 0.65, 2.7, 3.4], [
      [0, 0, 0],
      [0.85, 0, 0],
      [0.85, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.65, 2.7, 3.4], [
      [0, 0, 0],
      [0.62, 0, 0],
      [0.62, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Neck', [0, 0.65, 2.7, 3.4], [
      [0, 0, 0],
      [-0.04, 0, 0],
      [-0.04, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Head', [0, 0.65, 2.7, 3.4], [
      [0, 0, 0],
      [-0.08, 0, 0],
      [-0.08, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('LeftUpperArm', [0, 0.65, 2.7, 3.4], [
      [0.04, 0, 0.11],
      [-1.35, 0, 0.06],
      [-1.35, 0, 0.06],
      [0.04, 0, 0.11],
    ]),
    makeQuatTrack('RightUpperArm', [0, 0.65, 2.7, 3.4], [
      [0.04, 0, -0.11],
      [-1.35, 0, -0.06],
      [-1.35, 0, -0.06],
      [0.04, 0, -0.11],
    ]),
    makeQuatTrack('LeftForeArm', [0, 0.65, 2.7, 3.4], [
      [-0.14, 0, 0],
      [-0.18, 0, 0],
      [-0.18, 0, 0],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('RightForeArm', [0, 0.65, 2.7, 3.4], [
      [-0.14, 0, 0],
      [-0.18, 0, 0],
      [-0.18, 0, 0],
      [-0.14, 0, 0],
    ]),
  ]);

  // 8. SUJUD — Respectful prostration onto the prayer carpet
  const sujud = new THREE.AnimationClip('sujud', 4.0, [
    makePosTrack('Hips', [0, 0.85, 3.1, 4.0], [
      [0, H, 0],
      [0, 0.42, -0.18],
      [0, 0.42, -0.18],
      [0, H, 0],
    ]),
    makeQuatTrack('LeftThigh', [0, 0.85, 3.1, 4.0], [
      [0, 0, 0],
      [-1.42, 0, 0.04],
      [-1.42, 0, 0.04],
      [0, 0, 0],
    ]),
    makeQuatTrack('RightThigh', [0, 0.85, 3.1, 4.0], [
      [0, 0, 0],
      [-1.42, 0, -0.04],
      [-1.42, 0, -0.04],
      [0, 0, 0],
    ]),
    makeQuatTrack('LeftShin', [0, 0.85, 3.1, 4.0], [
      [0.02, 0, 0],
      [2.38, 0, 0],
      [2.38, 0, 0],
      [0.02, 0, 0],
    ]),
    makeQuatTrack('RightShin', [0, 0.85, 3.1, 4.0], [
      [0.02, 0, 0],
      [2.38, 0, 0],
      [2.38, 0, 0],
      [0.02, 0, 0],
    ]),
    makeQuatTrack('Spine', [0, 0.85, 3.1, 4.0], [
      [0, 0, 0],
      [1.18, 0, 0],
      [1.18, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.85, 3.1, 4.0], [
      [0, 0, 0],
      [0.72, 0, 0],
      [0.72, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Neck', [0, 0.85, 3.1, 4.0], [
      [0, 0, 0],
      [0.08, 0, 0],
      [0.08, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Head', [0, 0.85, 3.1, 4.0], [
      [0, 0, 0],
      [0.18, 0, 0],
      [0.18, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('LeftUpperArm', [0, 0.85, 3.1, 4.0], [
      [0.04, 0, 0.11],
      [-2.05, 0.25, 0.25],
      [-2.05, 0.25, 0.25],
      [0.04, 0, 0.11],
    ]),
    makeQuatTrack('RightUpperArm', [0, 0.85, 3.1, 4.0], [
      [0.04, 0, -0.11],
      [-2.05, -0.25, -0.25],
      [-2.05, -0.25, -0.25],
      [0.04, 0, -0.11],
    ]),
    makeQuatTrack('LeftForeArm', [0, 0.85, 3.1, 4.0], [
      [-0.14, 0, 0],
      [-0.95, 0, 0],
      [-0.95, 0, 0],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('RightForeArm', [0, 0.85, 3.1, 4.0], [
      [-0.14, 0, 0],
      [-0.95, 0, 0],
      [-0.95, 0, 0],
      [-0.14, 0, 0],
    ]),
  ]);

  // 9. SITTING — Calm seated posture (Tahiyat / Duduk) on prayer carpet
  const sitting = new THREE.AnimationClip('sitting', 3.8, [
    makePosTrack('Hips', [0, 0.7, 3.05, 3.8], [
      [0, H, 0],
      [0, 0.34, -0.05],
      [0, 0.34, -0.05],
      [0, H, 0],
    ]),
    makeQuatTrack('LeftThigh', [0, 0.7, 3.05, 3.8], [
      [0, 0, 0],
      [-1.42, 0.08, 0.08],
      [-1.42, 0.08, 0.08],
      [0, 0, 0],
    ]),
    makeQuatTrack('RightThigh', [0, 0.7, 3.05, 3.8], [
      [0, 0, 0],
      [-1.42, -0.08, -0.08],
      [-1.42, -0.08, -0.08],
      [0, 0, 0],
    ]),
    makeQuatTrack('LeftShin', [0, 0.7, 3.05, 3.8], [
      [0.02, 0, 0],
      [2.52, 0, 0],
      [2.52, 0, 0],
      [0.02, 0, 0],
    ]),
    makeQuatTrack('RightShin', [0, 0.7, 3.05, 3.8], [
      [0.02, 0, 0],
      [2.52, 0, 0],
      [2.52, 0, 0],
      [0.02, 0, 0],
    ]),
    makeQuatTrack('Spine', [0, 0.7, 3.05, 3.8], [
      [0, 0, 0],
      [0.05, 0, 0],
      [0.05, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Neck', [0, 0.7, 3.05, 3.8], [
      [0, 0, 0],
      [0.03, 0, 0],
      [0.03, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Head', [0, 0.7, 3.05, 3.8], [
      [0, 0, 0],
      [0.08, 0, 0],
      [0.08, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('LeftUpperArm', [0, 0.7, 3.05, 3.8], [
      [0.04, 0, 0.11],
      [-0.36, 0.12, 0.08],
      [-0.36, 0.12, 0.08],
      [0.04, 0, 0.11],
    ]),
    makeQuatTrack('RightUpperArm', [0, 0.7, 3.05, 3.8], [
      [0.04, 0, -0.11],
      [-0.36, -0.12, -0.08],
      [-0.36, -0.12, -0.08],
      [0.04, 0, -0.11],
    ]),
    makeQuatTrack('LeftForeArm', [0, 0.7, 3.05, 3.8], [
      [-0.14, 0, 0],
      [-0.42, 0, 0],
      [-0.42, 0, 0],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('RightForeArm', [0, 0.7, 3.05, 3.8], [
      [-0.14, 0, 0],
      [-0.42, 0, 0],
      [-0.42, 0, 0],
      [-0.14, 0, 0],
    ]),
  ]);

  // 10. SALAM — Graceful greeting turn right, then left, with hand over heart
  const salam = new THREE.AnimationClip('salam', 3.2, [
    makeQuatTrack('Head', [0, 0.55, 1.3, 2.05, 2.75, 3.2], [
      [0, 0, 0],
      [0.06, -0.85, 0],
      [0.06, -0.85, 0],
      [0.06, 0.85, 0],
      [0.06, 0.85, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Neck', [0, 0.55, 1.3, 2.05, 2.75, 3.2], [
      [0, 0, 0],
      [0.04, -0.32, 0],
      [0.04, -0.32, 0],
      [0.04, 0.32, 0],
      [0.04, 0.32, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('RightUpperArm', [0, 0.5, 2.6, 3.2], [
      [0.04, 0, -0.11],
      [-0.45, -0.32, -0.18],
      [-0.45, -0.32, -0.18],
      [0.04, 0, -0.11],
    ]),
    makeQuatTrack('RightForeArm', [0, 0.5, 2.6, 3.2], [
      [-0.14, 0, 0],
      [-1.42, -0.58, 0.35],
      [-1.42, -0.58, 0.35],
      [-0.14, 0, 0],
    ]),
  ]);

  // 11. CLAP — Joyful rhythmic hand clapping
  const clap = new THREE.AnimationClip('clap', 2.3, [
    makeQuatTrack('Neck', [0, 2.3], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Head', [0, 0.5, 1.15, 1.8, 2.3], [
      [0, 0, 0],
      [0.04, 0, 0],
      [-0.02, 0, 0],
      [0.04, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('LeftUpperArm', [0, 0.25, 2.0, 2.3], [
      [0.04, 0, 0.11],
      [-0.78, 0.28, 0.18],
      [-0.78, 0.28, 0.18],
      [0.04, 0, 0.11],
    ]),
    makeQuatTrack('RightUpperArm', [0, 0.25, 2.0, 2.3], [
      [0.04, 0, -0.11],
      [-0.78, -0.28, -0.18],
      [-0.78, -0.28, -0.18],
      [0.04, 0, -0.11],
    ]),
    makeQuatTrack('LeftForeArm', [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.3], [
      [-0.14, 0, 0],
      [-0.95, 0.52, -0.12],
      [-0.95, 0.18, -0.12],
      [-0.95, 0.52, -0.12],
      [-0.95, 0.18, -0.12],
      [-0.95, 0.52, -0.12],
      [-0.95, 0.18, -0.12],
      [-0.95, 0.52, -0.12],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('RightForeArm', [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.3], [
      [-0.14, 0, 0],
      [-0.95, -0.52, 0.12],
      [-0.95, -0.18, 0.12],
      [-0.95, -0.52, 0.12],
      [-0.95, -0.18, 0.12],
      [-0.95, -0.52, 0.12],
      [-0.95, -0.18, 0.12],
      [-0.95, -0.52, 0.12],
      [-0.14, 0, 0],
    ]),
  ]);

  return { idle, walk, run, wave, doa, sitting, qiyam, ruku, sujud, salam, clap };
}

/**
 * Finds the best matching embedded AnimationClip from an uploaded GLB/VRM avatar.
 */
export function matchExternalClip(
  clips: THREE.AnimationClip[],
  state: AnimationStateName,
): THREE.AnimationClip | null {
  if (!clips.length) return null;
  const patterns: Record<AnimationStateName, RegExp> = {
    idle: /idle|stand|breath/i,
    walk: /^(?!.*slow).*(walk|stride)/i,
    run: /run|sprint|jog/i,
    wave: /wave|hello/i,
    doa: /doa|pray|dua|supplicat/i,
    sitting: /sit|kneel|tahiyat/i,
    qiyam: /qiyam|stand|idle/i,
    ruku: /ruku|bow/i,
    sujud: /sujud|prostrat|bow/i,
    salam: /salam|nod|greet/i,
    clap: /clap|applaud/i,
  };
  const rx = patterns[state];
  return (
    clips.find((c) => rx.test(c.name)) ||
    (state === 'walk' ? clips.find((c) => /walk|stride/i.test(c.name)) || null : null) ||
    (state === 'idle' ? clips[0] : null)
  );
}
