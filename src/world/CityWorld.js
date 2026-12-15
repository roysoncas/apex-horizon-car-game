import * as THREE from 'three';

/**
 * Generates procedural textures and builds the 4 city chunks (City_Chunk_01..04)
 * plus the shared road network, colliders, streetlamps, and minimap geometry.
 */
export class CityWorld {
  constructor(scene) {
    this.scene = scene;
    this.roadCoords = [-360, -240, -120, 0, 120, 240, 360];
    this.roadWidth = 24;
    this.worldHalfSize = 384;

    this.chunks = [];
    this.nightWindowMaterials = [];
    this.nightLampGlows = [];
    this.minimapBuildings = [];

    this._createTextures();
    this._buildBaseGroundAndRoads();
    this._buildDistrictChunks();
  }

  _createTextures() {
    // 1. Crisp Asphalt Road Texture
    const roadCanvas = document.createElement('canvas');
    roadCanvas.width = 512;
    roadCanvas.height = 512;
    const rctx = roadCanvas.getContext('2d');

    rctx.fillStyle = '#252830';
    rctx.fillRect(0, 0, 512, 512);

    // Subtle aggregate grain
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 30 + Math.floor(Math.random() * 24);
      rctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      rctx.fillRect(x, y, 2, 2);
    }

    // Outer white curb shoulders
    rctx.fillStyle = '#cbd5e1';
    rctx.fillRect(18, 0, 6, 512);
    rctx.fillRect(488, 0, 6, 512);

    // Double yellow center line
    rctx.fillStyle = '#f5b82e';
    rctx.fillRect(247, 0, 6, 512);
    rctx.fillRect(259, 0, 6, 512);

    // Dashed white lane markers
    rctx.fillStyle = 'rgba(235, 242, 250, 0.72)';
    for (let y = 16; y < 512; y += 96) {
      rctx.fillRect(132, y, 5, 48);
      rctx.fillRect(375, y, 5, 48);
    }

    this.roadTexture = new THREE.CanvasTexture(roadCanvas);
    this.roadTexture.wrapS = THREE.RepeatWrapping;
    this.roadTexture.wrapT = THREE.RepeatWrapping;
    this.roadTexture.colorSpace = THREE.SRGBColorSpace;
    this.roadTexture.anisotropy = 8;

