import * as THREE from 'three';

export class Arena {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.width = options.width ?? 18;
    this.depth = options.depth ?? 18;
    this.wallHeight = options.wallHeight ?? 1.5;
    this.theme = options.theme ?? 'cyber';

    this.group = new THREE.Group();
    this.group.name = 'M1_Arena_Advanced';

    this.colliders = [];
    this.spawnPoints = {
      '1v1': [
        [-5.8, 0, 0],
        [5.8, 0, 0],
      ],
      '2v2': [
        [-6.2, 0, -3.2],
        [-6.2, 0, 3.2],
        [6.2, 0, -3.2],
        [6.2, 0, 3.2],
      ],
      '3v3': [
        [-6.6, 0, -4.6],
        [-6.6, 0, 0],
        [-6.6, 0, 4.6],
        [6.6, 0, -4.6],
        [6.6, 0, 0],
        [6.6, 0, 4.6],
      ],
    };

    this._disposables = [];
    this._accentMeshes = [];
    this._particles = null;
    this._particleBaseY = null;
    this._lights = {};

    this._rebuild();
    this.scene.add(this.group);
  }

  get bounds() {
    const halfW = this.width * 0.5;
    const halfD = this.depth * 0.5;
    return {
      minX: -halfW,
      maxX: halfW,
      minZ: -halfD,
      maxZ: halfD,
      width: this.width,
      depth: this.depth,
    };
  }

  _palette() {
    if (this.theme === 'dojo') {
      return {
        bg: 0x14100d,
        fog: 0x14100d,
        floor: 0x261f1a,
        trim: 0x3b2d22,
        grid: 0x6b4728,
        accent: 0xe09f3e,
        wall: 0x2f251e,
        pillar: 0x3d3027,
        lightMain: 0xffe4c4,
        lightRim: 0xff8c42,
      };
    }
    if (this.theme === 'lava') {
      return {
        bg: 0x140b0b,
        fog: 0x140b0b,
        floor: 0x241616,
        trim: 0x3d1c1c,
        grid: 0x7a2922,
        accent: 0xff5a2a,
        wall: 0x2b1818,
        pillar: 0x3a2020,
        lightMain: 0xffd6c2,
        lightRim: 0xff3d00,
      };
    }
    return {
      bg: 0x090d16,
      fog: 0x090d16,
      floor: 0x131b2b,
      trim: 0x1f2d47,
      grid: 0x25426e,
      accent: 0x38bdf8,
      wall: 0x1a2438,
      pillar: 0x22304a,
      lightMain: 0xe0f2fe,
      lightRim: 0x38bdf8,
    };
  }

  _track(obj) {
    this._disposables.push(obj);
    return obj;
  }

  _clearGroup() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    for (const item of this._disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this._disposables = [];
    this._accentMeshes = [];
    this.colliders = [];
    this._lights = {};
    this._particles = null;
    this._particleBaseY = null;
  }

  _rebuild() {
    this._clearGroup();
    this._buildLights();
    this._buildFloor();
    this._buildWalls();
    this._buildCoverPillars();
    this._buildParticles();
  }

  setTheme(theme) {
    if (this.theme === theme) return;
    this.theme = theme;
    this._rebuild();
  }

  _buildLights() {
    const pal = this._palette();
    this.scene.background = new THREE.Color(pal.bg);
    this.scene.fog = new THREE.FogExp2(pal.fog, 0.022);

    const hemi = new THREE.HemisphereLight(pal.lightMain, 0x0f172a, 0.95);
    this.group.add(hemi);

    const dir = new THREE.DirectionalLight(pal.lightMain, 1.45);
    dir.position.set(9, 17, 11);
    dir.target.position.set(0, 0, 0);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.near = 2;
    dir.shadow.camera.far = 42;
    const d = 14.5;
    dir.shadow.camera.left = -d;
    dir.shadow.camera.right = d;
    dir.shadow.camera.top = d;
    dir.shadow.camera.bottom = -d;
    dir.shadow.bias = -0.0005;
    this.group.add(dir);
    this.group.add(dir.target);

    const rim = new THREE.PointLight(pal.lightRim, 2.2, 26, 1.6);
    rim.position.set(0, 3.2, 0);
    this.group.add(rim);

    this._lights = { hemi, dir, rim };
  }

  _addBoxWithEdges(w, h, d, x, y, z, mat, edgeMat, castShadow = true, receiveShadow = true) {
    const geo = this._track(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    this.group.add(mesh);

    if (edgeMat) {
      const edgesGeo = this._track(new THREE.EdgesGeometry(geo));
      const lines = new THREE.LineSegments(edgesGeo, edgeMat);
      mesh.add(lines);
    }
    return mesh;
  }

  _buildFloor() {
    const pal = this._palette();

    const baseGeo = this._track(new THREE.BoxGeometry(this.width + 2.4, 0.9, this.depth + 2.4));
    const baseMat = this._track(
      new THREE.MeshStandardMaterial({ color: pal.trim, roughness: 0.8, metalness: 0.3 })
    );
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(0, -0.5, 0);
    base.receiveShadow = true;
    this.group.add(base);

    const floorGeo = this._track(new THREE.BoxGeometry(this.width, 0.4, this.depth));
    const floorMat = this._track(
      new THREE.MeshStandardMaterial({ color: pal.floor, roughness: 0.78, metalness: 0.2 })
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -0.2, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    const size = Math.max(this.width, this.depth);
    const grid = new THREE.GridHelper(size, size, pal.accent, pal.grid);
    grid.position.y = 0.015;
    this._track(grid.geometry);
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => this._track(m));
    } else if (grid.material) {
      this._track(grid.material);
    }
    this.group.add(grid);

    const ringGeo = this._track(new THREE.RingGeometry(2.35, 2.55, 48));
    const ringMat = this._track(
      new THREE.MeshBasicMaterial({
        color: pal.accent,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      })
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    this.group.add(ring);
    this._accentMeshes.push(ringMat);
  }

  _buildWalls() {
    const pal = this._palette();
    const thickness = 0.9;
    const halfW = this.width * 0.5;
    const halfD = this.depth * 0.5;
    const y = this.wallHeight * 0.5;

    const wallMat = this._track(
      new THREE.MeshStandardMaterial({ color: pal.wall, roughness: 0.65, metalness: 0.35 })
    );
    const edgeMat = this._track(new THREE.LineBasicMaterial({ color: pal.accent }));
    const stripMat = this._track(new THREE.MeshBasicMaterial({ color: pal.accent }));
    this._accentMeshes.push(stripMat);

    this._addBoxWithEdges(this.width + thickness * 2, this.wallHeight, thickness, 0, y, -halfD - thickness * 0.5, wallMat, edgeMat);
    this._addBoxWithEdges(this.width + thickness * 2, this.wallHeight, thickness, 0, y, halfD + thickness * 0.5, wallMat, edgeMat);
    this._addBoxWithEdges(thickness, this.wallHeight, this.depth, -halfW - thickness * 0.5, y, 0, wallMat, edgeMat);
    this._addBoxWithEdges(thickness, this.wallHeight, this.depth, halfW + thickness * 0.5, y, 0, wallMat, edgeMat);

    const stripGeoH = this._track(new THREE.BoxGeometry(this.width, 0.12, 0.08));
    const stripGeoV = this._track(new THREE.BoxGeometry(0.08, 0.12, this.depth));

    const nStrip = new THREE.Mesh(stripGeoH, stripMat);
    nStrip.position.set(0, this.wallHeight - 0.25, -halfD + 0.02);
    const sStrip = new THREE.Mesh(stripGeoH, stripMat);
    sStrip.position.set(0, this.wallHeight - 0.25, halfD - 0.02);
    const wStrip = new THREE.Mesh(stripGeoV, stripMat);
    wStrip.position.set(-halfW + 0.02, this.wallHeight - 0.25, 0);
    const eStrip = new THREE.Mesh(stripGeoV, stripMat);
    eStrip.position.set(halfW - 0.02, this.wallHeight - 0.25, 0);
    this.group.add(nStrip, sStrip, wStrip, eStrip);
  }

  _buildCoverPillars() {
    const pal = this._palette();
    const pillarMat = this._track(
      new THREE.MeshStandardMaterial({ color: pal.pillar, roughness: 0.55, metalness: 0.4 })
    );
    const capMat = this._track(
      new THREE.MeshStandardMaterial({ color: pal.trim, roughness: 0.4, metalness: 0.6 })
    );
    const edgeMat = this._track(new THREE.LineBasicMaterial({ color: pal.accent }));

    const offsets = [
      [-3.6, -3.6],
      [3.6, -3.6],
      [-3.6, 3.6],
      [3.6, 3.6],
    ];

    const size = 1.3;
    const height = 1.55;
    const half = size * 0.5;

    for (const [x, z] of offsets) {
      this._addBoxWithEdges(size, height, size, x, height * 0.5, z, pillarMat, edgeMat);
      this._addBoxWithEdges(size + 0.22, 0.18, size + 0.22, x, height + 0.09, z, capMat, null);
      this.colliders.push({ x, z, halfW: half, halfD: half, type: 'pillar' });
    }
  }

  _buildParticles() {
    const pal = this._palette();
    const count = 65;
    const positions = new Float32Array(count * 3);
    this._particleBaseY = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * (this.width - 1);
      positions[i * 3 + 1] = 0.6 + Math.random() * 3.8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * (this.depth - 1);
      this._particleBaseY[i] = positions[i * 3 + 1];
    }

    const geo = this._track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = this._track(
      new THREE.PointsMaterial({
        color: pal.accent,
        size: 0.14,
        transparent: true,
        opacity: 0.7,
      })
    );

    this._particles = new THREE.Points(geo, mat);
    this.group.add(this._particles);
  }

  update(elapsed = 0) {
    if (this._particles && this._particleBaseY) {
      const pos = this._particles.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.array[i * 3 + 1] = this._particleBaseY[i] + Math.sin(elapsed * 1.4 + i) * 0.22;
      }
      pos.needsUpdate = true;
    }

    if (this._lights.rim) {
      this._lights.rim.intensity = 2.0 + Math.sin(elapsed * 2.2) * 0.35;
    }

    for (const mat of this._accentMeshes) {
      if (mat.type === 'MeshBasicMaterial' && mat.transparent) {
        mat.opacity = 0.55 + Math.sin(elapsed * 2.5) * 0.2;
      }
    }
  }

  getSpawns(mode = '1v1') {
    const raw = this.spawnPoints[mode] ?? this.spawnPoints['1v1'];
    return raw.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  }

  clampPosition(pos, entityRadius = 0.55) {
    const b = this.bounds;
    pos.x = Math.max(b.minX + entityRadius, Math.min(b.maxX - entityRadius, pos.x));
    pos.z = Math.max(b.minZ + entityRadius, Math.min(b.maxZ - entityRadius, pos.z));
    return pos;
  }

  resolveCircleCollision(pos, entityRadius = 0.55) {
    this.clampPosition(pos, entityRadius);

    for (const col of this.colliders) {
      const closestX = Math.max(col.x - col.halfW, Math.min(pos.x, col.x + col.halfW));
      const closestZ = Math.max(col.z - col.halfD, Math.min(pos.z, col.z + col.halfD));

      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < entityRadius * entityRadius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const overlap = entityRadius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          const dxCenter = Math.min(col.halfW, Math.max(-col.halfW, pos.x - col.x));
          const dzCenter = Math.min(col.halfD, Math.max(-col.halfD, pos.z - col.z));
          const penX = col.halfW - Math.abs(dxCenter);
          const penZ = col.halfD - Math.abs(dzCenter);
          if (penX < penZ) {
            pos.x += dxCenter >= 0 ? penX + entityRadius : -(penX + entityRadius);
          } else {
            pos.z += dzCenter >= 0 ? penZ + entityRadius : -(penZ + entityRadius);
          }
        }
      }
    }

    this.clampPosition(pos, entityRadius);
    return pos;
  }

  dispose() {
    this._clearGroup();
    this.scene.fog = null;
    this.scene.remove(this.group);
  }
}
