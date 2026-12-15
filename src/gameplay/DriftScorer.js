/**
 * Continuous drift scoring & multiplier system modeled after DriftScorer.cs.
 * Earns 120 pts/sec while drifting and banks scores >= 25 pts on recovery.
 */
export class DriftScorer {
  constructor() {
    this.pointsPerSecond = 120;
    this.activeDriftScore = 0;
    this.driftDuration = 0;
    this.multiplier = 1;
    this.graceTimer = 0;
    this.onDriftBanked = null;
  }

  update(car, dt) {
    if (car.isDrifting) {
      this.graceTimer = 0.45; // brief grace period for smooth S-curve transitions
      this.driftDuration += dt;
      this.multiplier =
        this.driftDuration > 5 ? 3 : this.driftDuration > 2.5 ? 2 : this.driftDuration > 1.0 ? 1.5 : 1;
      const speedBonus = 0.75 + Math.min(1.0, car.speedKmh / 140) * 0.75;
      this.activeDriftScore += this.pointsPerSecond * this.multiplier * speedBonus * dt;
    } else if (this.activeDriftScore > 0) {
      this.graceTimer -= dt;
      if (this.graceTimer <= 0) {
        if (this.activeDriftScore >= 25) {
          const banked = Math.round(this.activeDriftScore);
          if (this.onDriftBanked) this.onDriftBanked(banked);
        }
        this.activeDriftScore = 0;
        this.driftDuration = 0;
        this.multiplier = 1;
      }
    }
  }
}
