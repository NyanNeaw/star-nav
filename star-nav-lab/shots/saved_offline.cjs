// Saved results reopen the method view offline. Solves the four SIMULATED
// demo pictures, saves the result (the test calls save directly: the app
// itself offers Save only for real results), cuts the network, reloads,
// reopens the saved result, opens "How it works" and plays the film from the
// service worker cache; also opens the map.   node saved_offline.cjs
const { chromium, devices } = require('playwright');
const URL = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 15'] });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(URL);
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForFunction(async () => { const ks = await caches.keys(); const k = ks.find(k => k.startsWith('starnav-')); const want = ((await (await fetch('sw.js')).text()).match(/FILES = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g) || []).length; return k && (await (await caches.open(k)).keys()).length >= want; }, null, { timeout: 60000, polling: 500 });
  const before = await p.evaluate(async () => {
    const S = window.__starnav; await S.call('reset');
    for (let k = 0; k < 4; k++) {
      const d = await S.call('demoShot', { k });
      const cv = document.createElement('canvas'); cv.width = d.w; cv.height = d.h;
      cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.rgba), d.w, d.h), 0, 0); S.setFrame(cv);
      const rgba = cv.getContext('2d').getImageData(0, 0, d.w, d.h).data.buffer;
      const res = await S.call('photo', { rgba, w: d.w, h: d.h, utcMs: d.utcMs, upDev: d.upDev, weather: { P: 1010, T: 25 }, budgetMs: 4000, trace: true, kind: 'demo', simulated: true }, null, [rgba]);
      await S.solved(res, { source: 'camera', utcMs: d.utcMs, tzH: 7, simulated: true });
    }
    await S.saveCurrent();
    const list = await S.store.listResults();
    return { id: list[0].id, lat: S.app.answer.lat, sig: S.app.answer.sigmaKm, traceLat: S.app.trace.session.final.lat };
  });
  await ctx.setOffline(true);
  await p.reload();
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  await p.evaluate(id => window.__starnav.openSaved(id), before.id);
  await p.waitForSelector('#aMethod', { timeout: 10000 });
  const after = await p.evaluate(() => ({ lat: window.__starnav.app.answer.lat, traceLat: window.__starnav.app.trace.session.final.lat, simulatedTag: !!document.querySelector('#ansHead .tag') }));
  await p.click('#aMethod'); await p.click('#filmRoot [data-film]');
  await p.waitForFunction(() => window.__film && window.__film.duration > 30, null, { timeout: 20000 });
  await p.waitForTimeout(1500);
  const film = await p.evaluate(() => ({ duration: window.__film.duration, hasMap: !!window.__film.o.map, hasWorld: !!(window.__film.world && window.__film.world.length) }));
  await p.click('#filmRoot [data-x]');
  await p.click('#aMap');
  await p.waitForFunction(() => document.body.dataset.screen === 'map', null, { timeout: 10000 });
  await p.waitForTimeout(1000);
  const mapOk = await p.evaluate(() => !/โหลด|Loading|ไม่ได้|didn/.test(document.getElementById('mapText').textContent));
  const out = { before, after, film, mapOk, errors,
    pass: after.lat === before.lat && after.traceLat === before.traceLat && after.simulatedTag && film.duration > 30 && film.hasMap && film.hasWorld && mapOk && !errors.length };
  console.log(JSON.stringify(out));
  await b.close();
  process.exit(out.pass ? 0 : 1);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
