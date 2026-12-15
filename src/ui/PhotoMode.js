import * as THREE from 'three';

/**
 * Interactive free-fly Photo Mode modeled after PhotoMode.cs.
 * Press P to freeze world time (timeScale = 0), fly with WASD + Q/E, drag to look,
 * and capture crisp PNG snapshots directly from WebGL.
 */
export class PhotoMode {
  constructor(camera, domElement, onToggle) {
    this.camera = camera;
    this.domElement = domElement;
    this.onToggle = onToggle;

    this.active = false;
    this.moveSpeed = 16;
    this.lookSensitivity = 0.0042;
    this.yaw = 0;
    this.pitch = 0;
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;

    this.keys = new Set();
    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (e.button === 0 || e.button === 2) {
        this.dragging = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      }
    });

    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active || !this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      this.yaw -= dx * this.lookSensitivity;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - dy * this.lookSensitivity,
        -Math.PI * 0.44,
        Math.PI * 0.44
      );
    });

    this.domElement.addEventListener('contextmenu', (e) => {
      if (this.active) e.preventDefault();
    });
  }

  toggle() {
    this.active = !this.active;
    if (this.active) {
      // Extract current yaw/pitch from active camera
      const euler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.yaw = euler.y;
      this.pitch = euler.x;
    } else {
      this.dragging = false;
    }
    if (this.onToggle) this.onToggle(this.active);
    return this.active;
  }

  update(unscaledDt) {
    if (!this.active) return;

    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0);

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0);

    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
      ? this.moveSpeed * 2.4
      : this.moveSpeed;
    const step = speed * Math.min(unscaledDt, 0.05);

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.camera.position.addScaledVector(forward, step);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.camera.position.addScaledVector(forward, -step);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.camera.position.addScaledVector(right, step);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.camera.position.addScaledVector(right, -step);
    if (this.keys.has('KeyE') || this.keys.has('Space')) this.camera.position.addScaledVector(up, step);
    if (this.keys.has('KeyQ') || this.keys.has('ControlLeft')) this.camera.position.addScaledVector(up, -step);

    // Keep camera above asphalt
    if (this.camera.position.y < 0.6) this.camera.position.y = 0.6;
  }
}
