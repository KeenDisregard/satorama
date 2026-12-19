# Model Scope, Limitations & Error Bounds

Satorama is built for **real-time browser 3D visualization and orbital-mechanics exploration**, not operational spaceflight safety, Conjunction Data Message (CDM) screening, or spacecraft commanding. This document records the exact mathematical models, reference-frame simplifications, and numerical bounds implemented in the codebase.

---

## 1. Orbital Propagation Tiers & Error Envelopes

Satorama balances visual smoothness across thousands of objects against propagation fidelity using a three-tier update path (`src/workers/orbit-propagator.js`, `src/workers/keplerian-propagator.js`, `src/app.js`):

| Tier | Scope | Algorithm & Constants | Perturbations Modeled | Primary Error / Drift Source |
| :--- | :--- | :--- | :--- | :--- |
| **Bulk Constellations** | All unselected satellites | Two-body `propagateKeplerian()` with `μ = 398600.4418 km³/s²`; Newton-Raphson Kepler solver (`<= 10` iterations, `1e-12` rad tolerance) | None (point-mass central gravity only) | Omits `J2`/`J3`/`J4` oblateness (nodal & apsidal precession), drag (`B*`), third-body Sun/Moon gravity, and solar radiation pressure (`~1–10 km/day` in LEO; `< 1 km/day` in MEO/GEO/HEO) |
| **Selected Target & On-Demand Analytics** | Active selected satellite, orbit line (`360` points), and ground track | `satellite.js` (`^6.0.2`) SGP4 / SDP4 | Secular & periodic `J2`–`J4`, atmospheric drag (`B*`), deep-space lunar/solar resonances | Inherent TLE/SGP4 accuracy (`~1 km` near epoch, growing roughly `1–3+ km/day` in LEO); cannot predict unmodeled impulsive maneuvers, station-keeping burns, or reentry fragmentation |
| **Inter-Tick Frame Extrapolation** | Main-thread `requestAnimationFrame` interpolation | Linear chord `pos + vel * dtSim` (`src/app.js`) | None (constant velocity between worker ticks) | Worker ticks scale from `10 Hz` (`1x`) to `60 Hz` (`16 ms` cap at `>= 100x`). At `1000x`, a `16.7 s` sim step over a curved `~7.7 km/s` LEO arc introduces `~0.3 km` outward chord sag. Reverse warp (`dtSim <= 0`) skips extrapolation |

### Observed Consequences in Runtime Behavior
- **Selection Position Shift:** Switching a satellite from bulk Keplerian propagation to `sgp4PriorityIndex` (`src/workers/orbit-propagator.js`) can produce a visible position jump proportional to TLE age and orbital perturbation strength; the UI displays an informational toast when this handoff occurs.
- **Worker Serialization Precision:** Position and velocity arrays transfer across threads as `Float32Array` (`24`-bit significand), introducing sub-meter to ~meter quantization at GEO radii (`~42,164 km`), which is sub-pixel at global visualization scale.
- **Thread Clock Coupling:** Main-thread `TimeController` and worker `simulationTime` resynchronize every `100 ms` (`|multiplier| > 10`) or `500 ms` (`<= 10`), bounding transient phase skew during rapid time-warp changes.

---

## 2. Reference Frames, Time Scales & Earth Geometry

