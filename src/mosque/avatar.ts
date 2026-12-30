/**
 * Realistic, Modest Rigged Humanoid Avatar for Masjid 1000 Doa.
 *
 * Features:
 *  - Loads uploaded rigged .GLB / .VRM humanoids with GLTFLoader, AnimationMixer,
 *    and morph targets (face shape / expressions / build).
 *  - High-craft 7.5-head proportional procedural fallback skeleton (~1.72m) with
 *    smooth LatheGeometry limbs, neck, hands with 5 fingers, sculpted head with
 *    nose, ears, eyebrows, and realistic eyes that blink randomly.
 *  - PBR MeshPhysicalMaterial skin (subtle subsurface sheen + micro-normal) and
 *    real cloth meshes with cotton/silk normal maps, songket weave, and cloth sway.
 *  - Full modest Men's & Women's wardrobe + automatic indoor (barefoot/socks) vs
 *    outdoor (sandals) footwear switching.
 *  - Blended skeletal AnimationMixer crossfades (idle, walk, run, + 8 emotes),
 *    head look-at tracking, simple foot IK grounding, and remote-player LOD.
 */
import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  AnimationStateName,
  buildHumanoidAnimationClips,
  matchExternalClip,
} from './avatarAnimations';
import {
  buildRetargetedCustomWalkClip,
  buildRetargetedProceduralWalkClip,
  captureSkeletonRestPose,
  loadMixamoIdleAsset,
  loadMixamoWalkAsset,
  MixamoWalkAsset,
  TargetRestMap,
} from './fbxWalkRetarget';
import {
  buildAnatomicalArmGeometry,
  buildAnatomicalLegGeometry,
  buildAnatomicalLowerGarmentGeometry,
  buildAnatomicalNeckGeometry,
  buildAnatomicalTorsoGeometry,
  buildConformingBeardGeometry,
  buildSculptedPalmGeometry,
} from './avatarAnatomy';
import { buildSkinnedMaleOutfitMeshes } from './skinnedMaleGarments';
import { AvatarConfig, EMOTES, EmoteId, Gender } from './config';
import {
  attachClothSwayShader,
  ClothSwayUniforms,
  createFabricNormalMap,
  createGhutrahTexture,
  createSkinNormalMap,
  createSongketAlbedoTexture,
} from './fabricTextures';

// Shared singleton procedural textures & clips (zero duplication across multiplayer peers)
let sharedCottonNormal: THREE.CanvasTexture | null = null;
let sharedSilkNormal: THREE.CanvasTexture | null = null;
let sharedSkinNormal: THREE.CanvasTexture | null = null;
let sharedSongketTex: THREE.CanvasTexture | null = null;
let sharedGhutrahTex: THREE.CanvasTexture | null = null;
let sharedClips: Record<AnimationStateName, THREE.AnimationClip> | null = null;
let sharedDracoLoader: DRACOLoader | null = null;

function getSharedDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath('/draco/');
  }
  return sharedDracoLoader;
}

function ensureSharedAssets() {
  if (!sharedCottonNormal) sharedCottonNormal = createFabricNormalMap('cotton');
  if (!sharedSilkNormal) sharedSilkNormal = createFabricNormalMap('silk');
  if (!sharedSkinNormal) sharedSkinNormal = createSkinNormalMap();
  if (!sharedSongketTex) sharedSongketTex = createSongketAlbedoTexture();
  if (!sharedGhutrahTex) sharedGhutrahTex = createGhutrahTexture();
  if (!sharedClips) sharedClips = buildHumanoidAnimationClips();
}

function makeNameTagSprite(name: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 108;
  const ctx = canvas.getContext('2d')!;

  const display = name.trim() || 'Tetamu';
  ctx.font = '600 38px "Plus Jakarta Sans", sans-serif';
  const measured = Math.min(440, Math.max(168, ctx.measureText(display).width + 64));
  const rx = (512 - measured) / 2;
  const ry = 18;
  const rh = 72;
  const r = 36;

  ctx.beginPath();
  ctx.moveTo(rx + r, ry);
  ctx.lineTo(rx + measured - r, ry);
  ctx.quadraticCurveTo(rx + measured, ry, rx + measured, ry + r);
  ctx.quadraticCurveTo(rx + measured, ry + rh, rx + measured - r, ry + rh);
  ctx.lineTo(rx + r, ry + rh);
  ctx.quadraticCurveTo(rx, ry + rh, rx, ry + r);
  ctx.quadraticCurveTo(rx, ry, rx + r, ry);
  ctx.closePath();

  ctx.fillStyle = 'rgba(14, 17, 24, 0.62)';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(display.slice(0, 18), 256, 55);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.84, 0.175, 1);
  return sprite;
}

function makeEmojiSprite(emoji: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.beginPath();
  ctx.arc(80, 80, 64, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 17, 24, 0.92)';
  ctx.fill();
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.font = '72px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 80, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.54, 0.54, 1);
  sprite.renderOrder = 20;
  return sprite;
}

/**
 * Helper to create smooth organic LatheGeometry profiles for human limbs, torso, and robes.
 */
function createLathe(
  points: Array<[number, number]>,
  segments: number,
  phiStart = 0,
  phiLength = Math.PI * 2,
): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  return new THREE.LatheGeometry(vecs, segments, phiStart, phiLength);
}

/**
 * Builds a seamless, anatomically sculpted 3D human head mesh (rounded cranium,
 * tapered jawline & softly rounded chin, cheekbones, gentle brow ridge, and
 * recessed eye sockets so eyeballs sit naturally inside the orbits).
 */
function buildSculptedHeadGeometry(seg: number, isFemale: boolean): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(1, seg, Math.max(12, Math.round(seg * 0.85)));
  const pos = geo.attributes.position;

  const cy = 0.118;
  const cz = -0.005;
  const rx = isFemale ? 0.074 : 0.078;
  const ry = 0.106;
  const rz = isFemale ? 0.089 : 0.092;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    const lowerT = THREE.MathUtils.clamp(-ny, 0, 1);
    const frontT = THREE.MathUtils.clamp(nz, 0, 1);
    const backT = THREE.MathUtils.clamp(-nz, 0, 1);

    // Graceful jawline & chin taper (slightly softer/narrower for female)
    const jawNarrow = isFemale ? 0.38 : 0.33;
    const jawTaper = 1.0 - jawNarrow * Math.pow(lowerT, 1.45);

    // Chin prominence in front, clean occipital-to-neck tuck behind
    const submentalPull = lowerT * lowerT * (0.016 * frontT - 0.022 * backT);

    // Natural occipital cranium curve at back of skull
    const occiput = Math.exp(-Math.pow((ny - 0.24) / 0.45, 2)) * backT * 0.008;

    // Gentle forehead plane
    const foreheadFlat =
      Math.exp(-Math.pow((ny - 0.48) / 0.28, 2)) * Math.pow(frontT, 3) * 0.004;

    // Subtle orbital eye-socket recess so eyes nest naturally in the face
    const eyeDx = (Math.abs(nx) - 0.37) / 0.22;
    const eyeDy = (ny - 0.07) / 0.14;
    const orbital =
      Math.exp(-(eyeDx * eyeDx + eyeDy * eyeDy)) * Math.pow(frontT, 2) * 0.0055;

    // Subtle brow ridge (slightly gentler for female)
    const browAmp = isFemale ? 0.0018 : 0.003;
    const brow =
      Math.exp(-Math.pow((ny - 0.24) / 0.1, 2) - Math.pow(nx / 0.52, 2)) *
      Math.pow(frontT, 2) *
      browAmp;

    // Subtle cheekbone fullness
    const cheek =
      Math.exp(
        -Math.pow((Math.abs(nx) - 0.55) / 0.24, 2) - Math.pow((ny + 0.1) / 0.18, 2),
      ) *
      frontT *
      0.0032;

    const x = nx * rx * jawTaper + Math.sign(nx) * cheek * 0.42;
    let y = cy + ny * ry;
    if (ny < -0.5 && nz < 0.15) {
      y += (-ny - 0.5) * (0.15 - nz) * 0.015;
    }
    const z =
      cz +
      nz * rz +
      submentalPull -
      occiput -
      foreheadFlat -
      orbital +
      brow +
      cheek * 0.65;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

// Reusable scratch vectors & quaternions for head look-at and foot IK (zero GC)
const _worldPos = new THREE.Vector3();
const _localTarget = new THREE.Vector3();
const _footWorldL = new THREE.Vector3();
const _footWorldR = new THREE.Vector3();
const _lookEuler = new THREE.Euler();
const _invQuat = new THREE.Quaternion();
const _lipTint = new THREE.Color('#8e4742');
const _procQuat = new THREE.Quaternion();
const _procEuler = new THREE.Euler();
const _tintTarget = new THREE.Color();

export interface MorphTargetInfo {
  name: string;
  value: number;
}

export interface CustomCharacterStatus {
  boyFileName: string | null;
  girlFileName: string | null;
  activeSource: 'boy_glb' | 'girl_glb' | 'girl_from_boy_glb' | 'procedural';
  triangleCount: number;
  hasSkeleton: boolean;
  hasEmbeddedAnimations: boolean;
}

interface StoredGlbAsset {
  fileName: string;
  buffer: ArrayBuffer;
}

interface ProceduralPartRef {
  obj: THREE.Object3D;
  restQuat: THREE.Quaternion;
  restPos: THREE.Vector3;
}

interface CustomPartRig {
  hips?: ProceduralPartRef;
  spine?: ProceduralPartRef;
  neck?: ProceduralPartRef;
  head?: ProceduralPartRef;
  leftArm?: ProceduralPartRef;
  rightArm?: ProceduralPartRef;
  leftForeArm?: ProceduralPartRef;
  rightForeArm?: ProceduralPartRef;
  leftUpLeg?: ProceduralPartRef;
  rightUpLeg?: ProceduralPartRef;
  leftLeg?: ProceduralPartRef;
  rightLeg?: ProceduralPartRef;
  leftFoot?: ProceduralPartRef;
  rightFoot?: ProceduralPartRef;
}

interface TintedClothMaterial {
  material: THREE.MeshStandardMaterial;
  originalColor: THREE.Color;
}

export class MosqueAvatar {
  public readonly root = new THREE.Group();
  private readonly characterScaleGroup = new THREE.Group();
  private readonly proceduralRoot = new THREE.Group();
  private customModelRoot: THREE.Group | null = null;
  private isRemoteLod: boolean;

  // Skeleton bones (procedural humanoid rig)
  private bones: Record<string, THREE.Bone> = {};
  private headBone: THREE.Object3D | null = null;
  private neckBone: THREE.Object3D | null = null;
  private hipsBone: THREE.Object3D | null = null;
  private leftFootBone: THREE.Object3D | null = null;
  private rightFootBone: THREE.Object3D | null = null;

  // Dynamic facial & anatomical elements
  private leftEyelid: THREE.Mesh | null = null;
  private rightEyelid: THREE.Mesh | null = null;
  private headMesh: THREE.Mesh | null = null;
  private neckMesh: THREE.Mesh | null = null;
  private headMeshGroup = new THREE.Group();
  private hairHolder = new THREE.Group();
  private headwearHolder = new THREE.Group();
  private torsoGarmentHolder = new THREE.Group();
  private hipGarmentHolder = new THREE.Group();
  private leftUpperSleeveHolder = new THREE.Group();
  private leftLowerSleeveHolder = new THREE.Group();
  private rightUpperSleeveHolder = new THREE.Group();
  private rightLowerSleeveHolder = new THREE.Group();
  private leftLegClothHolder = new THREE.Group();
  private rightLegClothHolder = new THREE.Group();
  private leftFootHolder = new THREE.Group();
  private rightFootHolder = new THREE.Group();
  private proceduralSkinnedOutfitHolder = new THREE.Group();
  private proceduralSkeleton: THREE.Skeleton | null = null;

  // PBR Materials
  private skinMat: THREE.MeshPhysicalMaterial;
  private lipMat: THREE.MeshStandardMaterial;
  private primaryClothMat: THREE.MeshPhysicalMaterial;
  private secondaryClothMat: THREE.MeshPhysicalMaterial;
  private songketMat: THREE.MeshPhysicalMaterial;
  private headwearMat: THREE.MeshPhysicalMaterial;
  private rigidHeadwearMat: THREE.MeshPhysicalMaterial;
  private hairMat: THREE.MeshStandardMaterial;
  private irisMat: THREE.MeshStandardMaterial;
  private sockMat: THREE.MeshStandardMaterial;
  private sandalMat: THREE.MeshStandardMaterial;
  private goldMat: THREE.MeshStandardMaterial;
  private agalMat: THREE.MeshStandardMaterial;

  // Cloth sway shader uniforms
  private clothUniforms: ClothSwayUniforms = {
    uTime: { value: 0 },
    uMoveSpeed: { value: 0 },
    uSwayStrength: { value: 1.0 },
  };

  // Skeletal AnimationMixer & crossfading state
  private mixer: THREE.AnimationMixer;
  private actions: Partial<Record<AnimationStateName, THREE.AnimationAction>> = {};
  private currentAnim: AnimationStateName = 'idle';
  private activeEmote: EmoteId | null = null;
  private emoteRemaining = 0;

  // Procedural life timers (random blink + smooth drift-free head look-at)
  private nextBlinkTimer = 3.2;
  private blinkPhase = 0; // 0 = open, >0 = blinking
  private lookYaw = 0;
  private lookPitch = 0;
  private appliedHeadLookQuat = new THREE.Quaternion();
  private appliedNeckLookQuat = new THREE.Quaternion();
  private hasAppliedLook = false;
  private isOutdoors = false;

  // Custom Boy / Girl GLB character assets, procedural rig fallback, clothing tinting & head attachment
  private boyGlbAsset: StoredGlbAsset | null = null;
  private girlGlbAsset: StoredGlbAsset | null = null;
  private activeGlbSource: CustomCharacterStatus['activeSource'] = 'procedural';
  private customTriangleCount = 0;
  private customHasSkeleton = false;
  private customHasEmbeddedAnims = false;
  private customHasFbxWalk = false;
  private customHasFbxIdle = false;
  private wasUsingCustomFbxWalk = false;
  private proceduralRestBones: TargetRestMap = new Map();
  private customRestBones: TargetRestMap = new Map();
  private fbxWalkAssets: Partial<Record<Gender, MixamoWalkAsset>> = {};
  private fbxIdleAssets: Partial<Record<Gender, MixamoWalkAsset>> = {};
  private customPartRig: CustomPartRig = {};
  private customRestY = 0;
  private customHeadCrownOffset = 0.2;
  private customWalkPhase = 0;
  private customIdleTime = 0;
  private customClothMaterials: TintedClothMaterial[] = [];
  private customBottomMaterials: TintedClothMaterial[] = [];
  private customTopMeshes: THREE.Object3D[] = [];
  private customBottomMeshes: THREE.Object3D[] = [];
  private customFootwearMeshes: THREE.Object3D[] = [];
  private customAtlasSkinnedMesh: THREE.SkinnedMesh | null = null;
  private customAtlasKeepWithFeetIdx: THREE.BufferAttribute | null = null;
  private customAtlasKeepNoFeetIdx: THREE.BufferAttribute | null = null;
  private customOutfitHolders: THREE.Group[] = [];
  private customIsRpmPose = false;
  private customIsModularAvatar = false;
  private customModularMaterials: Array<{
    name: string;
    material: THREE.MeshStandardMaterial;
    originalColor: THREE.Color;
  }> = [];
  private customArmRelaxX = 0;
  private customHeadwearHolder = new THREE.Group();
  private morphMeshes: THREE.Mesh[] = [];
  private customMorphValues = new Map<string, number>();

  // Floating Name & Emote Sprites
  private nameSprite: THREE.Sprite;
  private bodyVisible = true;
  private nameTagVisible = true;
  private emoteSprite: THREE.Sprite | null = null;
  private emoteElapsed = 0;
  private emoteDuration = 2.4;

  private config: AvatarConfig;

