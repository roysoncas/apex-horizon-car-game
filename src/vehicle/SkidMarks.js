import * as THREE from 'three';

/**
 * Pooled tire skidmarks + drift smoke emitter modeled after SkidMarks.cs.
 */
export class SkidMarks {
  constructor(scene) {
    this.scene = scene;
    this.slipThreshold = 2.6;

    // Pooled asphalt skid quads
    this.maxSkids = 340;
    this.skidIndex = 0;
    const skidGeo = new THREE.PlaneGeometry(0.34, 0.95);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0c0e,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });

    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, this.maxSkids);
    this.skidMesh.frustumCulled = false;
    this.skidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.maxSkids; i++) {
      this.skidMesh.setMatrixAt(i, zeroMatrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.skidMesh);

    // Pooled drift tire smoke particles
    this.maxSmoke = 120;
    this.smokePool = [];
    const smokeGeo = new THREE.DodecahedronGeometry(0.38, 0);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0xdbe2ea,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    for (let i = 0; i < this.maxSmoke; i++) {
      const mesh = new THREE.Mesh(smokeGeo, smokeMat.clone());
      mesh.visible = false;
      this.scene.add(mesh);
      this.smokePool.push({
        mesh,
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.75,
        active: false,
      });
    }

    this.smokeCursor = 0;
    this.skidTimer = 0;
    this.smokeTimer = 0;
    this._dummy = new THREE.Object3D();
    this._prevLeft = new THREE.Vector3();
    this._prevRight = new THREE.Vector3();
    this._wasSlipping = false;
  }

  update(car, dt) {
    const slipping =
      car.speedKmh > 18 &&
      (car.isDrifting || car.lateralSlip > this.slipThreshold || (car.input.handbrake && car.speedKmh > 16));

    if (slipping) {
      this.skidTimer += dt;
      this.smokeTimer += dt;

      if (this.skidTimer >= 0.028) {
        this.skidTimer = 0;
        const heading = Math.atan2(car.velocity.x, car.velocity.z);
        this._placeSkid(car.rearLeftWorldPos, heading);
        this._placeSkid(car.rearRightWorldPos, heading);
      }

      if (this.smokeTimer >= 0.032) {
        this.smokeTimer = 0;
        this._spawnSmoke(car.rearLeftWorldPos, car.velocity);
        this._spawnSmoke(car.rearRightWorldPos, car.velocity);
      }
    }

    this._wasSlipping = slipping;

    // Update active smoke puffs
    for (let i = 0; i < this.maxSmoke; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.maxAge;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(0.94);
      const scale = 0.65 + t * 2.4;
      p.mesh.scale.setScalar(scale);
      p.mesh.rotation.y += dt * 1.4;
      p.mesh.material.opacity = (1 - t) * 0.36;
    }
  }

  _placeSkid(pos, heading) {
    this._dummy.position.set(pos.x, 0.035, pos.z);
    this._dummy.rotation.set(0, heading, 0);
    this._dummy.scale.set(1, 1, 1);
    this._dummy.updateMatrix();
    this.skidMesh.setMatrixAt(this.skidIndex, this._dummy.matrix);
    this.skidIndex = (this.skidIndex + 1) % this.maxSkids;
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  _spawnSmoke(pos, carVel) {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.maxSmoke;
    p.active = true;
    p.age = 0;
    p.maxAge = 0.55 + Math.random() * 0.35;
    p.mesh.visible = true;
    p.mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.3,
      0.22,
      pos.z + (Math.random() - 0.5) * 0.3
    );
    p.mesh.scale.setScalar(0.55);
    p.mesh.material.opacity = 0.38;
    p.vel.set(
      carVel.x * 0.18 + (Math.random() - 0.5) * 2.2,
      1.2 + Math.random() * 1.3,
      carVel.z * 0.18 + (Math.random() - 0.5) * 2.2
    );
  }
}
