/* Which way the phone points, for the map's arrow.

   iOS gives webkitCompassHeading (degrees from magnetic north); Android
   Chrome gives deviceorientationabsolute (alpha, counter-clockwise from
   north). Either is magnetic and can be off by tens of degrees near metal.

   Correction, best first:
   1. the star fix: each camera shot measured the camera's TRUE azimuth from
      the stars and the compass heading at the same moment; their mean
      difference corrects declination and the phone's own compass error
      together. The ± is the spread of those differences (at least 2°).
   2. otherwise the magnetic declination from the World Magnetic Model 2025
      (table below, built by star-nav-lab/build/build_decl.py; in Thailand
      it is −1.9° to +0.1°), and the ± is the phone's own accuracy reading
      (or 15° when it gives none).
   Whether iOS reports the heading of the camera axis when the phone is held
   up at the sky, and the same heading when it is held flat, is checked only
   on a real iPhone: TESTS.md T14. */
export const DECL = { year: 2027.0, lat0: 4, lon0: 96, step: 2, nLat: 10, nLon: 6, d: [-0.49, -0.28, -0.11, 0.01, 0.08, 0.08, -0.51, -0.34, -0.2, -0.11, -0.08, -0.1, -0.54, -0.4, -0.3, -0.25, -0.25, -0.3, -0.57, -0.48, -0.42, -0.4, -0.43, -0.51, -0.61, -0.56, -0.54, -0.56, -0.62, -0.73, -0.65, -0.64, -0.66, -0.71, -0.81, -0.95, -0.69, -0.72, -0.78, -0.87, -1.01, -1.18, -0.73, -0.8, -0.9, -1.03, -1.2, -1.41, -0.76, -0.87, -1.01, -1.19, -1.4, -1.64, -0.78, -0.94, -1.12, -1.34, -1.59, -1.87] };

export function declination(lat, lon) {
  const D = DECL, x = Math.max(0, Math.min(D.nLon - 1.0001, (lon - D.lon0) / D.step)), y = Math.max(0, Math.min(D.nLat - 1.0001, (lat - D.lat0) / D.step));
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, v = (jj, ii) => D.d[jj * D.nLon + ii];
  return (v(j, i) * (1 - fx) + v(j, i + 1) * fx) * (1 - fy) + (v(j + 1, i) * (1 - fx) + v(j + 1, i + 1) * fx) * fy;
}
export const wrap180 = d => ((d % 360) + 540) % 360 - 180;

/* the star fixes: {offset: true azimuth − compass heading} for each shot */
const fixes = [];
export function addFix(trueAzDeg, magHeadingDeg) {
  if (trueAzDeg == null || magHeadingDeg == null) return;
  fixes.push(wrap180(trueAzDeg - magHeadingDeg));
}
export function clearFixes() { fixes.length = 0; }
export function fixInfo() {
  if (!fixes.length) return null;
  // circular mean of small angles
  const m = Math.atan2(fixes.reduce((s, d) => s + Math.sin(d * Math.PI / 180), 0), fixes.reduce((s, d) => s + Math.cos(d * Math.PI / 180), 0)) * 180 / Math.PI;
  const spread = fixes.length > 1 ? Math.sqrt(fixes.reduce((s, d) => s + wrap180(d - m) ** 2, 0) / (fixes.length - 1)) : null;
  return { offset: m, n: fixes.length, spread };
}

/* live heading */
export class Compass {
  constructor() { this.mag = null; this.acc = null; this.t = 0; this.listening = false; this.onChange = null; }
  start() {
    if (this.listening) return; this.listening = true;
    this._ios = e => { if (e.webkitCompassHeading != null) this._set(e.webkitCompassHeading, e.webkitCompassAccuracy); };
    this._abs = e => { if (e.alpha != null && e.absolute !== false) this._set((360 - e.alpha) % 360, null); };
    addEventListener('deviceorientation', this._ios);
    addEventListener('deviceorientationabsolute', this._abs);
  }
  stop() { if (!this.listening) return; this.listening = false; removeEventListener('deviceorientation', this._ios); removeEventListener('deviceorientationabsolute', this._abs); }
  _set(h, acc) {
    // smooth a little, along the shorter way round
    this.mag = this.mag == null ? h : (this.mag + wrap180(h - this.mag) * 0.25 + 360) % 360;
    this.acc = acc != null && acc >= 0 ? acc : null; this.t = performance.now();
    this.onChange && this.onChange();
  }
  get live() { return this.mag != null && performance.now() - this.t < 3000; }
  /* iOS asks inside a tap */
  async ask() {
    try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) return (await DeviceOrientationEvent.requestPermission()) === 'granted'; } catch (e) { return false; }
    return true;
  }
  get canAsk() { return typeof DeviceOrientationEvent !== 'undefined' && !!DeviceOrientationEvent.requestPermission; }
  /* true heading and its ± at a place */
  reading(lat, lon) {
    if (!this.live) return null;
    const f = fixInfo();
    if (f) return { deg: (this.mag + f.offset + 360) % 360, pm: Math.max(2, f.spread ?? (this.acc ?? 10)), source: 'stars', n: f.n };
    return { deg: (this.mag + declination(lat, lon) + 360) % 360, pm: this.acc ?? 15, source: 'model' };
  }
}
