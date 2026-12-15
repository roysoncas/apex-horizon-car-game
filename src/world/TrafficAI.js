import * as THREE from 'three';

/**
 * Waypoint-following Traffic AI with forward obstacle yielding.
 * Modeled after TrafficAI.cs (cruiseSpeed, turnSpeed, sensorLength).
 */
export class TrafficManager {
  constructor(scene) {
    this.scene = scene;
    this.cars = [];
    this._headlightMats = [];
    this._spawnFleet();
  }

  _spawnFleet() {
    // Closed road loops aligned to right-hand lanes (offset 5.5m from road centerlines)
    const loops = [
      // Inner Downtown Loop
      [
        new THREE.Vector3(-125.5, 0, -125.5),
        new THREE.Vector3(-125.5, 0, 114.5),
        new THREE.Vector3(114.5, 0, 114.5),
        new THREE.Vector3(114.5, 0, -125.5),
      ],
      // Outer Mid-City Loop (counter-clockwise)
      [
        new THREE.Vector3(-234.5, 0, -234.5),
        new THREE.Vector3(245.5, 0, -234.5),
        new THREE.Vector3(245.5, 0, 245.5),
        new THREE.Vector3(-234.5, 0, 245.5),
      ],
      // East-West Central Avenue Loop
      [
        new THREE.Vector3(-354.5, 0, 5.5),
        new THREE.Vector3(354.5, 0, 5.5),
        new THREE.Vector3(354.5, 0, -114.5),
        new THREE.Vector3(-354.5, 0, -114.5),
      ],
      // North-South Harbor & Park Loop
      [
        new THREE.Vector3(5.5, 0, -354.5),
        new THREE.Vector3(5.5, 0, 354.5),
        new THREE.Vector3(125.5, 0, 354.5),
        new THREE.Vector3(125.5, 0, -354.5),
      ],
    ];

    const palette = [
      0x3b82f6, 0xf8fafc, 0x10b981, 0xf59e0b, 0x8b5cf6, 0x64748b, 0x06b6d4, 0xec4899,
    ];

    let colorIdx = 0;
    for (const loop of loops) {
      const carsOnLoop = 4;
      for (let i = 0; i < carsOnLoop; i++) {
        const startIdx = i % loop.length;
        const nextIdx = (startIdx + 1) % loop.length;
        const frac = ((i * 0.37) % 0.7) + 0.15;
        const startPos = new THREE.Vector3().lerpVectors(loop[startIdx], loop[nextIdx], frac);
        const dir = new THREE.Vector3().subVectors(loop[nextIdx], loop[startIdx]);
        const yaw = Math.atan2(dir.x, dir.z);

        const car = this._createTrafficCar(
          palette[colorIdx % palette.length],
          loop,
          nextIdx,
          startPos,
          yaw,
          11 + (colorIdx % 4) * 1.6
        );
        colorIdx++;
        this.cars.push(car);
      }
    }
  }

  _createTrafficCar(colorHex, waypoints, currentIndex, position, yaw, cruiseSpeed) {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      metalness: 0.45,
      roughness: 0.35,
    });
    const cabinMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      metalness: 0.8,
      roughness: 0.15,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x151518, roughness: 0.85 });
    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3cc,
      emissiveIntensity: 0.25,
    });
    const tlMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xff2233,
      emissiveIntensity: 0.7,
    });
    this._headlightMats.push(hlMat);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.62, 4.15), bodyMat);
    chassis.position.set(0, 0.62, 0);
    chassis.castShadow = true;
    group.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.56, 2.0), cabinMat);
    cabin.position.set(0, 1.18, -0.12);
    cabin.castShadow = true;
    group.add(cabin);

    const hl = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.08), hlMat);
    hl.position.set(0, 0.68, 2.08);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.08), tlMat);
    tl.position.set(0, 0.68, -2.08);
    group.add(tl);

    const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
    wGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.92, 1.25],
      [0.92, 1.25],
      [-0.92, -1.25],
      [0.92, -1.25],
    ]) {
      const wheel = new THREE.Mesh(wGeo, wheelMat);
      wheel.position.set(wx, 0.34, wz);
      group.add(wheel);
    }

    group.position.copy(position);
    group.rotation.y = yaw;
    this.scene.add(group);

    return {
      mesh: group,
      waypoints,
      currentIndex,
      position: group.position,
      yaw,
      cruiseSpeed,
      currentSpeed: cruiseSpeed,
      turnSpeed: 4.5,
      sensorLength: 13.5,
      forward: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)),
    };
  }

  setNightMode(isNight) {
    const val = isNight ? 2.4 : 0.25;
    for (const mat of this._headlightMats) {
      mat.emissiveIntensity = val;
    }
  }

  update(dt, playerPos) {
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      car.forward.set(Math.sin(car.yaw), 0, Math.cos(car.yaw));

      // Raycast-style forward obstacle check against player & other traffic cars
      let blocked = this._isObstacleAhead(car, playerPos, 2.8);
      if (!blocked) {
        for (let j = 0; j < this.cars.length; j++) {
          if (i === j) continue;
          if (this._isObstacleAhead(car, this.cars[j].position, 2.4)) {
            blocked = true;
            break;
          }
        }
      }

      const targetSpeed = blocked ? 0 : car.cruiseSpeed;
      car.currentSpeed += (targetSpeed - car.currentSpeed) * Math.min(1, dt * (blocked ? 7.5 : 3.2));

      // Steer smoothly toward current waypoint
      const target = car.waypoints[car.currentIndex];
      const dx = target.x - car.position.x;
      const dz = target.z - car.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.1) {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - car.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        car.yaw += diff * Math.min(1, car.turnSpeed * dt);
      }

      car.position.x += Math.sin(car.yaw) * car.currentSpeed * dt;
      car.position.z += Math.cos(car.yaw) * car.currentSpeed * dt;
      car.mesh.rotation.y = car.yaw;

      if (dist < 4.5) {
        car.currentIndex = (car.currentIndex + 1) % car.waypoints.length;
      }
    }
  }

  _isObstacleAhead(car, obstaclePos, laneHalfWidth) {
    const dx = obstaclePos.x - car.position.x;
    const dz = obstaclePos.z - car.position.z;
    const distSq = dx * dx + dz * dz;
    if (distSq > car.sensorLength * car.sensorLength) return false;

    const forwardDist = dx * car.forward.x + dz * car.forward.z;
    if (forwardDist <= 1.2 || forwardDist > car.sensorLength) return false;

    const lateralDist = Math.abs(dx * -car.forward.z + dz * car.forward.x);
    return lateralDist < laneHalfWidth;
  }
}
