import { describe, it, expect } from 'vitest';
import * as satellite from 'satellite.js';
import {
  extractOrbitalElements,
  propagateKeplerian
} from '../src/workers/keplerian-propagator.js';

const ISS_TLE1 = '1 25544U 98067A   26018.25000000  .00016717  00000-0  30000-3 0  9991';
const ISS_TLE2 = '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49814621490001';

// Molniya-class HEO TLE (high eccentricity ~0.72) for Newton-Raphson Kepler solver coverage
const HEO_TLE1 = '1 39999U 14099A   26018.50000000  .00000100  00000-0  00000-0 0  9990';
const HEO_TLE2 = '2 39999  63.4000 120.0000 7200000 270.0000  45.0000  2.00622000100001';

describe('Keplerian Propagator', () => {
  it('extracts physically accurate orbital elements from ISS satrec', () => {
    const satrec = satellite.twoline2satrec(ISS_TLE1, ISS_TLE2);
    const elements = extractOrbitalElements(satrec);

    // Semi-major axis around ~6790-6800 km (~410-420 km altitude)
    expect(elements.a).toBeGreaterThan(6750);
    expect(elements.a).toBeLessThan(6850);
    expect(elements.e).toBeCloseTo(0.0006703, 6);
    expect(elements.i * (180 / Math.PI)).toBeCloseTo(51.6416, 3);
    expect(elements.n).toBeGreaterThan(0.001);
    expect(Number.isFinite(elements.epoch)).toBe(true);
  });

  it('propagates ISS into a valid LEO orbit near epoch and agrees closely with SGP4', () => {
    const satrec = satellite.twoline2satrec(ISS_TLE1, ISS_TLE2);
    const elements = extractOrbitalElements(satrec);

    // Propagate 5 minutes past epoch
    const testDate = new Date(elements.epoch + 5 * 60 * 1000);
    const kep = propagateKeplerian(elements, testDate);
    const sgp4 = satellite.propagate(satrec, testDate);

    expect(sgp4.position).toBeTruthy();

    const rKep = Math.hypot(kep.position.x, kep.position.y, kep.position.z);
    const vKep = Math.hypot(kep.velocity.x, kep.velocity.y, kep.velocity.z);

    // LEO radius (~6770-6820 km) and speed (~7.66 km/s)
    expect(rKep).toBeGreaterThan(6750);
    expect(rKep).toBeLessThan(6850);
    expect(vKep).toBeGreaterThan(7.4);
    expect(vKep).toBeLessThan(7.9);

    // Close agreement with SGP4 short-term (perturbation drift < 20 km over 5 min)
    const diffKm = Math.hypot(
      kep.position.x - sgp4.position.x,
      kep.position.y - sgp4.position.y,
      kep.position.z - sgp4.position.z
    );
    expect(diffKm).toBeLessThan(20);
  });

  it('returns to the same position after one full Keplerian orbital period', () => {
    const satrec = satellite.twoline2satrec(ISS_TLE1, ISS_TLE2);
    const elements = extractOrbitalElements(satrec);

    const t0 = new Date(elements.epoch);
    const periodMs = (2 * Math.PI / elements.n) * 1000;
    const t1 = new Date(elements.epoch + periodMs);

    const p0 = propagateKeplerian(elements, t0);
    const p1 = propagateKeplerian(elements, t1);

    const driftKm = Math.hypot(
      p1.position.x - p0.position.x,
      p1.position.y - p0.position.y,
      p1.position.z - p0.position.z
    );
    // Date truncates to 1 ms; at ~7.7 km/s that corresponds to <= ~0.008 km
    expect(driftKm).toBeLessThan(0.01);
  });

  it('converges for high-eccentricity HEO orbits (e = 0.72) and conserves specific orbital energy', () => {
    const satrec = satellite.twoline2satrec(HEO_TLE1, HEO_TLE2);
    const elements = extractOrbitalElements(satrec);
    const mu = 398600.4418;
    const expectedEnergy = -mu / (2 * elements.a);

    for (const offsetHours of [0, 2, 6, 10]) {
      const date = new Date(elements.epoch + offsetHours * 3600 * 1000);
      const { position, velocity } = propagateKeplerian(elements, date);
      const r = Math.hypot(position.x, position.y, position.z);
      const v = Math.hypot(velocity.x, velocity.y, velocity.z);

      expect(Number.isFinite(r)).toBe(true);
      expect(Number.isFinite(v)).toBe(true);

      const energy = (v * v) / 2 - mu / r;
      expect(energy).toBeCloseTo(expectedEnergy, 4);
    }
  });
});