    // 2. Building Facade Textures (3 distinct architectural styles with night-lit emissive maps)
    this.facadeStyles = [
      this._makeFacadeStyle('#2c3547', '#6dd5ff', '#ffe29a', 8, 12), // Glass corporate
      this._makeFacadeStyle('#383142', '#ff6ec7', '#7ef9ff', 6, 10), // Neon modern
      this._makeFacadeStyle('#4a3f38', '#ffd27d', '#fff0c2', 5, 8),  // Warm coastal/stone
    ];
  }

  _makeFacadeStyle(wallColor, winColorA, winColorB, cols, rows) {
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = 256;
    diffCanvas.height = 512;
    const dctx = diffCanvas.getContext('2d');

    const emCanvas = document.createElement('canvas');
    emCanvas.width = 256;
    emCanvas.height = 512;
    const ectx = emCanvas.getContext('2d');

    dctx.fillStyle = wallColor;
    dctx.fillRect(0, 0, 256, 512);

    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 256, 512);

    const padX = 8;
    const padY = 10;
    const cellW = 256 / cols;
    const cellH = 512 / rows;

    for (let r = 0; r < rows; r++) {
      // Subtle floor ledge band
      dctx.fillStyle = 'rgba(0,0,0,0.22)';
      dctx.fillRect(0, r * cellH, 256, 4);

      for (let c = 0; c < cols; c++) {
        const wx = c * cellW + padX * 0.5;
        const wy = r * cellH + padY * 0.5;
        const ww = cellW - padX;
        const wh = cellH - padY;

        dctx.fillStyle = '#182230';
        dctx.fillRect(wx, wy, ww, wh);

        // ~62% of windows illuminate at night
        const seed = (r * 31 + c * 17 + cols * 7) % 100;
        if (seed < 62) {
          const litColor = seed % 3 === 0 ? winColorA : winColorB;
          ectx.fillStyle = litColor;
          ectx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
          dctx.fillStyle = 'rgba(180, 220, 255, 0.22)';
          dctx.fillRect(wx + 2, wy + 2, ww - 4, wh * 0.45);
        }
      }
    }

    const map = new THREE.CanvasTexture(diffCanvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;

    const emissiveMap = new THREE.CanvasTexture(emCanvas);
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;
    emissiveMap.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.MeshStandardMaterial({
      map,
      emissive: 0xffffff,
      emissiveMap,
      emissiveIntensity: 0.15,
      roughness: 0.45,
      metalness: 0.3,
    });
    this.nightWindowMaterials.push(mat);
    return mat;
  }

  _buildBaseGroundAndRoads() {
    // Distant ground apron + base ground
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x1d232b,
      roughness: 0.92,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const roadLen = 744;

    // North-South Avenues
    const nsTex = this.roadTexture.clone();
    nsTex.needsUpdate = true;
    nsTex.repeat.set(1, roadLen / 24);
    const nsMat = new THREE.MeshStandardMaterial({
      map: nsTex,
      roughness: 0.78,
      metalness: 0.08,
    });

    // East-West Avenues
    const ewTex = this.roadTexture.clone();
    ewTex.needsUpdate = true;
    ewTex.repeat.set(1, roadLen / 24);
    const ewMat = new THREE.MeshStandardMaterial({
      map: ewTex,
      roughness: 0.78,
      metalness: 0.08,
    });

    const nsGeo = new THREE.PlaneGeometry(this.roadWidth, roadLen);
    nsGeo.rotateX(-Math.PI / 2);

    const ewGeo = new THREE.PlaneGeometry(this.roadWidth, roadLen);
    ewGeo.rotateX(-Math.PI / 2);
    ewGeo.rotateY(Math.PI / 2);

    for (const coord of this.roadCoords) {
      const nsRoad = new THREE.Mesh(nsGeo, nsMat);
      nsRoad.position.set(coord, 0.0, 0);
      nsRoad.receiveShadow = true;
      this.scene.add(nsRoad);

      const ewRoad = new THREE.Mesh(ewGeo, ewMat);
      ewRoad.position.set(0, 0.005, coord);
      ewRoad.receiveShadow = true;
      this.scene.add(ewRoad);
    }

    // Crisp intersection asphalt squares so lane stripes don't cross awkwardly
    const interGeo = new THREE.PlaneGeometry(this.roadWidth + 0.4, this.roadWidth + 0.4);
    interGeo.rotateX(-Math.PI / 2);
    const interMat = new THREE.MeshStandardMaterial({ color: 0x262a33, roughness: 0.8 });

    const crosswalkGeo = new THREE.PlaneGeometry(this.roadWidth * 0.75, 2.2);
    crosswalkGeo.rotateX(-Math.PI / 2);
    const crosswalkMat = new THREE.MeshBasicMaterial({
      color: 0xdbe5f0,
      transparent: true,
      opacity: 0.42,
    });

    for (const x of this.roadCoords) {
      for (const z of this.roadCoords) {
        const patch = new THREE.Mesh(interGeo, interMat);
        patch.position.set(x, 0.012, z);
        patch.receiveShadow = true;
        this.scene.add(patch);

        // Subtle crosswalk bars around major intersections
        if (Math.abs(x) <= 240 && Math.abs(z) <= 240) {
          for (const side of [-1, 1]) {
            const cwN = new THREE.Mesh(crosswalkGeo, crosswalkMat);
            cwN.position.set(x, 0.018, z + side * (this.roadWidth * 0.5 + 1.5));
            this.scene.add(cwN);
          }
        }
      }
    }

    // Perimeter highway guardrails
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.55,
      roughness: 0.4,
    });
    const accentRailMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xf97316,
      emissiveIntensity: 0.5,
    });
    const bound = this.worldHalfSize + 4;
    const wallLen = bound * 2;
    const wallSpecs = [
      { x: 0, z: -bound, w: wallLen, d: 1.4 },
      { x: 0, z: bound, w: wallLen, d: 1.4 },
      { x: -bound, z: 0, w: 1.4, d: wallLen },
      { x: bound, z: 0, w: 1.4, d: wallLen },
    ];
    for (const w of wallSpecs) {
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(w.w, 1.3, w.d), railMat);
      barrier.position.set(w.x, 0.65, w.z);
      this.scene.add(barrier);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w.w, 0.16, w.d + 0.08), accentRailMat);
      stripe.position.set(w.x, 1.12, w.z);
      this.scene.add(stripe);
    }

    // Central Spawn Archway Landmark at (0, 0, 22)
    this._buildStartArch(0, 26);
  }

  _buildStartArch(x, z) {
    const group = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.3 });
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.0,
    });

    for (const side of [-13.5, 13.5]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 12, 1.6), pillarMat);
      pillar.position.set(side, 6, 0);
      pillar.castShadow = true;
      group.add(pillar);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(28.6, 1.8, 1.8), pillarMat);
    beam.position.set(0, 11.4, 0);
    beam.castShadow = true;
    group.add(beam);

    const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(26, 0.35, 1.95), neonMat);
    glowStrip.position.set(0, 11.4, 0);
    group.add(glowStrip);

    group.position.set(x, 0, z);
    this.scene.add(group);
  }

  _buildDistrictChunks() {
    const chunkDefs = [
      {
        sceneName: 'City_Chunk_01',
        label: 'Downtown Core',
        center: new THREE.Vector3(-180, 0, -180),
        xBlocks: [-300, -180, -60],
        zBlocks: [-300, -180, -60],
        facadeIndex: 0,
        accentColor: 0x38bdf8,
        heightRange: [28, 76],
        parkChance: 0.12,
      },
      {
        sceneName: 'City_Chunk_02',
        label: 'Neon Plaza',
        center: new THREE.Vector3(180, 0, -180),
        xBlocks: [60, 180, 300],
        zBlocks: [-300, -180, -60],
        facadeIndex: 1,
        accentColor: 0xf43f5e,
        heightRange: [22, 62],
        parkChance: 0.15,
      },
      {
        sceneName: 'City_Chunk_03',
        label: 'Sunset Park',
        center: new THREE.Vector3(-180, 0, 180),
        xBlocks: [-300, -180, -60],
        zBlocks: [60, 180, 300],
        facadeIndex: 2,
        accentColor: 0xf59e0b,
        heightRange: [14, 38],
        parkChance: 0.4,
      },
      {
        sceneName: 'City_Chunk_04',
        label: 'Harbor District',
        center: new THREE.Vector3(180, 0, 180),
        xBlocks: [60, 180, 300],
        zBlocks: [60, 180, 300],
        facadeIndex: 0,
        accentColor: 0x10b981,
        heightRange: [16, 48],
        parkChance: 0.2,
      },
    ];

    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.85 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x2d5a3c, roughness: 0.92 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1f2630, roughness: 0.7, metalness: 0.2 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f7d4a, roughness: 0.85 });

    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (const def of chunkDefs) {
      const group = new THREE.Group();
      group.name = def.sceneName;
      const colliders = [];

      const neonMat = new THREE.MeshStandardMaterial({
        color: def.accentColor,
        emissive: def.accentColor,
        emissiveIntensity: 0.5,
      });
      this.nightLampGlows.push(neonMat);

      const lampBulbMat = new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        emissive: 0xffd580,
        emissiveIntensity: 0.3,
      });
      this.nightLampGlows.push(lampBulbMat);

      for (const bx of def.xBlocks) {
        for (const bz of def.zBlocks) {
          // Raised sidewalk block (92m x 92m inside 120m road spacing)
          const padSize = 92;
          const pad = new THREE.Mesh(new THREE.BoxGeometry(padSize, 0.32, padSize), sidewalkMat);
          pad.position.set(bx, 0.16, bz);
          pad.receiveShadow = true;
          group.add(pad);

          // 4 Corner streetlamps per block
          for (const sx of [-42, 42]) {
            for (const sz of [-42, 42]) {
              const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 8.2, 6), poleMat);
              pole.position.set(bx + sx, 4.2, bz + sz);
              group.add(pole);

              const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.26, 0.6), lampBulbMat);
              bulb.position.set(bx + sx * 0.96, 8.2, bz + sz * 0.96);
              group.add(bulb);
            }
          }

          const isPark = rand() < def.parkChance;

          if (isPark) {
            // Green city park block with trees + central sculpture
            const lawn = new THREE.Mesh(new THREE.BoxGeometry(82, 0.22, 82), grassMat);
            lawn.position.set(bx, 0.38, bz);
            lawn.receiveShadow = true;
            group.add(lawn);

            // Trees around park perimeter
            for (let t = 0; t < 12; t++) {
              const angle = (t / 12) * Math.PI * 2 + rand() * 0.2;
              const dist = 24 + rand() * 14;
              const tx = bx + Math.cos(angle) * dist;
              const tz = bz + Math.sin(angle) * dist;

              const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 4.2, 6), trunkMat);
              trunk.position.set(tx, 2.3, tz);
              group.add(trunk);

              const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8 + rand() * 1.1, 0), leafMat);
              crown.position.set(tx, 5.4, tz);
              crown.castShadow = true;
              group.add(crown);
            }

            // Center fountain / monument
            const monument = new THREE.Mesh(new THREE.CylinderGeometry(5, 6, 1.8, 12), sidewalkMat);
            monument.position.set(bx, 1.2, bz);
            group.add(monument);
            const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.3, 8, 24), neonMat);
            ring.rotation.x = Math.PI / 2;
            ring.position.set(bx, 2.2, bz);
            group.add(ring);

            colliders.push({
              minX: bx - 6,
              maxX: bx + 6,
              minZ: bz - 6,
              maxZ: bz + 6,
            });
          } else {
            // 2x2 sub-lots of buildings per city block
            const subOffsets = [
              [-21, -21],
              [21, -21],
              [-21, 21],
              [21, 21],
            ];

            for (const [ox, oz] of subOffsets) {
              const w = 26 + rand() * 11;
              const d = 26 + rand() * 11;
              const h = def.heightRange[0] + rand() * (def.heightRange[1] - def.heightRange[0]);
              const cx = bx + ox;
              const cz = bz + oz;

              const styleIdx = (def.facadeIndex + (rand() > 0.72 ? 1 : 0)) % this.facadeStyles.length;
              const bldgMat = this.facadeStyles[styleIdx];

              const bldg = new THREE.Mesh(
                new THREE.BoxGeometry(w, h, d),
                [bldgMat, bldgMat, roofMat, roofMat, bldgMat, bldgMat]
              );
              bldg.position.set(cx, h * 0.5 + 0.3, cz);
              bldg.castShadow = true;
              bldg.receiveShadow = true;
              group.add(bldg);

              // Rooftop neon trim crown on taller skyscrapers
              if (h > 36) {
                const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.7, d + 0.5), neonMat);
                crown.position.set(cx, h - 0.6, cz);
                group.add(crown);
              }

              const box = {
                minX: cx - w * 0.5,
                maxX: cx + w * 0.5,
                minZ: cz - d * 0.5,
                maxZ: cz + d * 0.5,
                color: def.accentColor,
              };
              colliders.push(box);
              this.minimapBuildings.push(box);
            }
          }
        }
      }

      this.scene.add(group);
      this.chunks.push({
        sceneName: def.sceneName,
        label: def.label,
        centerPosition: def.center,
        group,
        colliders,
        loaded: true,
      });
    }
  }

  setNightMode(isNight) {
    const winEmissive = isNight ? 1.05 : 0.08;
    for (const mat of this.nightWindowMaterials) {
      mat.emissiveIntensity = winEmissive;
    }
    const lampEmissive = isNight ? 2.4 : 0.25;
    for (const mat of this.nightLampGlows) {
      mat.emissiveIntensity = lampEmissive;
    }
  }
}
