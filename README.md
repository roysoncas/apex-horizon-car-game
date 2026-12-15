# Apex Horizon — Open World Car Game (Three.js WebGL)

A 3D open-world driving game built with **Three.js** and **WebGL**, ported from a Unity 6 URP starter architecture into a zero-build, instant-play browser game.

## Features
- **Arcade-Sim Vehicle Physics:** Speed-sensitive steering, handbrake drift grip interpolation, suspension roll & pitch (`AntiRollBar`), working brake/reverse/night headlights, and smooth wall/traffic collisions.
- **Procedural Audio & Tire Effects:** Web Audio RPM-pitched engine synthesizer, drift tire screech, checkpoint/drift chimes, asphalt skidmarks, and tire smoke particles.
- **Streaming Open-World City:** 4 distinct city districts (`Downtown Core`, `Neon Plaza`, `Sunset Park`, `Harbor District`) with distance-based chunk streaming.
- **Living City Systems:** Waypoint-following Traffic AI with forward yielding, dynamic Golden-Hour to Midnight Day/Night cycle, 12-checkpoint circuit, live drift combo scorer, rotating radar minimap, and free-fly Photo Mode with PNG capture.

## Controls
- **W / S** or **Up / Down**: Throttle / Brake & Reverse
- **A / D** or **Left / Right**: Steer
- **Space**: Handbrake Drift
- **Shift**: Nitro Boost
- **P**: Photo Mode (`WASD` fly, `Q/E` vertical, mouse drag look, PNG capture)
- **C**: Switch Camera (`Chase` / `Hood` / `Wide`)
- **T**: Cycle Time of Day
- **R**: Reset Vehicle
- **M**: Mute / Unmute Audio

## Run Locally
```bash
node server.js
```
Then open `http://localhost:4173`.
