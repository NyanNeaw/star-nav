// A SIMULATED camera feed for headless screenshots: the demo's first sky
// (Loei, 15 Jan 2026 21:30 UTC+7, facing south-south-east, 58 deg up) as a
// .y4m file that Chromium plays as its camera:
//   node fake_sky_y4m.mjs OUT.y4m
//   chromium --use-fake-device-for-media-stream --use-file-for-fake-video-capture=OUT.y4m
// Screenshots made this way show a simulated sky, never a real one.
import fs from 'node:fs';
import * as A from '../../js/astro.js';
import { catalog, eop } from '../sim/lib.mjs';
import { makeScene } from '../../js/synth.js';
import { renderSky } from '../../js/skyphoto.js';
const out = process.argv[2] || 'sky.y4m';
const W = 1080, H = 1440, f = Math.hypot(W, H) / 2 / Math.tan(36 * A.D2R);
const frames = [];
for (let k = 0; k < 4; k++) {
  const sc = makeScene({ lat: 17.4867 * A.D2R, lon: 101.7266 * A.D2R, utcMs: Date.UTC(2026, 0, 15, 14, 30), eop, stars: catalog.stars,
    alt: 58 * A.D2R, az: 160 * A.D2R, roll: 2 * A.D2R, W, H, f, k1: 0.015, magLimit: 5.0, centroidPx: 0, seed: 11 });
  const rgba = renderSky(sc.stars, W, H, catalog.stars, { seed: 30 + k, gain: 255, psf: 1.7, bg: 12, noise: 2.5, ridge: 0.95, glowX: 0.5, glowY: 1.2 });
  const Y = Buffer.alloc(W * H), U = Buffer.alloc(W * H / 4), V = Buffer.alloc(W * H / 4);
  for (let i = 0, j = 0; i < W * H; i++, j += 4) Y[i] = Math.max(16, Math.min(235, 16 + 0.859 * (0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2])));
  U.fill(128); V.fill(128);
  frames.push(Buffer.concat([Buffer.from('FRAME\n'), Y, U, V]));
}
fs.writeFileSync(out, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`), ...frames]));
console.log('wrote', out);
