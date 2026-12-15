import * as THREE from 'three';

/**
 * Arcade-sim vehicle controller modeled after Unity's CarController.cs & AntiRollBar.cs.
 * Local car axes: +Z forward, +Y up, +X left (so +yaw turns left).
 */
export class CarController {
  constructor(scene) {
    this.scene = scene;

    // Handling & Power (tuned to match CarController.cs)
    this.maxSteerAngle = 32; // degrees
    this.highSpeedSteerFactor = 0.45;
    this.topSpeedKmh = 210;
    this.topSpeedMs = this.topSpeedKmh / 3.6;
    this.maxReverseMs = 14;

    // Drift settings (CarController.cs)
    this.normalRearSidewaysStiffness = 1.6;
    this.driftRearSidewaysStiffness = 0.65;
    this.currentRearStiffness = this.normalRearSidewaysStiffness;

    // Physics state
    this.position = new THREE.Vector3(0, 0, 0);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.yaw = 0; // radians, 0 faces +Z
    this.yawRate = 0;
    this.steerSmoothed = 0;
    this.wheelSpin = 0;

    // Suspension / Anti-roll spring state (AntiRollBar.cs)
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.prevForwardSpeed = 0;
    this.prevLateralSpeed = 0;

    // Telemetry
    this.speedKmh = 0;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.lateralSlip = 0;
    this.normalizedRpm = 0;
    this.currentGear = 1;
    this.isReversing = false;
    this.isBraking = false;
    this.isDrifting = false;
    this.nitroActive = false;

    // Input state
    this.input = {
      throttle: 0,
      steer: 0,
      handbrake: false,
      boost: false,
    };

    // Collision radius
    this.radius = 1.55;
    this.onCollision = null;
    this._collisionCooldown = 0;

    // Night lights toggle (driven by DayNightCycle)
    this.headlightsOn = false;

    // Reusable vectors
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();
    this.rearLeftWorldPos = new THREE.Vector3();
    this.rearRightWorldPos = new THREE.Vector3();

    this._buildCarMesh();
  }

