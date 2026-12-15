/**
 * Top-down rotating HUD radar minimap modeled after Minimap.cs (rotateWithPlayer = true).
 */
export class Minimap {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = world;
    this.rotateWithPlayer = true;
    this.rangeMeters = 190; // visible radius in meters
  }

  update(car, trafficCars, checkpointPos) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = w * 0.48;
    const scale = radius / this.rangeMeters;

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    // Circular radar clip
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Background fill
    ctx.fillStyle = 'rgba(11, 17, 29, 0.88)';
    ctx.fillRect(0, 0, w, h);

    // Transform into player-centered, heading-up space
    // Player forward is (+sin(yaw), +cos(yaw)); we want player forward to point UP (-Y on canvas).
    // If world point relative to player is (dx, dz):
    // forwardDist = dx*sin(yaw) + dz*cos(yaw)  -> canvasY = -forwardDist * scale
    // rightDist   = -dx*cos(yaw) + dz*sin(yaw) -> canvasX = +rightDist * scale
    const sinY = Math.sin(car.yaw);
    const cosY = Math.cos(car.yaw);
    const px = car.position.x;
    const pz = car.position.z;

    const toRadar = (wx, wz) => {
      const dx = wx - px;
      const dz = wz - pz;
      if (this.rotateWithPlayer) {
        const right = -dx * cosY + dz * sinY;
        const fwd = dx * sinY + dz * cosY;
        return [cx + right * scale, cy - fwd * scale];
      }
      return [cx + dx * scale, cy + dz * scale];
    };

    // Draw road grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = Math.max(2, this.world.roadWidth * scale);
    ctx.lineCap = 'square';

    const bound = 372;
    for (const c of this.world.roadCoords) {
      const [x1, y1] = toRadar(c, -bound);
      const [x2, y2] = toRadar(c, bound);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const [x3, y3] = toRadar(-bound, c);
      const [x4, y4] = toRadar(bound, c);
      ctx.beginPath();
      ctx.moveTo(x3, y3);
      ctx.lineTo(x4, y4);
      ctx.stroke();
    }

    // Draw nearby buildings
    ctx.fillStyle = 'rgba(71, 85, 105, 0.58)';
    const buildings = this.world.minimapBuildings;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const bx = (b.minX + b.maxX) * 0.5;
      const bz = (b.minZ + b.maxZ) * 0.5;
      if (Math.abs(bx - px) > this.rangeMeters + 40 || Math.abs(bz - pz) > this.rangeMeters + 40) {
        continue;
      }
      const p1 = toRadar(b.minX, b.minZ);
      const p2 = toRadar(b.maxX, b.minZ);
      const p3 = toRadar(b.maxX, b.maxZ);
      const p4 = toRadar(b.minX, b.maxZ);
      ctx.beginPath();
      ctx.moveTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.lineTo(p3[0], p3[1]);
      ctx.lineTo(p4[0], p4[1]);
      ctx.closePath();
      ctx.fill();
    }

    // Draw AI traffic vehicles
    ctx.fillStyle = '#fbbf24';
    for (let i = 0; i < trafficCars.length; i++) {
      const t = trafficCars[i];
      const [tx, ty] = toRadar(t.position.x, t.position.z);
      ctx.beginPath();
      ctx.arc(tx, ty, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw active checkpoint marker (clamped to radar edge if out of range)
    if (checkpointPos) {
      let [tx, ty] = toRadar(checkpointPos.x, checkpointPos.z);
      const vx = tx - cx;
      const vy = ty - cy;
      const dist = Math.hypot(vx, vy);
      const maxR = radius - 9;
      if (dist > maxR) {
        tx = cx + (vx / dist) * maxR;
        ty = cy + (vy / dist) * maxR;
      }

      ctx.fillStyle = '#00f5d4';
      ctx.shadowColor = '#00f5d4';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(tx, ty, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(tx, ty, 8.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw player directional arrow at center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#f43f5e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Subtle North indicator around rim
    const [nx, ny] = toRadar(px, pz + 1000);
    const nvx = nx - cx;
    const nvy = ny - cy;
    const nd = Math.hypot(nvx, nvy) || 1;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', cx + (nvx / nd) * (radius - 11), cy + (nvy / nd) * (radius - 11));

    ctx.restore();

    // Crisp outer radar ring
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}
