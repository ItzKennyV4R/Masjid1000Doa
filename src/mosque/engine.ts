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
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildProceduralMosque, loadCustomMosqueGLB, MosqueBuildResult } from './architecture';
import { CustomCharacterStatus, MosqueAvatar } from './avatar';
import {
  AvatarConfig,
  BOY_GLB_URL,
  CameraMode,
  EmoteId,
  GIRL_GLB_URL,
  HALL_BOUNDS,
  HOTSPOTS,
  HotspotDef,
  MOSQUE_GLB_URL,
  TOUR_STOPS,
} from './config';
import { createContactShadowTexture } from './textures';

export interface MinimapSnapshot {
  x: number;
  z: number;
  yaw: number;
  usingCustomGlb: boolean;
}

export interface EngineCallbacks {
  onLoadProgress: (pct: number, stage: 'textures' | 'hall' | 'ready') => void;
  onHotspotSelect: (hotspot: HotspotDef) => void;
  onOutdoorsChange?: (outdoors: boolean) => void;
  onContextLost?: (lost: boolean) => void;
}

// Pre-allocated scratch math objects (zero per-frame GC)
const _moveDir = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3(0, 1.5, -5);
const _pointerNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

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
  private frameId = 0;
  private disposed = false;

  private mosqueBuild: MosqueBuildResult | null = null;
  private customGlbGroup: THREE.Group | null = null;
  private activeWalkBounds = {
    minX: HALL_BOUNDS.minX,
    maxX: HALL_BOUNDS.maxX,
    minZ: HALL_BOUNDS.minZ,
    maxZ: HALL_BOUNDS.maxZ,
    useObstacles: true,
  };

  private contactShadowTex: THREE.CanvasTexture;
  private localAvatar: MosqueAvatar;

  // Clickable 8-pointed gold-star hotspots
  private hotspotGroup = new THREE.Group();
  private hotspotVisuals: Array<{ mesh: THREE.Group; baseY: number; phase: number }> = [];
  private hotspotHitMeshes: THREE.Mesh[] = [];

  // Navigation & camera state
  private inWorld = false;
  private cameraMode: CameraMode = 'third';
  private playerX = 0;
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

  // Pointer drag-to-look & click detection
  private dragging = false;
  private activePointerId: number | null = null;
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

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1f344d);
    this.scene.fog = new THREE.FogExp2(0xefe6d5, 0.0045);

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.12, 220);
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
    warmKey.shadow.mapSize.set(1024, 1024);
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
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.mosqueBuild = buildProceduralMosque(maxAniso, this.isSoftwareGl);
    this.scene.add(this.mosqueBuild.hallGroup);
    this.scene.add(this.mosqueBuild.exteriorGroup);

    // Optional pre-configured GLB assets in /public (skipped cleanly if null)
    if (MOSQUE_GLB_URL) {
      try {
        await this.loadCustomGlb(MOSQUE_GLB_URL);
      } catch {
        // Fall back to procedural hall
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
      this.playerYaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.12;
      this.localAvatar.root.rotation.y = this.playerYaw;
      this.updateFootwearZone();
    } else {
      this.localAvatar.setOutdoors(false);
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
    this.localAvatar.setBodyVisible(mode !== 'first');
    if (mode === 'photo360') {
      this.tourActive = false;
      this.camPitch = 0.08;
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
    return {
      x: this.playerX,
      z: this.playerZ,
      yaw: this.camYaw,
      usingCustomGlb: Boolean(this.customGlbGroup),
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
    this.scene.add(this.customGlbGroup);

    if (this.mosqueBuild) {
      this.mosqueBuild.hallGroup.visible = false;
    }

    this.activeWalkBounds = {
      ...loaded.walkBounds,
      useObstacles: false,
    };

    this.playerX = 0;
    this.playerZ = Math.min(loaded.walkBounds.maxZ * 0.55, 6);
    this.localAvatar.root.position.set(this.playerX, 0, this.playerZ);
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

  // ---------------------------------------------------------------------------
  // Collision & Movement
  // ---------------------------------------------------------------------------
  private resolveCollision(nx: number, nz: number): [number, number] {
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

    return [x, z];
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

      this.localAvatar.root.position.set(0, 0, 6.2);
      this.localAvatar.root.rotation.y = this.previewYaw;
      this.localAvatar.setBodyVisible(true);
      this.localAvatar.update(delta, 0, this.camera.position);

      const isWide = this.container.clientWidth >= 960;
      const offsetX = isWide ? 0.72 : 0;
      _desiredCamPos.set(offsetX, 1.24, 8.55);
      _desiredLookAt.set(offsetX * 0.62, 1.02, 6.2);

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
        const [resolvedX, resolvedZ] = this.resolveCollision(nextX, nextZ);

        const actualStep = Math.hypot(resolvedX - this.playerX, resolvedZ - this.playerZ);
        moveSpeed = actualStep / Math.max(delta, 0.001);

        this.playerX = resolvedX;
        this.playerZ = resolvedZ;

        // Smooth turning toward movement vector
        const targetYaw = Math.atan2(worldDx, worldDz);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * (1 - Math.exp(-10 * delta));

        this.updateFootwearZone();
      }
    }

    this.localAvatar.root.position.set(this.playerX, 0, this.playerZ);
    this.localAvatar.root.rotation.y = this.playerYaw;
    this.localAvatar.update(delta, moveSpeed, this.camera.position);

    // 4. Camera Choreography (Tour, 360° Photo, First-Person, Third-Person)
    const camDamp = 1 - Math.exp(-7.5 * delta);

    if (this.tourActive) {
      const stop = TOUR_STOPS[this.tourStopIndex];
      _desiredCamPos.set(stop.cameraPos[0], stop.cameraPos[1], stop.cameraPos[2]);
      _desiredLookAt.set(stop.lookAt[0], stop.lookAt[1], stop.lookAt[2]);
      const tourDamp = 1 - Math.exp(-2.8 * delta);
      this.camera.position.lerp(_desiredCamPos, tourDamp);
      _currentLookAt.lerp(_desiredLookAt, tourDamp);
      this.camera.lookAt(_currentLookAt);
    } else if (this.cameraMode === 'photo360') {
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
      _desiredCamPos.set(this.playerX, 1.62, this.playerZ);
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
      const camDist = 3.6;
      const clampedPitch = THREE.MathUtils.clamp(this.camPitch, -0.32, 0.62);
      const horizDist = camDist * Math.cos(clampedPitch);
      let cx = this.playerX + Math.sin(this.camYaw) * horizDist;
      let cz = this.playerZ + Math.cos(this.camYaw) * horizDist;
      const cy = THREE.MathUtils.clamp(1.62 + camDist * Math.sin(clampedPitch) + 0.45, 0.85, 5.2);

      if (this.activeWalkBounds.useObstacles && this.playerZ < HALL_BOUNDS.hallBackZ) {
        cx = THREE.MathUtils.clamp(cx, -10.1, 10.1);
        cz = THREE.MathUtils.clamp(cz, -10.1, 10.3);
      }

      _desiredCamPos.set(cx, cy, cz);
      _desiredLookAt.set(
        this.playerX - Math.sin(this.camYaw) * 1.2,
        1.38 + Math.sin(clampedPitch) * 0.5,
        this.playerZ - Math.cos(this.camYaw) * 1.2,
      );

      this.camera.position.lerp(_desiredCamPos, camDamp);
      _currentLookAt.lerp(_desiredLookAt, 1 - Math.exp(-12 * delta));
      this.camera.lookAt(_currentLookAt);
    }
  }

  // ---------------------------------------------------------------------------
  // Event Binding
  // ---------------------------------------------------------------------------
  private bindEvents() {
    window.addEventListener('resize', this.onResize);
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
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.dragging) return;
    this.dragging = true;
    this.activePointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.movedDistance = 0;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.dragging && e.pointerId === this.activePointerId) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.movedDistance += Math.hypot(dx, dy);

      if (!this.inWorld) {
        this.previewYaw += dx * 0.011;
        return;
      }

      if (!this.tourActive) {
        const sensitivity = 0.0052;
        this.camYaw -= dx * sensitivity;
        const maxPitch = this.cameraMode === 'photo360' || this.cameraMode === 'first' ? 1.1 : 0.6;
        const minPitch = this.cameraMode === 'photo360' || this.cameraMode === 'first' ? -0.85 : -0.28;
        this.camPitch = THREE.MathUtils.clamp(
          this.camPitch + (this.cameraMode === 'third' ? dy * sensitivity : -dy * sensitivity),
          minPitch,
          maxPitch,
        );
      }
      return;
    }

    if (!this.inWorld) return;
    const now = performance.now();
    if (now - this.lastHoverCheck > 80) {
      this.lastHoverCheck = now;
      const hit = this.raycastHotspots(e.clientX, e.clientY);
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.dragging || e.pointerId !== this.activePointerId) return;
    this.dragging = false;
    this.activePointerId = null;

    if (this.inWorld && this.movedDistance < 10) {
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
    if (this.customGlbGroup) this.disposeObject3D(this.customGlbGroup);
    this.localAvatar.dispose();
    this.disposeObject3D(this.hotspotGroup);
    this.contactShadowTex.dispose();
    this.envRT?.dispose();
    this.renderer.dispose();
    if (dom.parentElement) dom.parentElement.removeChild(dom);
  }
}