| Domain | Current Implementation | Exact Simplification vs. Operational Astrodynamics |
| :--- | :--- | :--- |
| **Inertial Scene Frame** | TEME (True Equator, Mean Equinox) from `satellite.js`, mapped to Three.js Y-up via `(x, z, -y)` (`src/app.js`) | Bulk `extractOrbitalElements()` uses TLE Brouwer-mean `satrec` fields directly as two-body elements; no IAU-2006/2000A precession-nutation, frame bias, or polar motion (`xp`, `yp`) transforms to GCRF/ICRF or ITRF |
| **Earth Rotation & Time** | `Earth.calculateGMST()` (`src/components/earth.js`) implements the IAU 1982 GMST polynomial directly from JavaScript `Date` (UTC) | Uses `UTC` in place of `UT1` (`|UT1 - UTC| <= 0.9 s`, up to `~0.42 km` equatorial longitude offset), omits `TT`/`TAI` leap-second offsets, and omits Equation of the Equinoxes (`GAST - GMST`) |
| **Earth Shape & Altitude** | 3D globe, ground stations, and `latLonToVector3()` (`src/utils.js`) use a sphere of `R = 6371 km`; semi-major axis altitude readout (`src/app.js`) subtracts equatorial `6378.137 km` | Ignores WGS-84 oblateness (`~21.4 km` polar flattening). `GroundTrack` (`src/components/ground-track.js`) converts ECI to geodetic `(lat, lon)` via `satellite.eciToGeodetic()` and projects onto a `6371 + 50 km` spherical shell |
| **TLE Epoch Age Badge** | `updateSelectedInfo()` (`src/app.js`) compares simulation time against `new Date(epochYear, 0, 1)` + `epochdays - 1` | Health badge thresholds (`<= 7d`, `<= 30d`, `> 30d`) use local calendar midnight rather than `Date.UTC(...)` (up to `< 1 day` boundary offset depending on browser timezone), whereas `extractOrbitalElements()` uses `Date.UTC(...)` |

---

## 3. Visibility, Ground Track & Rendering Boundaries

- **Geometric Line-of-Sight (`isSatelliteVisibleFromStation`, `src/utils.js`):**
  - Checks ray clearance against a `0.98 * 6371 km` spherical Earth core (`~6243.6 km`) and requires elevation cosine `>= -0.01` (`~ -0.57°` relative to the local spherical normal).
  - Does **not** model operational minimum elevation masks (`5°–15°`), tropospheric/ionospheric refraction, local terrain/horizon masking, antenna gain, or link budgets.
  - GPU instanced LOS rays (`src/components/line-of-sight.js`) pre-allocate `MAX_LINES = 5000` and render only for the **currently selected satellite** against active ground stations.
- **Adaptive Ground Track & Trail Sampling (`src/components/ground-track.js`, `src/components/satellite-trail.js`):**
  - Ground tracks cover `±45 minutes` around simulation time using adaptive velocity-scaled timesteps targeting `~100 km` arc spacing, clamped to `[10 s, 120 s]` and capped at `200` points per direction (splitting segments across `|Δlon| > 180°` antimeridian crossings).
  - Trajectory trails retain up to `200` recent positions and automatically reset after large browser-tab backgrounding time discontinuities.
  - Full-period orbit lines (`360` SGP4 samples) are computed on demand for the selected satellite and refreshed when simulation time drifts `> 5 minutes` from `orbitLineEpoch` (`src/components/satellite-manager.js`).
- **Scale, Lighting & CPU Bounds:**
  - `SatelliteManager` initializes `THREE.InstancedMesh` with capacity `50,000` (`src/app.js`) for single-draw-call rendering, while raycasting (`handleObjectSelection`, `handleHover`) iterates individual hitbox meshes on click/mousemove; frame rates above `10,000` objects depend on client CPU/GPU capability.
  - Scene lighting uses uniform ambient + directional fill (`src/app.js`) with no solar-position day/night terminator or umbra/penumbra eclipse modeling.

---

## 4. Catalog Freshness & Synthetic Data

- **Scheduled CelesTrak Snapshots (`.github/workflows/update-tle.yml`, `scripts/fetch-celestrak.js`):**
  - `src/data/tle-catalog.json` is statically bundled at build time and refreshed on a weekly Sunday `06:00 UTC` schedule (`cron: '0 6 * * 0'`), or manually via `workflow_dispatch`.
  - Any live deployment reflects the latest committed catalog timestamp unless a user supplies fresher 2-line or 3-line elements via **ADD TLE**.
- **Synthetic Density Slider (`src/data/tle-generator.js`):**
  - Generates randomized synthetic TLEs (`60%` LEO, `20%` MEO, `10%` GEO, `10%` HEO) strictly for scale and rendering stress tests; synthetic satellites do not correspond to physical cataloged objects.
