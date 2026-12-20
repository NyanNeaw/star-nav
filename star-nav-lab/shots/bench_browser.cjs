// Run the in-app speed test (settings -> Speed test) in Chromium, as T6 does on an iPhone.
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 15'] });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto(process.env.STARNAV_URL || 'http://localhost:8765/star-nav/');   // serve the folder that holds the repo
  await p.waitForFunction(() => document.querySelector('#state span').dataset.t === 'stReady', null, { timeout: 60000 });
  const r = await p.evaluate(() => window.__starnav.call('bench', { n: +(new URLSearchParams(location.search).get('n') || 200) }));
  console.log(JSON.stringify(r));
  await b.close();
})();
