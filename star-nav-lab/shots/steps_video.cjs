// Records the step-by-step view as a person would use it: the four-shot
// answer, "ดูวิธีคิด", "ดูทีละขั้น", Next through all 12 steps, one jump back
// with a chip, then close back to the answer as it was.
//   node steps_video.cjs OUT.mp4 [--lang th|en] [--scale 2] [--dwell 4200]
// The data is SIMULATED (worker 'demoShot') and labelled so on screen.
// Real time, headless Chromium: frame pacing here says nothing about an iPhone (TESTS.md T13).
const { chromium } = require('playwright');
const cast = require('./screencast.cjs');
const path = require('path');
const args = process.argv.slice(2), out = path.resolve(args[0] || 'steps.mp4');
const opt = k => { const i = args.indexOf('--' + k); return i > 0 ? args[i + 1] : null; };
const lang = opt('lang') || 'th', scale = +(opt('scale') || 2), dwell = +(opt('dwell') || 4200);
const url = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
(async () => {
  const { b, ctx, w, h } = await cast.phone(chromium, { scale, lang });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto(url);
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  await p.evaluate(async () => {
    const S = window.__starnav; await S.call('reset');
    for (let k = 0; k < 4; k++) {
      const d = await S.call('demoShot', { k });
      const rgba = new Uint8ClampedArray(d.rgba); S.showSim(rgba, d.w, d.h);
      const res = await S.call('photo', { rgba: rgba.slice().buffer, w: d.w, h: d.h, utcMs: d.utcMs, upDev: d.upDev, weather: { P: 1010, T: 25 }, budgetMs: 4000, trace: true, kind: 'demo', simulated: true });
      await S.solved(res, { source: 'camera', utcMs: d.utcMs, tzH: 7, simulated: true });
    }
  });
  await p.waitForTimeout(1500);
  const rec = await cast.start(p, { w, h });
  await p.waitForTimeout(1500);
  await p.click('#aMethod'); await p.waitForTimeout(1600);
  await p.click('#filmRoot [data-steps]'); await p.waitForTimeout(dwell);
  for (let k = 1; k < 12; k++) { await p.click('.steps-view [data-next]'); await p.waitForTimeout(dwell); }
  await p.click('.sv-chips button[data-k="3"]'); await p.waitForTimeout(dwell);   // jump back to the triangles
  await p.click('.steps-view [data-x]'); await p.waitForTimeout(2500);            // back to the answer, as it was
  const r = await rec.stop(out); await b.close();
  console.log('wrote', out, r);
})();
