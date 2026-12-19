# Satorama

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-yellow.svg)
![Three.js](https://img.shields.io/badge/Three.js-v0.182-green.svg)
![Vite](https://img.shields.io/badge/Vite-v6-646CFF.svg)

**Real-time 3D satellite orbit visualizer in the browser.** Satorama renders Earth-orbiting constellations across LEO, MEO, GEO, and HEO regimes at 60 FPS using GPU instancing (`THREE.InstancedMesh`), off-main-thread Web Worker propagation, and SGP4/SDP4 orbital mechanics via `satellite.js`.

**[Live Demo](https://keendisregard.github.io/satorama/)**

![Satorama 3D Multi-Orbit View](docs/images/satorama-hero.png)

---

## Key Engineering Highlights

- **Tiered Off-Thread Propagation** — Background Web Worker (`src/workers/orbit-propagator.js`) runs fast two-body Keplerian mechanics (`src/workers/keplerian-propagator.js`) across bulk constellations while reserving full SGP4/SDP4 perturbations (`satellite.js`) for the actively selected target.
- **GPU-Instanced Rendering** — `SatelliteManager` (`src/components/satellite-manager.js`) and `LineOfSight` (`src/components/line-of-sight.js`) consolidate satellite and visibility-ray meshes into single `THREE.InstancedMesh` draw calls, supporting bundled CelesTrak catalogs (11,554 real satellites including 10,549 Starlink) and up to 50,000 synthetic satellites via the density slider.
- **Velocity Extrapolation & Double-Buffered Transfers** — Worker updates transfer `Float32Array` position/velocity buffers across threads; the render loop linearly extrapolates positions between physics ticks (`pos + vel * dtSim`) with adaptive worker tick intervals (10 Hz at 1x up to 60 Hz at high time warp).
- **Inertial TEME Frame + Sidereal Earth Rotation** — Satellites remain in the TEME inertial reference frame (axis-mapped to Three.js Y-up) while Earth and ground stations rotate underneath using IAU Greenwich Mean Sidereal Time (GMST).
- **On-Demand Orbital Analytics** — Clicking any object displays orbital period, altitude, inclination, eccentricity, and TLE epoch age, plus toggleable full-period orbit paths, fading trajectory trails, adaptive velocity-sampled ground tracks (`src/components/ground-track.js`), and ground-station line-of-sight checks.

![Satorama Object Analysis and Ground Track](docs/images/satorama-tracking.png)

---

## Architecture

```mermaid
flowchart TB
    subgraph Entry["Entry & UI"]
        HTML[index.html] --> Index[src/index.js]
        Index --> App[src/app.js]
    end

    subgraph MainThread["Main Thread (60 FPS Render Loop)"]
        App --> TC[TimeController]
        App --> CC[CameraController]
        App --> SM[SearchManager]
        App --> SatMgr[SatelliteManager InstancedMesh]
        App --> Earth[Earth GMST Rotation]
        App --> GS[GroundStation & LineOfSight]
        App --> GT[GroundTrack & SatelliteTrail]
    end

    subgraph Worker["Web Worker"]
        Prop[orbit-propagator.js] --> Kep[keplerian-propagator.js]
        Prop --> SatJS[satellite.js SGP4/SDP4]
    end

    App <-->|Transferable Float32Array positions + velocities| Prop

    subgraph Data["TLE Catalog & Synthetic Data"]
        Catalog[src/data/tle-catalog.json] --> Presets[tle-presets.js]
        Gen[tle-generator.js] --> App
        Presets --> App
    end
```

---

## Quick Start

### Prerequisites

- Node.js 20+
- npm 9+

### Run Locally

```bash
git clone https://github.com/KeenDisregard/satorama.git
cd satorama
npm install
npm run dev
```

Vite serves the application at `http://localhost:3000/satorama/`.

### Build for Production

```bash
npm run build
npm run preview
```

---

## Controls & Features

| Control / Feature | Behavior |
|-------------------|----------|
| **Camera** | Left-drag to orbit, right/middle-drag to pan, scroll to zoom, `R` to reset |
| **Selection** | Click any satellite or ground station (or use `Ctrl+F` search) to inspect orbital parameters and follow |
| **Time Warp** | Play/pause (`Space`), reverse (`-1x`, `-10x`), accelerate (`1x` to `1000x` MAX), or reset to current UTC |
| **Constellations** | Additive toggle presets for ISS, GPS, 100 Brightest, Starlink, Weather, and Space Stations |
| **Custom TLE** | Paste 2-line or 3-line TLE sets directly via the **ADD TLE** modal |
| **Orbit Filters** | Toggle visibility for `LEO` (cyan), `MEO` (yellow), `GEO` (magenta), and `HEO` (red) |
| **Layer Shortcuts** | `S` satellites, `G` ground stations, `O` orbit line, `L` line-of-sight, `+`/`-` speed, `Esc` deselect |

---

## Testing

```bash
npm run test:run      # Run unit & domain tests once (Vitest)
npm test              # Run Vitest in watch mode
npm run test:coverage # Generate coverage report
npm run test:e2e      # Run Playwright Chromium end-to-end tests
```

The Vitest suite verifies Keplerian orbital element extraction and energy conservation, SGP4 parity near epoch, spherical coordinate & line-of-sight geometry, synthetic/preset TLE parsing, time control, camera tracking, and search filtering.

---

## Model Scope, Limitations & Error Bounds

Satorama is designed for **real-time browser 3D visualization and orbital-mechanics exploration**—not operational conjunction assessment (CA/CDM screening), debris avoidance, or spacecraft commanding.

| Aspect | Implementation in Satorama | Practical Error / Scope Bound |
| :--- | :--- | :--- |
| **Bulk Propagation** | Closed-form two-body Keplerian (`src/workers/keplerian-propagator.js`, `μ = 398600.4418 km³/s²`) | Omits `J2`–`J4` perturbations, drag (`B*`), and third-body gravity (`~1–10 km/day` LEO drift; `< 1 km/day` MEO/GEO/HEO); selecting a satellite switches to SGP4 and can show a slight position snap |
| **Selected Target Propagation** | SGP4 / SDP4 via `satellite.js` (`src/workers/orbit-propagator.js`) | `~1 km` accuracy near TLE epoch, degrading `~1–3+ km/day` in LEO; does not model impulsive burns or unannounced maneuvers |
| **Frame & Time Scale** | TEME mapped to Three.js Y-up (`(x, z, -y)`), IAU 1982 GMST from UTC (`src/components/earth.js`) | Uses `UTC` instead of `UT1` (`<= 0.9 s` / `~0.42 km` equatorial offset), omits `TT` leap-second offsets, precession/nutation, and polar motion |
| **Earth & LOS Geometry** | Spherical globe `R = 6371 km` (`src/utils.js`, `src/components/ground-station.js`), `0.98 * R` ray clearance | Ignores WGS-84 flattening (`~21.4 km`), operational elevation masks (`>= 5°–10°`), atmospheric refraction, and terrain occlusion |
| **Interpolation & Scale** | Linear chord extrapolation (`pos + vel * dtSim`), `Float32Array` buffers, weekly CelesTrak JSON snapshot | `~0.3 km` chord sag at `1000x` LEO steps; `Float32` meter-scale quantization at GEO; static catalog ages up to 7 days between Sunday GitHub Actions refreshes |

See [docs/LIMITATIONS_AND_ERROR_BOUNDS.md](docs/LIMITATIONS_AND_ERROR_BOUNDS.md) for the full code-grounded specification, constants, and sampling bounds.

---

## Project Structure

```text
├── public/
│   └── assets/textures/          # NASA Blue Marble, topology, water, cloud maps
├── scripts/
│   └── fetch-celestrak.js        # Automated CelesTrak 3LE catalog refresh script
├── src/
│   ├── components/
│   │   ├── camera-controller.js  # Follow-target delta tracking and zoom/reset
│   │   ├── earth.js              # Textured Earth sphere and IAU GMST rotation
│   │   ├── ground-station.js     # Spaceport markers synced to Earth rotation
│   │   ├── ground-track.js       # Adaptive velocity-sampled surface ground track
│   │   ├── line-of-sight.js      # GPU-instanced ground-station visibility rays
│   │   ├── satellite-manager.js  # InstancedMesh batching and on-demand orbit lines
│   │   ├── satellite-trail.js    # Vertex-colored fading trajectory trail
│   │   ├── search-manager.js     # Satellite and ground station search
│   │   ├── time-controller.js    # Simulation clock and time-warp scaling
│   │   ├── toast.js              # Non-blocking status notifications
│   │   ├── tooltip.js            # Hover telemetry tooltips
│   │   └── walkthrough.js        # Interactive onboarding tour
│   ├── data/
│   │   ├── tle-catalog.json      # Bundled CelesTrak TLE catalog
│   │   ├── tle-generator.js      # Synthetic LEO/MEO/GEO/HEO TLE generator
│   │   └── tle-presets.js        # Preset constellation loader
│   ├── workers/
│   │   ├── keplerian-propagator.js
│   │   └── orbit-propagator.js   # Tiered Keplerian/SGP4 propagation worker
│   ├── app.js                    # Scene orchestration and WebGL render loop
│   ├── index.js                  # Entry point, DOM bindings, keyboard shortcuts
│   ├── styles.css                # Retro-industrial HUD stylesheet
│   └── utils.js                  # Coordinate transforms, LOS math, orbit colors
├── tests/                        # Vitest unit/domain specs and Playwright E2E tests
├── docs/
│   ├── images/                   # Application screenshots
│   └── LIMITATIONS_AND_ERROR_BOUNDS.md
└── index.html                    # Application shell
```

---

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, code conventions, and pull request guidelines.

---

## License

[MIT License](LICENSE) © 2025 Evan Driscoll
