// Shared by the film scripts: open the app at iPhone size, solve the SIMULATED demo shots
// exactly as photos are (worker 'demoShot'), open the film and pause its clock.
const { chromium, devices } = require('playwright');
const URL = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
async function openFilm({ N = 4, notilt = false, lang = 'th', scale = 2, calm = false, launch = {}, play = false } = {}) {
  const b = await chromium.launch(launch);
  const ctx = await b.newContext({ ...devices['iPhone 15'], deviceScaleFactor: scale, reducedMotion: calm ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(l => localStorage.setItem('starnav.lang', l), lang);
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror', e.message));
  p.on('console', m => m.type() === 'error' && console.log('console', m.text()));
  await p.goto(URL); await p.waitForFunction(() => document.body.dataset.ready === '1');
  await p.evaluate(async ({ N, notilt }) => {
    const S = window.__starnav;
    for (let k = 0; k < N; k++) {
      const d = await S.call('demoShot', { k });
      const cv = document.createElement('canvas'); cv.width = d.w; cv.height = d.h;
      cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.rgba), d.w, d.h), 0, 0); S.setFrame(cv);
      const rgba = cv.getContext('2d').getImageData(0, 0, d.w, d.h).data.buffer;
      const res = await S.call('photo', { rgba, w: d.w, h: d.h, utcMs: d.utcMs, upDev: notilt ? null : d.upDev, weather: { P: 1010, T: 25 }, budgetMs: 4000, trace: true, kind: 'demo', simulated: true }, null, [rgba]);
      await S.solved(res, { source: notilt ? 'photo' : 'camera', utcMs: d.utcMs, tzH: 7, simulated: true });
    }
  }, { N, notilt });
  if (play) await p.evaluate(() => { window.__gaps = []; let l = 0; const f = n => { if (l) window.__gaps.push([n - l, window.__film ? window.__film.dpr : 0, window.__film ? window.__film.t : 0]); l = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await p.click('#aMethod'); await p.click('[data-film]');
  await p.waitForFunction(() => window.__film);
  if (play) return { b, p };
  await p.click('[data-pp]');   // pause the live clock; frames are drawn by seek()
  await p.addStyleTag({ content: '.fbar, .fctl, .fend { display: none !important; }' });
  return { b, p };
}
module.exports = { openFilm, URL };
