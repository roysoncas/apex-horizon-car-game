/**
 * Procedural Web Audio engine + tire screech + UI sound synthesizer.
 * Modeled after CarAudio.cs (pitch interpolating minPitch 0.75 -> maxPitch 2.15 by NormalizedRpm).
 */
export class CarAudio {
  constructor() {
    this.minPitch = 0.75;
    this.maxPitch = 2.15;
    this.currentPitch = this.minPitch;
    this.muted = false;
    this.initialized = false;

    this.ctx = null;
    this.masterGain = null;
    this.engineGain = null;
    this.oscMain = null;
    this.oscSub = null;
    this.engineFilter = null;
    this.screechGain = null;
    this.screechFilter = null;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.35;
    this.masterGain.connect(this.ctx.destination);

    // Dual-oscillator sport exhaust engine synth
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 340;
    this.engineFilter.Q.value = 2.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.14;

    this.oscMain = this.ctx.createOscillator();
    this.oscMain.type = 'sawtooth';
    this.oscMain.frequency.value = 58;

    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'triangle';
    this.oscSub.frequency.value = 29;

    this.oscMain.connect(this.engineFilter);
    this.oscSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.oscMain.start();
    this.oscSub.start();

    // Filtered noise for tire screech during drifts
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = this.ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;
    whiteNoise.loop = true;

    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1450;
    this.screechFilter.Q.value = 4.5;

    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0.0;

    whiteNoise.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.masterGain);
    whiteNoise.start();

    this.initialized = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.35, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  update(car, dt, paused = false) {
    if (!this.initialized || !this.ctx) return;

    const now = this.ctx.currentTime;
    if (paused) {
      this.engineGain.gain.setTargetAtTime(0.01, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    // Mirror CarAudio.cs: targetPitch = Lerp(minPitch, maxPitch, car.NormalizedRpm)
    const targetPitch =
      this.minPitch + (this.maxPitch - this.minPitch) * car.normalizedRpm + (car.nitroActive ? 0.25 : 0);
    this.currentPitch += (targetPitch - this.currentPitch) * Math.min(1, dt * 6);

    const baseFreq = 66 * this.currentPitch;
    this.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.03);

    // Open exhaust filter with throttle & speed
    const filterFreq = 260 + car.normalizedRpm * 780 + (car.input.throttle > 0 ? 220 : 0);
    this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.05);

    const targetVol = 0.12 + (car.input.throttle !== 0 ? 0.11 : 0) + (car.speedKmh / 210) * 0.08;
    this.engineGain.gain.setTargetAtTime(targetVol, now, 0.05);

    // Tire screech proportional to lateral slip & drifting
    const slipIntensity = car.isDrifting
      ? Math.min(1, 0.45 + car.lateralSlip / 14)
      : car.lateralSlip > 3.2 && car.speedKmh > 25
        ? Math.min(0.6, (car.lateralSlip - 3.2) / 10)
        : 0;
    this.screechGain.gain.setTargetAtTime(slipIntensity * 0.16, now, 0.04);
    this.screechFilter.frequency.setTargetAtTime(1250 + slipIntensity * 550, now, 0.06);
  }

  playCheckpoint() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 880.0]; // D5 -> A5 bright chime
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.24, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.36);
    });
  }

  playDriftBank() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25]; // A major triad
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.045 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.3);
    });
  }

  playCollision(impactSpeed) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const strength = Math.min(1, impactSpeed / 24);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    gain.gain.setValueAtTime(0.32 * strength, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }
}
