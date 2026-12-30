/**
 * Masjid 1000 Doa (مسجد الخيرية) — Single-Player Three.js 3D World Engine
 *
 * Features:
 *  - WebGLRenderer with software-WebGL guard, ACESFilmic tone mapping, and RoomEnvironment IBL
 *  - Procedural tiled prayer hall + instant custom mosque .GLB hot-swapping
 *  - Realistic modest Boy & Girl characters (supports boy.glb / girl.glb + procedural fallback)
 *  - Soft warm lighting (HemisphereLight + warm DirectionalLight with soft shadows)
 *  - WASD/Arrow + Shift run + mobile joystick movement, drag-to-look, collision bounds
 *  - Automatic indoor (barefoot/socks) vs outdoor (sandals at entrance shoe rack) switching
 *  - Third-person, First-person, and 360° photo views + screenshot capture
 *  - 5-stop guided tour, clickable 8-pointed gold-star hotspots, and single-player minimap data
 */
import * as THREE from 'three';
import { SparkRenderer, SplatFileType, SplatMesh } from '@sparkjsdev/spark';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadCustomMosqueGLB, MosqueBuildResult } from './architecture';
import { CustomCharacterStatus, MosqueAvatar } from './avatar';
import {
  AvatarConfig,
  BOY_GLB_URL,
  CameraMode,
  DEFAULT_SPLAT_TRANSFORM,
  EmoteId,
  GIRL_GLB_URL,
  HALL_BOUNDS,
  HOTSPOTS,
  HotspotDef,
  InteriorMode,
  MOSQUE_GLB_URL,
  MOSQUE_PLY_URL,
  SPLAT_HALL_BOUNDS,
  SplatTransformConfig,
  TOUR_STOPS,
} from './config';
import { createContactShadowTexture } from './textures';
import { resolveSplat25DCollision } from './splatCollision';
import { refineMosqueSplats } from './splatRefinement';
import { buildStaircasePatchMesh } from './splatStairs';
import { buildGlassPartitionMesh, GlassPartitionPatch } from './splatPartition';

export interface SplatLoadStatus {
  state: 'idle' | 'loading' | 'ready' | 'error';
  progress: number;
  error?: string;
}

export interface MinimapSnapshot {
  x: number;
  z: number;
  yaw: number;
  usingCustomGlb: boolean;
}

export interface PanoramaLink {
  targetId: string;
  targetIndex: number;
  yawDeg: number;
  pitchDeg: number;
}

export interface PanoramaManifestItem {
  id: string;
  index: number;
  titleBm: string;
  titleEn: string;
  source?: string;
  thumb: string;
  baseUrl: string;
  links?: PanoramaLink[];
}

export interface EngineCallbacks {
  onLoadProgress: (pct: number, stage: 'textures' | 'hall' | 'ready') => void;
  onHotspotSelect: (hotspot: HotspotDef) => void;
  onOutdoorsChange?: (outdoors: boolean) => void;
  onContextLost?: (lost: boolean) => void;
  onSplatStatus?: (status: SplatLoadStatus) => void;
}

// Pre-allocated scratch math objects (zero per-frame GC)
const _moveDir = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3(0, 1.5, -5);
const _pointerNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

