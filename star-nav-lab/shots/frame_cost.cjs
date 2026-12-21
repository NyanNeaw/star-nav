// How long one frame takes to draw, at iPhone 15 size (393 × 852 pt, screen ×3,
// drawn at ×2 as the app does):
// the film (every frame of the one-shot film at 60 fps, with the picture), and
// the map (pans and zooms). Headless Chromium on whatever machine runs it:
// a proxy for 60 fps (16.7 ms), NOT a measurement on an iPhone (TESTS.md T13).
//   node frame_cost.cjs   → results/frame_cost.json
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const URL = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
(async () => {
  const b = await chromium.launch({ args: (process.env.FC_ARGS || '').split(' ').filter(Boolean) });
  const ctx = await b.newContext({ ...devices['iPhone 15'], deviceScaleFactor: 3 });
  const p = await ctx.newPage();
  await p.goto(URL + (process.env.FC_DPR ? '?fcdpr=' + process.env.FC_DPR : ''));
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  const out = await p.evaluate(async () => {
    const S = window.__starnav, base = new URL('./', location.href).href;
    await S.call('reset'); let res, frame;
    for (let k = 0; k < 4; k++) {
      const d = await S.call('demoShot', { k });
      if (k === 3) { frame = document.createElement('canvas'); frame.width = d.w; frame.height = d.h; frame.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.rgba), d.w, d.h), 0, 0); }
      res = await S.call('photo', { rgba: d.rgba, w: d.w, h: d.h, utcMs: d.utcMs, upDev: d.upDev, weather: { P: 1010, T: 25 }, budgetMs: 4000, trace: true, kind: 'demo', simulated: true }, null, [d.rgba]);
    }
    const q = a => { const s = [...a].sort((x, y) => x - y); return { p50: +s[Math.floor(s.length * 0.5)].toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), max: +s.at(-1).toFixed(2), n: s.length }; };
    // film
    const { makeFilm } = await import(base + 'js/method.js');
    const cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;inset:0;width:393px;height:852px'; document.body.append(cv);
    const film = await makeFilm(cv, res.trace, { frame, places: S.app.places }, { w: 393, h: 852, dpr: +(new URLSearchParams(location.search).get('fcdpr') || Math.min(devicePixelRatio, 2)), calm: false });
    const ft = [];
    for (let i = 0; i < film.duration * 60; i++) { const t0 = performance.now(); film.seek(i / 60); cv.getContext('2d').getImageData(0, 0, 1, 1); ft.push(performance.now() - t0); }
    const byStep = {}; film.parts.forEach(({ id, a, b: b2 }) => { byStep[id] = q(ft.filter((_, i) => i / 60 >= a && i / 60 < b2)); });
    cv.remove();
    // map
    const { loadMap, MapView, loadPlaces } = await import(base + 'js/map.js');
    const data = await loadMap(base + 'data/map_th.bin');
    const mc = document.createElement('canvas'); document.body.append(mc);
    const mv = new MapView(mc, data, S.app.places, { interactive: false, size: { w: 393, h: 852, dpr: Math.min(devicePixelRatio, 2) } });
    const mt = [];
    for (let i = 0; i < 240; i++) { mv.setView(101.73 + 0.4 * Math.sin(i / 20), 17.49 + 0.3 * Math.cos(i / 25), 7 + 5 * (0.5 + 0.5 * Math.sin(i / 40))); const t0 = performance.now(); mv.draw(); mc.getContext('2d').getImageData(0, 0, 1, 1); mt.push(performance.now() - t0); }
    mc.remove();
    return { film: q(ft), filmByPart: byStep, over16_7: ft.filter(x => x > 16.7).length, map: q(mt), budgetMs: 16.7, cores: navigator.hardwareConcurrency, ua: navigator.userAgent };
  });
  fs.writeFileSync(path.join(__dirname, '../results/frame_cost.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out));
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
