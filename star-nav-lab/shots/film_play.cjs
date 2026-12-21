// Play the film live, as the app does (requestAnimationFrame), at iPhone 15 size
// (393 × 659 viewport, ×3 screen, the film drawn at ×2 and lower if the device
// cannot keep up), and record every frame interval. Headless Chromium drawing on
// the CPU: a proxy for 60 fps, NOT a measurement on an iPhone (TESTS.md T13).
//   node film_play.cjs [--notilt]   → results/film_play.json
const { openFilm } = require('./film_lib.cjs'); const fs = require('fs'), path = require('path');
(async () => {
  const notilt = process.argv.includes('--notilt');
  const { b, p } = await openFilm({ scale: 3, play: true, notilt });
  await p.evaluate(() => { window.__gaps = []; });
  const dur = await p.evaluate(() => window.__film.duration);
  await p.waitForFunction(() => !document.querySelector('.fend')?.hidden, null, { timeout: (dur + 30) * 1000, polling: 500 });
  const g = await p.evaluate(() => window.__gaps);
  await b.close();
  const ms = g.map(x => x[0]).sort((a, b) => a - b), q = f => +ms[Math.floor(ms.length * f)].toFixed(1);
  const out = { duration: dur, frames: ms.length, fps: +(ms.length / ms.reduce((a, b) => a + b, 0) * 1000).toFixed(1), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +ms.at(-1).toFixed(1),
    slow: ms.filter(x => x > 1.5 * 16.7).length, slowAt: Object.entries(g.filter(x => x[0] > 25).reduce((o, x) => { const k = Math.floor(x[2]); o[k] = (o[k] || 0) + 1; return o; }, {})).map(([k, n]) => k + 's:' + n).join(' '), dprSteps: [...new Set(g.map(x => x[1]))], dprFrom: g.findIndex(x => x[1] !== g[0][1]) };
  fs.writeFileSync(path.join(__dirname, '../results/film_play' + (notilt ? '_notilt' : '') + '.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out));
})();