  _buildCarMesh() {
    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    // Paint & accent materials
    this.paintMat = new THREE.MeshStandardMaterial({
      color: 0xe63946, // vibrant racing crimson
      metalness: 0.65,
      roughness: 0.22,
    });
    const darkCarbonMat = new THREE.MeshStandardMaterial({
      color: 0x16191f,
      metalness: 0.35,
      roughness: 0.45,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0d1826,
      metalness: 0.9,
      roughness: 0.08,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd9e1eb,
      metalness: 0.92,
      roughness: 0.15,
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff4d6,
      emissiveIntensity: 0.4,
      roughness: 0.1,
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0x8a0d16,
      emissive: 0xff1c2b,
      emissiveIntensity: 0.6,
      roughness: 0.15,
    });
    this.reverseLightMat = new THREE.MeshStandardMaterial({
      color: 0xdddddd,
      emissive: 0xffffff,
      emissiveIntensity: 0.0,
    });

    // Lower chassis / main body
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.56, 4.55), this.paintMat);
    mainBody.position.set(0, 0.64, 0);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    this.bodyPivot.add(mainBody);

    // Sculpted sloped hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.2, 1.55), this.paintMat);
    hood.position.set(0, 0.92, 1.15);
    hood.rotation.x = 0.07;
    hood.castShadow = true;
    this.bodyPivot.add(hood);

    // Front splitter & bumper intake
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.12, 0.55), darkCarbonMat);
    splitter.position.set(0, 0.36, 2.15);
    splitter.castShadow = true;
    this.bodyPivot.add(splitter);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 0.08), darkCarbonMat);
    grille.position.set(0, 0.54, 2.28);
    this.bodyPivot.add(grille);

    // Side skirts
    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 2.7), darkCarbonMat);
      skirt.position.set(side * 1.03, 0.38, 0);
      this.bodyPivot.add(skirt);

      // Fender flares
      const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 1.05), this.paintMat);
      frontFender.position.set(side * 1.02, 0.68, 1.35);
      this.bodyPivot.add(frontFender);

      const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 1.15), this.paintMat);
      rearFender.position.set(side * 1.04, 0.72, -1.32);
      this.bodyPivot.add(rearFender);
    }

    // Cabin / greenhouse
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.52, 1.95), glassMat);
    cabin.position.set(0, 1.15, -0.18);
    cabin.castShadow = true;
    this.bodyPivot.add(cabin);

    // Roof cap
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 1.38), this.paintMat);
    roof.position.set(0, 1.43, -0.25);
    roof.castShadow = true;
    this.bodyPivot.add(roof);

    // Angled windshield visor frame
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 0.72), glassMat);
    windshield.position.set(0, 1.18, 0.85);
    windshield.rotation.x = 0.56;
    this.bodyPivot.add(windshield);

    // Rear deck & diffuser
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 0.3), darkCarbonMat);
    diffuser.position.set(0, 0.42, -2.22);
    this.bodyPivot.add(diffuser);

    // Dual chrome exhaust tips
    const exhaustGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.22, 12);
    exhaustGeo.rotateX(Math.PI / 2);
    for (const x of [-0.55, -0.38, 0.38, 0.55]) {
      const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
      pipe.position.set(x, 0.4, -2.32);
      this.bodyPivot.add(pipe);
    }

    // GT Rear Wing Spoiler
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.07, 0.36), darkCarbonMat);
    wingBlade.position.set(0, 1.24, -2.08);
    wingBlade.rotation.x = -0.12;
    wingBlade.castShadow = true;
    this.bodyPivot.add(wingBlade);

    for (const side of [-0.62, 0.62]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.22), darkCarbonMat);
      strut.position.set(side, 1.06, -2.04);
      this.bodyPivot.add(strut);

      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.44), this.paintMat);
      endplate.position.set(side > 0 ? 0.99 : -0.99, 1.24, -2.08);
      this.bodyPivot.add(endplate);
    }

    // Side mirrors
    for (const side of [-1, 1]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), this.paintMat);
      mirror.position.set(side * 1.06, 1.04, 0.45);
      this.bodyPivot.add(mirror);
    }

    // Headlight lenses
    for (const side of [-0.7, 0.7]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.09), this.headlightMat);
      hl.position.set(side, 0.72, 2.27);
      this.bodyPivot.add(hl);
    }

    // Full-width cyber taillight bar + brake pods
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 0.08), this.taillightMat);
    tailBar.position.set(0, 0.78, -2.27);
    this.bodyPivot.add(tailBar);

    for (const side of [-0.55, 0.55]) {
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.09), this.reverseLightMat);
      rev.position.set(side, 0.66, -2.27);
      this.bodyPivot.add(rev);
    }

    // Headlight SpotLights + volumetric glow cones (toggled at night)
    this.headlightGroup = new THREE.Group();
    this.bodyPivot.add(this.headlightGroup);

    const coneGeo = new THREE.ConeGeometry(2.6, 16, 16, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, 8);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff3cc,
      transparent: true,
      opacity: 0.085,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    for (const side of [-0.7, 0.7]) {
      const spot = new THREE.SpotLight(0xfff5db, 38, 65, Math.PI / 5.2, 0.55, 1.35);
      spot.position.set(side, 0.74, 2.25);
      spot.target.position.set(side * 1.4, 0.0, 22);
      this.headlightGroup.add(spot);
      this.headlightGroup.add(spot.target);

      const beam = new THREE.Mesh(coneGeo, coneMat);
      beam.position.set(side, 0.72, 2.25);
      beam.rotation.x = 0.04;
      this.headlightGroup.add(beam);
    }

    // Subtle red rear taillight glow light
    this.brakeGlowLight = new THREE.PointLight(0xff1e2d, 0, 8, 1.8);
    this.brakeGlowLight.position.set(0, 0.75, -2.55);
    this.bodyPivot.add(this.brakeGlowLight);

    // Wheels (4 wheels: front steer pivots + spinning tire/rim meshes)
    this.wheelPivots = [];
    this.wheelMeshes = [];
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.85, metalness: 0.1 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.5 });

    const wheelSpecs = [
      { name: 'FL', x: 1.02, y: 0.38, z: 1.36, isFront: true },
      { name: 'FR', x: -1.02, y: 0.38, z: 1.36, isFront: true },
      { name: 'RL', x: 1.04, y: 0.38, z: -1.34, isFront: false },
      { name: 'RR', x: -1.04, y: 0.38, z: -1.34, isFront: false },
    ];

    const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 22);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.3, 12);
    rimGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.31, 0.42, 0.06);

    for (const spec of wheelSpecs) {
      const pivot = new THREE.Group();
      pivot.position.set(spec.x, spec.y, spec.z);

      const wheelGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      wheelGroup.add(tire);

      const rim = new THREE.Mesh(rimGeo, rimMat);
      wheelGroup.add(rim);

      for (let i = 0; i < 3; i++) {
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.rotation.x = (i * Math.PI) / 3;
        wheelGroup.add(spoke);
      }

      // Brake caliper inside wheel (doesn't spin)
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.16), caliperMat);
      caliper.position.set(spec.x > 0 ? -0.06 : 0.06, 0.05, -0.14);
      pivot.add(caliper);

      pivot.add(wheelGroup);
      this.root.add(pivot);

      this.wheelPivots.push({ pivot, isFront: spec.isFront });
      this.wheelMeshes.push(wheelGroup);
    }

    this.headlightGroup.visible = false;
    this.scene.add(this.root);
  }

  setPaintColor(hex) {
    this.paintMat.color.setHex(hex);
  }

  setHeadlights(enabled) {
    this.headlightsOn = enabled;
    this.headlightGroup.visible = enabled;
    this.headlightMat.emissiveIntensity = enabled ? 2.6 : 0.35;
  }

  reset(x = 0, z = 0, yaw = 0) {
    this.position.set(x, 0, z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.yawRate = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.root.position.copy(this.position);
    this.root.rotation.set(0, this.yaw, 0);
  }

  update(dt, colliders = [], trafficCars = [], worldBounds = 390) {
    if (dt <= 0) return;
    const clampedDt = Math.min(dt, 0.05);
    this._collisionCooldown = Math.max(0, this._collisionCooldown - clampedDt);

    // Local basis vectors
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    this._forward.set(sinY, 0, cosY);
    this._right.set(-cosY, 0, sinY);

    let vForward = this.velocity.dot(this._forward);
    let vRight = this.velocity.dot(this._right);
    const absSpeed = Math.hypot(vForward, vRight);
    this.speedKmh = absSpeed * 3.6;

    // 1. Speed-sensitive steering (CarController.cs)
    const speedRatio = THREE.MathUtils.clamp(this.speedKmh / this.topSpeedKmh, 0, 1);
    const currentMaxSteerDeg = THREE.MathUtils.lerp(
      this.maxSteerAngle,
      this.maxSteerAngle * this.highSpeedSteerFactor,
      speedRatio
    );
    const steerLerpSpeed = this.input.steer !== 0 ? 9.5 : 12.0;
    this.steerSmoothed = THREE.MathUtils.lerp(
      this.steerSmoothed,
      this.input.steer,
      1 - Math.exp(-steerLerpSpeed * clampedDt)
    );
    const steerAngleRad = THREE.MathUtils.degToRad(this.steerSmoothed * currentMaxSteerDeg);

    // 2. Drift grip interpolation (CarController.cs)
    const targetStiffness = this.input.handbrake
      ? this.driftRearSidewaysStiffness
      : this.normalRearSidewaysStiffness;
    this.currentRearStiffness = THREE.MathUtils.lerp(
      this.currentRearStiffness,
      targetStiffness,
      Math.min(1, clampedDt * 8)
    );

    // 3. Drive, Brake, Reverse & Nitro Boost
    const throttle = this.input.throttle;
    this.isBraking = false;
    this.isReversing = false;
    this.nitroActive = this.input.boost && throttle > 0 && !this.input.handbrake;

    const topLimit = this.nitroActive ? this.topSpeedMs * 1.18 : this.topSpeedMs;

    if (this.input.handbrake) {
      // Handbrake scrubs forward speed moderately while initiating slide
      const hbBrake = 15.5 * clampedDt;
      if (Math.abs(vForward) > hbBrake) {
        vForward -= Math.sign(vForward) * hbBrake;
      } else {
        vForward = 0;
      }
      this.isBraking = true;
    } else if (throttle > 0.05) {
      if (vForward < -0.5) {
        // Braking from reverse
        vForward += 34 * clampedDt;
        this.isBraking = true;
      } else if (vForward < topLimit) {
        // Sporty torque curve: strong launch, tapers cleanly near top speed
        const speedFrac = THREE.MathUtils.clamp(vForward / topLimit, 0, 1);
        const torqueCurve = 1.0 - 0.58 * speedFrac * speedFrac;
        const accel = (this.nitroActive ? 29.0 : 21.5) * torqueCurve;
        vForward = Math.min(topLimit, vForward + throttle * accel * clampedDt);
      }
    } else if (throttle < -0.05) {
      if (vForward > 0.8) {
        // Regular service brakes
        vForward = Math.max(0, vForward - 36.0 * clampedDt);
        this.isBraking = true;
      } else {
        // Reverse gear
        vForward = Math.max(-this.maxReverseMs, vForward + throttle * 14.0 * clampedDt);
        this.isReversing = true;
      }
    } else {
      // Natural engine braking + rolling drag
      const coastDecel = (3.8 + 0.08 * Math.abs(vForward)) * clampedDt;
      if (Math.abs(vForward) > coastDecel) {
        vForward -= Math.sign(vForward) * coastDecel;
      } else {
        vForward = 0;
      }
    }

    // 4. Turning & Lateral Drift Physics
    const wheelbase = 2.7;
    const minSteerFactor = THREE.MathUtils.clamp(Math.abs(vForward) / 3.5, 0, 1);
    const reverseSign = vForward >= -0.05 ? 1 : -1;

    // Bicycle model turn rate + extra yaw authority when handbrake drifting
    const driftTurnBoost = this.input.handbrake && absSpeed > 7 ? 1.48 : 1.0;
    const targetYawRate =
      -(Math.tan(steerAngleRad) * (Math.min(Math.abs(vForward), 36) / wheelbase)) *
      reverseSign *
      minSteerFactor *
      driftTurnBoost *
      0.72;

    const yawResponsiveness = this.input.handbrake ? 6.2 : 10.5;
    this.yawRate = THREE.MathUtils.lerp(
      this.yawRate,
      targetYawRate,
      1 - Math.exp(-yawResponsiveness * clampedDt)
    );
    this.yaw += this.yawRate * clampedDt;

    // Recompute basis after yaw update so old momentum becomes lateral slip!
    const newSin = Math.sin(this.yaw);
    const newCos = Math.cos(this.yaw);
    const oldVelX = this._forward.x * vForward + this._right.x * vRight;
    const oldVelZ = this._forward.z * vForward + this._right.z * vRight;

    this._forward.set(newSin, 0, newCos);
    this._right.set(-newCos, 0, newSin);

    vForward = oldVelX * this._forward.x + oldVelZ * this._forward.z;
    vRight = oldVelX * this._right.x + oldVelZ * this._right.z;

    // Lateral tire grip pulls sideways velocity back toward zero based on sideways stiffness
    const lateralGripRate = this.currentRearStiffness * 5.2;
    vRight *= Math.exp(-lateralGripRate * clampedDt);

    // Subtle kick when handbrake + steering to make drifting deeply satisfying
    if (this.input.handbrake && Math.abs(this.steerSmoothed) > 0.15 && vForward > 7) {
      vRight += -this.steerSmoothed * 5.5 * clampedDt;
    }

    // Reconstruct world velocity
    this.velocity.set(
      this._forward.x * vForward + this._right.x * vRight,
      0,
      this._forward.z * vForward + this._right.z * vRight
    );

    // Integrate position
    this.position.addScaledVector(this.velocity, clampedDt);

    // 5. World boundary & Obstacle Collisions
    this._resolveWorldBounds(worldBounds);
    this._resolveBuildingCollisions(colliders);
    this._resolveTrafficCollisions(trafficCars);

    // Re-evaluate local speeds post-collision
    this.forwardSpeed = this.velocity.dot(this._forward);
    this.lateralSpeed = this.velocity.dot(this._right);
    this.speedKmh = this.velocity.length() * 3.6;
    this.lateralSlip = Math.abs(this.lateralSpeed);

    // 6. Telemetry matching CarController.cs
    this.isDrifting =
      (this.input.handbrake && this.speedKmh > 25 && (this.lateralSlip > 1.8 || Math.abs(this.steerSmoothed) > 0.2)) ||
      (this.lateralSlip > 4.2 && this.speedKmh > 35);

    if (this.forwardSpeed < -0.5) {
      this.currentGear = 0; // 'R'
      this.normalizedRpm = THREE.MathUtils.clamp(this.speedKmh / 45, 0.15, 0.9);
    } else {
      this.currentGear =
        this.speedKmh < 2 ? 1 : THREE.MathUtils.clamp(Math.floor(this.speedKmh / 35) + 1, 1, 6);
      const gearRpm = (this.speedKmh % 40) / 40;
      const throttleFloor = throttle > 0.1 ? 0.18 : 0.06;
      this.normalizedRpm = THREE.MathUtils.clamp(
        Math.max(gearRpm, throttleFloor + (this.speedKmh / this.topSpeedKmh) * 0.25),
        0,
        1
      );
    }

    // 7. AntiRollBar visual suspension roll & pitch
    const longAccel = (this.forwardSpeed - this.prevForwardSpeed) / clampedDt;
    const latAccel = (this.lateralSpeed - this.prevLateralSpeed) / clampedDt + this.yawRate * this.forwardSpeed;
    this.prevForwardSpeed = this.forwardSpeed;
    this.prevLateralSpeed = this.lateralSpeed;

    const targetRoll = THREE.MathUtils.clamp(-latAccel * 0.0042, -0.085, 0.085);
    const targetPitch = THREE.MathUtils.clamp(-longAccel * 0.0028, -0.055, 0.055);
    this.bodyRoll = THREE.MathUtils.lerp(this.bodyRoll, targetRoll, 1 - Math.exp(-10 * clampedDt));
    this.bodyPitch = THREE.MathUtils.lerp(this.bodyPitch, targetPitch, 1 - Math.exp(-10 * clampedDt));

    // 8. Sync 3D transforms & lights
    this.root.position.copy(this.position);
    this.root.rotation.set(0, this.yaw, 0);
    this.bodyPivot.rotation.set(this.bodyPitch, 0, this.bodyRoll);
    this.bodyPivot.position.y = Math.sin(this.wheelSpin * 2) * 0.006 * Math.min(1, this.speedKmh / 80);

    // Wheel spin & front wheel steering
    const wheelRadius = 0.38;
    this.wheelSpin += (this.forwardSpeed / wheelRadius) * clampedDt;
    for (let i = 0; i < this.wheelPivots.length; i++) {
      const { pivot, isFront } = this.wheelPivots[i];
      if (isFront) {
        pivot.rotation.y = -steerAngleRad;
      }
      this.wheelMeshes[i].rotation.x = this.wheelSpin;
    }

    // Brake & reverse lights
    const brakeIntensity = this.isBraking ? 3.2 : this.headlightsOn ? 1.0 : 0.35;
    this.taillightMat.emissiveIntensity = brakeIntensity;
    this.brakeGlowLight.intensity = this.isBraking ? 4.5 : this.headlightsOn ? 1.2 : 0;
    this.reverseLightMat.emissiveIntensity = this.isReversing ? 2.8 : 0;

    // Update rear tire contact world positions (for skidmarks & tire smoke)
    this.rearLeftWorldPos.set(1.04, 0.04, -1.34).applyMatrix4(this.root.matrixWorld);
    this.rearRightWorldPos.set(-1.04, 0.04, -1.34).applyMatrix4(this.root.matrixWorld);
  }

  _resolveWorldBounds(limit) {
    let hit = false;
    if (this.position.x > limit) {
      this.position.x = limit;
      if (this.velocity.x > 0) this.velocity.x *= -0.25;
      hit = true;
    } else if (this.position.x < -limit) {
      this.position.x = -limit;
      if (this.velocity.x < 0) this.velocity.x *= -0.25;
      hit = true;
    }
    if (this.position.z > limit) {
      this.position.z = limit;
      if (this.velocity.z > 0) this.velocity.z *= -0.25;
      hit = true;
    } else if (this.position.z < -limit) {
      this.position.z = -limit;
      if (this.velocity.z < 0) this.velocity.z *= -0.25;
      hit = true;
    }
    if (hit) this._triggerCollision(this.velocity.length());
  }

  _resolveBuildingCollisions(colliders) {
    const r = this.radius;
    const px = this.position.x;
    const pz = this.position.z;

    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      // Fast AABB rejection
      if (
        px + r < box.minX ||
        px - r > box.maxX ||
        pz + r < box.minZ ||
        pz - r > box.maxZ
      ) {
        continue;
      }

      // Closest point on AABB to car center
      const closestX = Math.max(box.minX, Math.min(this.position.x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(this.position.z, box.maxZ));
      let dx = this.position.x - closestX;
      let dz = this.position.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < r * r) {
        let nx = 0;
        let nz = 0;
        let overlap = 0;

        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          nx = dx / dist;
          nz = dz / dist;
          overlap = r - dist;
        } else {
          // Inside AABB fallback: push out nearest edge
          const penLeft = Math.abs(this.position.x - box.minX);
          const penRight = Math.abs(box.maxX - this.position.x);
          const penFront = Math.abs(this.position.z - box.minZ);
          const penBack = Math.abs(box.maxZ - this.position.z);
          const m = Math.min(penLeft, penRight, penFront, penBack);
          if (m === penLeft) { nx = -1; overlap = penLeft + r; }
          else if (m === penRight) { nx = 1; overlap = penRight + r; }
          else if (m === penFront) { nz = -1; overlap = penFront + r; }
          else { nz = 1; overlap = penBack + r; }
        }

        this.position.x += nx * overlap;
        this.position.z += nz * overlap;

        const vn = this.velocity.x * nx + this.velocity.z * nz;
        if (vn < 0) {
          const impact = -vn;
          // Slide cleanly along wall with slight bounce & friction
          this.velocity.x -= nx * vn * 1.25;
          this.velocity.z -= nz * vn * 1.25;
          this.velocity.multiplyScalar(0.84);
          if (impact > 4) this._triggerCollision(impact);
        }
      }
    }
  }

  _resolveTrafficCollisions(trafficCars) {
    const combinedR = this.radius + 1.45;
    const combinedRSq = combinedR * combinedR;

    for (let i = 0; i < trafficCars.length; i++) {
      const ai = trafficCars[i];
      const dx = this.position.x - ai.position.x;
      const dz = this.position.z - ai.position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < combinedRSq && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = combinedR - dist;
        this.position.x += nx * overlap;
        this.position.z += nz * overlap;

        const vn = this.velocity.x * nx + this.velocity.z * nz;
        if (vn < 0) {
          this.velocity.x -= nx * vn * 1.35;
          this.velocity.z -= nz * vn * 1.35;
          this.velocity.multiplyScalar(0.78);
          this._triggerCollision(-vn);
        }
      }
    }
  }

  _triggerCollision(impactSpeed) {
    if (this._collisionCooldown <= 0 && impactSpeed > 3.5) {
      this._collisionCooldown = 0.28;
      if (this.onCollision) this.onCollision(impactSpeed);
    }
  }
}