  constructor(
    config: AvatarConfig,
    contactShadowTex: THREE.Texture,
    options?: { isRemoteLod?: boolean },
  ) {
    ensureSharedAssets();
    this.config = { ...config };
    this.isRemoteLod = Boolean(options?.isRemoteLod);

    // Subtle subsurface skin PBR material
    this.skinMat = new THREE.MeshPhysicalMaterial({
      color: config.skin,
      roughness: 0.56,
      metalness: 0.0,
      sheen: 0.34,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#ffbfa0'),
      normalMap: sharedSkinNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
    });

    this.lipMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(config.skin).lerp(_lipTint, 0.32),
      roughness: 0.44,
      metalness: 0.02,
    });

    // Real cloth PBR materials (silk sheen vs cotton matte + normal map + vertex sway)
    this.primaryClothMat = new THREE.MeshPhysicalMaterial({
      color: config.primaryColor,
      roughness: 0.78,
      metalness: 0.02,
      sheen: 0.35,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color('#ffffff'),
      normalMap: sharedCottonNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      side: THREE.DoubleSide,
    });
    attachClothSwayShader(this.primaryClothMat, this.clothUniforms, 1.0);

    this.secondaryClothMat = new THREE.MeshPhysicalMaterial({
      color: config.secondaryColor,
      roughness: 0.82,
      metalness: 0.02,
      sheen: 0.25,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color('#ffffff'),
      normalMap: sharedCottonNormal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      side: THREE.DoubleSide,
    });
    attachClothSwayShader(this.secondaryClothMat, this.clothUniforms, 0.85);

    this.songketMat = new THREE.MeshPhysicalMaterial({
      color: config.secondaryColor,
      map: sharedSongketTex,
      roughness: 0.44,
      metalness: 0.22,
      sheen: 0.72,
      sheenRoughness: 0.35,
      sheenColor: new THREE.Color('#f4d87d'),
      normalMap: sharedSilkNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      side: THREE.DoubleSide,
    });
    attachClothSwayShader(this.songketMat, this.clothUniforms, 0.7);

    // Flowing veil / shawl material (with gentle cloth sway on lower drapes)
    this.headwearMat = new THREE.MeshPhysicalMaterial({
      color: config.headwearColor,
      roughness: 0.76,
      metalness: 0.02,
      sheen: 0.42,
      sheenRoughness: 0.48,
      sheenColor: new THREE.Color('#ffffff'),
      normalMap: sharedSilkNormal,
      normalScale: new THREE.Vector2(0.38, 0.38),
      side: THREE.DoubleSide,
    });
    attachClothSwayShader(this.headwearMat, this.clothUniforms, 0.85);

    // Structured / fitted headwear material (NO cloth sway wobble for songkok, kopiah, serban, hijab skullcap)
    this.rigidHeadwearMat = new THREE.MeshPhysicalMaterial({
      color: config.headwearColor,
      roughness: 0.8,
      metalness: 0.02,
      sheen: 0.34,
      sheenRoughness: 0.54,
      sheenColor: new THREE.Color('#ffffff'),
      normalMap: sharedCottonNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      side: THREE.DoubleSide,
    });

    this.hairMat = new THREE.MeshStandardMaterial({
      color: config.hairColor,
      roughness: 0.62,
      metalness: 0.06,
    });
    this.irisMat = new THREE.MeshStandardMaterial({
      color: config.eyeColor,
      roughness: 0.14,
      metalness: 0.05,
    });
    this.sockMat = new THREE.MeshStandardMaterial({
      color: 0x262930,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.sandalMat = new THREE.MeshStandardMaterial({
      color: 0x4b2f1c,
      roughness: 0.54,
      metalness: 0.08,
    });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.26,
      metalness: 0.88,
    });
    this.agalMat = new THREE.MeshStandardMaterial({
      color: 0x16161a,
      roughness: 0.72,
      metalness: 0.05,
    });

    // Grounded contact shadow disc right above carpet
    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.92),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
      }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.02;
    this.root.add(shadowDisc);

    this.root.add(this.characterScaleGroup);
    this.characterScaleGroup.add(this.proceduralRoot);

    // Build realistic 7.5-head rigged humanoid skeleton & anatomy
    this.buildProceduralHumanoid();
    this.proceduralRestBones = captureSkeletonRestPose(this.proceduralRoot, 'exact');

    // Initialize AnimationMixer on the procedural skeleton
    this.mixer = new THREE.AnimationMixer(this.proceduralRoot);
    this.setupProceduralActions();
    void this.loadExternalWalkAnimations();

    // Apply initial fabric, body proportions, hair, outfit, headwear, and footwear
    this.applyMaterialsAndProportions();
    this.rebuildHair();
    this.rebuildOutfitAndHeadwear();
    this.rebuildFootwear();

    // Floating name tag above head
    this.nameSprite = makeNameTagSprite(config.name);
    this.nameSprite.position.set(0, 1.98, 0);
    this.root.add(this.nameSprite);
  }

  // ---------------------------------------------------------------------------
  // 1. REALISTIC 7.5-HEAD PROPORTIONAL RIGGED HUMANOID BUILDER
  // Total standing height ≈ 1.72m (Head ≈ 0.228m → 7.54 heads tall)
  // ---------------------------------------------------------------------------
  private buildProceduralHumanoid() {
    const seg = this.isRemoteLod ? 10 : 18;
    const limbSeg = this.isRemoteLod ? 8 : 14;

    // Hierarchical Skeleton Bones
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    hips.position.set(0, 0.9, 0);

    const spine = new THREE.Bone();
    spine.name = 'Spine';
    spine.position.set(0, 0.14, 0);
    hips.add(spine);

    const chest = new THREE.Bone();
    chest.name = 'Chest';
    chest.position.set(0, 0.22, 0);
    spine.add(chest);

    const neck = new THREE.Bone();
    neck.name = 'Neck';
    neck.position.set(0, 0.22, 0);
    chest.add(neck);

    const head = new THREE.Bone();
    head.name = 'Head';
    head.position.set(0, 0.085, 0);
    neck.add(head);

    // Arms (graceful feminine shoulder proportions matching reference turnarounds)
    const leftUpperArm = new THREE.Bone();
    leftUpperArm.name = 'LeftUpperArm';
    leftUpperArm.position.set(-0.165, 0.175, 0);
    chest.add(leftUpperArm);

    const leftForeArm = new THREE.Bone();
    leftForeArm.name = 'LeftForeArm';
    leftForeArm.position.set(0, -0.29, 0);
    leftUpperArm.add(leftForeArm);

    const rightUpperArm = new THREE.Bone();
    rightUpperArm.name = 'RightUpperArm';
    rightUpperArm.position.set(0.165, 0.175, 0);
    chest.add(rightUpperArm);

    const rightForeArm = new THREE.Bone();
    rightForeArm.name = 'RightForeArm';
    rightForeArm.position.set(0, -0.29, 0);
    rightUpperArm.add(rightForeArm);

    // Legs (attached to Hips at y = 0.90m → 0.44m thigh + 0.42m shin + 0.04m ankle/sole = 0.90m)
    const leftThigh = new THREE.Bone();
    leftThigh.name = 'LeftThigh';
    leftThigh.position.set(-0.095, -0.02, 0);
    hips.add(leftThigh);

    const leftShin = new THREE.Bone();
    leftShin.name = 'LeftShin';
    leftShin.position.set(0, -0.43, 0);
    leftThigh.add(leftShin);

    const leftFoot = new THREE.Bone();
    leftFoot.name = 'LeftFoot';
    leftFoot.position.set(0, -0.41, 0);
    leftShin.add(leftFoot);

    const rightThigh = new THREE.Bone();
    rightThigh.name = 'RightThigh';
    rightThigh.position.set(0.095, -0.02, 0);
    hips.add(rightThigh);

    const rightShin = new THREE.Bone();
    rightShin.name = 'RightShin';
    rightShin.position.set(0, -0.43, 0);
    rightThigh.add(rightShin);

    const rightFoot = new THREE.Bone();
    rightFoot.name = 'RightFoot';
    rightFoot.position.set(0, -0.41, 0);
    rightShin.add(rightFoot);

    this.proceduralRoot.add(hips);
    this.bones = {
      Hips: hips,
      Spine: spine,
      Chest: chest,
      Neck: neck,
      Head: head,
      LeftUpperArm: leftUpperArm,
      LeftForeArm: leftForeArm,
      RightUpperArm: rightUpperArm,
      RightForeArm: rightForeArm,
      LeftThigh: leftThigh,
      LeftShin: leftShin,
      LeftFoot: leftFoot,
      RightThigh: rightThigh,
      RightShin: rightShin,
      RightFoot: rightFoot,
    };
    this.hipsBone = hips;
    this.neckBone = neck;
    this.headBone = head;
    this.leftFootBone = leftFoot;
    this.rightFootBone = rightFoot;

    // --- Anatomical Neck (trapezius base flare seated naturally beneath jawline & occiput) ---
    const neckMesh = new THREE.Mesh(
      buildAnatomicalNeckGeometry(this.config.gender === 'female', limbSeg),
      this.skinMat,
    );
    neckMesh.castShadow = true;
    this.neckMesh = neckMesh;
    neck.add(neckMesh);

    // --- Anatomical Sculpted Human Head (seamless deformed cranium/jaw + crisp realistic features) ---
    head.add(this.headMeshGroup);

    const headGeo = buildSculptedHeadGeometry(this.isRemoteLod ? 14 : 32, this.config.gender === 'female');
    const headMesh = new THREE.Mesh(headGeo, this.skinMat);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.headMesh = headMesh;
    this.headMeshGroup.add(headMesh);

    // Sculpted Nose (graceful tapered bridge + rounded tip + subtle nostril wings)
    const noseBridge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0052, 0.0082, 0.036, 10),
      this.skinMat,
    );
    noseBridge.position.set(0, 0.114, 0.088);
    noseBridge.rotation.x = -0.34;
    this.headMeshGroup.add(noseBridge);

    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0092, 10, 10), this.skinMat);
    noseTip.scale.set(1.08, 0.84, 0.92);
    noseTip.position.set(0, 0.096, 0.096);
    this.headMeshGroup.add(noseTip);

    for (const side of [-1, 1]) {
      const nostrilWing = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 8, 8), this.skinMat);
      nostrilWing.scale.set(1.05, 0.78, 0.9);
      nostrilWing.position.set(side * 0.0078, 0.0935, 0.09);
      this.headMeshGroup.add(nostrilWing);
    }

    // Refined Sculpted Lips (harmonized with skin tone: upper bow + soft lower lip)
    const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.022, 4, 8), this.lipMat);
    upperLip.rotation.z = Math.PI / 2;
    upperLip.scale.set(1.0, 1.0, 0.72);
    upperLip.position.set(0, 0.0672, 0.0785);
    this.headMeshGroup.add(upperLip);

    const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.019, 4, 8), this.lipMat);
    lowerLip.rotation.z = Math.PI / 2;
    lowerLip.scale.set(1.0, 1.0, 0.76);
    lowerLip.position.set(0, 0.0622, 0.0778);
    this.headMeshGroup.add(lowerLip);

    // Sculpted Left & Right Ears (angled slightly rearward against the temples)
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 10), this.skinMat);
      ear.scale.set(0.32, 1.12, 0.68);
      ear.position.set(side * 0.075, 0.116, -0.012);
      ear.rotation.y = side * -0.24;
      ear.rotation.z = side * -0.08;
      this.headMeshGroup.add(ear);
    }

    // Realistic Eyes (spherical sclera + curved iris/pupil + concentric upper/lower eyelids + lash line + arched brows)
    const scleraMat = new THREE.MeshPhysicalMaterial({
      color: 0xf7f5f0,
      roughness: 0.12,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x090a0d });
    const lashMat = new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.7 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.0285, 0.1255, 0.0725);
      // Slight natural outward conformity with facial curvature
      eyeGroup.rotation.y = side * 0.11;

      const eyeRadius = 0.0124;
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius, 14, 12), scleraMat);
      eyeGroup.add(sclera);

      // Curved iris cap hugging the eyeball surface
      const iris = new THREE.Mesh(
        new THREE.SphereGeometry(eyeRadius + 0.00035, 14, 8, 0, Math.PI * 2, 0, 0.46),
        this.irisMat,
      );
      iris.rotation.x = Math.PI / 2;
      eyeGroup.add(iris);

      // Curved dark pupil centered in iris
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(eyeRadius + 0.00055, 12, 6, 0, Math.PI * 2, 0, 0.22),
        pupilMat,
      );
      pupil.rotation.x = Math.PI / 2;
      eyeGroup.add(pupil);

      // Subtle warm corneal specular catchlight
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0014, 6, 6), glintMat);
      glint.position.set(side * -0.0022, 0.0024, eyeRadius + 0.0004);
      eyeGroup.add(glint);

      // Concentric Spherical Upper Eyelid (uniformly spherical so rotation glides cleanly with zero clipping)
      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(eyeRadius + 0.0012, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
        this.skinMat,
      );
      // Thin dark upper lash-line rim centered along the front (+Z) edge of the eyelid
      const lashArc = new THREE.Mesh(
        new THREE.TorusGeometry(eyeRadius + 0.0014, 0.00095, 6, 14, Math.PI * 0.72),
        lashMat,
      );
      lashArc.rotation.set(Math.PI / 2, -Math.PI * 0.14, 0);
      lashArc.position.y = -0.0012;
      lid.add(lashArc);

      lid.rotation.x = -0.44; // Calm, natural open resting angle
      eyeGroup.add(lid);
      if (side === -1) this.leftEyelid = lid;
      else this.rightEyelid = lid;

      // Subtle static lower eyelid fold hugging the lower rim of the eye
      const lowerLid = new THREE.Mesh(
        new THREE.SphereGeometry(
          eyeRadius + 0.0011,
          12,
          8,
          0,
          Math.PI * 2,
          Math.PI * 0.68,
          Math.PI * 0.32,
        ),
        this.skinMat,
      );
      lowerLid.rotation.x = -0.18;
      eyeGroup.add(lowerLid);

      // Sculpted Gently Arched Eyebrow conforming to the brow ridge
      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.013, 0.1445, 0.085),
        new THREE.Vector3(side * 0.029, 0.1495, 0.0825),
        new THREE.Vector3(side * 0.0445, 0.1455, 0.072),
      ]);
      const brow = new THREE.Mesh(
        new THREE.TubeGeometry(browCurve, 8, this.config.gender === 'female' ? 0.0022 : 0.003, 6, false),
        this.hairMat,
      );
      this.headMeshGroup.add(brow);
      this.headMeshGroup.add(eyeGroup);
    }

    // Hair & Headwear mount inside headMeshGroup so Face Shape slider keeps perfect fit with zero clipping
    this.headMeshGroup.add(this.hairHolder);
    this.headMeshGroup.add(this.headwearHolder);

    // --- Anatomical Forearms & Detailed Hands with 5 Fingers ---
    const buildHand = (parent: THREE.Bone, side: -1 | 1) => {
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.255, 0);

      // Wrist + sculpted organic rounded palm
      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.027, 0.042, 10), this.skinMat);
      wrist.scale.set(1.06, 1.0, 0.82);
      wrist.position.y = 0.012;
      handGroup.add(wrist);

      const palm = new THREE.Mesh(buildSculptedPalmGeometry(), this.skinMat);
      palm.position.set(0, -0.038, 0.002);
      palm.castShadow = true;
      handGroup.add(palm);

      if (!this.isRemoteLod) {
        // 4 articulated finger silhouettes (index, middle, ring, pinky)
        const fingerSpecs: Array<[number, number, number]> = [
          [side * -0.023, 0.062, 0.0072],
          [side * -0.007, 0.068, 0.0075],
          [side * 0.009, 0.063, 0.0072],
          [side * 0.024, 0.052, 0.0064],
        ];
        fingerSpecs.forEach(([fx, flen, frad]) => {
          const finger = new THREE.Mesh(new THREE.CapsuleGeometry(frad, flen * 0.55, 4, 6), this.skinMat);
          finger.position.set(fx, -0.078 - flen * 0.34, 0.004);
          finger.rotation.x = -0.14; // Natural relaxed curve
          handGroup.add(finger);
        });

        // Sculpted Thumb angled naturally
        const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.032, 4, 6), this.skinMat);
        thumb.position.set(side * -0.04, -0.046, 0.014);
        thumb.rotation.z = side * -0.52;
        thumb.rotation.x = -0.22;
        handGroup.add(thumb);
      } else {
        // Lighter LOD mitten silhouette for distant/remote players
        const fingersLod = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.05, 4, 6), this.skinMat);
        fingersLod.scale.set(1.25, 1.0, 0.55);
        fingersLod.position.set(0, -0.095, 0.005);
        handGroup.add(fingersLod);
      }

      parent.add(handGroup);
    };

    buildHand(leftForeArm, -1);
    buildHand(rightForeArm, 1);

    // Mount cloth holders directly onto skeleton bones so every garment moves with the skeleton
    spine.add(this.torsoGarmentHolder);
    hips.add(this.hipGarmentHolder);
    leftUpperArm.add(this.leftUpperSleeveHolder);
    leftForeArm.add(this.leftLowerSleeveHolder);
    rightUpperArm.add(this.rightUpperSleeveHolder);
    rightForeArm.add(this.rightLowerSleeveHolder);
    leftThigh.add(this.leftLegClothHolder);
    rightThigh.add(this.rightLegClothHolder);
    leftFoot.add(this.leftFootHolder);
    rightFoot.add(this.rightFootHolder);

    // Build real THREE.Skeleton from procedural bones (in pristine rest pose) for SkinnedMesh garments
    this.proceduralRoot.updateMatrixWorld(true);
    this.proceduralSkeleton = new THREE.Skeleton(Object.values(this.bones));
    this.proceduralRoot.add(this.proceduralSkinnedOutfitHolder);
  }

  private setupProceduralActions() {
    if (!sharedClips) return;
    this.actions = {};
    (Object.keys(sharedClips) as AnimationStateName[]).forEach((name) => {
      const action = this.mixer.clipAction(sharedClips![name]);
      if (name === 'idle' || name === 'walk' || name === 'run') {
        action.loop = THREE.LoopRepeat;
      } else {
        action.loop = THREE.LoopOnce;
        action.clampWhenFinished = false;
      }
      this.actions[name] = action;
    });
    this.actions.idle?.play();
    this.currentAnim = 'idle';
    this.applyFbxWalkClipForActiveModel();
  }

  private async loadExternalWalkAnimations() {
    const [maleWalk, femaleWalk, maleIdle, femaleIdle] = await Promise.all([
      loadMixamoWalkAsset('male'),
      loadMixamoWalkAsset('female'),
      loadMixamoIdleAsset('male'),
      loadMixamoIdleAsset('female'),
    ]);
    if (maleWalk) this.fbxWalkAssets.male = maleWalk;
    if (femaleWalk) this.fbxWalkAssets.female = femaleWalk;
    if (maleIdle) this.fbxIdleAssets.male = maleIdle;
    if (femaleIdle) this.fbxIdleAssets.female = femaleIdle;
    this.applyFbxWalkClipForActiveModel();
  }

  private applyFbxWalkClipForActiveModel() {
    const walkAsset = this.fbxWalkAssets[this.config.gender];
    const idleAsset = this.fbxIdleAssets[this.config.gender];
    if (!walkAsset && !idleAsset) return;

    const wasMoving = this.currentAnim === 'walk' || this.currentAnim === 'run';
    const wasIdle = this.currentAnim === 'idle';

    if (this.customModelRoot) {
      if (this.customHasEmbeddedAnims || this.customRestBones.size === 0) return;

      if (walkAsset) {
        const walkClip = buildRetargetedCustomWalkClip(walkAsset, this.customRestBones, 'walk');
        if (walkClip) {
          const runClip = walkClip.clone();
          runClip.name = 'run';
          this.actions.walk?.stop();
          this.actions.run?.stop();
          const walkAction = this.mixer.clipAction(walkClip);
          walkAction.loop = THREE.LoopRepeat;
          const runAction = this.mixer.clipAction(runClip);
          runAction.loop = THREE.LoopRepeat;
          this.actions.walk = walkAction;
          this.actions.run = runAction;
          this.customHasFbxWalk = true;
        }
      }

      if (idleAsset) {
        const idleClip = buildRetargetedCustomWalkClip(idleAsset, this.customRestBones, 'idle');
        if (idleClip) {
          this.actions.idle?.stop();
          const idleAction = this.mixer.clipAction(idleClip);
          idleAction.loop = THREE.LoopRepeat;
          this.actions.idle = idleAction;
          this.customHasFbxIdle = true;
        }
      }

      if (!this.activeEmote) {
        if (wasMoving && this.actions[this.currentAnim]) {
          this.actions[this.currentAnim]?.reset().play();
        } else if (wasIdle && this.actions.idle) {
          this.actions.idle.reset().play();
        }
      }
      return;
    }

    if (this.proceduralRestBones.size === 0) return;

    if (walkAsset) {
      const walkClip = buildRetargetedProceduralWalkClip(walkAsset, this.proceduralRestBones, 'walk');
      if (walkClip) {
        const runClip = walkClip.clone();
        runClip.name = 'run';
        this.actions.walk?.stop();
        this.actions.run?.stop();
        const walkAction = this.mixer.clipAction(walkClip);
        walkAction.loop = THREE.LoopRepeat;
        const runAction = this.mixer.clipAction(runClip);
        runAction.loop = THREE.LoopRepeat;
        this.actions.walk = walkAction;
        this.actions.run = runAction;
      }
    }

    if (idleAsset) {
      const idleClip = buildRetargetedProceduralWalkClip(idleAsset, this.proceduralRestBones, 'idle');
      if (idleClip) {
        this.actions.idle?.stop();
        const idleAction = this.mixer.clipAction(idleClip);
        idleAction.loop = THREE.LoopRepeat;
        this.actions.idle = idleAction;
      }
    }

    if (!this.activeEmote) {
      if (wasMoving && this.actions[this.currentAnim]) {
        this.actions[this.currentAnim]?.reset().play();
      } else if (wasIdle && this.actions.idle) {
        this.actions.idle.reset().play();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. MATERIALS, PROPORTIONS, HAIR, MODEST OUTFITS & INDOOR/OUTDOOR FOOTWEAR
  // ---------------------------------------------------------------------------
  private applyMaterialsAndProportions() {
    const c = this.config;
    this.skinMat.color.set(c.skin);
    this.lipMat.color.set(c.skin).lerp(_lipTint, 0.32);
    this.irisMat.color.set(c.eyeColor);
    this.hairMat.color.set(c.hairColor);
    this.primaryClothMat.color.set(c.primaryColor);
    this.secondaryClothMat.color.set(c.secondaryColor);
    this.songketMat.color.set(c.secondaryColor);

    const effectiveHeadwearColor =
      c.headwear === 'telekung_hood' ? c.primaryColor : c.headwearColor;
    this.headwearMat.color.set(effectiveHeadwearColor);
    this.rigidHeadwearMat.color.set(effectiveHeadwearColor);

    // Silk sheen vs Cotton matte finish
    const isSilk = c.fabric === 'silk';
    this.primaryClothMat.roughness = isSilk ? 0.44 : 0.88;
    this.primaryClothMat.sheen = isSilk ? 0.85 : 0.16;
    this.primaryClothMat.sheenRoughness = isSilk ? 0.32 : 0.72;
    this.primaryClothMat.normalMap = isSilk ? sharedSilkNormal : sharedCottonNormal;
    this.primaryClothMat.needsUpdate = true;

    this.secondaryClothMat.roughness = isSilk ? 0.48 : 0.88;
    this.secondaryClothMat.sheen = isSilk ? 0.72 : 0.14;
    this.secondaryClothMat.normalMap = isSilk ? sharedSilkNormal : sharedCottonNormal;
    this.secondaryClothMat.needsUpdate = true;

    this.headwearMat.roughness = isSilk ? 0.46 : 0.82;
    this.headwearMat.sheen = isSilk ? 0.75 : 0.2;
    this.headwearMat.map = c.headwear === 'ghutrah' ? sharedGhutrahTex : null;
    this.headwearMat.needsUpdate = true;

    const isVelvetSongkok = c.headwear === 'songkok';
    this.rigidHeadwearMat.roughness = isVelvetSongkok ? 0.9 : isSilk ? 0.48 : 0.82;
    this.rigidHeadwearMat.sheen = isVelvetSongkok ? 0.28 : isSilk ? 0.68 : 0.2;
    this.rigidHeadwearMat.normalMap = isSilk && !isVelvetSongkok ? sharedSilkNormal : sharedCottonNormal;
    this.rigidHeadwearMat.map = c.headwear === 'ghutrah' ? sharedGhutrahTex : null;
    this.rigidHeadwearMat.needsUpdate = true;

    // Height & Build scaling (preserves 7.5-head natural stature)
    const genderHeightFactor = c.gender === 'female' ? 0.955 : 1.0;
    const hScale = c.height * genderHeightFactor;
    const bScale = c.build;
    this.characterScaleGroup.scale.set(bScale, hScale, bScale * 0.98 + 0.02);

    // Subtle shoulder & hip anatomical framing
    if (this.bones.LeftUpperArm && this.bones.RightUpperArm) {
      const shoulderX = c.gender === 'female' ? 0.184 : 0.214;
      this.bones.LeftUpperArm.position.x = -shoulderX;
      this.bones.RightUpperArm.position.x = shoulderX;
    }

    // Face shape contour (slender -1 to fuller +1)
    const faceWidth = 1.0 + c.faceShape * 0.11;
    const faceDepth = 1.0 + c.faceShape * 0.05;
    this.headMeshGroup.scale.set(faceWidth, 1.0, faceDepth);

    // Apply faceShape & build to any uploaded GLB/VRM morph targets if present
    this.applyCustomMorphTargets();

    // Update name tag elevation for character height
    if (this.nameSprite) {
      this.nameSprite.position.y = 1.94 * hScale;
    }
  }

  private clearGroup(group: THREE.Group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry?.dispose();
        }
      });
    }
  }

  private rebuildHair() {
    this.clearGroup(this.hairHolder);
    const { hairStyle, headwear } = this.config;

    // Respectfully tuck hair fully inside full-coverage female hijab/tudung/khimar/telekung & ghutrah
    const fullyCovered =
      headwear === 'tudung_bawal' ||
      headwear === 'hijab_shawl' ||
      headwear === 'khimar' ||
      headwear === 'telekung_hood' ||
      headwear === 'ghutrah';

    if (hairStyle === 'none' || fullyCovered) return;

    const seg = this.isRemoteLod ? 10 : 18;
    const underHat = headwear === 'songkok' || headwear === 'kopiah' || headwear === 'serban';

    // Open-front contoured scalp hair cap (leaves forehead & face 100% clear)
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(
        underHat ? 0.08 : 0.083,
        seg,
        14,
        0,
        Math.PI * 2,
        0,
        Math.PI * (underHat ? 0.54 : 0.58),
      ),
      this.hairMat,
    );
    cap.scale.set(0.99, 1.08, 1.15);
    cap.position.set(0, underHat ? 0.124 : 0.128, -0.01);
    cap.rotation.x = -Math.PI / 2 + 0.38;
    cap.castShadow = true;
    this.hairHolder.add(cap);

    // Subtle fitted sideburns / temple framing
    for (const side of [-1, 1]) {
      const temple = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.032, 4, 6), this.hairMat);
      temple.position.set(side * 0.072, 0.132, 0.014);
      temple.rotation.x = 0.12;
      this.hairHolder.add(temple);
    }

    // Clean face-conforming trimmed jawline beard & moustache for male avatar
    if (this.config.gender === 'male' && !this.isRemoteLod && this.headMesh) {
      const beardGeo = buildConformingBeardGeometry(this.headMesh.geometry);
      if (beardGeo.attributes.position && beardGeo.attributes.position.count > 0) {
        const beardMesh = new THREE.Mesh(beardGeo, this.hairMat);
        beardMesh.castShadow = false;
        this.hairHolder.add(beardMesh);
      } else {
        beardGeo.dispose();
      }
    }

    if (hairStyle === 'parted' && !underHat) {
      const sweep = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.072, 4, 8), this.hairMat);
      sweep.position.set(0.014, 0.194, 0.044);
      sweep.rotation.set(0.28, 0.16, 1.38);
      this.hairHolder.add(sweep);
    } else if (hairStyle === 'waves') {
      // Open-front back-flowing hair drape (never clips front neck or cheeks)
      const backDrape = new THREE.Mesh(
        createLathe(
          [
            [0.088, -0.02],
            [0.092, 0.055],
            [0.084, 0.135],
          ],
          seg,
          Math.PI * 0.36,
          Math.PI * 1.28,
        ),
        this.hairMat,
      );
      backDrape.position.set(0, 0.0, -0.014);
      backDrape.castShadow = true;
      this.hairHolder.add(backDrape);
    } else if (hairStyle === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), this.hairMat);
      bun.position.set(0, 0.114, -0.104);
      bun.castShadow = true;
      this.hairHolder.add(bun);
    }
  }

  private rebuildOutfitAndHeadwear() {
    this.clearGroup(this.torsoGarmentHolder);
    this.clearGroup(this.hipGarmentHolder);
    this.clearGroup(this.leftUpperSleeveHolder);
    this.clearGroup(this.leftLowerSleeveHolder);
    this.clearGroup(this.rightUpperSleeveHolder);
    this.clearGroup(this.rightLowerSleeveHolder);
    this.clearGroup(this.leftLegClothHolder);
    this.clearGroup(this.rightLegClothHolder);
    this.clearGroup(this.headwearHolder);
    this.clearGroup(this.proceduralSkinnedOutfitHolder);

    const { outfit, headwear, gender } = this.config;
    const seg = this.isRemoteLod ? 12 : 22;
    const limbSeg = this.isRemoteLod ? 8 : 14;
    const isFemale = gender === 'female';

    // 1. Anatomically Sculpted Torso Garment (sloping trapezius, squared chest/pectorals, lumbar S-curve)
    const torsoSeg = this.isRemoteLod ? 14 : 28;
    const torsoGeo = buildAnatomicalTorsoGeometry({
      isFemale,
      isTelekung: outfit === 'telekung',
      radialSegs: torsoSeg,
      heightSegs: this.isRemoteLod ? 12 : 22,
    });
    const torsoMesh = new THREE.Mesh(torsoGeo, this.primaryClothMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.torsoGarmentHolder.add(torsoMesh);

    // Modest Collar & Gold Placket / Cekak Musang Buttons (aligned cleanly with anatomical neck & chest)
    const chestFrontZ = isFemale ? 0.136 : 0.148;
    if (outfit === 'baju_melayu' || outfit === 'kurta' || outfit === 'thobe') {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.04, 18), this.primaryClothMat);
      collar.position.set(0, 0.464, -0.012);
      this.torsoGarmentHolder.add(collar);

      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.069, 0.0042, 6, 18), this.goldMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(0, 0.483, -0.012);
      this.torsoGarmentHolder.add(trim);

      const placket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.15, 0.01), this.primaryClothMat);
      placket.position.set(0, 0.355, chestFrontZ);
      this.torsoGarmentHolder.add(placket);

      // Traditional gold Baju Melayu / Kurta buttons (butang cekak musang)
      for (const by of [0.448, 0.404, 0.36, 0.316]) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 8, 8), this.goldMat);
        btn.scale.set(1.0, 1.0, 0.65);
        btn.position.set(0, by, by > 0.43 ? 0.062 : chestFrontZ + 0.005);
        this.torsoGarmentHolder.add(btn);
      }
    } else if (outfit === 'shirt_trousers') {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.012, 6, 18), this.primaryClothMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.455, -0.012);
      this.torsoGarmentHolder.add(collar);
    } else if (outfit === 'abaya' || outfit === 'baju_kurung') {
      // Subtle gilded modest neckline trim
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.0042, 6, 18), this.goldMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(0, 0.455, -0.012);
      this.torsoGarmentHolder.add(trim);
    }

    // 2. Full-Length Anatomically Sculpted Sleeves (deltoid, bicep/tricep, elbow bridge & forearm taper)
    const sleeveWide =
      outfit === 'abaya' || outfit === 'telekung' || outfit === 'baju_kurung'
        ? 1.18
        : isFemale
          ? 0.94
          : 1.02;
    const upperSleeveGeo = buildAnatomicalArmGeometry({
      part: 'upper',
      sleeveWide,
      isFemale,
      radialSegs: limbSeg,
    });
    const lowerSleeveGeo = buildAnatomicalArmGeometry({
      part: 'lower',
      sleeveWide,
      isFemale,
      radialSegs: limbSeg,
    });
    const elbowRadius = 0.047 * sleeveWide * (isFemale ? 0.9 : 1.0);

    const buildSleeves = (upperH: THREE.Group, lowerH: THREE.Group) => {
      const uMesh = new THREE.Mesh(upperSleeveGeo.clone(), this.primaryClothMat);
      uMesh.castShadow = true;
      upperH.add(uMesh);

      // Seamless elbow joint bridge so bending arms never shows a gap
      const elbowCap = new THREE.Mesh(
        new THREE.SphereGeometry(elbowRadius, 10, 10),
        this.primaryClothMat,
      );
      elbowCap.position.y = 0.004;
      lowerH.add(elbowCap);

      const lMesh = new THREE.Mesh(lowerSleeveGeo.clone(), this.primaryClothMat);
      lMesh.castShadow = true;
      lowerH.add(lMesh);

      // Subtle embroidered gold cuff on festive / formal outfits
      if (outfit === 'baju_melayu' || outfit === 'abaya' || outfit === 'baju_kurung') {
        const cuff = new THREE.Mesh(
          new THREE.CylinderGeometry(
            0.041 * sleeveWide * (isFemale ? 0.9 : 1.0),
            0.041 * sleeveWide * (isFemale ? 0.9 : 1.0),
            0.018,
            12,
          ),
          this.goldMat,
        );
        cuff.position.y = -0.232;
        lowerH.add(cuff);
      }
    };
    buildSleeves(this.leftUpperSleeveHolder, this.leftLowerSleeveHolder);
    buildSleeves(this.rightUpperSleeveHolder, this.rightLowerSleeveHolder);
    upperSleeveGeo.dispose();
    lowerSleeveGeo.dispose();

    // 3. Anatomically Sculpted Lower Garment — Skirts / Robes / Samping / Trousers (100% modest coverage)
    const isFullSkirtOrRobe =
      outfit === 'thobe' ||
      outfit === 'abaya' ||
      outfit === 'baju_kurung' ||
      outfit === 'telekung' ||
      outfit === 'tunic_skirt';

    if (isFullSkirtOrRobe) {
      // Flowing modest ankle-length robe or kain skirt attached to Hips with natural drape pleats
      const robeMat =
        outfit === 'baju_kurung' || outfit === 'tunic_skirt'
          ? this.secondaryClothMat
          : this.primaryClothMat;

      const skirtGeo = buildAnatomicalLowerGarmentGeometry({
        kind: 'skirt',
        isFemale,
        radialSegs: torsoSeg,
      });
      const skirtMesh = new THREE.Mesh(skirtGeo, robeMat);
      skirtMesh.castShadow = true;
      skirtMesh.receiveShadow = true;
      this.hipGarmentHolder.add(skirtMesh);

      // Tunic/Baju Kurung/Telekung knee-length peplum over-tunic
      if (outfit === 'baju_kurung' || outfit === 'tunic_skirt' || outfit === 'telekung') {
        const tunicGeo = buildAnatomicalLowerGarmentGeometry({
          kind: outfit === 'telekung' ? 'telekung_tunic' : 'tunic',
          isFemale,
          radialSegs: torsoSeg,
        });
        const tunic = new THREE.Mesh(tunicGeo, this.primaryClothMat);
        tunic.castShadow = true;
        this.hipGarmentHolder.add(tunic);
      }

      // Inner modest under-trouser legs so sitting/sujud postures never expose gaps
      this.buildTrouserLegs(limbSeg, robeMat);
    } else {
      // Men's Baju Melayu (with Songket Samping), Kurta, or Plain Shirt & Trousers
      const trouserMat =
        outfit === 'baju_melayu' ? this.primaryClothMat : this.secondaryClothMat;

      const pelvis = new THREE.Mesh(
        buildAnatomicalLowerGarmentGeometry({
          kind: 'pelvis',
          isFemale,
          radialSegs: torsoSeg,
          heightSegs: 12,
        }),
        trouserMat,
      );
      pelvis.castShadow = true;
      this.hipGarmentHolder.add(pelvis);

      // Baju Melayu woven gold-threaded Samping OR Kurta long tunic hem
      if (outfit === 'baju_melayu') {
        const samping = new THREE.Mesh(
          buildAnatomicalLowerGarmentGeometry({
            kind: 'samping',
            isFemale,
            radialSegs: torsoSeg,
          }),
          this.songketMat,
        );
        samping.castShadow = true;
        this.hipGarmentHolder.add(samping);

        // Tailored folded samping waistband (lipatan pinggang)
        const waistband = new THREE.Mesh(
          new THREE.TorusGeometry(0.186, 0.015, 8, torsoSeg),
          this.songketMat,
        );
        waistband.rotation.x = Math.PI / 2;
        waistband.scale.set(1.0, 0.74, 1.0);
        waistband.position.set(0, 0.072, -0.004);
        this.hipGarmentHolder.add(waistband);
      } else if (outfit === 'kurta') {
        const kurtaHem = new THREE.Mesh(
          buildAnatomicalLowerGarmentGeometry({
            kind: 'kurta_hem',
            isFemale,
            radialSegs: torsoSeg,
          }),
          this.primaryClothMat,
        );
        kurtaHem.castShadow = true;
        this.hipGarmentHolder.add(kurtaHem);
      }

      this.buildTrouserLegs(limbSeg, trouserMat);
    }

    // 4. Headwear (Songkok, Kopiah, Ghutrah, Serban, Tudung Bawal, Hijab Shawl, Khimar, Telekung Hood)
    this.buildHeadwear(headwear, seg);
  }

  private buildTrouserLegs(limbSeg: number, mat: THREE.Material) {
    const isFemale = this.config.gender === 'female';
    const thighGeo = buildAnatomicalLegGeometry({
      part: 'thigh',
      isFemale,
      radialSegs: limbSeg,
    });
    const shinGeo = buildAnatomicalLegGeometry({
      part: 'shin',
      isFemale,
      radialSegs: limbSeg,
    });

    const lt = new THREE.Mesh(thighGeo, mat);
    lt.castShadow = true;
    this.leftLegClothHolder.add(lt);

    const rt = new THREE.Mesh(thighGeo.clone(), mat);
    rt.castShadow = true;
    this.rightLegClothHolder.add(rt);

    // Mount lower trouser cuffs on Shin bones
    const clearOldShins = (shinBone: THREE.Bone) => {
      const old = shinBone.getObjectByName('ShinCloth');
      if (old) {
        shinBone.remove(old);
        (old as THREE.Mesh).geometry?.dispose();
      }
    };
    if (this.bones.LeftShin && this.bones.RightShin) {
      clearOldShins(this.bones.LeftShin);
      clearOldShins(this.bones.RightShin);

      const ls = new THREE.Mesh(shinGeo, mat);
      ls.name = 'ShinCloth';
      ls.castShadow = true;
      this.bones.LeftShin.add(ls);

      const rs = new THREE.Mesh(shinGeo.clone(), mat);
      rs.name = 'ShinCloth';
      rs.castShadow = true;
      this.bones.RightShin.add(rs);
    }
  }

  private buildHeadwear(headwear: AvatarConfig['headwear'], seg: number) {
    if (headwear === 'none') return;

    if (headwear === 'songkok') {
      // Classic structured velvet Malay Songkok (oval tapered boat cap — zero wobble)
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.078, 0.085, 0.096, seg),
        this.rigidHeadwearMat,
      );
      body.scale.set(1.0, 1.0, 1.2);
      body.position.set(0, 0.214, -0.008);
      body.rotation.x = -0.05;
      body.castShadow = true;
      this.headwearHolder.add(body);
    } else if (headwear === 'kopiah') {
      // Structured embroidered Kopiah / Kufi cap (zero wobble)
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.079, 0.084, 0.064, seg),
        this.rigidHeadwearMat,
      );
      cap.scale.set(1.0, 1.0, 1.14);
      cap.position.set(0, 0.198, -0.008);
      cap.rotation.x = -0.04;
      cap.castShadow = true;
      this.headwearHolder.add(cap);

      const topDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.079, seg, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        this.rigidHeadwearMat,
      );
      topDome.scale.set(1.0, 0.28, 1.14);
      topDome.position.set(0, 0.228, -0.009);
      this.headwearHolder.add(topDome);

      const trim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.012, seg),
        this.goldMat,
      );
      trim.scale.set(1.0, 1.0, 1.14);
      trim.position.set(0, 0.172, -0.007);
      trim.rotation.x = -0.04;
      this.headwearHolder.add(trim);
    } else if (headwear === 'ghutrah') {
      // Arab Ghutrah: open-front rear skull hood + open-front shoulder drape + black Agal cord
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.094, seg, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
        this.rigidHeadwearMat,
      );
      hood.scale.set(1.02, 1.12, 1.1);
      hood.position.set(0, 0.128, -0.012);
      hood.rotation.x = -Math.PI / 2 + 0.16;
      hood.castShadow = true;
      this.headwearHolder.add(hood);

      // Open-front flowing shoulder drape (phi leaves front face & neck 100% open!)
      const drape = new THREE.Mesh(
        createLathe(
          [
            [0.188, -0.22],
            [0.142, -0.06],
            [0.098, 0.12],
          ],
          seg,
          Math.PI * 0.34,
          Math.PI * 1.32,
        ),
        this.headwearMat,
      );
      drape.position.set(0, 0.005, -0.014);
      drape.castShadow = true;
      this.headwearHolder.add(drape);

      // Double black Agal cord rings seated cleanly atop crown
      for (const yOff of [0.194, 0.21]) {
        const agal = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.0105, 8, seg), this.agalMat);
        agal.rotation.x = Math.PI / 2 + 0.12;
        agal.scale.set(1.0, 1.12, 1.0);
        agal.position.set(0, yOff, -0.01);
        this.headwearHolder.add(agal);
      }
    } else if (headwear === 'serban') {
      // Structured multi-fold traditional Serban / Turban (rigid folds + gentle flowing tail)
      const wrap1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.084, 0.03, 10, seg),
        this.rigidHeadwearMat,
      );
      wrap1.rotation.x = Math.PI / 2 + 0.06;
      wrap1.scale.set(1.0, 1.14, 1.0);
      wrap1.position.set(0, 0.194, -0.009);
      wrap1.castShadow = true;
      this.headwearHolder.add(wrap1);

      const wrap2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.074, 0.026, 10, seg),
        this.rigidHeadwearMat,
      );
      wrap2.rotation.x = Math.PI / 2 - 0.1;
      wrap2.scale.set(1.0, 1.1, 1.0);
      wrap2.position.set(0, 0.224, -0.011);
      this.headwearHolder.add(wrap2);

      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(0.076, 14, 10),
        this.rigidHeadwearMat,
      );
      crown.scale.set(1.0, 0.85, 1.12);
      crown.position.set(0, 0.21, -0.01);
      this.headwearHolder.add(crown);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.22, 0.014), this.headwearMat);
      tail.position.set(0.072, 0.075, -0.088);
      tail.rotation.z = -0.14;
      tail.rotation.y = 0.22;
      this.headwearHolder.add(tail);
    } else {
      // Female modest hijab / tudung bawal / hijab shawl / khimar / telekung hood
      const rigidVeilMat = this.rigidHeadwearMat;
      const drapeVeilMat = headwear === 'telekung_hood' ? this.primaryClothMat : this.headwearMat;

      // Open-front tailored hijab hood: pole points rearward (-Z) so the circular opening
      // cleanly frames the face oval with ZERO forehead, cheek, or eye clipping!
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, seg, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
        rigidVeilMat,
      );
      hood.scale.set(1.02, 1.13, 1.12);
      hood.position.set(0, 0.123, -0.012);
      hood.rotation.x = -Math.PI / 2 + 0.07;
      hood.castShadow = true;
      this.headwearHolder.add(hood);

      // Soft tailored face-framing awning rim around the face opening
      const faceFrame = new THREE.Mesh(
        new THREE.TorusGeometry(0.082, 0.0095, 8, seg),
        rigidVeilMat,
      );
      faceFrame.scale.set(0.94, 1.14, 0.72);
      faceFrame.position.set(0, 0.118, 0.044);
      faceFrame.rotation.x = 0.07;
      this.headwearHolder.add(faceFrame);

      // Modest under-chin & neck wrap (sits cleanly below chin y=0.012 so mouth/chin stay clear)
      const neckWrap = new THREE.Mesh(
        createLathe(
          [
            [0.132, -0.11],
            [0.084, -0.025],
            [0.068, 0.016],
          ],
          seg,
        ),
        rigidVeilMat,
      );
      neckWrap.position.set(0, 0.0, -0.014);
      this.headwearHolder.add(neckWrap);

      // Chest & shoulder modest flowing drape (longer for Khimar & Telekung)
      const drapeLen =
        headwear === 'telekung_hood'
          ? -0.42
          : headwear === 'khimar'
            ? -0.34
            : headwear === 'hijab_shawl'
              ? -0.24
              : -0.2;
      const drapeRadius = headwear === 'telekung_hood' || headwear === 'khimar' ? 0.235 : 0.195;

      const chestDrape = new THREE.Mesh(
        createLathe(
          [
            [drapeRadius, drapeLen],
            [drapeRadius * 0.88, drapeLen * 0.45],
            [0.112, -0.02],
          ],
          seg,
        ),
        drapeVeilMat,
      );
      chestDrape.scale.set(1.06, 1.0, 0.85);
      chestDrape.position.set(0, -0.025, -0.008);
      chestDrape.castShadow = true;
      this.headwearHolder.add(chestDrape);

      // Delicate gold hijab pin neatly tucked under chin for bawal/shawl
      if (headwear === 'tudung_bawal' || headwear === 'hijab_shawl') {
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 8), this.goldMat);
        pin.position.set(0, 0.01, 0.056);
        this.headwearHolder.add(pin);
      }
    }
  }

  /**
   * Switches footwear dynamically: bare feet or socks inside prayer hall;
   * modest leather sandals only when outside on the courtyard!
   */
  private rebuildFootwear() {
    this.clearGroup(this.leftFootHolder);
    this.clearGroup(this.rightFootHolder);

    const useSocks = !this.isOutdoors && this.config.indoorFootwear === 'socks';
    const footMat = useSocks ? this.sockMat : this.skinMat;

    const buildSingleFoot = (holder: THREE.Group) => {
      // Sculpted anatomical foot (heel + instep + rounded forefoot)
      const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.12, 4, 8), footMat);
      sole.rotation.x = Math.PI / 2;
      sole.scale.set(1.15, 1.0, 0.68);
      sole.position.set(0, -0.012, 0.048);
      sole.castShadow = true;
      holder.add(sole);

      if (this.isOutdoors) {
        // Modest leather sandal sole + crossed instep strap (shown outdoors only)
        const sandalSole = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.018, 0.215), this.sandalMat);
        sandalSole.position.set(0, -0.032, 0.05);
        sandalSole.castShadow = true;
        holder.add(sandalSole);

        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 6, 14, Math.PI), this.sandalMat);
        strap.position.set(0, -0.015, 0.068);
        holder.add(strap);
      }
    };

    buildSingleFoot(this.leftFootHolder);
    buildSingleFoot(this.rightFootHolder);
  }

  // ---------------------------------------------------------------------------
  // 3. BOY / GIRL GLB CHARACTER LOADER (with AnimationMixer + Procedural Fallback)
  // ---------------------------------------------------------------------------
  public async loadCharacterGLB(
    slot: 'male' | 'female',
    source: File | string,
  ): Promise<CustomCharacterStatus> {
    let buffer: ArrayBuffer;
    let fileName: string;

    if (typeof source === 'string') {
      const resp = await fetch(source);
      if (!resp.ok) throw new Error(`Failed to fetch ${source}`);
      buffer = await resp.arrayBuffer();
      fileName = source.split('/').pop() || (slot === 'male' ? 'boy.glb' : 'girl.glb');
    } else {
      buffer = await source.arrayBuffer();
      fileName = source.name;
    }

    // Validate parse before committing so broken files never corrupt active avatar
    await this.parseGlbBuffer(buffer.slice(0));

    if (slot === 'male') {
      this.boyGlbAsset = { fileName, buffer };
    } else {
      this.girlGlbAsset = { fileName, buffer };
    }

    await this.syncActiveCharacterModel();
    return this.getCustomCharacterStatus();
  }

  public clearCharacterGLB(slot: 'male' | 'female'): CustomCharacterStatus {
    if (slot === 'male') this.boyGlbAsset = null;
    else this.girlGlbAsset = null;
    void this.syncActiveCharacterModel();
    return this.getCustomCharacterStatus();
  }

  public getCustomCharacterStatus(): CustomCharacterStatus {
    return {
      boyFileName: this.boyGlbAsset?.fileName ?? null,
      girlFileName: this.girlGlbAsset?.fileName ?? null,
      activeSource: this.activeGlbSource,
      triangleCount: this.customTriangleCount,
      hasSkeleton: this.customHasSkeleton,
      hasEmbeddedAnimations: this.customHasEmbeddedAnims,
    };
  }

  private parseGlbBuffer(
    buffer: ArrayBuffer,
  ): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
    const loader = new GLTFLoader();
    loader.setDRACOLoader(getSharedDracoLoader());
    return new Promise((resolve, reject) => {
      loader.parse(buffer, '', (res) => resolve(res), (err) => reject(err));
    });
  }

  /**
   * Resolves which character model should be active for the current gender:
   *  - Boy selected: uses boy.glb if uploaded, else procedural Boy.
   *  - Girl selected: uses girl.glb if uploaded; if missing & boy.glb is present,
   *    adapts boy.glb's proportions & style as a modest female base; else procedural Girl.
   */
  private async syncActiveCharacterModel(): Promise<void> {
    const isFemale = this.config.gender === 'female';
    let assetToLoad: StoredGlbAsset | null = null;
    let nextSource: CustomCharacterStatus['activeSource'] = 'procedural';

    if (isFemale) {
      if (this.girlGlbAsset) {
        assetToLoad = this.girlGlbAsset;
        nextSource = 'girl_glb';
      }
      // If no female GLB is uploaded, keep the dedicated procedural female avatar instead of reusing boy.glb
    } else if (this.boyGlbAsset) {
      assetToLoad = this.boyGlbAsset;
      nextSource = 'boy_glb';
    }

    if (!assetToLoad) {
      this.restoreProceduralAvatar();
      return;
    }

    const gltf = await this.parseGlbBuffer(assetToLoad.buffer.slice(0));
    this.mountCustomGlbScene(gltf.scene, gltf.animations, nextSource);
  }

  private mountCustomGlbScene(
    model: THREE.Group,
    animations: THREE.AnimationClip[],
    sourceKind: CustomCharacterStatus['activeSource'],
  ) {
    this.disposeCustomModel();

    model.name = `CustomCharacter_${sourceKind}`;

    // Normalize uploaded character to realistic human stature grounded flush at y = 0
    const targetHeight = sourceKind === 'girl_from_boy_glb' ? 1.63 : this.config.gender === 'female' ? 1.64 : 1.72;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const uniformScale = targetHeight / Math.max(size.y, 0.001);

    if (sourceKind === 'girl_from_boy_glb') {
      // Slightly gentler female silhouette proportions using the male model's art style
      model.scale.set(uniformScale * 0.94, uniformScale, uniformScale * 0.95);
    } else {
      model.scale.setScalar(uniformScale);
    }
    model.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = scaledBox.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBox.min.y;
    this.customRestY = model.position.y;

    this.morphMeshes = [];
    this.customClothMaterials = [];
    this.customBottomMaterials = [];
    this.customTopMeshes = [];
    this.customBottomMeshes = [];
    this.customFootwearMeshes = [];
    this.customAtlasSkinnedMesh = null;
    this.customAtlasKeepWithFeetIdx = null;
    this.customAtlasKeepNoFeetIdx = null;
    this.customIsRpmPose = false;
    this.customIsModularAvatar = false;
    this.customModularMaterials = [];
    this.customArmRelaxX = 0;
    this.customHasFbxWalk = false;
    this.customHasFbxIdle = false;
    this.customPartRig = {};
    this.customRestBones = captureSkeletonRestPose(model, 'canonical');
    this.customTriangleCount = 0;
    this.customHasSkeleton = false;
    this.headBone = null;
    this.neckBone = null;

    const recordPart = (key: keyof CustomPartRig, obj: THREE.Object3D) => {
      if (this.customPartRig[key]) return;
      this.customPartRig[key] = {
        obj,
        restQuat: obj.quaternion.clone(),
        restPos: obj.position.clone(),
      };
    };

    const skinOrFacePattern = /skin|face|head|eye|iris|cornea|lash|brow|lip|mouth|teeth|tongue|hair|scalp|beard|ear|nose|hand|finger|nail|body/i;
    const clothHintPattern = /shirt|top|torso|jacket|coat|vest|cloth|garment|dress|robe|jubah|kurta|baju|pant|trouser|jean|skirt|sleeve|shoe|boot|sock|hat|cap|hood|fabric|outfit|wear/i;

    const fallbackMeshMats: TintedClothMaterial[] = [];

    model.traverse((child) => {
      const name = child.name || '';

      if ((child as THREE.Bone).isBone || (child as THREE.SkinnedMesh).isSkinnedMesh) {
        this.customHasSkeleton = true;
      }

      // Discover bones OR named hierarchy parts for procedural fallback animation
      const isAnimNode = (child as THREE.Bone).isBone || child.children.length > 0 || (child as THREE.Mesh).isMesh;
      if (isAnimNode && name) {
        if (/hips|pelvis/i.test(name)) recordPart('hips', child);
        else if (/spine|chest|torso|upperbody/i.test(name)) recordPart('spine', child);
        else if (/neck/i.test(name)) {
          recordPart('neck', child);
          this.neckBone = child;
        } else if (/head/i.test(name) && !/top|end|wear|hair/i.test(name)) {
          recordPart('head', child);
          this.headBone = child;
        } else if (/(left|l_|_l|l\.).*(forearm|lowerarm|elbow)/i.test(name)) recordPart('leftForeArm', child);
        else if (/(right|r_|_r|r\.).*(forearm|lowerarm|elbow)/i.test(name)) recordPart('rightForeArm', child);
        else if (/(left|l_|_l|l\.).*(arm|upperarm)/i.test(name) && !/shoulder|forearm|lowerarm/i.test(name)) recordPart('leftArm', child);
        else if (/(right|r_|_r|r\.).*(arm|upperarm)/i.test(name) && !/shoulder|forearm|lowerarm/i.test(name)) recordPart('rightArm', child);
        else if (/(left|l_|_l|l\.).*(upleg|thigh|hip)/i.test(name)) recordPart('leftUpLeg', child);
        else if (/(right|r_|_r|r\.).*(upleg|thigh|hip)/i.test(name)) recordPart('rightUpLeg', child);
        else if (/(left|l_|_l|l\.).*(leg|shin|calf|knee)/i.test(name)) recordPart('leftLeg', child);
        else if (/(right|r_|_r|r\.).*(leg|shin|calf|knee)/i.test(name)) recordPart('rightLeg', child);
        else if (/(left|l_|_l|l\.).*foot/i.test(name)) recordPart('leftFoot', child);
        else if (/(right|r_|_r|r\.).*foot/i.test(name)) recordPart('rightFoot', child);
      }

      if (/wolf3d_/i.test(name)) {
        this.customIsRpmPose = true;
      }

      if (/^(F_Nus_|F_ME_|F_Cas_|M_Nus_|M_ME_|M_Cas_)/i.test(name)) {
        this.customIsModularAvatar = true;
      }

      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;

        const isTopMesh = /outfit_top|shirt|jacket|hoodie|top$/i.test(name);
        const isBottomMesh = /outfit_bottom|pant|trouser|bottom$/i.test(name);
        const isFootwearMesh = /outfit_footwear|shoe|sneaker|footwear$/i.test(name);
        if (isTopMesh) this.customTopMeshes.push(mesh);
        if (isBottomMesh) this.customBottomMeshes.push(mesh);
        if (isFootwearMesh) this.customFootwearMeshes.push(mesh);

        const geom = mesh.geometry;
        if (geom) {
          if (geom.index) this.customTriangleCount += Math.round(geom.index.count / 3);
          else if (geom.attributes.position) {
            this.customTriangleCount += Math.round(geom.attributes.position.count / 3);
          }
        }

        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          this.morphMeshes.push(mesh);
        }

        // Preserve face & skin textures; identify clothing materials for clean colour tinting
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (!m || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
          const std = m as THREE.MeshStandardMaterial;
          std.envMapIntensity = 0.85;

          const matName = std.name || '';
          if (matName && !this.customModularMaterials.some((e) => e.material === std)) {
            this.customModularMaterials.push({
              name: matName,
              material: std,
              originalColor: std.color.clone(),
            });
          }

          const combinedName = `${name} ${matName}`;
          const isSkinOrFace = skinOrFacePattern.test(combinedName);
          const isExplicitCloth = clothHintPattern.test(combinedName);

          if (isExplicitCloth && !isSkinOrFace) {
            if (isBottomMesh) {
              if (!this.customBottomMaterials.some((e) => e.material === std)) {
                this.customBottomMaterials.push({
                  material: std,
                  originalColor: std.color.clone(),
                });
              }
            } else if (!isFootwearMesh && !this.customClothMaterials.some((e) => e.material === std)) {
              this.customClothMaterials.push({
                material: std,
                originalColor: std.color.clone(),
              });
            }
          } else if (!isSkinOrFace && !std.map) {
            if (!fallbackMeshMats.some((e) => e.material === std)) {
              fallbackMeshMats.push({
                material: std,
                originalColor: std.color.clone(),
              });
            }
          }
        });
      }
    });

    if (this.customClothMaterials.length === 0 && fallbackMeshMats.length > 0) {
      this.customClothMaterials = fallbackMeshMats;
    }

    // For single-mesh baked Ready Player Me GLBs (no separate top/bottom meshes),
    // strip out the original baked clothes (torso/arms/hips/legs) via skinning weights
    // so only the realistic head, neck, hands (+ feet outdoors) remain under our metaverse outfits!
    if (
      !this.customIsModularAvatar &&
      this.customTopMeshes.length === 0 &&
      this.customBottomMeshes.length === 0
    ) {
      model.traverse((child) => {
        if (!this.customAtlasSkinnedMesh && (child as THREE.SkinnedMesh).isSkinnedMesh) {
          this.prepareStrippedAtlasIndices(child as THREE.SkinnedMesh);
        }
      });
    }

    this.customModelRoot = model;
    this.activeGlbSource = sourceKind;
    this.proceduralRoot.visible = false;
    this.hasAppliedLook = false;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.characterScaleGroup.add(model);

    // Detect T-pose vs A-pose on uploaded rigged arms so arms always relax naturally at the sides
    model.updateMatrixWorld(true);
    if (!this.customIsModularAvatar && this.customPartRig.leftArm) {
      const armWorldQuat = new THREE.Quaternion();
      this.customPartRig.leftArm.obj.getWorldQuaternion(armWorldQuat);
      const armAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(armWorldQuat);
      if (Math.abs(armAxis.y) < 0.35 && Math.abs(armAxis.x) > 0.7) {
        this.customArmRelaxX = 1.24; // Horizontal T-pose -> relax ~71° down to natural sides
      } else if (this.customIsRpmPose) {
        this.customArmRelaxX = 0.38; // Standard RPM A-pose -> gentle relax
      }
    }

    if (this.customIsModularAvatar) {
      // Attach crisp procedural songket / ghutra patterns onto standardized Blender materials
      // when glTF exported base PBR slots without baked image maps
      for (const entry of this.customModularMaterials) {
        if (entry.name.startsWith('MAT_Sampin') && !entry.material.map && sharedSongketTex) {
          entry.material.map = sharedSongketTex;
          entry.material.needsUpdate = true;
        } else if (
          entry.name.startsWith('MAT_Headwear_Ghutra') &&
          !entry.material.map &&
          sharedGhutrahTex
        ) {
          entry.material.map = sharedGhutrahTex;
          entry.material.needsUpdate = true;
        }
      }
      // Compute crown offset from Head bone to top of avatar so nametag anchors 0.22m above head
      const headObj = this.headBone as THREE.Object3D | null;
      if (headObj) {
        headObj.getWorldPosition(_worldPos);
        const rootY = this.root.position.y;
        const headRelY = _worldPos.y - rootY;
        const boxTopY = scaledBox.max.y + model.position.y;
        this.customHeadCrownOffset = THREE.MathUtils.clamp(boxTopY - headRelY, 0.14, 0.28);
      } else {
        this.customHeadCrownOffset = 0.2;
      }
      // Blender modular GLBs ship with built-in outfits, headwear, footwear & PBR materials
      this.syncModularOutfitVisibility();
      this.applyModularMaterialColors();
    } else {
      // Mount separate modest headwear / veil holder & tailored traditional outfit overlays
      this.attachCustomHeadwearAnchor(model, targetHeight);
      this.rebuildCustomHeadwear();
      this.rebuildCustomOutfitAndFootwear();
      this.applyCustomClothingTint();
    }

    // Bind AnimationMixer if the uploaded GLB ships with skeletal clips
    this.mixer.stopAllAction();
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {};
    this.customHasEmbeddedAnims = animations.length > 0;

    if (animations.length > 0) {
      const names: AnimationStateName[] = [
        'idle',
        'walk',
        'run',
        'wave',
        'doa',
        'sitting',
        'qiyam',
        'ruku',
        'sujud',
        'salam',
        'clap',
      ];
      names.forEach((n) => {
        const clip = matchExternalClip(animations, n);
        if (clip) {
          const action = this.mixer.clipAction(clip);
          action.loop = n === 'idle' || n === 'walk' || n === 'run' ? THREE.LoopRepeat : THREE.LoopOnce;
          this.actions[n] = action;
        }
      });
      // Reuse walk clip at higher playback rate when a dedicated run clip isn't embedded
      if (this.actions.walk && !this.actions.run) {
        const runClip = this.actions.walk.getClip().clone();
        runClip.name = 'run';
        const runAction = this.mixer.clipAction(runClip);
        runAction.loop = THREE.LoopRepeat;
        this.actions.run = runAction;
      }
      this.actions.idle?.play();
    }
    this.currentAnim = 'idle';
    this.applyFbxWalkClipForActiveModel();
  }

  /**
   * Toggles built-in modular outfit meshes, hair/beard variants, and indoor barefoot vs
   * outdoor shoes inside Blender-exported Avatar_Female.glb / Avatar_Male.glb.
   */
  private syncModularOutfitVisibility() {
    if (!this.customModelRoot || !this.customIsModularAvatar) return;
    const { outfit, gender, showShoes } = this.config;
    const wearShoes = showShoes || this.isOutdoors;

    const activePrefix =
      gender === 'female'
        ? outfit === 'abaya'
          ? 'F_ME_'
          : outfit === 'casual_f'
            ? 'F_Cas_'
            : 'F_Nus_'
        : outfit === 'thobe'
          ? 'M_ME_'
          : outfit === 'casual_m'
            ? 'M_Cas_'
            : 'M_Nus_';

    const activeShoeName =
      gender === 'female'
        ? outfit === 'abaya'
          ? 'Mesh_Shoes_F_MiddleEast'
          : outfit === 'casual_f'
            ? 'Mesh_Shoes_F_Casual'
            : 'Mesh_Shoes_F_Nusantara'
        : outfit === 'thobe'
          ? 'Mesh_Shoes_M_MiddleEast'
          : outfit === 'casual_m'
            ? 'Mesh_Shoes_M_Casual'
            : 'Mesh_Shoes_M_Nusantara';

    this.customModelRoot.traverse((child) => {
      const n = child.name || '';
      if (!n) return;

      // Toggle modular outfit sets by prefix (Nusantara, MiddleEast, Casual)
      if (/^(F_Nus_|F_ME_|F_Cas_|M_Nus_|M_ME_|M_Cas_)/.test(n)) {
        child.visible = n.startsWith(activePrefix);
        return;
      }

      // Toggle male hair / beard face variants
      if (n.startsWith('Male_Hair_ShortClean')) {
        child.visible = outfit === 'baju_melayu' || outfit === 'casual_m';
        return;
      }
      if (n.startsWith('Male_Beard_Trimmed')) {
        child.visible = outfit === 'thobe' || outfit === 'casual_m';
        return;
      }

      // Toggle indoor bare feet vs footwear
      if (n.startsWith('Mesh_Feet_')) {
        child.visible = !wearShoes;
        return;
      }
      if (n.startsWith('Mesh_Shoes_')) {
        child.visible = wearShoes && n.startsWith(activeShoeName);
      }
    });
  }

  /**
   * Applies live skin tone & outfit colour swatches/pickers to standardized Blender PBR
   * materials (MAT_Headwear, MAT_Top, MAT_Outer, MAT_Bottom, MAT_Sampin) while preserving
   * fabric shading, gold songket/embroidery accents, eyes, and agal.
   */
  private applyModularMaterialColors() {
    if (!this.customModelRoot || !this.customIsModularAvatar) return;
    const {
      skin,
      primaryColor,
      outerColor,
      bottomColor,
      sampinColor,
      headwearColor,
      eyeColor,
      hairColor,
    } = this.config;

    const applyColor = (
      entry: { material: THREE.MeshStandardMaterial; originalColor: THREE.Color },
      hex: string,
      preservePatternStrength = 0.78,
    ) => {
      if (entry.material.map) {
        _tintTarget.set(hex);
        entry.material.color.set(0xffffff).lerp(_tintTarget, preservePatternStrength);
      } else {
        entry.material.color.set(hex);
      }
      entry.material.needsUpdate = true;
    };

    for (const entry of this.customModularMaterials) {
      const mn = entry.name;
      if (mn.startsWith('MAT_Skin')) {
        entry.material.color.set(skin);
        entry.material.needsUpdate = true;
      } else if (mn.startsWith('MAT_Lips')) {
        entry.material.color.set(skin).lerp(_lipTint, 0.36);
        entry.material.needsUpdate = true;
      } else if (mn.startsWith('MAT_Iris')) {
        entry.material.color.set(eyeColor);
        entry.material.needsUpdate = true;
      } else if (mn.startsWith('MAT_Hair')) {
        entry.material.color.set(hairColor);
        entry.material.needsUpdate = true;
      } else if (mn.startsWith('MAT_Top')) {
        applyColor(entry, primaryColor);
      } else if (mn.startsWith('MAT_Outer')) {
        applyColor(entry, outerColor);
      } else if (mn.startsWith('MAT_Bottom')) {
        applyColor(entry, bottomColor);
      } else if (mn.startsWith('MAT_Sampin')) {
        applyColor(entry, sampinColor, 0.85);
      } else if (mn.startsWith('MAT_Headwear') && !mn.includes('Ghutra')) {
        applyColor(entry, headwearColor);
      }
    }
  }

  private attachCustomHeadwearAnchor(model: THREE.Group, targetHeight: number) {
    this.clearGroup(this.customHeadwearHolder);
    if (this.customHeadwearHolder.parent) {
      this.customHeadwearHolder.parent.remove(this.customHeadwearHolder);
    }

    if (this.headBone) {
      this.headBone.updateWorldMatrix(true, false);
      const worldScale = new THREE.Vector3();
      this.headBone.getWorldScale(worldScale);
      const invS = 1 / Math.max(0.01, worldScale.y);
      // Fit slightly wider & aligned to Ready Player Me / Mixamo crown center
      this.customHeadwearHolder.scale.setScalar(invS * 1.07);
      this.customHeadwearHolder.position.set(0, -0.01 * invS, 0.022 * invS);
      this.headBone.add(this.customHeadwearHolder);
    } else {
      // Unrigged GLB: attach headwear neatly at crown position (~85% of stature)
      const invS = 1 / Math.max(0.01, model.scale.y);
      this.customHeadwearHolder.scale.setScalar(invS);
      this.customHeadwearHolder.position.set(0, (targetHeight * 0.855) * invS, 0);
      model.add(this.customHeadwearHolder);
    }
  }

  private rebuildCustomHeadwear() {
    if (!this.customModelRoot) return;
    this.clearGroup(this.customHeadwearHolder);
    const savedHolder = this.headwearHolder;
    this.headwearHolder = this.customHeadwearHolder;
    this.buildHeadwear(this.config.headwear, 18);
    this.headwearHolder = savedHolder;
  }

  /**
   * Filters a single-mesh rigged Ready Player Me SkinnedMesh's index buffer using
   * bone skinning weights so original baked clothing triangles (torso, arms, hips, legs)
   * are completely removed, leaving only the realistic head, face, neck, and hands
   * (plus feet when outdoors) ready to wear all metaverse outfits cleanly.
   */
  private prepareStrippedAtlasIndices(skinned: THREE.SkinnedMesh) {
    const geom = skinned.geometry;
    const skeleton = skinned.skeleton;
    const indexAttr = geom.getIndex();
    const skinIndex = geom.getAttribute('skinIndex');
    const skinWeight = geom.getAttribute('skinWeight');
    if (!skeleton || !indexAttr || !skinIndex || !skinWeight) return;

    const headNeckBones = new Set<number>();
    const handBones = new Set<number>();
    const footBones = new Set<number>();

    skeleton.bones.forEach((bone, idx) => {
      const nm = bone.name || '';
      if (/head|neck|eye/i.test(nm)) headNeckBones.add(idx);
      else if (/hand|thumb|index|middle|ring|pinky/i.test(nm)) handBones.add(idx);
      else if (/foot|toe/i.test(nm)) footBones.add(idx);
    });

    if (headNeckBones.size === 0) return;

    const vertCount = skinIndex.count;
    const keepWithFeet = new Uint8Array(vertCount);
    const keepNoFeet = new Uint8Array(vertCount);

    for (let v = 0; v < vertCount; v++) {
      let hnW = 0;
      let handW = 0;
      let footW = 0;
      for (let k = 0; k < 4; k++) {
        const j =
          k === 0
            ? skinIndex.getX(v)
            : k === 1
              ? skinIndex.getY(v)
              : k === 2
                ? skinIndex.getZ(v)
                : skinIndex.getW(v);
        const w =
          k === 0
            ? skinWeight.getX(v)
            : k === 1
              ? skinWeight.getY(v)
              : k === 2
                ? skinWeight.getZ(v)
                : skinWeight.getW(v);
        if (w <= 0) continue;
        if (headNeckBones.has(j)) hnW += w;
        else if (handBones.has(j)) handW += w;
        else if (footBones.has(j)) footW += w;
      }
      const isHeadOrHand = hnW >= 0.22 || handW >= 0.32;
      if (isHeadOrHand) {
        keepNoFeet[v] = 1;
        keepWithFeet[v] = 1;
      } else if (footW >= 0.45) {
        keepWithFeet[v] = 1;
      }
    }

    const withFeetArr: number[] = [];
    const noFeetArr: number[] = [];
    for (let i = 0; i < indexAttr.count; i += 3) {
      const a = indexAttr.getX(i);
      const b = indexAttr.getX(i + 1);
      const c = indexAttr.getX(i + 2);
      if (keepWithFeet[a] && keepWithFeet[b] && keepWithFeet[c]) {
        withFeetArr.push(a, b, c);
      }
      if (keepNoFeet[a] && keepNoFeet[b] && keepNoFeet[c]) {
        noFeetArr.push(a, b, c);
      }
    }

    if (noFeetArr.length > 0) {
      this.customAtlasSkinnedMesh = skinned;
      this.customAtlasKeepWithFeetIdx = new THREE.Uint32BufferAttribute(withFeetArr, 1);
      this.customAtlasKeepNoFeetIdx = new THREE.Uint32BufferAttribute(noFeetArr, 1);
    }
  }

  private clearCustomOutfitHolders() {
    for (const holder of this.customOutfitHolders) {
      this.clearGroup(holder);
      holder.parent?.remove(holder);
    }
    this.customOutfitHolders = [];
  }

  private attachHolderToBone(bone: THREE.Object3D): THREE.Group {
    bone.updateWorldMatrix(true, false);
    const worldScale = new THREE.Vector3();
    bone.getWorldScale(worldScale);
    const invS = 1 / Math.max(0.01, worldScale.y);
    const holder = new THREE.Group();
    holder.scale.setScalar(invS);
    bone.add(holder);
    this.customOutfitHolders.push(holder);
    return holder;
  }

  /**
   * Tailors all modest men's outfits (Baju Melayu + Sampin Songket, Kurta, Thobe,
   * and Shirt & Trousers) seamlessly onto the uploaded rigged male GLB skeleton.
   */
  private rebuildCustomOutfitAndFootwear() {
    if (!this.customModelRoot) return;
    this.clearCustomOutfitHolders();

    const { outfit, indoorFootwear } = this.config;
    const isSingleMeshAtlas =
      this.customTopMeshes.length === 0 && this.customBottomMeshes.length === 0;
    const isTraditional =
      outfit === 'baju_melayu' ||
      outfit === 'kurta' ||
      outfit === 'thobe' ||
      outfit === 'abaya' ||
      outfit === 'baju_kurung' ||
      outfit === 'telekung' ||
      outfit === 'tunic_skirt';
    const shouldMountOverlay = isTraditional || isSingleMeshAtlas;

    // Apply stripped index buffer on single-mesh Ready Player Me GLB so original clothes are 100% removed
    if (this.customAtlasSkinnedMesh) {
      const targetIdx = this.isOutdoors
        ? this.customAtlasKeepWithFeetIdx
        : this.customAtlasKeepNoFeetIdx;
      if (targetIdx) {
        this.customAtlasSkinnedMesh.geometry.setIndex(targetIdx);
      }
    }

    // Toggle GLB's built-in separate clothing meshes if the GLB is split by mesh
    for (const m of this.customTopMeshes) {
      m.visible = !isTraditional;
    }
    for (const m of this.customBottomMeshes) {
      m.visible = outfit !== 'thobe' && outfit !== 'abaya' && outfit !== 'telekung';
    }
    for (const m of this.customFootwearMeshes) {
      m.visible = this.isOutdoors;
    }

    // Preferred path for rigged single-mesh male GLB (boy.glb):
    // Mount real-time SkinnedMesh garments directly bound to boy.glb's exact Skeleton
    // for seamless shoulders, elbows, waist, knees, flowing robe/sampin, and barefoot feet.
    if (shouldMountOverlay && this.customAtlasSkinnedMesh && this.customAtlasSkinnedMesh.parent) {
      const skinnedPieces = buildSkinnedMaleOutfitMeshes(
        this.customAtlasSkinnedMesh,
        outfit,
        {
          primaryCloth: this.primaryClothMat,
          secondaryCloth: this.secondaryClothMat,
          songket: this.songketMat,
          gold: this.goldMat,
          skin: this.skinMat,
          sock: this.sockMat,
        },
        this.isOutdoors,
        indoorFootwear,
        this.isRemoteLod,
      );
      if (skinnedPieces && skinnedPieces.length > 0) {
        const skinnedGroup = new THREE.Group();
        for (const piece of skinnedPieces) {
          skinnedGroup.add(piece);
        }
        this.customAtlasSkinnedMesh.parent.add(skinnedGroup);
        this.customOutfitHolders.push(skinnedGroup);
        return;
      }
    }

    const rig = this.customPartRig;
    const limbSeg = this.isRemoteLod ? 10 : 16;
    const torsoSeg = this.isRemoteLod ? 14 : 28;

    if (shouldMountOverlay && rig.spine) {
      // 1. Anatomically sculpted torso mounted on Spine_02 (+Y is UP, +Z is FRONT)
      const torsoHolder = this.attachHolderToBone(rig.spine.obj);
      const torsoGeo = buildAnatomicalTorsoGeometry({
        isFemale: false,
        isTelekung: false,
        radialSegs: torsoSeg,
        heightSegs: this.isRemoteLod ? 12 : 22,
      });
      const torsoMesh = new THREE.Mesh(torsoGeo, this.primaryClothMat);
      torsoMesh.scale.set(1.02, 1.0, 1.02);
      torsoMesh.position.set(0, -0.02, 0.005);
      torsoMesh.castShadow = true;
      torsoMesh.receiveShadow = true;
      torsoHolder.add(torsoMesh);

      // Collar, Placket & Gold Buttons (snug Cekak Musang seated cleanly around Neck_05 with zero gap)
      const chestFrontZ = 0.155;
      if (outfit === 'baju_melayu' || outfit === 'kurta' || outfit === 'thobe') {
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.064, 0.074, 0.054, 24),
          this.primaryClothMat,
        );
        collar.position.set(0, 0.458, -0.016);
        collar.castShadow = true;
        torsoHolder.add(collar);

        const trim = new THREE.Mesh(
          new THREE.TorusGeometry(0.065, 0.004, 8, 24),
          this.goldMat,
        );
        trim.rotation.x = Math.PI / 2;
        trim.position.set(0, 0.484, -0.016);
        torsoHolder.add(trim);

        const placket = new THREE.Mesh(
          new THREE.BoxGeometry(0.024, 0.155, 0.01),
          this.primaryClothMat,
        );
        placket.position.set(0, 0.34, chestFrontZ);
        torsoHolder.add(placket);

        for (const by of [0.452, 0.402, 0.354, 0.306]) {
          const btn = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 8, 8), this.goldMat);
          btn.scale.set(1.0, 1.0, 0.65);
          btn.position.set(0, by, by > 0.43 ? 0.055 : chestFrontZ + 0.005);
          torsoHolder.add(btn);
        }
      } else {
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.066, 0.076, 0.044, 24),
          this.primaryClothMat,
        );
        collar.position.set(0, 0.454, -0.016);
        torsoHolder.add(collar);
      }

      // 2. Anatomically sculpted long sleeves aligned with RPM/Mixamo +Y arm bone direction
      const upperSleeveGeo = buildAnatomicalArmGeometry({
        part: 'upper',
        sleeveWide: 1.04,
        isFemale: false,
        radialSegs: limbSeg,
      });
      // Flip -Y -> +Y so deltoid sits at y=0 (shoulder) and tapers down to +0.26 (elbow)
      upperSleeveGeo.rotateX(Math.PI);
      upperSleeveGeo.scale(1.0, 0.9, 1.0);

      const lowerSleeveGeo = buildAnatomicalArmGeometry({
        part: 'lower',
        sleeveWide: 1.0,
        isFemale: false,
        radialSegs: limbSeg,
      });
      lowerSleeveGeo.rotateX(Math.PI);
      lowerSleeveGeo.scale(1.0, 0.86, 1.0);

      const addArmSleeves = (upperBone?: ProceduralPartRef, lowerBone?: ProceduralPartRef) => {
        if (upperBone) {
          const uh = this.attachHolderToBone(upperBone.obj);
          const um = new THREE.Mesh(upperSleeveGeo.clone(), this.primaryClothMat);
          um.castShadow = true;
          uh.add(um);

          // Smooth shoulder cap bridging deltoid seamlessly into torso
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.074, 12, 10), this.primaryClothMat);
          cap.position.y = 0.01;
          uh.add(cap);
        }
        if (lowerBone) {
          const lh = this.attachHolderToBone(lowerBone.obj);
          const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), this.primaryClothMat);
          lh.add(elbowCap);

          const lm = new THREE.Mesh(lowerSleeveGeo.clone(), this.primaryClothMat);
          lm.castShadow = true;
          lh.add(lm);

          if (outfit === 'baju_melayu') {
            const cuff = new THREE.Mesh(
              new THREE.CylinderGeometry(0.046, 0.046, 0.018, 12),
              this.goldMat,
            );
            cuff.position.y = 0.198;
            lh.add(cuff);
          }
        }
      };

      addArmSleeves(rig.leftArm, rig.leftForeArm);
      addArmSleeves(rig.rightArm, rig.rightForeArm);
      upperSleeveGeo.dispose();
      lowerSleeveGeo.dispose();

      // 3. Lower garment mounted upright under Spine_02 (y = -0.115 aligns directly with Hips_01)
      const lowerHolder = new THREE.Group();
      lowerHolder.position.set(0, -0.115, 0.008);
      torsoHolder.add(lowerHolder);

      const trouserMat =
        outfit === 'baju_melayu' || outfit === 'thobe'
          ? this.primaryClothMat
          : this.secondaryClothMat;

      if (outfit === 'thobe') {
        const robe = new THREE.Mesh(
          buildAnatomicalLowerGarmentGeometry({
            kind: 'skirt',
            isFemale: false,
            radialSegs: torsoSeg,
          }),
          this.primaryClothMat,
        );
        robe.scale.set(1.08, 1.06, 1.12);
        robe.castShadow = true;
        robe.receiveShadow = true;
        lowerHolder.add(robe);
      } else {
        // Pelvis / upper trouser wrap
        const pelvis = new THREE.Mesh(
          buildAnatomicalLowerGarmentGeometry({
            kind: 'pelvis',
            isFemale: false,
            radialSegs: torsoSeg,
            heightSegs: 12,
          }),
          trouserMat,
        );
        pelvis.scale.set(1.07, 1.0, 1.12);
        pelvis.castShadow = true;
        lowerHolder.add(pelvis);

        if (outfit === 'baju_melayu') {
          const samping = new THREE.Mesh(
            buildAnatomicalLowerGarmentGeometry({
              kind: 'samping',
              isFemale: false,
              radialSegs: torsoSeg,
            }),
            this.songketMat,
          );
          samping.scale.set(1.08, 1.0, 1.12);
          samping.castShadow = true;
          lowerHolder.add(samping);

          const waistband = new THREE.Mesh(
            new THREE.TorusGeometry(0.198, 0.016, 8, torsoSeg),
            this.songketMat,
          );
          waistband.rotation.x = Math.PI / 2;
          waistband.scale.set(1.0, 0.78, 1.0);
          waistband.position.set(0, 0.072, -0.004);
          lowerHolder.add(waistband);
        } else if (outfit === 'kurta') {
          const kurtaHem = new THREE.Mesh(
            buildAnatomicalLowerGarmentGeometry({
              kind: 'kurta_hem',
              isFemale: false,
              radialSegs: torsoSeg,
            }),
            this.primaryClothMat,
          );
          kurtaHem.scale.set(1.08, 1.0, 1.12);
          kurtaHem.castShadow = true;
          lowerHolder.add(kurtaHem);
        }

        // Tailored trouser legs mounted on RPM/Mixamo +Y leg bones
        const thighGeo = buildAnatomicalLegGeometry({
          part: 'thigh',
          isFemale: false,
          radialSegs: limbSeg,
        });
        thighGeo.rotateX(Math.PI);
        thighGeo.scale(1.03, 0.9, 1.04);

        const shinGeo = buildAnatomicalLegGeometry({
          part: 'shin',
          isFemale: false,
          radialSegs: limbSeg,
        });
        shinGeo.rotateX(Math.PI);
        shinGeo.scale(1.04, 0.9, 1.05);

        const addTrouserLeg = (upBone?: ProceduralPartRef, lowBone?: ProceduralPartRef) => {
          if (upBone) {
            const th = this.attachHolderToBone(upBone.obj);
            const tm = new THREE.Mesh(thighGeo.clone(), trouserMat);
            tm.castShadow = true;
            th.add(tm);
          }
          if (lowBone) {
            const sh = this.attachHolderToBone(lowBone.obj);
            const knee = new THREE.Mesh(new THREE.SphereGeometry(0.076, 10, 10), trouserMat);
            sh.add(knee);
            const sm = new THREE.Mesh(shinGeo.clone(), trouserMat);
            sm.castShadow = true;
            sh.add(sm);
          }
        };

        addTrouserLeg(rig.leftUpLeg, rig.leftLeg);
        addTrouserLeg(rig.rightUpLeg, rig.rightLeg);
        thighGeo.dispose();
        shinGeo.dispose();
      }
    }

    // Indoor barefoot / socks inside the prayer hall when GLB sneakers are stripped/hidden
    const needsIndoorFeet =
      !this.isOutdoors &&
      (this.customFootwearMeshes.length > 0 || Boolean(this.customAtlasSkinnedMesh));
    if (needsIndoorFeet && (rig.leftFoot || rig.rightFoot)) {
      const footMat = indoorFootwear === 'socks' ? this.sockMat : this.skinMat;
      const addIndoorFoot = (footBone?: ProceduralPartRef) => {
        if (!footBone) return;
        const fh = this.attachHolderToBone(footBone.obj);
        const footMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.125, 4, 10), footMat);
        footMesh.scale.set(1.12, 1.0, 0.68);
        footMesh.position.set(0, 0.085, 0.012);
        footMesh.castShadow = true;
        fh.add(footMesh);
      };
      addIndoorFoot(rig.leftFoot);
      addIndoorFoot(rig.rightFoot);
    }
  }

  private applyCustomClothingTint() {
    if (!this.customModelRoot) return;
    _tintTarget.set(this.config.primaryColor);
    for (const entry of this.customClothMaterials) {
      // Blend toward user's chosen garment colour while preserving original shading richness
      entry.material.color.copy(entry.originalColor).lerp(_tintTarget, 0.72);
      entry.material.needsUpdate = true;
    }

    const bottomColorHex =
      this.config.outfit === 'baju_melayu' || this.config.outfit === 'thobe'
        ? this.config.primaryColor
        : this.config.secondaryColor;
    _tintTarget.set(bottomColorHex);
    for (const entry of this.customBottomMaterials) {
      entry.material.color.copy(entry.originalColor).lerp(_tintTarget, 0.78);
      entry.material.needsUpdate = true;
    }
  }

  /**
   * Procedural animation fallback for uploaded GLB characters lacking embedded
   * animations or a skeleton (e.g. static Sketchfab models): drives breathing,
   * walking arm/leg swing, and all 8 emotes smoothly from bind-pose rest transforms.
   */
  private applyCustomProceduralPose(dt: number, moveSpeed: number) {
    if (!this.customModelRoot) return;
    const state: AnimationStateName = this.activeEmote ?? (moveSpeed > 4.6 ? 'run' : moveSpeed > 0.12 ? 'walk' : 'idle');

    // If the GLB has a real embedded AnimationClip for this state, let AnimationMixer drive it!
    if (this.actions[state]) {
      this.customModelRoot.position.y = this.customRestY;
      this.customModelRoot.rotation.x = 0;
      this.customModelRoot.rotation.y = 0;
      return;
    }

    this.customIdleTime += dt;
    const rig = this.customPartRig;

    const setPartEuler = (
      part: ProceduralPartRef | undefined,
      rx: number,
      ry: number,
      rz: number,
      order: THREE.EulerOrder = 'XYZ',
    ) => {
      if (!part) return;
      _procQuat.setFromEuler(_procEuler.set(rx, ry, rz, order));
      part.obj.quaternion.copy(part.restQuat).multiply(_procQuat);
    };

    // Reset discovered parts to clean rest pose before applying procedural frame
    (Object.values(rig) as Array<ProceduralPartRef | undefined>).forEach((p) => {
      if (p) {
        p.obj.quaternion.copy(p.restQuat);
        p.obj.position.copy(p.restPos);
      }
    });

    const breath = Math.sin(this.customIdleTime * 2.1);
    let bodyYOffset = breath * 0.006;
    let bodyPitch = 0;
    let bodyYawOffset = 0;

    const isTPoseRig = this.customArmRelaxX > 0.8;

    // Anatomically accurate arm & elbow helpers for T-pose Ready Player Me rigs
    // (local+Y points along arm, local+Z points down, local+X points -Z on Left / +Z on Right)
    const setArmPose = (side: 'L' | 'R', downAngle: number, fwdSwing: number, twist = 0) => {
      const part = side === 'L' ? rig.leftArm : rig.rightArm;
      if (!part) return;
      if (isTPoseRig) {
        const zSwing = side === 'L' ? -fwdSwing : fwdSwing;
        const yTwist = side === 'L' ? twist : -twist;
        setPartEuler(part, downAngle, yTwist, zSwing, 'ZXY');
      } else {
        const zRelax = side === 'L' ? 0.06 : -0.06;
        setPartEuler(part, this.customArmRelaxX - fwdSwing, side === 'L' ? twist : -twist, zRelax);
      }
    };

    const setElbowBend = (side: 'L' | 'R', bendRad: number) => {
      const part = side === 'L' ? rig.leftForeArm : rig.rightForeArm;
      if (!part) return;
      const clamped = Math.max(0, bendRad);
      if (isTPoseRig) {
        setPartEuler(part, 0, 0, side === 'L' ? -clamped : clamped, 'XYZ');
      } else {
        setPartEuler(part, -clamped, 0, 0, 'XYZ');
      }
    };

    // Anatomically accurate leg helper (+rx swings hip forward, -rx bends knee backward on RPM rigs)
    const kneeSign = isTPoseRig ? -1 : 1;
    const restDown = isTPoseRig ? 1.36 : this.customArmRelaxX;

    if (state === 'walk' || state === 'run') {
      const freq = state === 'run' ? 11.0 : 7.0;
      this.customWalkPhase += dt * freq;
      const swing = Math.sin(this.customWalkPhase) * (state === 'run' ? 0.56 : 0.38);
      const bob = Math.abs(Math.cos(this.customWalkPhase)) * (state === 'run' ? 0.04 : 0.022);
      bodyYOffset = bob;
      bodyPitch = state === 'run' ? 0.08 : 0.03;

      setPartEuler(rig.leftUpLeg, swing, 0, 0);
      setPartEuler(rig.rightUpLeg, -swing, 0, 0);
      setPartEuler(rig.leftLeg, kneeSign * Math.max(0, -swing * 0.75), 0, 0);
      setPartEuler(rig.rightLeg, kneeSign * Math.max(0, swing * 0.75), 0, 0);

      const leftArmFwd = -swing * 0.68;
      const rightArmFwd = swing * 0.68;
      setArmPose('L', restDown, leftArmFwd);
      setArmPose('R', restDown, rightArmFwd);
      setElbowBend('L', 0.2 + Math.max(0, leftArmFwd) * 0.5);
      setElbowBend('R', 0.2 + Math.max(0, rightArmFwd) * 0.5);
      setPartEuler(rig.spine, 0.03, Math.sin(this.customWalkPhase) * 0.05, 0);
    } else if (state === 'idle') {
      setPartEuler(rig.spine, breath * 0.018, Math.sin(this.customIdleTime * 0.65) * 0.024, 0);
      setArmPose('L', restDown + breath * 0.015, 0.03);
      setArmPose('R', restDown + breath * 0.015, 0.03);
      setElbowBend('L', 0.16);
      setElbowBend('R', 0.16);
    } else {
      const p = Math.min(1, this.emoteElapsed / Math.max(0.1, this.emoteDuration));
      const env = Math.sin(p * Math.PI);

      // Default relaxed posture for limbs not overridden by an emote
      setArmPose('L', restDown, 0.03);
      setArmPose('R', restDown, 0.03);
      setElbowBend('L', 0.16);
      setElbowBend('R', 0.16);

      if (state === 'wave') {
        const wag = Math.sin(this.emoteElapsed * 11) * 0.28 * env;
        setArmPose('R', restDown - 1.15 * env, 0.32 * env, 0.35 * env);
        setElbowBend('R', 0.95 * env + Math.abs(wag));
        setPartEuler(rig.spine, 0, -0.06 * env, -0.04 * env);
        bodyYawOffset = Math.sin(this.emoteElapsed * 4) * 0.03 * env;
      } else if (state === 'doa') {
        setArmPose('L', restDown - 0.32 * env, 0.62 * env, -0.25 * env);
        setArmPose('R', restDown - 0.32 * env, 0.62 * env, -0.25 * env);
        setElbowBend('L', 1.05 * env);
        setElbowBend('R', 1.05 * env);
        setPartEuler(rig.spine, 0.08 * env, 0, 0);
        setPartEuler(rig.head, 0.18 * env, 0, 0);
        bodyPitch = 0.05 * env;
      } else if (state === 'qiyam') {
        setArmPose('L', restDown - 0.16 * env, 0.45 * env, -0.35 * env);
        setArmPose('R', restDown - 0.16 * env, 0.48 * env, -0.35 * env);
        setElbowBend('L', 1.1 * env);
        setElbowBend('R', 1.15 * env);
        setPartEuler(rig.head, 0.12 * env, 0, 0);
      } else if (state === 'ruku') {
        setPartEuler(rig.spine, 1.12 * env, 0, 0);
        setArmPose('L', restDown - 0.15 * env, 0.35 * env);
        setArmPose('R', restDown - 0.15 * env, 0.35 * env);
        setElbowBend('L', 0.2 * env);
        setElbowBend('R', 0.2 * env);
        if (!rig.spine) bodyPitch = 0.72 * env;
      } else if (state === 'sujud') {
        bodyYOffset = -0.52 * env;
        setPartEuler(rig.spine, 1.18 * env, 0, 0);
        setPartEuler(rig.leftUpLeg, (isTPoseRig ? 1.3 : -1.35) * env, 0, 0);
        setPartEuler(rig.rightUpLeg, (isTPoseRig ? 1.3 : -1.35) * env, 0, 0);
        setPartEuler(rig.leftLeg, kneeSign * 1.9 * env, 0, 0);
        setPartEuler(rig.rightLeg, kneeSign * 1.9 * env, 0, 0);
        setArmPose('L', restDown - 0.4 * env, 0.85 * env);
        setArmPose('R', restDown - 0.4 * env, 0.85 * env);
        setElbowBend('L', 0.75 * env);
        setElbowBend('R', 0.75 * env);
        if (!rig.spine) bodyPitch = 0.95 * env;
      } else if (state === 'sitting') {
        bodyYOffset = -0.45 * env;
        setPartEuler(rig.leftUpLeg, (isTPoseRig ? 1.28 : -1.3) * env, 0, 0);
        setPartEuler(rig.rightUpLeg, (isTPoseRig ? 1.28 : -1.3) * env, 0, 0);
        setPartEuler(rig.leftLeg, kneeSign * 1.95 * env, 0, 0);
        setPartEuler(rig.rightLeg, kneeSign * 1.95 * env, 0, 0);
        setArmPose('L', restDown - 0.12 * env, 0.42 * env);
        setArmPose('R', restDown - 0.12 * env, 0.42 * env);
        setElbowBend('L', 0.48 * env);
        setElbowBend('R', 0.48 * env);
      } else if (state === 'salam') {
        const turn = p < 0.5 ? Math.sin(p * 2 * Math.PI) * -0.75 : Math.sin((p - 0.5) * 2 * Math.PI) * 0.75;
        setPartEuler(rig.head, 0, turn, 0);
        setPartEuler(rig.spine, 0, turn * 0.22, 0);
        if (!rig.head) bodyYawOffset = turn * 0.55;
      } else if (state === 'clap') {
        const clapOsc = Math.abs(Math.sin(this.emoteElapsed * 10)) * env;
        setArmPose('L', restDown - 0.28 * env, 0.65 * env + clapOsc * 0.12, -0.35 * env);
        setArmPose('R', restDown - 0.28 * env, 0.65 * env + clapOsc * 0.12, -0.35 * env);
        setElbowBend('L', 0.95 * env);
        setElbowBend('R', 0.95 * env);
        bodyYOffset = clapOsc * 0.018;
      }
    }

    this.customModelRoot.position.y = this.customRestY + bodyYOffset;
    this.customModelRoot.rotation.x = bodyPitch;
    this.customModelRoot.rotation.y = bodyYawOffset;
  }

  public restoreProceduralAvatar() {
    this.disposeCustomModel();
    this.activeGlbSource = 'procedural';
    this.customTriangleCount = 0;
    this.customHasSkeleton = false;
    this.customHasEmbeddedAnims = false;
    this.proceduralRoot.visible = true;
    this.headBone = this.bones.Head;
    this.neckBone = this.bones.Neck;
    this.hasAppliedLook = false;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.mixer.stopAllAction();
    this.mixer = new THREE.AnimationMixer(this.proceduralRoot);
    this.setupProceduralActions();
  }

  public setCustomMorphValue(name: string, value: number) {
    this.customMorphValues.set(name, value);
    this.applyCustomMorphTargets();
  }

  private applyCustomMorphTargets() {
    for (const mesh of this.morphMeshes) {
      const dict = mesh.morphTargetDictionary;
      const infl = mesh.morphTargetInfluences;
      if (!dict || !infl) continue;

      for (const [mName, val] of this.customMorphValues.entries()) {
        if (dict[mName] !== undefined) {
          infl[dict[mName]] = val;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 4. PUBLIC STATE & ANIMATION API
  // ---------------------------------------------------------------------------
  public updateAppearance(next: AvatarConfig) {
    const prev = this.config;
    const nameChanged = next.name !== prev.name;
    const genderChanged = next.gender !== prev.gender;
    const outfitChanged =
      next.outfit !== prev.outfit ||
      next.headwear !== prev.headwear ||
      genderChanged;
    const hairChanged =
      next.hairStyle !== prev.hairStyle ||
      next.headwear !== prev.headwear ||
      genderChanged;
    const footwearChanged =
      next.indoorFootwear !== prev.indoorFootwear || next.showShoes !== prev.showShoes;

    this.config = { ...next };

    // Swap sculpted head & neck contour smoothly when toggling Boy / Girl
    if (genderChanged && this.headMesh) {
      this.headMesh.geometry.dispose();
      this.headMesh.geometry = buildSculptedHeadGeometry(
        this.isRemoteLod ? 14 : 32,
        next.gender === 'female',
      );
    }
    if (genderChanged && this.neckMesh) {
      this.neckMesh.geometry.dispose();
      this.neckMesh.geometry = buildAnatomicalNeckGeometry(
        next.gender === 'female',
        this.isRemoteLod ? 8 : 14,
      );
    }

    this.applyMaterialsAndProportions();

    if (hairChanged) this.rebuildHair();
    if (outfitChanged) this.rebuildOutfitAndHeadwear();
    if (footwearChanged) this.rebuildFootwear();

    // If user uploaded boy.glb / girl.glb, switch active GLB slot when toggling Boy / Girl
    if (genderChanged && (this.boyGlbAsset || this.girlGlbAsset)) {
      void this.syncActiveCharacterModel();
    } else if (this.customModelRoot) {
      if (this.customIsModularAvatar) {
        if (outfitChanged || footwearChanged) this.syncModularOutfitVisibility();
        this.applyModularMaterialColors();
      } else {
        if (next.headwear !== prev.headwear) this.rebuildCustomHeadwear();
        if (outfitChanged || footwearChanged) this.rebuildCustomOutfitAndFootwear();
        this.applyCustomClothingTint();
        if (genderChanged) this.applyFbxWalkClipForActiveModel();
      }
    } else if (genderChanged) {
      this.applyFbxWalkClipForActiveModel();
    }

    if (nameChanged) {
      this.root.remove(this.nameSprite);
      this.nameSprite.material.map?.dispose();
      this.nameSprite.material.dispose();
      this.nameSprite = makeNameTagSprite(next.name);
      this.nameSprite.position.set(0, 1.94 * next.height * (next.gender === 'female' ? 0.955 : 1), 0);
      this.nameSprite.visible = this.bodyVisible && this.nameTagVisible;
      this.root.add(this.nameSprite);
    }
  }

  public setOutdoors(outdoors: boolean) {
    if (this.isOutdoors === outdoors) return;
    this.isOutdoors = outdoors;
    this.rebuildFootwear();
    if (this.customModelRoot) {
      if (this.customIsModularAvatar) {
        this.syncModularOutfitVisibility();
      } else {
        this.rebuildCustomOutfitAndFootwear();
      }
    }
  }

  public setBodyVisible(visible: boolean) {
    this.bodyVisible = visible;
    this.characterScaleGroup.visible = visible;
    this.nameSprite.visible = visible && this.nameTagVisible;
  }

  public setNameTagVisible(visible: boolean) {
    this.nameTagVisible = visible;
    this.nameSprite.visible = this.bodyVisible && visible;
  }

  private crossfadeTo(target: AnimationStateName, fadeSec = 0.24) {
    if (this.currentAnim === target) return;
    const nextAction = this.actions[target];
    const prevAction = this.actions[this.currentAnim];

    if (!nextAction) {
      this.currentAnim = target;
      return;
    }
    nextAction.reset();
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeSec, false);
    }
    this.currentAnim = target;
  }

  public triggerEmote(emoteId: EmoteId) {
    const def = EMOTES.find((e) => e.id === emoteId);
    if (!def) return;

    this.activeEmote = emoteId;
    this.emoteRemaining = def.duration;
    this.emoteElapsed = 0;
    this.emoteDuration = def.duration;

    this.crossfadeTo(emoteId, 0.28);

    if (this.emoteSprite) {
      this.root.remove(this.emoteSprite);
      this.emoteSprite.material.map?.dispose();
      this.emoteSprite.material.dispose();
      this.emoteSprite = null;
    }

    this.emoteSprite = makeEmojiSprite(def.emoji);
    this.emoteSprite.position.set(0, 2.28, 0);
    this.root.add(this.emoteSprite);
  }

  /**
   * Per-frame skeletal & procedural update:
   *  - Crossfades idle / walk / run / emotes via AnimationMixer
   *  - Runs procedural bone/part fallback animation for unrigged GLBs
   *  - Updates cloth sway shader uniforms, random eye blinking, head look-at, and foot IK grounding
   */
  public update(delta: number, moveSpeed: number, lookAtTarget?: THREE.Vector3) {
    const dt = Math.min(delta, 0.1);

    this.clothUniforms.uTime.value += dt;
    this.clothUniforms.uMoveSpeed.value = THREE.MathUtils.lerp(
      this.clothUniforms.uMoveSpeed.value,
      moveSpeed,
      1 - Math.exp(-8 * dt),
    );

    if (this.activeEmote && moveSpeed > 0.35) {
      this.activeEmote = null;
      this.emoteRemaining = 0;
    }

    if (this.activeEmote) {
      this.emoteRemaining -= dt;
      this.emoteElapsed += dt;
      if (this.emoteSprite) {
        const t = Math.min(1, this.emoteElapsed / this.emoteDuration);
        this.emoteSprite.position.y = 2.22 + Math.sin(t * Math.PI) * 0.36;
        this.emoteSprite.material.opacity = t > 0.8 ? Math.max(0, 1 - (t - 0.8) / 0.2) : 1;
      }
      if (this.emoteRemaining <= 0) {
        this.activeEmote = null;
        if (this.emoteSprite) {
          this.root.remove(this.emoteSprite);
          this.emoteSprite.material.map?.dispose();
          this.emoteSprite.material.dispose();
          this.emoteSprite = null;
        }
        this.crossfadeTo('idle', 0.32);
      }
    } else {
      if (moveSpeed > 4.6) {
        this.crossfadeTo('run', 0.2);
        const runAction = this.actions.run;
        if (runAction) runAction.timeScale = THREE.MathUtils.clamp(moveSpeed / 3.4, 1.15, 1.85);
      } else if (moveSpeed > 0.12) {
        this.crossfadeTo('walk', 0.2);
        const walkAction = this.actions.walk;
        if (walkAction) walkAction.timeScale = THREE.MathUtils.clamp(moveSpeed / 2.2, 0.5, 1.85);
      } else {
        this.crossfadeTo('idle', 0.2);
      }
    }

    // Undo previous frame's additive look-at offset BEFORE animation updates
    if (this.hasAppliedLook) {
      if (this.headBone) {
        this.headBone.quaternion.multiply(_invQuat.copy(this.appliedHeadLookQuat).invert());
      }
      if (this.neckBone) {
        this.neckBone.quaternion.multiply(_invQuat.copy(this.appliedNeckLookQuat).invert());
      }
      this.hasAppliedLook = false;
    }

    // Advance AnimationMixer + Procedural fallback for unrigged/unanimated GLBs
    const useCustomFbxWalk =
      Boolean(this.customModelRoot) &&
      this.customHasFbxWalk &&
      !this.customHasEmbeddedAnims &&
      !this.activeEmote &&
      moveSpeed > 0.12;

    const useCustomFbxIdle =
      Boolean(this.customModelRoot) &&
      this.customHasFbxIdle &&
      !this.customHasEmbeddedAnims &&
      !this.activeEmote &&
      moveSpeed <= 0.12;

    const useCustomFbxAnim = useCustomFbxWalk || useCustomFbxIdle;

    if (
      this.customModelRoot &&
      (this.customHasFbxWalk || this.customHasFbxIdle) &&
      !this.customHasEmbeddedAnims &&
      !useCustomFbxAnim
    ) {
      if (this.wasUsingCustomFbxWalk) {
        this.actions.walk?.stop();
        this.actions.run?.stop();
        this.actions.idle?.stop();
        // Reset all skeleton bones (shoulders, spine segments, hands/fingers) cleanly to rest pose
        for (const info of this.customRestBones.values()) {
          info.bone.quaternion.copy(info.restLocalQ);
          info.bone.position.copy(info.restLocalPos);
        }
      }
    }
    this.wasUsingCustomFbxWalk = useCustomFbxAnim;

    this.mixer.update(dt);
    if (this.customModelRoot) {
      if (useCustomFbxAnim) {
        this.customModelRoot.position.y = this.customRestY;
        this.customModelRoot.rotation.x = 0;
        this.customModelRoot.rotation.y = 0;
      } else {
        this.applyCustomProceduralPose(dt, moveSpeed);
      }
    }

    // Simple Foot IK / Grounding for procedural humanoid (relative to current floor elevation)
    if (
      !this.customModelRoot &&
      this.hipsBone &&
      this.leftFootBone &&
      this.rightFootBone &&
      this.activeEmote !== 'sujud' &&
      this.activeEmote !== 'sitting'
    ) {
      this.root.updateMatrixWorld(true);
      this.leftFootBone.getWorldPosition(_footWorldL);
      this.rightFootBone.getWorldPosition(_footWorldR);
      const groundY = this.root.position.y;
      const lowestFootY = Math.min(_footWorldL.y, _footWorldR.y) - 0.04;
      if (lowestFootY < groundY + 0.002) {
        this.hipsBone.position.y += groundY - lowestFootY;
      }
    }

    // Random Natural Eye Blinking (every 3-5 seconds)
    this.nextBlinkTimer -= dt;
    if (this.nextBlinkTimer <= 0 && this.blinkPhase <= 0) {
      this.blinkPhase = 0.001;
      this.nextBlinkTimer = 3.0 + Math.random() * 2.0;
    }
    let blinkWeight = 0;
    if (this.blinkPhase > 0) {
      this.blinkPhase += dt * 7.2;
      blinkWeight = Math.sin(Math.min(this.blinkPhase, 1) * Math.PI);
      if (this.blinkPhase >= 1) this.blinkPhase = 0;
    }
    if (this.leftEyelid && this.rightEyelid) {
      const lidAngle = THREE.MathUtils.lerp(-0.44, 0.56, blinkWeight);
      this.leftEyelid.rotation.x = lidAngle;
      this.rightEyelid.rotation.x = lidAngle;
    }
    for (const mesh of this.morphMeshes) {
      const dict = mesh.morphTargetDictionary;
      const infl = mesh.morphTargetInfluences;
      if (!dict || !infl) continue;
      for (const key of Object.keys(dict)) {
        if (/blink/i.test(key)) {
          infl[dict[key]] = blinkWeight;
        }
      }
    }

    // Dynamically anchor floating "Tetamu" nametag 0.22m above avatar's head
    if (this.nameSprite && this.headBone) {
      this.headBone.getWorldPosition(_worldPos);
      const localHeadY = _worldPos.y - this.root.position.y;
      const crownOffset = this.customModelRoot ? this.customHeadCrownOffset : 0.22;
      this.nameSprite.position.y = localHeadY + crownOffset + 0.22;
    }

    // Natural Drift-Free Head Look-At Tracking toward camera
    const allowLook =
      !this.activeEmote || this.activeEmote === 'wave' || this.activeEmote === 'clap';
    let targetYaw = 0;
    let targetPitch = 0;

    if (allowLook && lookAtTarget && this.headBone) {
      this.root.getWorldPosition(_worldPos);
      _localTarget.copy(lookAtTarget).sub(_worldPos);
      const dist = _localTarget.length();
      if (dist > 0.35 && dist < 11.0) {
        const worldAngle = Math.atan2(_localTarget.x, _localTarget.z);
        let relYaw = worldAngle - this.root.rotation.y;
        while (relYaw > Math.PI) relYaw -= Math.PI * 2;
        while (relYaw < -Math.PI) relYaw += Math.PI * 2;

        if (Math.abs(relYaw) < 1.15) {
          targetYaw = THREE.MathUtils.clamp(relYaw, -0.46, 0.46);
          const eyeHeight = this.root.position.y + 1.56 * this.config.height;
          targetPitch = THREE.MathUtils.clamp(
            -Math.atan2(lookAtTarget.y - eyeHeight, Math.hypot(_localTarget.x, _localTarget.z)),
            -0.2,
            0.2,
          );
        }
      }
    }

    const lookLerp = 1 - Math.exp(-(allowLook ? 5.5 : 7.0) * dt);
    this.lookYaw = THREE.MathUtils.lerp(this.lookYaw, targetYaw, lookLerp);
    this.lookPitch = THREE.MathUtils.lerp(this.lookPitch, targetPitch, lookLerp);

    if (
      this.headBone &&
      (Math.abs(this.lookYaw) > 0.0005 || Math.abs(this.lookPitch) > 0.0005)
    ) {
      this.appliedHeadLookQuat.setFromEuler(
        _lookEuler.set(this.lookPitch * 0.68, this.lookYaw * 0.68, 0, 'YXZ'),
      );
      this.headBone.quaternion.multiply(this.appliedHeadLookQuat);

      if (this.neckBone) {
        this.appliedNeckLookQuat.setFromEuler(
          _lookEuler.set(this.lookPitch * 0.32, this.lookYaw * 0.32, 0, 'YXZ'),
        );
        this.neckBone.quaternion.multiply(this.appliedNeckLookQuat);
      } else {
        this.appliedNeckLookQuat.identity();
      }
      this.hasAppliedLook = true;
    }
  }

  private disposeCustomModel() {
    this.clearCustomOutfitHolders();
    this.clearGroup(this.customHeadwearHolder);
    if (this.customHeadwearHolder.parent) {
      this.customHeadwearHolder.parent.remove(this.customHeadwearHolder);
    }
    if (!this.customModelRoot) return;
    this.characterScaleGroup.remove(this.customModelRoot);
    this.customModelRoot.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m?.dispose());
      }
    });
    this.customModelRoot = null;
    this.customClothMaterials = [];
    this.customBottomMaterials = [];
    this.customTopMeshes = [];
    this.customBottomMeshes = [];
    this.customFootwearMeshes = [];
    this.customAtlasSkinnedMesh = null;
    this.customAtlasKeepWithFeetIdx = null;
    this.customAtlasKeepNoFeetIdx = null;
    this.customIsRpmPose = false;
    this.customIsModularAvatar = false;
    this.customModularMaterials = [];
    this.customArmRelaxX = 0;
    this.customHasFbxWalk = false;
    this.customHasFbxIdle = false;
    this.wasUsingCustomFbxWalk = false;
    this.customPartRig = {};
    this.customRestBones = new Map();
    this.morphMeshes = [];
  }

  public dispose() {
    this.mixer.stopAllAction();
    this.disposeCustomModel();
    this.proceduralRoot.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        (child as THREE.Mesh).geometry?.dispose();
      }
    });
    this.skinMat.dispose();
    this.lipMat.dispose();
    this.primaryClothMat.dispose();
    this.secondaryClothMat.dispose();
    this.songketMat.dispose();
    this.headwearMat.dispose();
    this.rigidHeadwearMat.dispose();
    this.hairMat.dispose();
    this.irisMat.dispose();
    this.sockMat.dispose();
    this.sandalMat.dispose();
    this.goldMat.dispose();
    this.agalMat.dispose();
    this.nameSprite.material.map?.dispose();
    this.nameSprite.material.dispose();
    if (this.emoteSprite) {
      this.emoteSprite.material.map?.dispose();
      this.emoteSprite.material.dispose();
    }
  }
}
