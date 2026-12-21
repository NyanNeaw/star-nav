/* Shared parts of the three design mockups: a SIMULATED sky (catalogue stars
   projected for Loei, 15 Jan 2026 21:30 UTC+7) and the real offline map. */
import * as A from '../../../js/astro.js';
import { prepareCatalog } from '../../../js/catalog.js';
import { makeScene } from '../../../js/synth.js';
import { renderSky } from '../../../js/skyphoto.js';
import { loadMap, loadPlaces, MapView, nearestPlace, gc } from '../../../js/map.js';

export const DEMO = { lat: 17.4931, lon: 101.7262, sigmaKm: 3.4, pin: { lat: 17.435, lon: 101.775 } };

export async function sky(canvas, o = {}) {
  const [sj, eop] = await Promise.all([fetch('../../../data/stars.json').then(r => r.json()), fetch('../../../data/eop.json').then(r => r.json())]);
  const cat = prepareCatalog(sj);
  const W = 780, H = 1688, f = 1300;
  const sc = makeScene({ lat: 17.486 * A.D2R, lon: 101.722 * A.D2R, utcMs: Date.UTC(2026, 0, 15, 14, 30), eop, stars: cat.stars,
    alt: (o.alt ?? 58) * A.D2R, az: (o.az ?? 175) * A.D2R, roll: 0, W, H, f, magLimit: 5.2, centroidPx: 0, seed: 3 });
  const px = renderSky(sc.stars, W, H, cat.stars, { ridge: o.ridge ?? 0.93, seed: 5, gain: 255, psf: 1.7, bg: 7 });
  canvas.width = W; canvas.height = H;
  canvas.getContext('2d').putImageData(new ImageData(px, W, H), 0, 0);
  return { sc, cat };
}

export async function map(canvas, style, o = {}) {
  const [d, p] = await Promise.all([loadMap('../../../data/map_th.bin'), loadPlaces('../../../data/places_th.bin')]);
  const v = new MapView(canvas, d, p, { style, interactive: false });
  v.fitKm(o.lon ?? DEMO.lon, o.lat ?? DEMO.lat, o.km ?? 9);
  if (o.offsetY) v.center = [v.center[0], v.center[1] + o.offsetY / v.scale];
  v.overlay = o.overlay || null;
  v.draw();
  return { v, places: p, nearest: (lat, lon, t) => nearestPlace(p, lat, lon, t), gc };
}
