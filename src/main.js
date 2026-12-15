import * as THREE from 'three';
import { CarController } from './vehicle/CarController.js';
import { CarAudio } from './vehicle/CarAudio.js';
import { SkidMarks } from './vehicle/SkidMarks.js';
import { CityWorld } from './world/CityWorld.js';
import { ChunkStreamer } from './world/ChunkStreamer.js';
import { DayNightCycle } from './world/DayNightCycle.js';
import { TrafficManager } from './world/TrafficAI.js';
import { CheckpointSystem } from './gameplay/CheckpointSystem.js';
import { DriftScorer } from './gameplay/DriftScorer.js';
import { RaceManager } from './gameplay/RaceManager.js';
import { Minimap } from './ui/Minimap.js';
import { SpeedometerHUD } from './ui/SpeedometerHUD.js';
import { PhotoMode } from './ui/PhotoMode.js';

// 1. Renderer & Scene Setup
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true, // Enables Photo Mode PNG capture
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.25, 1100);

// 2. Instantiate Game Systems (mirroring Unity starter pack architecture)
const world = new CityWorld(scene);
const chunkStreamer = new ChunkStreamer(world.chunks, 430, 510);
const dayNight = new DayNightCycle(scene);
const traffic = new TrafficManager(scene);

const car = new CarController(scene);
car.reset(0, -14, 0); // Facing straight down central boulevard toward Arch & Checkpoint #1

const carAudio = new CarAudio();
const skidMarks = new SkidMarks(scene);
const checkpoints = new CheckpointSystem(scene);
const driftScorer = new DriftScorer();
const raceManager = new RaceManager();
const minimap = new Minimap(document.getElementById('minimap-canvas'), world);
const hud = new SpeedometerHUD();

// Wire night-lights toggle across car headlights, traffic, and city skyline
const applyNightState = (isNight) => {
  car.setHeadlights(isNight);
  world.setNightMode(isNight);
  traffic.setNightMode(isNight);
};
dayNight.onNightStateChanged = applyNightState;
applyNightState(dayNight.nightActive);

// Wire gameplay events -> RaceManager -> Audio & HUD toasts
checkpoints.onCheckpointCleared = (count) => {
  raceManager.handleCheckpoint(count);
  carAudio.playCheckpoint();
};

driftScorer.onDriftBanked = (points) => {
  raceManager.handleDriftBanked(points);
  carAudio.playDriftBank();
};

raceManager.onScoreEvent = ({ amount, label }) => {
  const accent = label.includes('DRIFT') ? 'amber' : 'cyan';
  hud.showToast(`+${amount} ${label}`, accent);
};

car.onCollision = (impact) => {
  carAudio.playCollision(impact);
};

// 3. Photo Mode
const drivingHudEl = document.getElementById('driving-hud');
const photoHudEl = document.getElementById('photo-hud');
const photoTimeSlider = document.getElementById('photo-time-slider');
const photoFovSlider = document.getElementById('photo-fov-slider');

const photoMode = new PhotoMode(camera, canvas, (isActive) => {
  drivingHudEl.classList.toggle('hidden', isActive);
  photoHudEl.classList.toggle('hidden', !isActive);
  if (isActive) {
    photoTimeSlider.value = dayNight.timeOfDay.toFixed(1);
    photoFovSlider.value = Math.round(camera.fov);
  }
});

photoTimeSlider.addEventListener('input', () => {
  dayNight.setTime(parseFloat(photoTimeSlider.value));
  dayNight.applyLighting(car.position);
});

photoFovSlider.addEventListener('input', () => {
  camera.fov = parseFloat(photoFovSlider.value);
  camera.updateProjectionMatrix();
});

document.getElementById('btn-photo-capture').addEventListener('click', () => {
  renderer.render(scene, camera);
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `open-world-car-${Date.now()}.png`;
  link.href = dataUrl;
  link.click();
});

document.getElementById('btn-photo-exit').addEventListener('click', () => {
  if (photoMode.active) photoMode.toggle();
});

// 4. Camera Modes (Chase / Hood / Wide)
const cameraModes = [
  { name: 'CHASE CAM', dist: 8.6, height: 3.55, lookAhead: 9.0, baseFov: 64 },
  { name: 'HOOD CAM', dist: -0.75, height: 1.48, lookAhead: 24.0, baseFov: 70 },
  { name: 'WIDE CAM', dist: 12.8, height: 5.8, lookAhead: 12.0, baseFov: 60 },
];
let cameraModeIdx = 0;
const camPosSmoothed = new THREE.Vector3(0, 4.5, -24);
const camLookSmoothed = new THREE.Vector3(0, 1.2, 0);

