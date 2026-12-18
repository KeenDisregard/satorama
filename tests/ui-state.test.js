import { describe, it, expect, beforeEach, vi } from 'vitest';
import App from '../src/app.js';

const VALID_TLE1 = '1 25544U 98067A   26018.25000000  .00016717  00000-0  30000-3 0  9991';
const VALID_TLE2 = '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49814621490001';

describe('App UI State & Custom TLE Validation', () => {
  let app;

  beforeEach(() => {
    document.body.innerHTML = '<div id="satellite-count">0</div><div id="groundstation-count">0</div>';
    app = new App();
  });

  it('rejects malformed or missing custom TLE inputs cleanly', () => {
    expect(app.addCustomTLE('', VALID_TLE1, VALID_TLE2).success).toBe(false);
    expect(app.addCustomTLE('ISS', '', VALID_TLE2).success).toBe(false);
    expect(app.addCustomTLE('ISS', VALID_TLE1, '').success).toBe(false);
    expect(app.addCustomTLE('ISS', '9 ' + VALID_TLE1.slice(2), VALID_TLE2).success).toBe(false);
    expect(app.addCustomTLE('ISS', VALID_TLE1, '9 ' + VALID_TLE2.slice(2)).success).toBe(false);
    expect(app.addCustomTLE('ISS', '1 short', VALID_TLE2).success).toBe(false);
  });

  it('rejects TLEs with zero/invalid mean motion instead of producing NaN orbit params', () => {
    const zeroMmTle2 = '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 00.00000000000001';
    const res = app.addCustomTLE('BAD-SAT', VALID_TLE1, zeroMmTle2);
    expect(res.success).toBe(false);
  });

  it('tracks satellite layer & orbit-class visibility state transitions', () => {
    const toggledLeo = vi.fn();
    const toggledGeo = vi.fn();
    app.satellites = [
      { type: 'LEO', toggleVisibility: toggledLeo },
      { type: 'GEO', toggleVisibility: toggledGeo }
    ];

    expect(app.isSatelliteVisible({ type: 'LEO' })).toBe(true);

    app.toggleSatelliteType('LEO', false);
    expect(app.isSatelliteVisible({ type: 'LEO' })).toBe(false);
    expect(toggledLeo).toHaveBeenCalledWith(false);
    expect(toggledGeo).not.toHaveBeenCalled();

    app.toggleSatellites(false);
    expect(app.isSatelliteVisible({ type: 'GEO' })).toBe(false);
    expect(toggledGeo).toHaveBeenCalledWith(false);

    app.toggleSatellites(true);
    expect(toggledLeo).toHaveBeenLastCalledWith(false);
    expect(toggledGeo).toHaveBeenLastCalledWith(true);
  });
});
