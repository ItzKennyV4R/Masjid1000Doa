/**
 * 3D Mosque Architecture Builder + GLB Model Loader for Masjid 1000 Doa (مسجد الخيرية)
 * Builds a walkable procedural prayer hall when no custom mosque GLB is uploaded:
 *  - Emerald & gold Islamic prayer carpet
 *  - Glazed geometric tiled lower walls + warm cream plaster upper arches
 *  - Sculpted Qibla Mihrab with brushed gold (#d4af37) trim & مسجد الخيرية plaque
 *  - Soaring central dome with clerestory arches and multi-ring brass chandelier
 *  - Carved walnut wooden entrance doors opening onto a sunlit courtyard with shoe racks
 *  - Full GLTFLoader swap for user-uploaded mosque .GLB files
 */
import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  createCalligraphyPlaqueTexture,
  createCarvedWoodTexture,
  createCourtyardMarbleTexture,
  createPlasterWallTexture,
  createPrayerCarpetTexture,
  createSkyDomeTexture,
  createTiledWallTexture,
} from './textures';

export interface MosqueBuildResult {
  hallGroup: THREE.Group;
  exteriorGroup: THREE.Group;
  chandelier: THREE.Group;
  fountainWater: THREE.Mesh;
  playerShoesOnRack: THREE.Group;
  dispose: () => void;
}

function createArchSegment(
  width: number,
  height: number,
  archWidth: number,
  archHeight: number,
  depth: number,
  material: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape();
  const hw = width / 2;
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height);
  shape.lineTo(-hw, height);
  shape.closePath();

  const hole = new THREE.Path();
  const ahw = archWidth / 2;
  const springY = archHeight * 0.62;
  hole.moveTo(-ahw, 0);
  hole.lineTo(-ahw, springY);
  hole.quadraticCurveTo(-ahw * 0.9, archHeight * 0.92, 0, archHeight);
  hole.quadraticCurveTo(ahw * 0.9, archHeight * 0.92, ahw, springY);
  hole.lineTo(ahw, 0);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createCourtyardTree(
  barkMat: THREE.Material,
  leafMat1: THREE.Material,
  leafMat2: THREE.Material,
  stoneMat: THREE.Material,
): THREE.Group {
  const tree = new THREE.Group();

  const planter = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.78, 0.5, 16), stoneMat);
  planter.position.y = 0.25;
  planter.castShadow = true;
  planter.receiveShadow = true;
  tree.add(planter);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.8, 10), barkMat);
  trunk.position.y = 1.4;
  trunk.castShadow = true;
  tree.add(trunk);

  const canopy1 = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), leafMat1);
  canopy1.scale.set(1.0, 1.25, 1.0);
  canopy1.position.set(0, 3.0, 0);
  canopy1.castShadow = true;
  tree.add(canopy1);

  const canopy2 = new THREE.Mesh(new THREE.SphereGeometry(0.82, 12, 10), leafMat2);
  canopy2.position.set(0.35, 3.65, -0.2);
  canopy2.castShadow = true;
  tree.add(canopy2);

  return tree;
}

