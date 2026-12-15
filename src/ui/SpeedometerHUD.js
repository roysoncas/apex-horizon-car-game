/**
 * Speedometer, RPM bar, Gear, Score/Best, Drift popup, Checkpoint distance, and Toasts.
 * Modeled after SpeedometerHUD.cs.
 */
export class SpeedometerHUD {
  constructor() {
    this.elSpeed = document.getElementById('hud-speed');
    this.elGear = document.getElementById('hud-gear');
    this.elRpmFill = document.getElementById('hud-rpm-fill');
    this.elScore = document.getElementById('hud-score');
    this.elBest = document.getElementById('hud-best');
    this.elCheckpoints = document.getElementById('hud-checkpoints');
    this.elDistrict = document.getElementById('hud-district');
    this.elChunks = document.getElementById('hud-chunks');
    this.elTime = document.getElementById('hud-time');
    this.elCheckpointDist = document.getElementById('hud-cp-dist');
    this.elDriftBox = document.getElementById('hud-drift-box');
    this.elDriftScore = document.getElementById('hud-drift-score');
    this.elDriftMult = document.getElementById('hud-drift-mult');
    this.elToastContainer = document.getElementById('hud-toasts');
    this.elCameraMode = document.getElementById('hud-camera-mode');
  }

  update({ car, raceManager, driftScorer, dayNight, chunkStreamer, checkpointPos, cameraLabel }) {
    if (car) {
      this.elSpeed.textContent = String(Math.round(car.speedKmh));
      this.elGear.textContent = car.currentGear === 0 ? 'R' : `G${car.currentGear}`;

      const rpmPct = Math.round(car.normalizedRpm * 100);
      this.elRpmFill.style.width = `${rpmPct}%`;
      this.elRpmFill.classList.toggle('redline', car.normalizedRpm > 0.82);
      this.elRpmFill.classList.toggle('nitro', car.nitroActive);
    }

    if (raceManager) {
      this.elScore.textContent = raceManager.totalScore.toLocaleString();
      this.elBest.textContent = raceManager.bestScore.toLocaleString();
      this.elCheckpoints.textContent = String(raceManager.checkpointsCleared);
    }

    if (chunkStreamer) {
      this.elDistrict.textContent = chunkStreamer.currentDistrict;
      this.elChunks.textContent = `${chunkStreamer.loadedChunkNames.length}/4 CHUNKS`;
    }

    if (dayNight) {
      this.elTime.textContent = `${dayNight.getFormattedTime()} ${dayNight.nightActive ? 'NIGHT' : 'DAY'}`;
    }

    if (car && checkpointPos) {
      const dist = Math.round(Math.hypot(car.position.x - checkpointPos.x, car.position.z - checkpointPos.z));
      this.elCheckpointDist.textContent = `${dist}m`;
    }

    if (driftScorer) {
      const active = driftScorer.activeDriftScore >= 10;
      this.elDriftBox.classList.toggle('visible', active);
      if (active) {
        this.elDriftScore.textContent = `+${Math.round(driftScorer.activeDriftScore)}`;
        this.elDriftMult.textContent = `${driftScorer.multiplier}x DRIFT`;
      }
    }

    if (cameraLabel && this.elCameraMode) {
      this.elCameraMode.textContent = cameraLabel;
    }
  }

  showToast(text, accent = 'cyan') {
    const toast = document.createElement('div');
    toast.className = `hud-toast toast-${accent}`;
    toast.textContent = text;
    this.elToastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 350);
    }, 2000);
  }
}
