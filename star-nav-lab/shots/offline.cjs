// Offline test: load the app once online, cut the network, reload, and check
// that it starts from the service worker cache. Also checks that the service
// worker leaves other caches on the same origin alone (the main site shares
// nyanneaw.github.io with this app).
//   node offline.cjs        (server as in star-nav-lab/README.md)
const { chromium, devices } = require('playwright');
const URL = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 15'] });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  // another app's cache on the same origin, made before Star Nav's worker installs
  await p.goto(new globalThis.URL('../', URL).href).catch(() => {});
  await p.evaluate(() => caches.open('other-site-cache').then(c => c.put('/x', new Response('x'))));
  await p.goto(URL);
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForFunction(async () => { const ks = await caches.keys(); const k = ks.find(k => k.startsWith('starnav-')); const want = ((await (await fetch('sw.js')).text()).match(/FILES = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g) || []).length; return k && (await (await caches.open(k)).keys()).length >= want; }, null, { timeout: 60000, polling: 500 });
  const keys = await p.evaluate(() => caches.keys());
  await ctx.setOffline(true);
  await p.reload();
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  const res = await p.evaluate(() => window.__starnav.call('example'));
  const out = { cachesAfterInstall: keys, otherCacheKept: keys.includes('other-site-cache'), offlineReloadReady: true,
    offlineSolve: !!(res && res.stars && res.stars.length), errors };
  console.log(JSON.stringify(out));
  await b.close();
  process.exit(out.otherCacheKept && out.offlineSolve && !errors.length ? 0 : 1);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
