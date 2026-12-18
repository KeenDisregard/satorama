import { describe, it, expect } from 'vitest';
import {
  degToRad,
  radToDeg,
  latLonToVector3,
  isSatelliteVisibleFromStation,
  getSatelliteTypeColor
} from '../src/utils.js';

describe('Orbital & Geometry Utils', () => {
  it('converts angles between degrees and radians accurately', () => {
    expect(degToRad(180)).toBeCloseTo(Math.PI, 10);
    expect(radToDeg(Math.PI / 2)).toBeCloseTo(90, 10);
    expect(radToDeg(degToRad(51.64))).toBeCloseTo(51.64, 10);
  });

  it('projects lat/lon onto a sphere of exact target radius', () => {
    const earthRadius = 6371;
    const samples = [
      [0, 0],
      [28.5, -80.6],
      [45.6, 63.3],
      [-45, 170],
      [90, 0],
      [-90, 0]
    ];

    for (const [lat, lon] of samples) {
      const v = latLonToVector3(lat, lon, earthRadius);
      const norm = Math.hypot(v.x, v.y, v.z);
      expect(norm).toBeCloseTo(earthRadius, 6);
    }

    // North pole maps to +Y
    const northPole = latLonToVector3(90, 0, earthRadius);
    expect(northPole.y).toBeCloseTo(earthRadius, 6);
    expect(Math.hypot(northPole.x, northPole.z)).toBeLessThan(1e-6);
  });

  it('detects line-of-sight visibility correctly for overhead vs Earth-occluded satellites', () => {
    const R = 6371;
    const station = latLonToVector3(0, 0, R);

    // Directly overhead at 500 km altitude -> visible
    const overhead = latLonToVector3(0, 0, R + 500);
    expect(isSatelliteVisibleFromStation(station, overhead, R)).toBe(true);

    // Antipodal side of Earth at 500 km altitude -> occluded
    const antipodal = latLonToVector3(0, 180, R + 500);
    expect(isSatelliteVisibleFromStation(station, antipodal, R)).toBe(false);

    // Zero-distance guard
    expect(isSatelliteVisibleFromStation(station, station, R)).toBe(false);
  });

  it('maps orbit classes to deterministic hex colors', () => {
    expect(getSatelliteTypeColor('LEO')).toBe(0x00ffff);
    expect(getSatelliteTypeColor('MEO')).toBe(0xffff00);
    expect(getSatelliteTypeColor('GEO')).toBe(0xff00ff);
    expect(getSatelliteTypeColor('HEO')).toBe(0xff0000);
    expect(getSatelliteTypeColor('UNKNOWN')).toBe(0xffffff);
  });
});
