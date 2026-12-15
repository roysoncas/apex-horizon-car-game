/**
 * Tracks total score, checkpoints cleared, and persistent BestScore in localStorage.
 * Modeled after RaceManager.cs ("OpenWorldCar_BestScore").
 */
export class RaceManager {
  constructor() {
    this.pointsPerCheckpoint = 250;
    this.bestScoreKey = 'OpenWorldCar_BestScore';
    this.totalScore = 0;
    this.checkpointsCleared = 0;
    this.bestScore = 0;

    try {
      const saved = localStorage.getItem(this.bestScoreKey);
      if (saved) this.bestScore = parseInt(saved, 10) || 0;
    } catch {
      this.bestScore = 0;
    }

    this.onScoreEvent = null;
  }

  handleCheckpoint(count) {
    this.checkpointsCleared = count;
    this.addScore(this.pointsPerCheckpoint, `CHECKPOINT #${count}`);
  }

  handleDriftBanked(points) {
    this.addScore(points, 'DRIFT BANKED');
  }

  addScore(amount, label = 'BONUS') {
    this.totalScore += amount;
    if (this.totalScore > this.bestScore) {
      this.bestScore = this.totalScore;
      try {
        localStorage.setItem(this.bestScoreKey, String(this.bestScore));
      } catch {
        // Ignore storage quota / privacy errors
      }
    }
    if (this.onScoreEvent) {
      this.onScoreEvent({ amount, label, total: this.totalScore, best: this.bestScore });
    }
  }
}
