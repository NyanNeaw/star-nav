// Every screen reached from an opened photo has a way out. With the SIMULATED camera feed, and
// with no camera at all. The photos are a black frame (no stars) and a SIMULATED demo sky saved
// as a PNG (stars, but no time in it). Writes results/ways_out.json and screenshots to OUTDIR if given.
//   node ways_out.cjs [OUTDIR]
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const { open: openCam } = require('./fakecam.cjs');
const URL = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
const out = process.argv[2] || null; if (out) fs.mkdirSync(out, { recursive: true });
const Y4M = path.join(os.tmpdir(), 'starnav-sky.y4m');
if (!fs.existsSync(Y4M)) execFileSync('node', [path.join(__dirname, 'fake_sky_y4m.mjs'), Y4M], { stdio: 'inherit' });
let black = null;   // a dark 1200 × 900 PNG with faint noise and no stars, made in the page
const checks = [], errors = [];
const ck = (cs, what, ok, shown) => checks.push({ case: cs, what, ok: !!ok, shown });
const state = p => p.evaluate(() => {
  const vis = id => { const e = document.getElementById(id); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  return { screen: document.body.dataset.screen, cam: document.body.dataset.cam, shutter: vis('shutter') && !document.getElementById('shutter').disabled, camBack: vis('camBack'), ansShow: vis('ansShow'),
    photoBtn: vis('photoBtn'), empty: vis('empty'), again: vis('aAgain'), photoOn: document.getElementById('photo').classList.contains('on') };
});
const snap = async (p, n) => { if (out) await p.screenshot({ path: path.join(out, n + '.png') }); };
const makeBlack = async p => ({ name: 'dark.png', mimeType: 'image/png', buffer: Buffer.from(await p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d'), im = g.createImageData(1200, 900);
  for (let i = 0; i < im.data.length; i += 4) { const v = 10 + Math.random() * 6; im.data[i] = v; im.data[i + 1] = v + 2; im.data[i + 2] = v + 8; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return c.toDataURL('image/png').split(',')[1];
}), 'base64') });
const openFile = async (p, f) => { await p.setInputFiles('#fileIn', f); await p.waitForFunction(() => document.body.dataset.screen === 'answer', null, { timeout: 30000 }); await p.waitForTimeout(700); };
const sky = async p => { await p.waitForFunction(() => document.body.dataset.screen === 'sky', null, { timeout: 10000 }); await p.waitForTimeout(900); return state(p); };
(async () => {
  // 1. with a camera
  {
    const cs = 'camera';
    const { b, p } = await openCam({ y4m: Y4M }); p.on('pageerror', e => errors.push(e.message));
    await p.waitForTimeout(1500); black = await makeBlack(p);
    let s = await state(p); ck(cs, 'starts on the live camera with the shutter', s.cam === 'on' && s.shutter, s);
    // a photo with no stars: "shoot again" goes back to the live camera
    await openFile(p, black); s = await state(p); ck(cs, 'no stars: the answer offers shoot again', s.again, s); await snap(p, '1-nostars-answer');
    await p.click('#aAgain'); s = await sky(p);
    ck(cs, 'shoot again → the live camera, shutter ready, photo gone', s.cam === 'on' && s.shutter && !s.photoOn, s);
    // the photo's answer closed with the back arrow: the photo stays, with ways out
    await openFile(p, black); await p.click('#ansBack'); s = await sky(p); await snap(p, '2-photo-open');
    ck(cs, 'photo open: back to camera shown', s.camBack, s); ck(cs, 'photo open: open another photo shown', s.photoBtn, s);
    ck(cs, 'photo open: see the result shown', s.ansShow, s); ck(cs, 'photo open: no shutter', !s.shutter, s);
    await p.click('#ansShow'); await p.waitForTimeout(600); s = await state(p); ck(cs, 'see the result → the answer again', s.screen === 'answer', s);
    await p.click('#ansBack'); await sky(p); await p.click('#camBack'); s = await sky(p);
    ck(cs, 'back to camera → the live camera, shutter ready', s.cam === 'on' && s.shutter && !s.photoOn && !s.camBack && !s.ansShow, s);
    // a photo with stars but no time: start over also gets back to the camera
    const png = await p.evaluate(async () => { const d = await window.__starnav.call('demoShot', { k: 0 }); const c = document.createElement('canvas'); c.width = d.w; c.height = d.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.rgba), d.w, d.h), 0, 0); return c.toDataURL('image/png').split(',')[1]; });
    await openFile(p, { name: 'sim-sky.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await snap(p, '3-stars-no-time');
    await p.click('#ansBack'); s = await sky(p); ck(cs, 'stars, no time: photo open with back to camera', s.camBack && s.ansShow, s);
    await p.click('#ansShow'); await p.waitForTimeout(600); await p.click('#sheet .grab-area'); await p.waitForTimeout(700); await p.click('#aNew'); s = await sky(p);
    ck(cs, 'start over → the live camera', s.cam === 'on' && s.shutter && !s.photoOn, s);
    await b.close();
  }
  // 2. no camera at all
  {
    const cs = 'no camera';
    const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 15'], deviceScaleFactor: 2, timezoneId: 'Asia/Bangkok' });
    await ctx.addInitScript(() => localStorage.setItem('starnav.lang', 'th'));
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.goto(URL); await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 }); await p.waitForTimeout(1200);
    let s = await state(p); ck(cs, 'starts on the no-camera screen', s.empty, s);
    // an unreadable file: a plain message, and the screen as it was
    await p.setInputFiles('#fileIn', { name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') }); await p.waitForTimeout(1200);
    const msg = await p.evaluate(() => document.getElementById('modal').textContent); await snap(p, '5-unreadable');
    ck(cs, 'unreadable file: says so plainly, no stack trace', /อ่านรูปนี้ไม่ได้/.test(msg) && !/Error/.test(msg), msg);
    await p.click('#modal .btn'); s = await state(p); ck(cs, 'unreadable file: closes back to the no-camera screen', s.empty, s);
    await openFile(p, black); await p.click('#aAgain'); s = await sky(p); await snap(p, '4-no-camera-after-shoot-again');
    ck(cs, 'shoot again with no camera → the no-camera screen (open photo, try again, demo)', s.empty && !s.photoOn, s);
    await openFile(p, black); await p.click('#ansBack'); s = await sky(p);
    ck(cs, 'photo open: back to camera and see the result shown', s.camBack && s.ansShow && s.photoBtn, s);
    await p.click('#camBack'); s = await sky(p); ck(cs, 'back to camera with no camera → the no-camera screen', s.empty && !s.camBack, s);
    await b.close();
  }
  const res = { checks: checks.length, failed: checks.filter(c => !c.ok).length, errors, list: checks };
  fs.writeFileSync(path.join(__dirname, '../results/ways_out.json'), JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ checks: res.checks, failed: res.failed, errors }));
  for (const c of checks) if (!c.ok) console.log('FAIL', c.case, c.what, JSON.stringify(c.shown));
})();