function updateCamera(dt) {
  const mode = cameraModes[cameraModeIdx];
  const sinY = Math.sin(car.yaw);
  const cosY = Math.cos(car.yaw);

  if (cameraModeIdx === 1) {
    // Hood camera snaps crisply to vehicle frame
    camera.position.set(
      car.position.x + sinY * 0.55,
      1.46,
      car.position.z + cosY * 0.55
    );
    camera.lookAt(
      car.position.x + sinY * 26,
      1.25,
      car.position.z + cosY * 26
    );
  } else {
    // Dynamic chase cam swings gently with lateral drift velocity
    const speedNorm = Math.min(1, car.speedKmh / car.topSpeedKmh);
    const dynamicDist = mode.dist + speedNorm * 1.4 + (car.nitroActive ? 0.9 : 0);

    const desiredPos = new THREE.Vector3(
      car.position.x - sinY * dynamicDist - car.velocity.x * 0.045,
      mode.height + speedNorm * 0.35,
      car.position.z - cosY * dynamicDist - car.velocity.z * 0.045
    );
    const desiredLook = new THREE.Vector3(
      car.position.x + sinY * mode.lookAhead,
      1.35,
      car.position.z + cosY * mode.lookAhead
    );

    const followAlpha = 1 - Math.exp(-8.5 * dt);
    const lookAlpha = 1 - Math.exp(-12.0 * dt);
    camPosSmoothed.lerp(desiredPos, followAlpha);
    camLookSmoothed.lerp(desiredLook, lookAlpha);

    camera.position.copy(camPosSmoothed);
    camera.lookAt(camLookSmoothed);
  }

  // Speed-reactive dynamic FOV
  const speedFrac = Math.min(1, car.speedKmh / car.topSpeedKmh);
  const targetFov = mode.baseFov + speedFrac * 13 + (car.nitroActive ? 6 : 0);
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-6 * dt));
    camera.updateProjectionMatrix();
  }
}

// 5. Input Handling & Welcome Overlay
const keysDown = new Set();
const startOverlay = document.getElementById('start-overlay');
let gameStarted = false;

function dismissStartOverlay() {
  if (!gameStarted) {
    gameStarted = true;
    startOverlay.classList.add('fade-out');
    carAudio.init();
  }
}

document.getElementById('btn-start').addEventListener('click', dismissStartOverlay);

// Paint selector buttons
document.querySelectorAll('.paint-swatch').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.paint-swatch').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    car.setPaintColor(parseInt(btn.dataset.color, 16));
  });
});

// Top HUD action pills
document.getElementById('btn-time-cycle').addEventListener('click', () => {
  dayNight.cyclePreset();
  dayNight.applyLighting(car.position);
  hud.showToast(`TIME: ${dayNight.getFormattedTime()}`, 'cyan');
});

document.getElementById('btn-cam-cycle').addEventListener('click', () => {
  cameraModeIdx = (cameraModeIdx + 1) % cameraModes.length;
  hud.showToast(cameraModes[cameraModeIdx].name, 'cyan');
});

document.getElementById('btn-photo-open').addEventListener('click', () => {
  dismissStartOverlay();
  photoMode.toggle();
});

const muteBtn = document.getElementById('btn-mute');
muteBtn.addEventListener('click', () => {
  carAudio.init();
  const muted = carAudio.toggleMute();
  muteBtn.textContent = muted ? 'AUDIO OFF' : 'AUDIO ON';
});

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  keysDown.add(e.code);

  // Auto-start if player immediately presses drive keys
  if (!gameStarted && ['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'Space', 'Enter'].includes(e.code)) {
    dismissStartOverlay();
  }

  if (e.repeat) return;

  if (e.code === 'KeyP') {
    dismissStartOverlay();
    photoMode.toggle();
  } else if (e.code === 'KeyC' && !photoMode.active) {
    cameraModeIdx = (cameraModeIdx + 1) % cameraModes.length;
    hud.showToast(cameraModes[cameraModeIdx].name, 'cyan');
  } else if (e.code === 'KeyT') {
    dayNight.cyclePreset();
    dayNight.applyLighting(car.position);
    hud.showToast(`TIME: ${dayNight.getFormattedTime()}`, 'cyan');
  } else if (e.code === 'KeyR' && !photoMode.active) {
    car.reset(0, -14, 0);
    hud.showToast('VEHICLE RESET', 'amber');
  } else if (e.code === 'KeyM') {
    carAudio.init();
    const muted = carAudio.toggleMute();
    muteBtn.textContent = muted ? 'AUDIO OFF' : 'AUDIO ON';
    hud.showToast(muted ? 'AUDIO MUTED' : 'AUDIO ENABLED', 'cyan');
  }
});

window.addEventListener('keyup', (e) => {
  keysDown.delete(e.code);
});

window.addEventListener('blur', () => {
  keysDown.clear();
});

function syncCarInput() {
  let throttle = 0;
  if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) throttle += 1;
  if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) throttle -= 1;

  let steer = 0;
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) steer -= 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) steer += 1;

  car.input.throttle = throttle;
  car.input.steer = steer;
  car.input.handbrake = keysDown.has('Space');
  car.input.boost = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');
}

// 6. Responsive Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// 7. Main Game Loop
let lastTime = performance.now();
let elapsedSim = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const unscaledDt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  if (photoMode.active) {
    // Simulation frozen (Time.timeScale = 0), only free-fly photo camera updates
    photoMode.update(unscaledDt);
    carAudio.update(car, unscaledDt, true);
  } else {
    elapsedSim += unscaledDt;
    syncCarInput();

    chunkStreamer.update(car.position);
    traffic.update(unscaledDt, car.position);
    car.update(unscaledDt, chunkStreamer.activeColliders, traffic.cars, world.worldHalfSize);
    skidMarks.update(car, unscaledDt);
    dayNight.update(unscaledDt, car.position);
    checkpoints.update(car.position, unscaledDt, elapsedSim);
    driftScorer.update(car, unscaledDt);
    carAudio.update(car, unscaledDt, false);

    updateCamera(unscaledDt);
    minimap.update(car, traffic.cars, checkpoints.activePosition);
    hud.update({
      car,
      raceManager,
      driftScorer,
      dayNight,
      chunkStreamer,
      checkpointPos: checkpoints.activePosition,
      cameraLabel: cameraModes[cameraModeIdx].name,
    });
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