export function buildProceduralMosque(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): MosqueBuildResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposables.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const hallGroup = new THREE.Group();
  hallGroup.name = 'ProceduralMosqueHall';
  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'MosqueExterior';

  // Textures
  const carpetTex = trackTex(createPrayerCarpetTexture(maxAnisotropy));
  const tileTex = trackTex(createTiledWallTexture(maxAnisotropy));
  const plasterTex = trackTex(createPlasterWallTexture(maxAnisotropy));
  const woodTex = trackTex(createCarvedWoodTexture(maxAnisotropy));
  const plaqueTex = trackTex(createCalligraphyPlaqueTexture(maxAnisotropy));
  const courtyardTex = trackTex(createCourtyardMarbleTexture(maxAnisotropy));
  const skyTex = trackTex(createSkyDomeTexture());

  // PBR Materials
  const carpetMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: carpetTex,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );

  const tileDadoMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tileTex,
      roughness: 0.34,
      metalness: 0.08,
    }),
  );

  const plasterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: plasterTex,
      color: 0xf7f1e6,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );

  const domeInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5efe3,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.BackSide,
    }),
  );

  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.56,
      metalness: 0.06,
    }),
  );

  const goldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd4af37,
      roughness: 0.24,
      metalness: 0.88,
      clearcoat: 0.25,
    }),
  );

  const marbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xede6da,
      roughness: 0.35,
      metalness: 0.04,
    }),
  );

  const stainedGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffe4b2,
      emissive: 0xffcf7a,
      emissiveIntensity: 0.52,
      roughness: 0.2,
      metalness: 0.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.82 : 0.76,
    }),
  );

  const plaqueMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.35,
      metalness: 0.25,
    }),
  );

  const courtyardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: courtyardTex,
      roughness: 0.62,
      metalness: 0.03,
    }),
  );

  const lanternGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: 0xffd078,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    }),
  );

  // ---------------------------------------------------------------------------
  // 1. PRAYER HALL FLOOR (20m × 21m)
  // ---------------------------------------------------------------------------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 21.4), carpetMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  floor.receiveShadow = true;
  hallGroup.add(floor);

  // Marble floor border framing the carpet
  const borderFront = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.04, 0.45), marbleMat);
  borderFront.position.set(0, 0.02, -10.55);
  hallGroup.add(borderFront);

  // ---------------------------------------------------------------------------
  // 2. TILED LOWER WALLS + PLASTER UPPER WALLS & WINDOWS
  // ---------------------------------------------------------------------------
  const hallW = 20.4;
  const hallD = 21.4;
  const wallH = 7.4;
  const dadoH = 2.45;

  // Qibla Front Wall (z = -10.7)
  const qiblaUpper = new THREE.Mesh(new THREE.BoxGeometry(hallW, wallH, 0.5), plasterMat);
  qiblaUpper.position.set(0, wallH / 2, -hallD / 2);
  qiblaUpper.receiveShadow = true;
  hallGroup.add(qiblaUpper);

  const qiblaTileL = new THREE.Mesh(new THREE.BoxGeometry(7.6, dadoH, 0.08), tileDadoMat);
  qiblaTileL.position.set(-6.2, dadoH / 2, -hallD / 2 + 0.29);
  qiblaTileL.receiveShadow = true;
  hallGroup.add(qiblaTileL);

  const qiblaTileR = qiblaTileL.clone();
  qiblaTileR.position.x = 6.2;
  hallGroup.add(qiblaTileR);

  // Gold horizontal cornice band across Qibla wall
  const qiblaGoldBand = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.4, 0.09, 0.09), goldMat);
  qiblaGoldBand.position.set(0, dadoH + 0.04, -hallD / 2 + 0.3);
  hallGroup.add(qiblaGoldBand);

  // Side Walls (x = ±10.2) with Islamic geometric tile dado + arched daylight windows
  ([-1, 1] as const).forEach((side) => {
    const xPos = side * (hallW / 2);
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, wallH, hallD), plasterMat);
    sideWall.position.set(xPos, wallH / 2, 0);
    sideWall.receiveShadow = true;
    hallGroup.add(sideWall);

    const sideDado = new THREE.Mesh(new THREE.BoxGeometry(0.08, dadoH, hallD - 0.6), tileDadoMat);
    sideDado.position.set(xPos - side * 0.29, dadoH / 2, 0);
    sideDado.receiveShadow = true;
    hallGroup.add(sideDado);

    const sideBand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, hallD - 0.6), goldMat);
    sideBand.position.set(xPos - side * 0.3, dadoH + 0.04, 0);
    hallGroup.add(sideBand);

    // 3 tall arched warm windows per side wall
    [-6.2, 0, 6.2].forEach((zWin) => {
      const winFrame = createArchSegment(3.2, 4.0, 2.0, 3.4, 0.14, plasterMat);
      winFrame.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      winFrame.position.set(xPos - side * 0.28, 2.75, zWin);
      hallGroup.add(winFrame);

      const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 3.35), stainedGlassMat);
      glass.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      glass.position.set(xPos - side * 0.27, 4.42, zWin);
      hallGroup.add(glass);

      // Window sill trim in brushed gold
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 2.3), goldMat);
      sill.position.set(xPos - side * 0.32, 2.74, zWin);
      hallGroup.add(sill);
    });
  });

  // Back Entrance Wall (z = +10.7) with wide doorway opening (x in [-2.6, +2.6])
  const backL = new THREE.Mesh(new THREE.BoxGeometry(7.6, wallH, 0.5), plasterMat);
  backL.position.set(-6.4, wallH / 2, hallD / 2);
  backL.receiveShadow = true;
  hallGroup.add(backL);

  const backR = backL.clone();
  backR.position.x = 6.4;
  hallGroup.add(backR);

  const backLintel = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.5, 0.5), plasterMat);
  backLintel.position.set(0, wallH - 1.25, hallD / 2);
  hallGroup.add(backLintel);

  const backTileL = new THREE.Mesh(new THREE.BoxGeometry(7.4, dadoH, 0.08), tileDadoMat);
  backTileL.position.set(-6.4, dadoH / 2, hallD / 2 - 0.29);
  hallGroup.add(backTileL);

  const backTileR = backTileL.clone();
  backTileR.position.x = 6.4;
  hallGroup.add(backTileR);

  // Carved Wooden Double Entrance Doors (propped open gracefully inviting the visitor in)
  const doorArch = createArchSegment(5.4, 5.2, 4.6, 4.65, 0.62, marbleMat);
  doorArch.position.set(0, 0, hallD / 2);
  hallGroup.add(doorArch);

  const makeWoodenDoorLeaf = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 2.25, 0, hallD / 2 + 0.16);

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.1, 4.15, 0.12), woodMat);
    leaf.position.set(-side * 1.05, 2.08, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 16), goldMat);
    handle.position.set(-side * 1.8, 1.45, -0.09);
    pivot.add(handle);

    // Open outward ~112 degrees so visitors walk freely between courtyard & hall
    pivot.rotation.y = side * -1.96;
    return pivot;
  };

  hallGroup.add(makeWoodenDoorLeaf(-1));
  hallGroup.add(makeWoodenDoorLeaf(1));

  // ---------------------------------------------------------------------------
  // 3. SCULPTED MIHRAB (Qibla Focal Point) & CALLIGRAPHY PLAQUE
  // ---------------------------------------------------------------------------
  const mihrab = new THREE.Group();
  mihrab.position.set(0, 0, -hallD / 2 + 0.34);

  const mihrabShell = createArchSegment(4.8, 5.8, 3.0, 4.7, 0.68, marbleMat);
  mihrab.add(mihrabShell);

  // Recessed tiled niche interior
  const nicheBack = new THREE.Mesh(
    new THREE.CylinderGeometry(1.52, 1.52, 4.75, 24, 1, true, Math.PI, Math.PI),
    tileDadoMat,
  );
  nicheBack.position.set(0, 2.38, -0.2);
  mihrab.add(nicheBack);

  const nicheHood = new THREE.Mesh(
    new THREE.SphereGeometry(1.52, 20, 12, Math.PI, Math.PI, 0, Math.PI / 2),
    goldMat,
  );
  nicheHood.position.set(0, 4.7, -0.2);
  mihrab.add(nicheHood);

  // Gold decorative trim frame
  const mihrabTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 5.75, 0.1), goldMat);
  mihrabTrimL.position.set(-2.35, 2.88, 0.34);
  mihrab.add(mihrabTrimL);

  const mihrabTrimR = mihrabTrimL.clone();
  mihrabTrimR.position.x = 2.35;
  mihrab.add(mihrabTrimR);

  const mihrabTopBar = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.12, 0.14), goldMat);
  mihrabTopBar.position.set(0, 5.78, 0.34);
  mihrab.add(mihrabTopBar);

  // Flanking slender colonnettes
  ([-1.55, 1.55] as const).forEach((cx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.3, 14), marbleMat);
    col.position.set(cx, 1.65, 0.25);
    col.castShadow = true;
    mihrab.add(col);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.12, 0.24, 14), goldMat);
    cap.position.set(cx, 3.38, 0.25);
    mihrab.add(cap);
  });

  // مسجد الخيرية Gold Calligraphy Plaque above Mihrab
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.94), plaqueMat);
  plaque.position.set(0, 5.3, 0.38);
  mihrab.add(plaque);

  hallGroup.add(mihrab);

  // ---------------------------------------------------------------------------
  // 4. FOUR MARBLE COLUMNS & ARCHED CENTRAL DOME
  // ---------------------------------------------------------------------------
  const colPositions: Array<[number, number]> = [
    [-4.8, -4.6],
    [4.8, -4.6],
    [-4.8, 4.6],
    [4.8, 4.6],
  ];

  colPositions.forEach(([cx, cz]) => {
    const colGroup = new THREE.Group();
    colGroup.position.set(cx, 0, cz);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.92), marbleMat);
    base.position.y = 0.21;
    base.castShadow = true;
    base.receiveShadow = true;
    colGroup.add(base);

    const goldBaseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.1, 18), goldMat);
    goldBaseRing.position.y = 0.46;
    colGroup.add(goldBaseRing);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 6.2, 18), marbleMat);
    shaft.position.y = 3.6;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    colGroup.add(shaft);

    const capital = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.34, 0.52, 18), goldMat);
    capital.position.y = 6.9;
    colGroup.add(capital);

    hallGroup.add(colGroup);
  });

  // Flat Coffered Ceiling Surround around the Central Dome
  const ceilingRingPositions: Array<[number, number, number, number]> = [
    [0, -7.8, 20.4, 5.8],
    [0, 7.8, 20.4, 5.8],
    [-7.6, 0, 5.4, 10.2],
    [7.6, 0, 5.4, 10.2],
  ];
  ceilingRingPositions.forEach(([x, z, w, d]) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), plasterMat);
    slab.position.set(x, wallH + 0.15, z);
    hallGroup.add(slab);
  });

  // Central Drum & Clerestory Windows
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(5.15, 5.15, 2.35, 32, 1, true),
    plasterMat,
  );
  drum.material.side = THREE.DoubleSide;
  drum.position.set(0, wallH + 1.18, 0);
  hallGroup.add(drum);

  const drumGoldRing = new THREE.Mesh(new THREE.TorusGeometry(5.08, 0.08, 10, 48), goldMat);
  drumGoldRing.rotation.x = Math.PI / 2;
  drumGoldRing.position.set(0, wallH + 0.1, 0);
  hallGroup.add(drumGoldRing);

  const drumTopGoldRing = drumGoldRing.clone();
  drumTopGoldRing.position.y = wallH + 2.32;
  hallGroup.add(drumTopGoldRing);

  // 12 warm glowing clerestory windows around the dome drum
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.35), stainedGlassMat);
    win.position.set(Math.sin(ang) * 4.98, wallH + 1.18, Math.cos(ang) * 4.98);
    win.lookAt(0, wallH + 1.18, 0);
    hallGroup.add(win);
  }

  // Soaring Central Dome Hemisphere
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(5.15, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    domeInnerMat,
  );
  dome.position.set(0, wallH + 2.32, 0);
  hallGroup.add(dome);

  // 8 subtle gold meridian ribs inside the dome
  for (let i = 0; i < 8; i++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(5.06, 0.04, 6, 28, Math.PI),
      goldMat,
    );
    rib.position.set(0, wallH + 2.32, 0);
    rib.rotation.y = (i / 8) * Math.PI;
    hallGroup.add(rib);
  }

  // ---------------------------------------------------------------------------
  // 5. ORNATE BRASS RING CHANDELIER
  // ---------------------------------------------------------------------------
  const chandelier = new THREE.Group();
  chandelier.position.set(0, 5.2, 0);

  const dropChain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 9.6, 8), goldMat);
  dropChain.position.y = 4.8;
  chandelier.add(dropChain);

  const mainRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.055, 10, 40), goldMat);
  mainRing.rotation.x = Math.PI / 2;
  chandelier.add(mainRing);

  const upperRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.045, 10, 32), goldMat);
  upperRing.rotation.x = Math.PI / 2;
  upperRing.position.y = 0.85;
  chandelier.add(upperRing);

  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.24, 10), lanternGlowMat);
    lantern.position.set(Math.sin(ang) * 2.15, 0.16, Math.cos(ang) * 2.15);
    chandelier.add(lantern);
  }
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.2, 10), lanternGlowMat);
    lantern.position.set(Math.sin(ang) * 1.15, 1.0, Math.cos(ang) * 1.15);
    chandelier.add(lantern);
  }

  hallGroup.add(chandelier);

  // ---------------------------------------------------------------------------
  // 6. EXTERIOR COURTYARD, SHOE RACKS, REFLECTING POOL & SKY DOME
  // ---------------------------------------------------------------------------
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(95, 24, 16),
    trackMat(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })),
  );
  exteriorGroup.add(skyDome);

  // Courtyard stone terrace outside entrance (z > 10.6)
  const terrace = new THREE.Mesh(new THREE.PlaneGeometry(58, 36), courtyardMat);
  terrace.rotation.x = -Math.PI / 2;
  terrace.position.set(0, -0.02, 28.4);
  terrace.receiveShadow = true;
  exteriorGroup.add(terrace);

  // Low courtyard balustrade walls on far edges
  const lowWallMat = marbleMat;
  const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(28, 0.72, 0.38), lowWallMat);
  frontCurb.position.set(0, 0.36, 22.8);
  frontCurb.receiveShadow = true;
  exteriorGroup.add(frontCurb);

  // Wooden Shoe Racks flanking the doorway outside
  const playerShoesOnRack = new THREE.Group();
  const rackPositions: Array<[number, number]> = [
    [-3.5, 11.75],
    [3.5, 11.75],
  ];
  rackPositions.forEach(([rx, rz]) => {
    const rack = new THREE.Group();
    rack.position.set(rx, 0, rz);

    for (const sy of [0.16, 0.46, 0.76]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.42), woodMat);
      shelf.position.y = sy;
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      rack.add(shelf);
    }
    for (const lx of [-0.6, 0.6]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.86, 0.42), woodMat);
      leg.position.set(lx, 0.43, 0);
      rack.add(leg);
    }
    exteriorGroup.add(rack);
  });

  // Visitor's pair of leather sandals neatly resting on the right entrance rack when indoors
  const shoeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b2f1d, roughness: 0.72 }));
  ([-0.14, 0.14] as const).forEach((ox) => {
    const sandal = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.25), shoeMat);
    sandal.position.set(3.5 + ox, 0.51, 11.75);
    sandal.castShadow = true;
    playerShoesOnRack.add(sandal);
  });
  exteriorGroup.add(playerShoesOnRack);

  // Serene Courtyard Reflecting Pool & Fountain
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.8, 0.42, 28), marbleMat);
  basin.position.set(0, 0.21, 18.2);
  basin.receiveShadow = true;
  exteriorGroup.add(basin);

  const fountainWater = new THREE.Mesh(
    new THREE.CircleGeometry(2.38, 28),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x3b8ea5,
        roughness: 0.12,
        metalness: 0.15,
        clearcoat: 1.0,
      }),
    ),
  );
  fountainWater.rotation.x = -Math.PI / 2;
  fountainWater.position.set(0, 0.43, 18.2);
  exteriorGroup.add(fountainWater);

  // Courtyard Trees
  const barkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4433, roughness: 0.9 }));
  const leafMat1 = trackMat(new THREE.MeshStandardMaterial({ color: 0x3d6b47, roughness: 0.82 }));
  const leafMat2 = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d7c54, roughness: 0.82 }));

  [
    [-7.8, 16.2],
    [7.8, 16.2],
    [-11.2, 21.0],
    [11.2, 21.0],
  ].forEach(([tx, tz]) => {
    const t = createCourtyardTree(barkMat, leafMat1, leafMat2, marbleMat);
    t.position.set(tx, 0, tz);
    exteriorGroup.add(t);
  });

  const dispose = () => {
    const disposeGroup = (g: THREE.Group) => {
      g.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry?.dispose();
        }
      });
    };
    disposeGroup(hallGroup);
    disposeGroup(exteriorGroup);
    disposables.forEach((d) => d.dispose());
  };

  return {
    hallGroup,
    exteriorGroup,
    chandelier,
    fountainWater,
    playerShoesOnRack,
    dispose,
  };
}

