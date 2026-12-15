import * as THREE from 'three';

/**
 * Dynamic Day/Night lighting, sky gradient, stars, and automatic night lights.
 * Modeled after DayNightCycle.cs (starts at 17.5 golden hour, dayLengthMinutes = 6).
 */
export class DayNightCycle {
  constructor(scene) {
    this.scene = scene;
    this.timeOfDay = 17.5; // Golden hour sunset (exact default from DayNightCycle.cs)
    this.dayLengthMinutes = 6.0;
    this.nightActive = false;
    this.onNightStateChanged = null;

    // Directional Sun / Moon light
    this.sunLight = new THREE.DirectionalLight(0xffb470, 1.8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Ambient hemisphere light
    this.hemiLight = new THREE.HemisphereLight(0x88b4ff, 0x262936, 0.75);
    this.scene.add(this.hemiLight);

    // Visible Sun disc in sky
    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(22, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffe6a3, fog: false })
    );
    this.scene.add(this.sunDisc);

    // Starfield dome for night sky
    const starPositions = [];
    for (let i = 0; i < 650; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      const r = 680;
      starPositions.push(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xe2eeff,
      size: 2.2,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.stars);

    // Fog & sky colors
    this.skyColor = new THREE.Color();
    this.scene.background = this.skyColor;
    this.scene.fog = new THREE.FogExp2(0x1f2638, 0.0022);

    this._presets = [17.5, 22.5, 6.2, 12.5];
    this._presetIdx = 0;

    // Color stops
    this._nightSky = new THREE.Color(0x090d1a);
    this._sunsetSky = new THREE.Color(0xd96b43);
    this._daySky = new THREE.Color(0x63a4e8);
    this._sunNoon = new THREE.Color(0xfff6e5);
    this._sunWarm = new THREE.Color(0xff8c42);
    this._moonCol = new THREE.Color(0x7ca2e8);

    this.applyLighting(new THREE.Vector3());
  }

  cyclePreset() {
    this._presetIdx = (this._presetIdx + 1) % this._presets.length;
    this.timeOfDay = this._presets[this._presetIdx];
  }

  setTime(hours) {
    this.timeOfDay = ((hours % 24) + 24) % 24;
  }

  getFormattedTime() {
    const h = Math.floor(this.timeOfDay);
    const m = Math.floor((this.timeOfDay - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  update(dt, playerPos) {
    if (this.dayLengthMinutes > 0) {
      this.timeOfDay = (this.timeOfDay + (24 / (this.dayLengthMinutes * 60)) * dt) % 24;
    }
    this.applyLighting(playerPos);
  }

  applyLighting(playerPos) {
    // Sun elevation angle (-90° at midnight, 0° at 6am, +90° at noon, 180° at 6pm)
    const sunAngleRad = ((this.timeOfDay / 24) * Math.PI * 2) - Math.PI * 0.5;
    const elevation = Math.sin(sunAngleRad); // -1..+1
    const horiz = Math.cos(sunAngleRad);

    const sunDir = new THREE.Vector3(horiz * 0.85, elevation, horiz * 0.52).normalize();

    // Keep shadow frustum centered around player for sharp shadows anywhere in the city
    const activeDir = elevation >= -0.05 ? sunDir : sunDir.clone().negate();
    this.sunLight.position.set(
      playerPos.x + activeDir.x * 110,
      Math.max(18, activeDir.y * 110),
      playerPos.z + activeDir.z * 110
    );
    this.sunLight.target.position.set(playerPos.x, 0, playerPos.z);
    this.sunLight.target.updateMatrixWorld();

    // Position sun disc & stars relative to player
    this.sunDisc.position.set(
      playerPos.x + sunDir.x * 640,
      sunDir.y * 640,
      playerPos.z + sunDir.z * 640
    );
    this.sunDisc.visible = elevation > -0.12;
    this.stars.position.set(playerPos.x, 0, playerPos.z);

    // Smooth atmospheric color interpolation
    if (elevation > 0.25) {
      const t = THREE.MathUtils.clamp((elevation - 0.25) / 0.5, 0, 1);
      this.skyColor.copy(this._sunsetSky).lerp(this._daySky, t);
      this.sunLight.color.copy(this._sunWarm).lerp(this._sunNoon, t);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.5, 2.2, t);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.65, 0.95, t);
      this.starMat.opacity = 0;
    } else if (elevation > -0.15) {
      // Dawn / Dusk Golden Hour transition
      const t = THREE.MathUtils.clamp((elevation + 0.15) / 0.4, 0, 1);
      this.skyColor.copy(this._nightSky).lerp(this._sunsetSky, t);
      this.sunLight.color.copy(this._moonCol).lerp(this._sunWarm, t);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.45, 1.5, t);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.35, 0.65, t);
      this.starMat.opacity = THREE.MathUtils.clamp(1 - t * 1.4, 0, 0.85);
    } else {
      // Deep Night
      this.skyColor.copy(this._nightSky);
      this.sunLight.color.copy(this._moonCol);
      this.sunLight.intensity = 0.42;
      this.hemiLight.intensity = 0.34;
      this.starMat.opacity = 0.9;
    }

    this.scene.fog.color.copy(this.skyColor);
    this.scene.fog.density = elevation < 0 ? 0.0024 : 0.0017;

    // Exact Unity threshold: enableNight = timeOfDay < 6.5 || timeOfDay > 18.0
    const enableNight = this.timeOfDay < 6.5 || this.timeOfDay > 18.0;
    if (enableNight !== this.nightActive) {
      this.nightActive = enableNight;
      if (this.onNightStateChanged) this.onNightStateChanged(this.nightActive);
    }
  }
}
