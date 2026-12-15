import * as THREE from 'three';

/**
 * Open-world city circuit checkpoint system modeled after CheckpointSystem.cs.
 * Displays an animated glowing ring + sky beacon at the active checkpoint.
 */
export class CheckpointSystem {
  constructor(scene) {
    this.scene = scene;
    this.triggerRadius = 9.0;
    this.activeIndex = 0;
    this.clearedCount = 0;
    this.onCheckpointCleared = null;

    // 12-checkpoint scenic loop spanning all 4 districts
    this.checkpoints = [
      new THREE.Vector3(0, 0, 120),
      new THREE.Vector3(120, 0, 120),
      new THREE.Vector3(240, 0, 120),
      new THREE.Vector3(240, 0, 0),
      new THREE.Vector3(240, 0, -120),
      new THREE.Vector3(120, 0, -240),
      new THREE.Vector3(0, 0, -240),
      new THREE.Vector3(-120, 0, -240),
      new THREE.Vector3(-240, 0, -120),
      new THREE.Vector3(-240, 0, 0),
      new THREE.Vector3(-240, 0, 120),
      new THREE.Vector3(-120, 0, 240),
    ];

    this._buildVisuals();
    this._syncVisualPosition();
  }

  _buildVisuals() {
    this.markerGroup = new THREE.Group();

    // Base glowing ring on asphalt
    const ringGeo = new THREE.TorusGeometry(6.2, 0.34, 12, 42);
    ringGeo.rotateX(Math.PI / 2);
    this.ringMat = new THREE.MeshStandardMaterial({
      color: 0x00f5d4,
      emissive: 0x00f5d4,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    this.baseRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.baseRing.position.y = 0.4;
    this.markerGroup.add(this.baseRing);

    // Floating holographic arch ring
    const haloGeo = new THREE.TorusGeometry(4.5, 0.22, 10, 32);
    this.haloRing = new THREE.Mesh(haloGeo, this.ringMat);
    this.haloRing.position.y = 6.2;
    this.markerGroup.add(this.haloRing);

    // Tall translucent sky beacon visible from across the map
    const beamGeo = new THREE.CylinderGeometry(3.2, 5.2, 110, 18, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.beam = new THREE.Mesh(beamGeo, beamMat);
    this.beam.position.y = 55;
    this.markerGroup.add(this.beam);

    // Local point light for ground glow
    this.glowLight = new THREE.PointLight(0x00f5d4, 22, 32, 1.6);
    this.glowLight.position.y = 4.5;
    this.markerGroup.add(this.glowLight);

    this.scene.add(this.markerGroup);
  }

  get activePosition() {
    return this.checkpoints[this.activeIndex];
  }

  _syncVisualPosition() {
    const target = this.checkpoints[this.activeIndex];
    this.markerGroup.position.set(target.x, 0, target.z);
  }

  update(playerPos, dt, elapsed) {
    // Animate checkpoint hologram
    this.haloRing.rotation.y = elapsed * 1.8;
    this.haloRing.position.y = 6.2 + Math.sin(elapsed * 3.2) * 0.7;
    const pulse = 1 + Math.sin(elapsed * 5) * 0.06;
    this.baseRing.scale.set(pulse, pulse, 1);

    const target = this.checkpoints[this.activeIndex];
    const dist = Math.hypot(playerPos.x - target.x, playerPos.z - target.z);
    if (dist <= this.triggerRadius) {
      this.clearedCount++;
      this.activeIndex = (this.activeIndex + 1) % this.checkpoints.length;
      this._syncVisualPosition();
      if (this.onCheckpointCleared) {
        this.onCheckpointCleared(this.clearedCount);
      }
    }
  }
}
