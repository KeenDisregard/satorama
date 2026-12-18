import { describe, it, expect } from 'vitest';
import * as satellite from 'satellite.js';
import { generateTLE } from '../src/data/tle-generator.js';
import {
  getPresetList,
  loadPreset,
  hasPreset,
  getCatalogInfo
} from '../src/data/tle-presets.js';
import App from '../src/app.js';
import SatelliteManager from '../src/components/satellite-manager.js';

describe('TLE Catalog, Generator & Parsing Sanity', () => {
  it('generates exact requested count of parseable synthetic TLEs across orbit classes', () => {
    const tles = generateTLE(100);
    expect(tles).toHaveLength(100);

    const prefixes = new Set(tles.map(t => t.name.split('-')[0]));
    expect(prefixes).toEqual(new Set(['LEO', 'MEO', 'GEO', 'HEO']));

    for (const tle of tles) {
      expect(tle.tle1.startsWith('1 ')).toBe(true);
      expect(tle.tle2.startsWith('2 ')).toBe(true);
      const satrec = satellite.twoline2satrec(tle.tle1, tle.tle2);
      expect(Number.isFinite(satrec.no)).toBe(true);
      expect(satrec.no).toBeGreaterThan(0);
    }
  });

  it('exposes bundled CelesTrak presets and throws on unknown preset IDs', () => {
    const presets = getPresetList();
    expect(presets.length).toBeGreaterThanOrEqual(6);
    expect(hasPreset('gps')).toBe(true);
    expect(hasPreset('iss')).toBe(true);
    expect(hasPreset('nonexistent-constellation')).toBe(false);

    const gps = loadPreset('gps');
    expect(gps.length).toBeGreaterThan(20);
    expect(gps[0]).toHaveProperty('name');
    expect(gps[0]).toHaveProperty('tle1');
    expect(gps[0]).toHaveProperty('tle2');

    const info = getCatalogInfo();
    expect(info.source).toBe('celestrak.org');
    expect(() => loadPreset('nonexistent-constellation')).toThrow();
  });

  it('parses 2-line and 3-line TLE strings and validates orbit classification', () => {
    const app = new App();

    const parsed3 = app.parseTLEString(
      'ISS (ZARYA)\r\n1 25544U 98067A   26018.25000000  .00016717  00000-0  30000-3 0  9991\r\n2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49814621490001'
    );
    expect(parsed3.success).toBe(true);
    expect(parsed3.name).toBe('ISS (ZARYA)');
    expect(parsed3.tle1.startsWith('1 25544U')).toBe(true);

    const parsed2 = app.parseTLEString(
      '1 25544U 98067A   26018.25000000  .00016717  00000-0  30000-3 0  9991\n2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49814621490001'
    );
    expect(parsed2.success).toBe(true);
    expect(parsed2.name).toBe('');

    expect(app.parseTLEString('').success).toBe(false);
    expect(app.parseTLEString('single line only').success).toBe(false);

    // Orbit class classification sanity via determineSatelliteType
    const classify = SatelliteManager.prototype.determineSatelliteType;
    expect(classify({ no: (2 * Math.PI * 15.5) / 1440, ecco: 0.0007 })).toBe('LEO');
    expect(classify({ no: (2 * Math.PI * 2.0) / 1440, ecco: 0.005 })).toBe('MEO');
    expect(classify({ no: (2 * Math.PI * 1.0027) / 1440, ecco: 0.0003 })).toBe('GEO');
    expect(classify({ no: (2 * Math.PI * 2.0) / 1440, ecco: 0.72 })).toBe('HEO');
  });
});