/**
 * Loads a user-uploaded custom mosque .GLB file (from File or URL),
 * normalizes its floor to y = 0, enables soft shadows, and computes walkable bounds.
 */
export async function loadCustomMosqueGLB(
  source: File | string,
): Promise<{
  group: THREE.Group;
  walkBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}> {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('/draco/');
  loader.setDRACOLoader(draco);
  let gltf: { scene: THREE.Group };

  if (typeof source === 'string') {
    gltf = await new Promise((resolve, reject) => {
      loader.load(source, (res) => resolve(res), undefined, (err) => reject(err));
    });
  } else {
    const buffer = await source.arrayBuffer();
    gltf = await new Promise((resolve, reject) => {
      loader.parse(buffer, '', (res) => resolve(res), (err) => reject(err));
    });
  }

  const group = gltf.scene;
  group.name = 'CustomMosqueGLB';

  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const maxHoriz = Math.max(size.x, size.z, 0.001);

  if (maxHoriz < 6 || maxHoriz > 120) {
    const targetSpan = 26;
    group.scale.setScalar(targetSpan / maxHoriz);
    group.updateMatrixWorld(true);
  }

  const normBox = new THREE.Box3().setFromObject(group);
  const center = normBox.getCenter(new THREE.Vector3());
  // Preserve authored real-world origin (carpet top at y=0, hall centered) for Masjid Al-Khairiah GLB
  const isAuthoredOrigin =
    Math.abs(center.x) < 2.0 && Math.abs(center.z) < 2.5 && normBox.min.y >= -0.25 && normBox.min.y <= 0.05;
  if (!isAuthoredOrigin) {
    group.position.x -= center.x;
    group.position.z -= center.z;
    group.position.y -= normBox.min.y;
  }

  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  draco.dispose();

  const finalBox = new THREE.Box3().setFromObject(group);
  const marginX = Math.max(1.2, (finalBox.max.x - finalBox.min.x) * 0.08);
  const marginZ = Math.max(1.2, (finalBox.max.z - finalBox.min.z) * 0.08);

  return {
    group,
    walkBounds: {
      minX: finalBox.min.x + marginX,
      maxX: finalBox.max.x - marginX,
      minZ: finalBox.min.z + marginZ,
      maxZ: finalBox.max.z - marginZ,
    },
  };
}