function detectMobileOrTablet(): { isMobile: boolean; isPhone: boolean } {
  if (typeof window === 'undefined') return { isMobile: false, isPhone: false };
  const coarse =
    window.matchMedia('(pointer: coarse)').matches ||
    window.matchMedia('(any-pointer: coarse)').matches;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent);
  const isMobile = (coarse && hasTouch) || uaMobile;
  const minDim = Math.min(window.innerWidth, window.innerHeight);
  const isPhone = isMobile && minDim < 600;
  return { isMobile, isPhone };
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Builds an extruded 8-pointed Islamic gold star geometry for clickable hotspots */
function createEightPointStarGeometry(outerR = 0.22, innerR = 0.11, depth = 0.05): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const points = 16;
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export class MosqueWorldEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  private isPhoneDevice: boolean;
  private frameId = 0;
  private disposed = false;

  private mosqueBuild: MosqueBuildResult | null = null;
  private customGlbGroup: THREE.Group | null = null;
  private sparkRenderer: SparkRenderer | null = null;
  private splatGroup: THREE.Group | null = null;
  private splatMesh: SplatMesh | null = null;
  private panoCubeLoader = new THREE.CubeTextureLoader();
  private panoCubeCache = new Map<string, THREE.CubeTexture>();
  private activePanoTexture: THREE.CubeTexture | null = null;
  private activePanoUrl: string | null = null;
  private stairPatch: { group: THREE.Group; dispose: () => void } | null = null;
  private partitionPatch: GlassPartitionPatch | null = null;
  private stairPatchEnabled = true;
  private splatTransform: SplatTransformConfig = { ...DEFAULT_SPLAT_TRANSFORM };
  private interiorMode: InteriorMode = 'splat';
  private defaultFog: THREE.FogExp2 | null = null;
  private activeWalkBounds = {
    minX: SPLAT_HALL_BOUNDS.minX,
    maxX: SPLAT_HALL_BOUNDS.maxX,
    minZ: SPLAT_HALL_BOUNDS.minZ,
    maxZ: SPLAT_HALL_BOUNDS.maxZ,
    useObstacles: false,
  };

  private contactShadowTex: THREE.CanvasTexture;
  private localAvatar: MosqueAvatar;

  // Clickable 8-pointed gold-star hotspots
  private hotspotGroup = new THREE.Group();
  private hotspotVisuals: Array<{ mesh: THREE.Group; baseY: number; phase: number }> = [];
  private hotspotHitMeshes: THREE.Mesh[] = [];

  // Navigation & camera state
  private inWorld = false;
  private cameraMode: CameraMode = 'first';
  private playerX = 0;
  private playerY = 0;
  private playerTargetY = 0;
  private playerZ = 7.4;
  private playerYaw = Math.PI; // Facing -Z (toward Mihrab/Qibla)
  private camYaw = 0; // 0 looks toward -Z
  private camPitch = 0.14;
  private keys = new Set<string>();
  private joystickVec = { x: 0, y: 0 };
  private localOutdoors = false;

  // Live Customizer Rotating Preview State
  private previewYaw = 0.22;
  private previewAutoRotate = true;

  // Guided Tour state
  private tourActive = false;
  private tourStopIndex = 0;

  // Pointer drag-to-look, pinch-to-zoom & click detection
  private dragging = false;
  private activePointerId: number | null = null;
  private activeTouchPointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartZoom = 1.0;
  private touchZoomScale = 1.0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private movedDistance = 0;
  private lastHoverCheck = 0;

  private envRT: THREE.WebGLRenderTarget | null = null;

  constructor(
    container: HTMLElement,
    initialAvatar: AvatarConfig,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    const device = detectMobileOrTablet();
    this.isMobileDevice = device.isMobile;
    this.isPhoneDevice = device.isPhone;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: this.isMobileDevice ? 'default' : 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    const maxDpr = this.isSoftwareGl ? 1 : this.isPhoneDevice ? 1.25 : this.isMobileDevice ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.userSelect = 'none';
    this.renderer.domElement.style.webkitUserSelect = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1f344d);
    this.defaultFog = new THREE.FogExp2(0xefe6d5, 0.0045);
    this.scene.fog = this.defaultFog;

    // SparkRenderer integrates 3D Gaussian Splatting (.PLY/.SPZ) directly into the Three.js scene
    // Crisp low blurAmount + high-precision SH3 splats keep tiles, calligraphy & dome razor-sharp
    this.sparkRenderer = new SparkRenderer({
      renderer: this.renderer,
      maxStdDev: this.isMobileDevice ? Math.sqrt(6.5) : Math.sqrt(8),
      blurAmount: this.isMobileDevice ? 0.11 : 0.06,
      minAlpha: 5 / 255,
      focalAdjustment: 1.0,
      sortRadial: true,
    });
    this.scene.add(this.sparkRenderer);

    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    const aspect = initW / initH;
    const initFov = initW < initH && this.isMobileDevice ? 64 : 58;
    this.camera = new THREE.PerspectiveCamera(initFov, aspect, 0.12, 220);
    this.camera.position.set(0.75, 1.32, 8.65);

    // Procedural RoomEnvironment for balanced PBR skin, cloth sheen, and gold reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.setupLighting();

    this.contactShadowTex = createContactShadowTexture();
    this.localAvatar = new MosqueAvatar(initialAvatar, this.contactShadowTex, { isRemoteLod: false });
    this.localAvatar.root.position.set(this.playerX, 0, this.playerZ);
    this.localAvatar.root.rotation.y = this.playerYaw;
    this.scene.add(this.localAvatar.root);

    this.buildHotspots();
    this.scene.add(this.hotspotGroup);

    this.bindEvents();
    this.initializeWorldAsync();
  }

  private setupLighting() {
    // Soft sky-to-carpet hemisphere fill matching PBR characters
    const hemi = new THREE.HemisphereLight(0xfff8ea, 0x3b493f, 1.05);
    hemi.position.set(0, 20, 0);
    this.scene.add(hemi);

    // Warm sunlit directional key light with soft natural shadows
    const warmKey = new THREE.DirectionalLight(0xffe8c2, 1.48);
    warmKey.position.set(8, 16, 14);
    warmKey.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isMobileDevice ? 512 : 1024;
    warmKey.shadow.mapSize.set(shadowRes, shadowRes);
    warmKey.shadow.camera.left = -15;
    warmKey.shadow.camera.right = 15;
    warmKey.shadow.camera.top = 15;
    warmKey.shadow.camera.bottom = -15;
    warmKey.shadow.camera.near = 2;
    warmKey.shadow.camera.far = 48;
    warmKey.shadow.bias = -0.0004;
    warmKey.shadow.normalBias = 0.025;
    this.scene.add(warmKey);

    // Warm chandelier overhead bounce inside the hall
    const chandelierLight = new THREE.PointLight(0xffd78a, 24, 26, 1.45);
    chandelierLight.position.set(0, 5.4, 0);
    this.scene.add(chandelierLight);

    // Gentle cool opposite fill so faces and tiled walls stay crisp and natural
    const rimFill = new THREE.DirectionalLight(0xd9e8ff, 0.45);
    rimFill.position.set(-10, 8, -10);
    this.scene.add(rimFill);
  }

  private async initializeWorldAsync() {
    this.callbacks.onLoadProgress(26, 'textures');
    await new Promise((r) => setTimeout(r, 40));
    if (this.disposed) return;

    this.callbacks.onLoadProgress(62, 'hall');
    this.scene.background = new THREE.Color(0x12161d);
    this.scene.fog = null;

    // Optional custom GLB override when configured
    if (MOSQUE_GLB_URL) {
      try {
        await this.loadCustomGlb(MOSQUE_GLB_URL);
      } catch {
        // Fall back to splat or procedural hall
      }
    }
    if (BOY_GLB_URL) {
      try {
        await this.localAvatar.loadCharacterGLB('male', BOY_GLB_URL);
      } catch {
        // Fall back to procedural boy
      }
    }
    if (GIRL_GLB_URL) {
      try {
        await this.localAvatar.loadCharacterGLB('female', GIRL_GLB_URL);
      } catch {
        // Fall back to boy-derived or procedural girl
      }
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    await new Promise((r) => setTimeout(r, 60));
    if (this.disposed) return;

    this.callbacks.onLoadProgress(100, 'ready');
    this.clock.start();
    this.tick();

    // Stream & mount the 3D Gaussian Splatting interior (VIDEO3_1.spz)
    if (MOSQUE_PLY_URL) {
      this.loadMosquePly(MOSQUE_PLY_URL);
    }
  }

  public async loadMosquePly(url: string): Promise<void> {
    this.callbacks.onSplatStatus?.({ state: 'loading', progress: 0 });
    try {
      if (this.splatMesh) {
        this.splatMesh.dispose();
        this.splatMesh = null;
      }
      if (this.splatGroup) {
        this.scene.remove(this.splatGroup);
        this.splatGroup = null;
      }

      const fileType = url.toLowerCase().endsWith('.spz') ? SplatFileType.SPZ : SplatFileType.PLY;
      const splatMesh = new SplatMesh({
        url,
        fileType,
        onProgress: (ev) => {
          if (this.disposed) return;
          if (ev.lengthComputable && ev.total > 0) {
            const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
            this.callbacks.onSplatStatus?.({ state: 'loading', progress: pct });
          }
        },
      });

      const group = new THREE.Group();
      group.name = 'CustomMosqueSplatPLY';
      group.add(splatMesh);

      // Attach solid 3D staircase restoration patch to seal blurry/missing carpet areas on stairs
      if (this.stairPatch) {
        this.stairPatch.dispose();
        this.stairPatch = null;
      }
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      this.stairPatch = buildStaircasePatchMesh(
        DEFAULT_SPLAT_TRANSFORM.offsetX,
        DEFAULT_SPLAT_TRANSFORM.offsetY,
        DEFAULT_SPLAT_TRANSFORM.offsetZ,
        maxAniso,
      );
      this.stairPatch.group.visible = this.stairPatchEnabled;
      group.add(this.stairPatch.group);

      // Attach crisp 3D frosted glass partition (with Allah / Muhammad octagonal medallions)
      if (this.partitionPatch) {
        this.partitionPatch.dispose();
        this.partitionPatch = null;
      }
      this.partitionPatch = buildGlassPartitionMesh(
        DEFAULT_SPLAT_TRANSFORM.offsetX,
        DEFAULT_SPLAT_TRANSFORM.offsetY,
        DEFAULT_SPLAT_TRANSFORM.offsetZ,
        maxAniso,
      );
      group.add(this.partitionPatch.group);

      this.splatMesh = splatMesh;
      this.splatGroup = group;
      this.applySplatTransform();
      this.scene.add(group);

      await splatMesh.initialized;
      if (this.disposed) {
        splatMesh.dispose();
        return;
      }

      refineMosqueSplats(splatMesh);

      this.applyInteriorVisibility();
      this.callbacks.onSplatStatus?.({ state: 'ready', progress: 100 });
    } catch (err) {
      if (this.disposed) return;
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[Masjid1000Doa] Failed to load VIDEO3_1.PLY:', err);
      this.callbacks.onSplatStatus?.({ state: 'error', progress: 0, error: msg });
    }
  }

  private applySplatTransform() {
    if (!this.splatGroup || !this.splatMesh) return;
    const { upAxis, offsetX, offsetY, offsetZ, yawDeg, scale } = this.splatTransform;

    if (upAxis === 'z-up') {
      this.splatMesh.rotation.set(-Math.PI / 2, 0, 0);
    } else if (upAxis === 'y-down') {
      this.splatMesh.rotation.set(Math.PI, 0, 0);
    } else {
      this.splatMesh.rotation.set(0, 0, 0);
    }

    this.splatGroup.position.set(offsetX, offsetY, offsetZ);
    this.splatGroup.rotation.set(0, THREE.MathUtils.degToRad(yawDeg), 0);
    this.splatGroup.scale.setScalar(scale);
  }

  private applyInteriorVisibility() {
    const isPano360 =
      this.inWorld && this.cameraMode === 'photo360' && Boolean(this.activePanoTexture);
    const useSplat =
      this.inWorld &&
      !isPano360 &&
      this.interiorMode === 'splat' &&
      Boolean(this.splatGroup && this.splatMesh?.isInitialized);

    if (this.splatGroup) {
      this.splatGroup.visible = useSplat;
    }
    if (this.mosqueBuild) {
      const showProcedural = this.inWorld && !isPano360 && !useSplat && !this.customGlbGroup;
      this.mosqueBuild.hallGroup.visible = showProcedural;
      this.mosqueBuild.exteriorGroup.visible = showProcedural;
    }
    if (this.customGlbGroup) {
      this.customGlbGroup.visible = this.inWorld && !isPano360;
    }
    this.hotspotGroup.visible = false;

    if (isPano360 && this.activePanoTexture) {
      this.scene.background = this.activePanoTexture;
      this.scene.fog = null;
      this.renderer.toneMappingExposure = 1.0;
      this.localAvatar.setBodyVisible(false);
      this.localAvatar.setNameTagVisible(false);
      return;
    }

    if (useSplat) {
      this.scene.background = new THREE.Color(0x12161d);
      this.scene.fog = null;
      this.renderer.toneMappingExposure = 1.18;
      this.activeWalkBounds = {
        minX: SPLAT_HALL_BOUNDS.minX,
        maxX: SPLAT_HALL_BOUNDS.maxX,
        minZ: SPLAT_HALL_BOUNDS.minZ,
        maxZ: SPLAT_HALL_BOUNDS.maxZ,
        useObstacles: false,
      };
      this.playerX = THREE.MathUtils.clamp(this.playerX, SPLAT_HALL_BOUNDS.minX, SPLAT_HALL_BOUNDS.maxX);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ, SPLAT_HALL_BOUNDS.minZ, SPLAT_HALL_BOUNDS.maxZ);
      const [safeX, safeZ, safeY] = this.resolveSplatCollisionWorld(
        this.playerX,
        this.playerZ,
        this.playerY,
      );
      this.playerX = safeX;
      this.playerZ = safeZ;
      this.playerY = safeY;
      this.playerTargetY = safeY;
      this.localAvatar.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.localAvatar.setOutdoors(false);
      const showAvatar = this.cameraMode !== 'first' || this.tourActive;
      this.localAvatar.setBodyVisible(showAvatar);
      this.localAvatar.setNameTagVisible(showAvatar);
      this.updateFootwearZone();
      return;
    }

    // Welcome / Avatar Customizer studio background
    this.scene.background = new THREE.Color(0x12161d);
    this.scene.fog = null;
    this.renderer.toneMappingExposure = 1.08;
    this.localAvatar.setBodyVisible(true);
    this.localAvatar.setNameTagVisible(true);
    this.updateFootwearZone();
  }

  public setStairPatchEnabled(enabled: boolean) {
    this.stairPatchEnabled = enabled;
    if (this.stairPatch) {
      this.stairPatch.group.visible = enabled;
    }
  }

  public setInteriorMode(mode: InteriorMode) {
    this.interiorMode = mode;
    this.applyInteriorVisibility();
  }

  public updateSplatTransform(next: SplatTransformConfig) {
    this.splatTransform = { ...next };
    this.applySplatTransform();
  }

  public getSplatTransform(): SplatTransformConfig {
    return { ...this.splatTransform };
  }

  private buildHotspots() {
    const starMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4af37,
      emissive: 0x9b7416,
      emissiveIntensity: 0.36,
      metalness: 0.88,
      roughness: 0.22,
      clearcoat: 0.35,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xf4d878,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    const starGeo = createEightPointStarGeometry(0.22, 0.11, 0.05);
    const haloGeo = new THREE.RingGeometry(0.27, 0.305, 32);
    const hitGeo = new THREE.SphereGeometry(0.58, 10, 8);

    HOTSPOTS.forEach((hs, idx) => {
      const group = new THREE.Group();
      group.position.set(hs.position[0], hs.position[1], hs.position[2]);

      const starMesh = new THREE.Mesh(starGeo, starMat);
      group.add(starMesh);

      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = -0.24;
      group.add(halo);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.layers.set(1);
      hitMesh.userData.hotspot = hs;
      group.add(hitMesh);

      this.hotspotHitMeshes.push(hitMesh);
      this.hotspotVisuals.push({
        mesh: group,
        baseY: hs.position[1],
        phase: idx * 1.15,
      });
      this.hotspotGroup.add(group);
    });

    _raycaster.layers.set(1);
  }

  // ---------------------------------------------------------------------------
  // Public API for React UI
  // ---------------------------------------------------------------------------
  public setInWorld(active: boolean) {
    this.inWorld = active;
    if (active) {
      this.cameraMode = 'third';
      this.camera.fov = this.isMobileDevice ? 64 : 58;
      this.camera.updateProjectionMatrix();
      this.playerX = 0.0;
      this.playerZ = 2.0;
      this.playerY = 0.05;
      this.playerTargetY = 0.05;
      this.playerYaw = 0; // Face +Z (Qibla wall in VIDEO3_1.spz)
      this.camYaw = Math.PI;
      this.camPitch = 0.12;
      this.localAvatar.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.localAvatar.root.rotation.y = this.playerYaw;
      this.localAvatar.setBodyVisible(true);
      this.localAvatar.setNameTagVisible(true);
      this.updateFootwearZone();
      this.applyInteriorVisibility();
    } else {
      this.camera.fov = this.isMobileDevice ? 64 : 58;
      this.camera.updateProjectionMatrix();
      this.localAvatar.setBodyVisible(true);
      this.localAvatar.setOutdoors(false);
      this.applyInteriorVisibility();
    }
  }

  public setPreviewAutoRotate(enabled: boolean) {
    this.previewAutoRotate = enabled;
  }

  public updateLocalAvatar(config: AvatarConfig) {
    this.localAvatar.updateAppearance(config);
  }

  public async loadCharacterGlb(slot: 'male' | 'female', file: File): Promise<CustomCharacterStatus> {
    return this.localAvatar.loadCharacterGLB(slot, file);
  }

  public clearCharacterGlb(slot: 'male' | 'female'): CustomCharacterStatus {
    return this.localAvatar.clearCharacterGLB(slot);
  }

  public getCharacterStatus(): CustomCharacterStatus {
    return this.localAvatar.getCustomCharacterStatus();
  }

  public triggerLocalEmote(emote: EmoteId) {
    this.localAvatar.triggerEmote(emote);
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.localAvatar.setBodyVisible(mode !== 'first' && mode !== 'photo360');
    if (mode === 'photo360') {
      this.tourActive = false;
      this.camPitch = 0.04;
      if (!this.activePanoUrl) {
        void this.loadPanoramaAngle('/panoramas/p01/');
      }
    }
    this.applyInteriorVisibility();
  }

  public async loadPanoramaAngle(baseUrl: string): Promise<void> {
    this.activePanoUrl = baseUrl;
    const cached = this.panoCubeCache.get(baseUrl);
    if (cached) {
      this.activePanoTexture = cached;
      this.applyInteriorVisibility();
      return;
    }

    try {
      this.panoCubeLoader.setPath(baseUrl);
      const tex = await this.panoCubeLoader.loadAsync([
        'px.jpg',
        'nx.jpg',
        'py.jpg',
        'ny.jpg',
        'pz.jpg',
        'nz.jpg',
      ]);
      if (this.disposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      this.panoCubeCache.set(baseUrl, tex);
      if (this.activePanoUrl === baseUrl) {
        this.activePanoTexture = tex;
        this.applyInteriorVisibility();
      }
    } catch (err) {
      console.warn('[Masjid1000Doa] Failed to load 360 panorama cubemap:', baseUrl, err);
    }
  }

  public setTourState(active: boolean, stopIndex: number) {
    this.tourActive = active;
    this.tourStopIndex = Math.max(0, Math.min(TOUR_STOPS.length - 1, stopIndex));
    if (active) {
      this.localAvatar.setBodyVisible(true);
    } else if (this.cameraMode === 'first') {
      this.localAvatar.setBodyVisible(false);
    }
  }

  public setJoystickVector(x: number, y: number) {
    this.joystickVec.x = x;
    this.joystickVec.y = y;
  }

  public getMinimapSnapshot(): MinimapSnapshot {
    const usingCustom =
      Boolean(this.customGlbGroup) ||
      (this.interiorMode === 'splat' && Boolean(this.splatMesh?.isInitialized));
    return {
      x: this.playerX,
      z: this.playerZ,
      yaw: this.camYaw,
      usingCustomGlb: usingCustom,
    };
  }

  public captureSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public async loadCustomGlb(source: File | string): Promise<void> {
    const loaded = await loadCustomMosqueGLB(source);

    if (this.customGlbGroup) {
      this.scene.remove(this.customGlbGroup);
      this.disposeObject3D(this.customGlbGroup);
      this.customGlbGroup = null;
    }

    this.customGlbGroup = loaded.group;
    this.activeWalkBounds = {
      ...loaded.walkBounds,
      useObstacles: false,
    };
    this.playerX = 0;
    this.playerZ = Math.min(loaded.walkBounds.maxZ * 0.45, 2.5);
    this.playerY = 0;
    this.playerTargetY = 0;
    this.localAvatar.root.position.set(this.playerX, 0, this.playerZ);

    this.scene.add(this.customGlbGroup);

    if (this.mosqueBuild) {
      this.mosqueBuild.hallGroup.visible = false;
    }
  }

  public restoreProceduralHall() {
    if (this.customGlbGroup) {
      this.scene.remove(this.customGlbGroup);
      this.disposeObject3D(this.customGlbGroup);
      this.customGlbGroup = null;
    }
    if (this.mosqueBuild) {
      this.mosqueBuild.hallGroup.visible = true;
    }
    this.activeWalkBounds = {
      minX: HALL_BOUNDS.minX,
      maxX: HALL_BOUNDS.maxX,
      minZ: HALL_BOUNDS.minZ,
      maxZ: HALL_BOUNDS.maxZ,
      useObstacles: true,
    };
    this.playerX = 0;
    this.playerZ = 7.4;
    this.localAvatar.root.position.set(this.playerX, 0, this.playerZ);
    this.updateFootwearZone();
  }

  private updateFootwearZone() {
    const nowOutdoors = this.activeWalkBounds.useObstacles && this.playerZ >= HALL_BOUNDS.hallBackZ;
    if (nowOutdoors !== this.localOutdoors) {
      this.localOutdoors = nowOutdoors;
      this.localAvatar.setOutdoors(nowOutdoors);
      if (this.mosqueBuild) {
        this.mosqueBuild.playerShoesOnRack.visible = !nowOutdoors;
      }
      this.callbacks.onOutdoorsChange?.(nowOutdoors);
    } else if (this.mosqueBuild) {
      this.mosqueBuild.playerShoesOnRack.visible = !this.localOutdoors;
    }
  }

  private resolveSplatCollisionWorld(
    nx: number,
    nz: number,
    currentWorldY: number,
    radius = 0.42,
  ): [number, number, number] {
    const scale = Math.max(0.1, this.splatTransform.scale);
    const yawRad = THREE.MathUtils.degToRad(this.splatTransform.yawDeg);
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);

    const dx = (nx - this.splatTransform.offsetX) / scale;
    const dz = (nz - this.splatTransform.offsetZ) / scale;
    const lx = dx * cosY - dz * sinY + DEFAULT_SPLAT_TRANSFORM.offsetX;
    const lz = dx * sinY + dz * cosY + DEFAULT_SPLAT_TRANSFORM.offsetZ;
    const localY = (currentWorldY - (this.splatTransform.offsetY - DEFAULT_SPLAT_TRANSFORM.offsetY)) / scale;

    const [rlx, rlz, rly] = resolveSplat25DCollision(lx, lz, localY, radius / scale);

    const rdx = rlx - DEFAULT_SPLAT_TRANSFORM.offsetX;
    const rdz = rlz - DEFAULT_SPLAT_TRANSFORM.offsetZ;
    const wx = (rdx * cosY + rdz * sinY) * scale + this.splatTransform.offsetX;
    const wz = (-rdx * sinY + rdz * cosY) * scale + this.splatTransform.offsetZ;
    const wy = rly * scale + (this.splatTransform.offsetY - DEFAULT_SPLAT_TRANSFORM.offsetY);
    return [wx, wz, Math.max(0, wy)];
  }

  // ---------------------------------------------------------------------------
  // Collision & Movement
  // ---------------------------------------------------------------------------
  private resolveCollision(nx: number, nz: number): [number, number, number] {
    if (this.interiorMode === 'splat' && this.splatMesh?.isInitialized) {
      // Substep movement so sprinting cannot tunnel through thin glass partitions
      const moveDx = nx - this.playerX;
      const moveDz = nz - this.playerZ;
      const stepDist = Math.hypot(moveDx, moveDz);
      const substeps = Math.max(1, Math.ceil(stepDist / 0.16));
      const incX = moveDx / substeps;
      const incZ = moveDz / substeps;
      let cx = this.playerX;
      let cz = this.playerZ;
      let cy = this.playerTargetY;
      for (let s = 0; s < substeps; s++) {
        [cx, cz, cy] = this.resolveSplatCollisionWorld(cx + incX, cz + incZ, cy);
        cx = THREE.MathUtils.clamp(cx, this.activeWalkBounds.minX, this.activeWalkBounds.maxX);
        cz = THREE.MathUtils.clamp(cz, this.activeWalkBounds.minZ, this.activeWalkBounds.maxZ);
      }
      return [cx, cz, cy];
    }

    let x = THREE.MathUtils.clamp(nx, this.activeWalkBounds.minX, this.activeWalkBounds.maxX);
    let z = THREE.MathUtils.clamp(nz, this.activeWalkBounds.minZ, this.activeWalkBounds.maxZ);

    if (this.activeWalkBounds.useObstacles) {
      // Allow walking through the open wooden entrance doorway
      if (
        z > HALL_BOUNDS.hallBackZ - 0.45 &&
        z < HALL_BOUNDS.hallBackZ + 0.65 &&
        Math.abs(x) > HALL_BOUNDS.doorHalfWidth - 0.35
      ) {
        if (this.playerZ <= HALL_BOUNDS.hallBackZ) {
          z = Math.min(z, HALL_BOUNDS.hallBackZ - 0.45);
        } else {
          z = Math.max(z, HALL_BOUNDS.hallBackZ + 0.65);
        }
      }

      const playerRadius = 0.42;
      for (const obs of HALL_BOUNDS.obstacles) {
        const dx = x - obs.x;
        const dz = z - obs.z;
        const distSq = dx * dx + dz * dz;
        const minDist = obs.radius + playerRadius;
        if (distSq < minDist * minDist && distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = (minDist - dist) / dist;
          x += dx * push;
          z += dz * push;
        }
      }
    }

    return [x, z, 0];
  }

  // ---------------------------------------------------------------------------
  // Main Render Loop (with Software-WebGL fenceSync pacing)
  // ---------------------------------------------------------------------------
  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const delta = Math.min(this.clock.getDelta(), 0.1);
    const elapsed = this.clock.getElapsedTime();

    this.updateScene(delta, elapsed);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateScene(delta: number, elapsed: number) {
    // 1. Subtle architectural motion & rotating gold stars
    if (this.mosqueBuild) {
      this.mosqueBuild.chandelier.rotation.y = Math.sin(elapsed * 0.2) * 0.03;
      this.mosqueBuild.fountainWater.position.y = 0.43 + Math.sin(elapsed * 1.8) * 0.008;
    }
    for (const item of this.hotspotVisuals) {
      item.mesh.position.y = item.baseY + Math.sin(elapsed * 1.8 + item.phase) * 0.055;
      item.mesh.rotation.y = elapsed * 0.75 + item.phase;
      const pulse = 1 + Math.sin(elapsed * 2.1 + item.phase) * 0.06;
      item.mesh.scale.setScalar(pulse);
    }

    // 2. Live Rotating Preview Mode (Welcome / Character Customizer)
    if (!this.inWorld) {
      if (this.previewAutoRotate && !this.dragging) {
        this.previewYaw += delta * 0.42;
      }

      const previewZ = this.interiorMode === 'splat' && this.splatMesh?.isInitialized ? 4.2 : 6.2;
      this.localAvatar.root.position.set(0, 0, previewZ);
      this.localAvatar.root.rotation.y = this.previewYaw;
      this.localAvatar.setBodyVisible(true);
      this.localAvatar.setNameTagVisible(true);
      this.localAvatar.update(delta, 0, this.camera.position);

      const w = this.container.clientWidth || window.innerWidth;
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      const isSideSheet = w >= 768 || (w > h && w >= 560);
      if (isSideSheet) {
        const offsetX = w >= 1024 ? 0.72 : 0.62;
        _desiredCamPos.set(offsetX, 1.24, previewZ + 2.4);
        _desiredLookAt.set(offsetX * 0.62, 1.0, previewZ);
      } else {
        // Portrait phone: place avatar cleanly in the upper window above the bottom sheet
        _desiredCamPos.set(0, 1.18, previewZ + 3.05);
        _desiredLookAt.set(0, 0.56, previewZ);
      }

      const damp = 1 - Math.exp(-5.0 * delta);
      this.camera.position.lerp(_desiredCamPos, damp);
      _currentLookAt.lerp(_desiredLookAt, damp);
      this.camera.lookAt(_currentLookAt);
      return;
    }

    // 3. Single-Player Locomotion (WASD/Arrows + Shift Run + Mobile Joystick)
    let moveSpeed = 0;
    if (!this.tourActive && this.cameraMode !== 'photo360') {
      let inputForward = 0;
      let inputRight = 0;

      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputRight -= 1;

      const joyMag = Math.hypot(this.joystickVec.x, this.joystickVec.y);
      inputRight += this.joystickVec.x;
      inputForward += this.joystickVec.y;

      const mag = Math.hypot(inputForward, inputRight);
      if (mag > 0.05) {
        const clampedMag = Math.min(1, mag);
        const normF = inputForward / mag;
        const normR = inputRight / mag;

        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        const worldDx = (-sinY * normF + cosY * normR) * clampedMag;
        const worldDz = (-cosY * normF - sinY * normR) * clampedMag;

        const isRunning =
          this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || joyMag > 0.82;
        const targetSpeed = isRunning ? 5.6 : 3.2;

        const nextX = this.playerX + worldDx * targetSpeed * delta;
        const nextZ = this.playerZ + worldDz * targetSpeed * delta;
        const [resolvedX, resolvedZ, resolvedY] = this.resolveCollision(nextX, nextZ);

        const actualStep = Math.hypot(resolvedX - this.playerX, resolvedZ - this.playerZ);
        moveSpeed = actualStep / Math.max(delta, 0.001);

        this.playerX = resolvedX;
        this.playerZ = resolvedZ;
        this.playerTargetY = resolvedY;

        // Smooth turning toward movement vector
        const targetYaw = Math.atan2(worldDx, worldDz);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * (1 - Math.exp(-10 * delta));

        this.updateFootwearZone();
      }
    }

    // Smooth vertical stair climb interpolation
    this.playerY += (this.playerTargetY - this.playerY) * (1 - Math.exp(-14 * delta));
    this.localAvatar.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.localAvatar.root.rotation.y = this.playerYaw;
    this.localAvatar.update(delta, moveSpeed, this.camera.position);

    // 4. Camera Choreography (Tour, 360° Photo, First-Person, Third-Person)
    const camDamp = 1 - Math.exp(-7.5 * delta);

    if (this.tourActive) {
      this.localAvatar.setBodyVisible(true);
      this.localAvatar.setNameTagVisible(false);
      const stop = TOUR_STOPS[this.tourStopIndex];
      _desiredCamPos.set(stop.cameraPos[0], stop.cameraPos[1], stop.cameraPos[2]);
      _desiredLookAt.set(stop.lookAt[0], stop.lookAt[1], stop.lookAt[2]);
      const tourDamp = 1 - Math.exp(-2.8 * delta);
      this.camera.position.lerp(_desiredCamPos, tourDamp);
      if (this.interiorMode === 'splat' && this.splatMesh?.isInitialized) {
        const [safeX, safeZ] = this.resolveSplatCollisionWorld(
          this.camera.position.x,
          this.camera.position.z,
          0,
          0.55,
        );
        this.camera.position.x = safeX;
        this.camera.position.z = safeZ;
      }
      _currentLookAt.lerp(_desiredLookAt, tourDamp);
      this.camera.lookAt(_currentLookAt);
    } else if (this.cameraMode === 'photo360') {
      this.localAvatar.setNameTagVisible(false);
      _desiredCamPos.set(0, 2.55, 0.4);
      this.camera.position.lerp(_desiredCamPos, camDamp);

      const cosP = Math.cos(this.camPitch);
      _moveDir.set(
        -Math.sin(this.camYaw) * cosP,
        Math.sin(this.camPitch),
        -Math.cos(this.camYaw) * cosP,
      );
      _desiredLookAt.copy(this.camera.position).addScaledVector(_moveDir, 10);
      _currentLookAt.lerp(_desiredLookAt, 1 - Math.exp(-14 * delta));
      this.camera.lookAt(_currentLookAt);
    } else if (this.cameraMode === 'first') {
      this.localAvatar.setBodyVisible(false);
      this.localAvatar.setNameTagVisible(false);
      _desiredCamPos.set(this.playerX, this.playerY + 1.62, this.playerZ);
      this.camera.position.lerp(_desiredCamPos, 1 - Math.exp(-18 * delta));

      const cosP = Math.cos(this.camPitch);
      _moveDir.set(
        -Math.sin(this.camYaw) * cosP,
        Math.sin(this.camPitch),
        -Math.cos(this.camYaw) * cosP,
      );
      _desiredLookAt.copy(this.camera.position).addScaledVector(_moveDir, 8);
      _currentLookAt.lerp(_desiredLookAt, 1 - Math.exp(-18 * delta));
      this.camera.lookAt(_currentLookAt);
    } else {
      const baseCamDist = this.playerY > 0.35 ? 2.4 : 3.6;
      const camDist = THREE.MathUtils.clamp(baseCamDist * this.touchZoomScale, 1.6, 4.8);
      const clampedPitch = THREE.MathUtils.clamp(this.camPitch, -0.32, 0.45);
      const horizDist = camDist * Math.cos(clampedPitch);
      let cx = this.playerX + Math.sin(this.camYaw) * horizDist;
      let cz = this.playerZ + Math.cos(this.camYaw) * horizDist;
      const maxCamHeight =
        this.interiorMode === 'splat'
          ? this.playerY > 0.35
            ? 2.5
            : 2.95
          : 5.2;
      const cy = THREE.MathUtils.clamp(
        this.playerY + 1.58 + camDist * Math.sin(clampedPitch) + 0.32,
        this.playerY + 0.85,
        this.playerY + maxCamHeight,
      );

      let cameraHitWall = false;
      if (this.interiorMode === 'splat' && this.splatMesh?.isInitialized) {
        // Spring-arm camera collision: pull camera forward if it would clip into a splat wall/window
        const steps = 18;
        let safeCamX = this.playerX;
        let safeCamZ = this.playerZ;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const tx = this.playerX + (cx - this.playerX) * t;
          const tz = this.playerZ + (cz - this.playerZ) * t;
          const [rx, rz] = this.resolveSplatCollisionWorld(tx, tz, this.playerY, 0.30);
          if (Math.hypot(rx - tx, rz - tz) > 0.05) {
            safeCamX = rx;
            safeCamZ = rz;
            cameraHitWall = true;
            break;
          }
          safeCamX = rx;
          safeCamZ = rz;
        }
        cx = safeCamX;
        cz = safeCamZ;
      } else if (this.activeWalkBounds.useObstacles && this.playerZ < HALL_BOUNDS.hallBackZ) {
        cx = THREE.MathUtils.clamp(cx, -10.1, 10.1);
        cz = THREE.MathUtils.clamp(cz, -10.1, 10.3);
      }

      _desiredCamPos.set(cx, cy, cz);
      _desiredLookAt.set(
        this.playerX - Math.sin(this.camYaw) * 1.2,
        this.playerY + 1.38 + Math.sin(clampedPitch) * 0.5,
        this.playerZ - Math.cos(this.camYaw) * 1.2,
      );

      const posDamp = cameraHitWall ? 1 - Math.exp(-20 * delta) : camDamp;
      this.camera.position.lerp(_desiredCamPos, posDamp);
      _currentLookAt.lerp(_desiredLookAt, 1 - Math.exp(-12 * delta));
      this.camera.lookAt(_currentLookAt);

      // Hide floating nametag whenever looking upward or camera pulls close to avatar
      const camToHeadDist = Math.hypot(
        this.camera.position.x - this.playerX,
        this.camera.position.y - (this.playerY + 1.92),
        this.camera.position.z - this.playerZ,
      );
      const lookingUp = clampedPitch < -0.04 || this.camera.position.y < this.playerY + 1.55;
      this.localAvatar.setNameTagVisible(!lookingUp && camToHeadDist > 2.15);
    }
  }

  // ---------------------------------------------------------------------------
  // Event Binding
  // ---------------------------------------------------------------------------
  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onResize = () => {
    const w = this.container.clientWidth || window.visualViewport?.width || window.innerWidth;
    const h = Math.max(
      1,
      this.container.clientHeight || window.visualViewport?.height || window.innerHeight,
    );
    const device = detectMobileOrTablet();
    this.isMobileDevice = device.isMobile;
    this.isPhoneDevice = device.isPhone;
    const maxDpr = this.isSoftwareGl ? 1 : this.isPhoneDevice ? 1.25 : this.isMobileDevice ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.camera.aspect = w / h;
    // Slightly wider vertical FOV on portrait phones so mosque interior feels spacious
    this.camera.fov = w < h && this.isMobileDevice ? 64 : 58;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.keys.add(e.code);
    if (this.inWorld && !e.repeat) {
      if (e.code === 'Digit1') {
        this.triggerLocalEmote('salam');
      } else if (e.code === 'Digit2') {
        this.triggerLocalEmote('wave');
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      this.activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouchPointers.size === 2) {
        const pts = Array.from(this.activeTouchPointers.values());
        this.pinchStartDist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        this.pinchStartZoom = this.touchZoomScale;
        this.dragging = false;
        this.activePointerId = null;
        return;
      }
    }
    if (this.dragging) return;
    this.dragging = true;
    this.activePointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.movedDistance = 0;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch' && this.activeTouchPointers.has(e.pointerId)) {
      this.activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouchPointers.size === 2 && this.inWorld && !this.tourActive && this.cameraMode === 'third') {
        const pts = Array.from(this.activeTouchPointers.values());
        const dist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const ratio = this.pinchStartDist / dist;
        this.touchZoomScale = THREE.MathUtils.clamp(this.pinchStartZoom * ratio, 0.65, 1.45);
        return;
      }
    }

    if (this.dragging && e.pointerId === this.activePointerId) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.movedDistance += Math.hypot(dx, dy);

      if (!this.inWorld) {
        this.previewYaw += dx * (e.pointerType === 'touch' ? 0.014 : 0.011);
        return;
      }

      if (!this.tourActive) {
        const sensitivity = e.pointerType === 'touch' ? 0.0066 : 0.0052;
        this.camYaw -= dx * sensitivity;
        const maxPitch = this.cameraMode === 'photo360' ? 1.35 : this.cameraMode === 'first' ? 1.1 : 0.45;
        const minPitch = this.cameraMode === 'photo360' ? -1.35 : this.cameraMode === 'first' ? -0.85 : -0.28;
        this.camPitch = THREE.MathUtils.clamp(
          this.camPitch + (this.cameraMode === 'third' ? dy * sensitivity : -dy * sensitivity),
          minPitch,
          maxPitch,
        );
      }
      return;
    }

    if (!this.inWorld || e.pointerType === 'touch') return;
    const now = performance.now();
    if (now - this.lastHoverCheck > 80) {
      this.lastHoverCheck = now;
      const hit = this.raycastHotspots(e.clientX, e.clientY);
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      this.activeTouchPointers.delete(e.pointerId);
    }
    if (!this.dragging || e.pointerId !== this.activePointerId) return;
    this.dragging = false;
    this.activePointerId = null;

    if (this.inWorld && this.movedDistance < 12) {
      const hs = this.raycastHotspots(e.clientX, e.clientY);
      if (hs) {
        this.callbacks.onHotspotSelect(hs);
      }
    }
  };

  private raycastHotspots(clientX: number, clientY: number): HotspotDef | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = _raycaster.intersectObjects(this.hotspotHitMeshes, false);
    if (hits.length > 0) {
      return (hits[0].object.userData.hotspot as HotspotDef) || null;
    }
    return null;
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLost?.(false);
  };

  private disposeObject3D(obj: THREE.Object3D) {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m?.dispose());
      }
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.mosqueBuild?.dispose();
    if (this.stairPatch) {
      this.stairPatch.dispose();
      this.stairPatch = null;
    }
    for (const tex of this.panoCubeCache.values()) {
      tex.dispose();
    }
    this.panoCubeCache.clear();
    this.activePanoTexture = null;
    if (this.partitionPatch) {
      this.partitionPatch.dispose();
      this.partitionPatch = null;
    }
    if (this.splatMesh) {
      this.splatMesh.dispose();
      this.splatMesh = null;
    }
    if (this.splatGroup) {
      this.scene.remove(this.splatGroup);
      this.splatGroup = null;
    }
    if (this.sparkRenderer) {
      this.scene.remove(this.sparkRenderer);
      this.sparkRenderer = null;
    }
    if (this.customGlbGroup) this.disposeObject3D(this.customGlbGroup);
    this.localAvatar.dispose();
    this.disposeObject3D(this.hotspotGroup);
    this.contactShadowTex.dispose();
    this.envRT?.dispose();
    this.renderer.dispose();
    if (dom.parentElement) dom.parentElement.removeChild(dom);
  }
}
