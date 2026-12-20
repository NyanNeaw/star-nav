/* A SIMULATED night-sky picture, drawn from a star list made by synth.js
   (catalogue stars projected for a known place, time and pose). Used by the
   demo and the design mockups. The app's own detector and solver then read
   it exactly as they read a real photo. Never shown as a real photo. */
import { rng } from './synth.js';

/* colour of a star from its B-V index (Ballesteros 2012 temperature, then a
   rough blackbody tint, kept pale: a phone sensor sees stars as near white) */
export function bvToRgb(bv) {
  const t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  const k = Math.max(-1, Math.min(1, (t - 6500) / 4000));
  const r = k < 0 ? 1 : 1 - 0.25 * k, b = k > 0 ? 1 : 1 + 0.45 * k, g = 1 - 0.08 * Math.abs(k);
  return [r, g, b];
}

/* stars: [{x, y, flux, cat}], catStars: the catalogue rows (for B-V) */
export function renderSky(stars, W, H, catStars, o = {}) {
  const r = rng(o.seed ?? 7);
  const out = new Uint8ClampedArray(W * H * 4);
  const bg = o.bg ?? 9, noise = o.noise ?? 2.2;
  const lum = new Float32Array(W * H * 3);
  // sky: a dim level, a little brighter toward one edge (town light low in the sky)
  const gx = o.glowX ?? 0.2, gy = o.glowY ?? 1.15;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x / W - gx, y / H - gy);
    const v = bg + 10 * Math.exp(-d * d * 3.5);
    const i = 3 * (y * W + x);
    lum[i] = v * 1.02; lum[i + 1] = v; lum[i + 2] = v * 1.12;
  }
  // stars: a Gaussian spot, peak set by the flux
  const fmax = Math.max(...stars.map(s => s.flux));
  const gain = o.gain ?? 230;
  for (const s of stars) {
    const peak = gain * Math.pow(s.flux / fmax, 0.62) + 6;
    const sig = (o.psf ?? 1.05) * (1 + 0.5 * Math.pow(s.flux / fmax, 0.35));
    const c = s.cat >= 0 && catStars ? bvToRgb(catStars[s.cat][7] ?? 0.6) : [1, 1, 1];
    const R = Math.ceil(sig * 4);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = Math.round(s.x) + dx, y = Math.round(s.y) + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const q = peak * Math.exp(-((x - s.x) ** 2 + (y - s.y) ** 2) / (2 * sig * sig));
      const i = 3 * (y * W + x);
      lum[i] += q * c[0]; lum[i + 1] += q * c[1]; lum[i + 2] += q * c[2];
    }
  }
  // a dark ridge (trees, a roof) along the bottom, if asked
  const ridge = o.ridge ? new Float32Array(W).map((_, x) => H * (o.ridge - 0.03 * Math.sin(x / W * 9 + 1) - 0.02 * Math.sin(x / W * 31) - 0.01 * Math.sin(x / W * 83))) : null;
  for (let y = 0, j = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 3, j += 4) {
    const dark = ridge && y > ridge[x];
    const n = noise * r.gauss();
    out[j] = dark ? 3 + n * 0.5 : lum[i] + n;
    out[j + 1] = dark ? 3 + n * 0.5 : lum[i + 1] + n;
    out[j + 2] = dark ? 4 + n * 0.5 : lum[i + 2] + n;
    out[j + 3] = 255;
  }
  return out;
}
