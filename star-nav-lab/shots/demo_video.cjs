// Records the one-tap demo as a phone would show it: node demo_video.cjs OUT.mp4 [--lang th|en] [--scale 2]
// Everything in the demo is SIMULATED and labelled so on screen. Real time,
// headless Chromium: frame pacing here says nothing about an iPhone (TESTS.md T13).
const { chromium } = require('playwright');
const cast = require('./screencast.cjs');
const path = require('path');
const args = process.argv.slice(2), out = path.resolve(args[0] || 'demo.mp4');
const opt = k => { const i = args.indexOf('--' + k); return i > 0 ? args[i + 1] : null; };
const lang = opt('lang') || 'th', scale = +(opt('scale') || 2), url = opt('url') || 'http://localhost:8765/star-nav/';
(async () => {
  const { b, ctx, w, h } = await cast.phone(chromium, { scale, lang });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto(url);
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  const rec = await cast.start(p, { w, h });
  await p.waitForTimeout(1200);
  await p.click('#emptyDemo');
  await p.waitForSelector('.demobar', { timeout: 30000 });   // demo.js loads on demand
  await p.waitForFunction(() => !document.querySelector('.demobar'), null, { timeout: 180000, polling: 500 });
  await p.waitForTimeout(1500);
  const r = await rec.stop(out); await b.close();
  console.log('wrote', out, r);
})();
