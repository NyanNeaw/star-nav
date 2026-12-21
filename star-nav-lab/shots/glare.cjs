// The Moon or a lamp in the picture (D63). All pictures are SIMULATED, drawn in the page:
//  1. a dark sky with a bright crescent (the Moon) and 2 bright points, saved as a JPEG:
//     the crescent is one blob, not many stars, and the answer says glare
//  2. the same without the crescent: the answer says how many points (2), not "no match"
//  3. the demo sky (SIMULATED stars) with the crescent drawn on it: the crescent's peaks are
//     dropped and the stars are still named
// Writes results/glare.json and screenshots to OUTDIR if given.   node glare.cjs [OUTDIR]
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const URL = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
const out = process.argv[2] || null; if (out) fs.mkdirSync(out, { recursive: true });
const checks = [], errors = [];
const ck = (what, ok, shown) => checks.push({ what, ok: !!ok, shown });
// draws in the page: base 'dark' or 'demo', with the crescent and/or two bright points
const draw = (p, o) => p.evaluate(async o => {
  let w = 1200, h = 1600, c = document.createElement('canvas'), g;
  if (o.base === 'demo') {
    const d = await window.__starnav.call('demoShot', { k: 0 }); w = d.w; h = d.h; c.width = w; c.height = h; g = c.getContext('2d');
    g.putImageData(new ImageData(new Uint8ClampedArray(d.rgba), w, h), 0, 0);
  } else {
    c.width = w; c.height = h; g = c.getContext('2d'); const im = g.createImageData(w, h);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < im.data.length; i += 4) { const v = 2 + r() * 3; im.data[i] = v; im.data[i + 1] = v; im.data[i + 2] = v + 2; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0);
  }
  const glowDot = (x, y, r0, r1, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r1); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(r0 / r1, `rgba(255,250,235,${a * 0.9})`); gr.addColorStop(1, 'rgba(255,250,235,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r1, 0, 7); g.fill(); };
  if (o.moon) {
    const x = w * 0.4, y = h * 0.52;
    glowDot(x, y, 30, 110, 0.35);
    g.save(); g.beginPath(); g.arc(x, y, 38, 0, 7); g.arc(x - 18, y - 10, 36, 0, 7, true); g.fillStyle = '#fffdf2'; g.fill('evenodd'); g.restore();
  }
  if (o.points) { glowDot(w * 0.62, h * 0.49, 2, 14, 1); glowDot(w * 0.5, h * 0.34, 1.5, 9, 0.8); }
  return { w, h, data: c.toDataURL('image/jpeg', 0.82).split(',')[1] };
}, o);
const raw = (p, d) => p.evaluate(async d => {
  const img = new Image(); img.src = 'data:image/jpeg;base64,' + d.data; await img.decode();
  const c = document.createElement('canvas'); c.width = d.w; c.height = d.h; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, d.w, d.h).data;
  const r = await window.__starnav.call('photo', { rgba: px.buffer, w: d.w, h: d.h, utcMs: Date.UTC(2026, 0, 15, 14, 30), transfer: [px.buffer] });
  const inside = r.imgStars.filter(([x, y]) => r.bright.some(b => Math.hypot(x - b.x, y - b.y) <= b.r)).length;
  return { detected: r.detected, points: r.points, bright: r.bright, inside, ok: r.ok, named: (r.matches || []).filter(m => m.confirmed).length };
}, d);
const answer = p => p.evaluate(() => ({ screen: document.body.dataset.screen, state: document.body.dataset.state, text: (document.getElementById('ansHead').textContent + ' ' + document.getElementById('ansBody').textContent).replace(/\s+/g, ' ').trim(), again: !!document.getElementById('aAgain') }));
const openFile = async (p, d, name) => { await p.setInputFiles('#fileIn', { name, mimeType: 'image/jpeg', buffer: Buffer.from(d.data, 'base64') }); await p.waitForFunction(() => document.body.dataset.screen === 'answer', null, { timeout: 30000 }); await p.waitForTimeout(700); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 15'], deviceScaleFactor: 2, timezoneId: 'Asia/Bangkok' });
  await ctx.addInitScript(() => localStorage.setItem('starnav.lang', 'th'));
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
  await p.goto(URL); await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 }); await p.waitForTimeout(1200);
  // 1. the crescent and 2 points
  let d = await draw(p, { base: 'dark', moon: true, points: true }), r = await raw(p, d);
  ck('crescent: found as one bright blob', r.bright.length === 1, r);
  ck('crescent: no star left inside it', r.inside === 0, r);
  ck('crescent: the 2 points are counted as 2', r.points === 2, r);
  await openFile(p, d, 'sim-moon.jpg'); let a = await answer(p); if (out) await p.screenshot({ path: path.join(out, '1-moon.png') });
  ck('crescent: the answer says the Moon or a light is in the picture', /ดวงจันทร์หรือแสงไฟ/.test(a.text) && a.state === 'stBright', a);
  ck('crescent: the answer gives the count of other points (2)', /อื่นแค่ 2 จุด/.test(a.text), a);
  ck('crescent: shoot again is offered', a.again, a);
  await p.click('#aAgain'); await p.waitForTimeout(900);
  // 2. the 2 points only
  d = await draw(p, { base: 'dark', points: true }); r = await raw(p, d);
  ck('2 points: no blob, 2 points', r.bright.length === 0 && r.points === 2, r);
  await openFile(p, d, 'sim-points.jpg'); a = await answer(p); if (out) await p.screenshot({ path: path.join(out, '2-two-points.png') });
  ck('2 points: the answer says only 2 bright spots', /แค่ 2 จุด/.test(a.text) && a.state === 'stFew', a);
  await p.click('#aAgain'); await p.waitForTimeout(900);
  // 3. the demo sky with the crescent
  const plain = await raw(p, await draw(p, { base: 'demo' }));
  d = await draw(p, { base: 'demo', moon: true }); r = await raw(p, d);
  ck('demo sky + crescent: one blob found, no star left inside it', r.bright.length === 1 && r.inside === 0, r);
  ck('demo sky + crescent: still solves and names stars', r.ok && r.named >= 7, { plain, moon: r });
  await b.close();
  const res = { checks: checks.length, failed: checks.filter(c => !c.ok).length, errors, list: checks };
  fs.writeFileSync(path.join(__dirname, '../results/glare.json'), JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ checks: res.checks, failed: res.failed, errors }));
  for (const c of checks) if (!c.ok) console.log('FAIL', c.what, JSON.stringify(c.shown));
})();
