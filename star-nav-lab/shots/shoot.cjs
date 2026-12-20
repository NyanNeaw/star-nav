// Screenshots of every screen at iPhone 15 size (393 × 659 pt viewport in
// Playwright's iPhone 15 profile, ×2), into star-nav-lab/screenshots/.
//   node shoot.cjs [OUTDIR]        (server as in star-nav-lab/README.md)
// Every picture and sensor reading in them is SIMULATED (the demo sky over
// Loei, 15 Jan 2026 21:30, or the simulated camera feed); the app labels
// them so on screen. The photos from the original brief are not used.
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs');
const { open: openCam } = require('./fakecam.cjs');
const os = require('os'), { execFileSync } = require('child_process');
const Y4M = path.join(os.tmpdir(), 'starnav-sky.y4m');
if (!fs.existsSync(Y4M)) execFileSync('node', [path.join(__dirname, 'fake_sky_y4m.mjs'), Y4M], { stdio: 'inherit' });
const out = path.resolve(process.argv[2] || path.join(__dirname, '../screenshots'));
const URL = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
fs.mkdirSync(out, { recursive: true });
let b;
async function page({ lang = 'th', red = false } = {}) {
  const ctx = await b.newContext({ ...devices['iPhone 15'], deviceScaleFactor: 2, timezoneId: 'Asia/Bangkok', locale: 'en-GB' });
  await ctx.addInitScript(([l, red]) => { localStorage.setItem('starnav.lang', l); if (red) localStorage.setItem('starnav.settings', JSON.stringify({ red: true })); }, [lang, red]);
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto(URL);
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  await p.waitForTimeout(500);
  return p;
}
const snap = async (p, name, wait = 700) => { await p.waitForTimeout(wait); await p.screenshot({ path: `${out}/${name}.png` }); console.log('saved', name); };
// n simulated shots through the app, as the demo does them
const shots = (p, n, opts = {}) => p.evaluate(async ([n, opts]) => {
  const S = window.__starnav; await S.call('reset');
  for (let k = 0; k < n; k++) {
    const d = await S.call('demoShot', { k });
    const rgba = new Uint8ClampedArray(d.rgba); S.showSim(rgba, d.w, d.h);
    const res = await S.call('photo', { rgba: rgba.slice().buffer, w: d.w, h: d.h, utcMs: d.utcMs, upDev: opts.noTilt ? null : d.upDev, weather: { P: 1010, T: 25 }, budgetMs: 4000, trace: true, kind: 'demo', simulated: true });
    await S.solved(res, { source: 'camera', utcMs: d.utcMs, tzH: 7, simulated: true, noUp: !!opts.noTilt });
  }
}, [n, opts]);
const tool = async (p, i) => { await p.click('#toolsBtn'); await p.waitForTimeout(450); await p.locator('#toolList .item').nth(i).click(); await p.waitForTimeout(700); };
const scrollPanel = (p, y) => p.evaluate(y => { for (const e of document.querySelectorAll('#panel *')) if (e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop = y; }, y);
const scrollSheet = (p, y) => p.evaluate(y => { const e = document.querySelector('#sheet .scroll'); if (e) e.scrollTop = y; }, y);

(async () => {
  b = await chromium.launch();
  let p = await page();
  await snap(p, '01-no-camera');
  // the demo, mid-countdown
  await p.click('#emptyDemo'); await p.waitForTimeout(1900); await snap(p, '02-demo-countdown', 0);
  await p.click('.demobar [data-stop]'); await p.waitForTimeout(800);
  await p.close();

  // the simulated camera feed: live sky with tilt tape and direction
  { const { b: cb, p: cp } = await openCam({ y4m: Y4M, scale: 2 }); await cp.waitForTimeout(1500); await cp.screenshot({ path: `${out}/03-sky-simulated-camera.png` }); console.log('saved 03');
    await cp.click('#shutter'); await cp.waitForTimeout(1600); await cp.screenshot({ path: `${out}/04-shooting.png` }); console.log('saved 04');
    await cp.waitForFunction(() => document.body.dataset.screen === 'answer', null, { timeout: 30000 }); await cp.waitForTimeout(1200);
    await cp.screenshot({ path: `${out}/05-answer-camera-one-shot.png` }); console.log('saved 05'); await cb.close(); }

  p = await page();
  await shots(p, 1); await snap(p, '06-answer-one-shot', 1200);
  await shots(p, 4); await snap(p, '07-answer-four-shots', 1200);
  await p.click('#sheet .grab-area'); await snap(p, '08-answer-details');
  await p.click('#sheet .grab-area'); await p.waitForTimeout(500);
  // method view
  await p.click('#aMethod'); await snap(p, '09-method-choose');
  await p.click('#filmRoot [data-film]'); await p.waitForFunction(() => window.__film, null, { timeout: 20000 });
  for (const [t, name] of [[1.9, '10-film-starlight'], [9.6, '11-film-triangles'], [16.4, '12-film-odds'], [26.5, '13-film-refraction'], [32.6, '14-film-touchdown'], [39.6, '15-film-more-shots']]) {
    await p.evaluate(t => { const f = window.__film; document.querySelector('[data-pp]').click(); f.seek(t); }, t);
    await snap(p, name, 300);
    await p.evaluate(() => document.querySelector('[data-pp]').click());
  }
  await p.click('#filmRoot [data-x]'); await p.waitForTimeout(500);
  await p.click('#aMethod'); await p.click('#filmRoot [data-steps]'); await p.waitForTimeout(1800);
  await snap(p, '16-steps-01');
  for (const [k, name] of [[3, '17-steps-04-triangles'], [5, '18-steps-06-odds'], [7, '19-steps-08-gravity'], [11, '20-steps-12-shots']]) { await p.click(`.sv-chips button[data-k="${k}"]`); await snap(p, name, 1600); }
  await p.click('.steps-view [data-x]'); await p.waitForTimeout(500);
  // map
  await p.click('#aMap'); await snap(p, '21-map', 1400);
  await p.mouse.click(330, 170); await snap(p, '22-map-pin', 900);
  await p.click('#mapMe'); await p.waitForTimeout(700); await p.mouse.click(205, 340); await snap(p, '23-map-pin-inside', 900);
  await p.click('#mapBack'); await p.waitForTimeout(500); await p.click('#ansBack'); await p.waitForTimeout(600);
  // tools and panels
  await p.click('#toolsBtn'); await snap(p, '24-tools');
  await p.locator('#toolList .item').nth(1).click(); await snap(p, '25-angles');
  await p.close();

  // typed angles → answer with the globe (the worked example: SIMULATED altitudes)
  p = await page();
  const ex = await p.evaluate(() => window.__starnav.call('example'));
  await tool(p, 1);
  await p.evaluate(ex => {
    const rows = [...document.querySelectorAll('#aRows .arow')], hip = { Altair: 97649, Fomalhaut: 113368 };
    ex.stars.forEach((s, k) => { rows[k].children[0].value = String(hip[s.name]); rows[k].children[1].value = s.hApp.toFixed(2); });
    document.getElementById('aTime').value = new Date(ex.utcMs + 7 * 3600e3).toISOString().slice(0, 16);
  }, ex);
  await p.click('#aSolve'); await p.waitForTimeout(900);
  await p.click('#sheet .grab-area'); await p.waitForTimeout(500);
  await p.evaluate(() => document.getElementById('ansGlobe').scrollIntoView()); await snap(p, '26-angles-globe', 6500);
  await p.close();

  p = await page();
  await tool(p, 2); await snap(p, '27-hand-two-stars');
  await scrollPanel(p, 1500); await snap(p, '28-hand-steps', 1600);
  await scrollPanel(p, 99999); await snap(p, '29-hand-globe', 6500);
  await p.locator('.seg button').nth(1).click(); await scrollPanel(p, 99999); await snap(p, '30-hand-polaris-globe', 6500);
  await p.locator('.seg button').nth(2).click(); await scrollPanel(p, 0); await snap(p, '31-hand-distance', 1200);
  await p.click('#panelBack'); await p.waitForTimeout(400);
  await tool(p, 3); await snap(p, '32-simulator');
  await p.click('#panelBack'); await p.waitForTimeout(400);
  await tool(p, 4); await snap(p, '33-saved-empty');
  await p.click('#panelBack'); await p.waitForTimeout(400);
  await p.click('#gearBtn'); await snap(p, '34-settings');
  await p.close();

  // answers that are not a position
  p = await page();
  await shots(p, 1, { noTilt: true }); await snap(p, '35-answer-no-tilt', 1200);
  await p.evaluate(() => window.__starnav.renderAnswer({ kind: 'nostars', named: [], detected: 1, simulated: true })); await snap(p, '36-answer-no-stars');
  await p.evaluate(() => window.__starnav.renderAnswer({ kind: 'toofew', named: [], detected: 6, simulated: true })); await snap(p, '37-answer-too-few');
  await p.evaluate(() => { const a = window.__starnav.app; window.__starnav.renderAnswer({ kind: 'notime', named: ['Sirius', 'Canopus', 'Rigel'], guessUtc: Date.UTC(2026, 0, 15, 14, 30), utcMs: Date.UTC(2026, 0, 15, 14, 30), tzH: 7, simulated: true }); });
  await snap(p, '38-answer-no-time');
  await shots(p, 4);
  await p.evaluate(() => { const a = { ...window.__starnav.app.answer, timeWrong: 12 }; window.__starnav.renderAnswer(a); }); await snap(p, '39-answer-time-wrong', 900);
  await p.close();

  // red mode
  p = await page({ red: true });
  await shots(p, 4); await snap(p, '40-red-answer', 1200);
  await p.click('#aMap'); await p.waitForTimeout(1300); await p.mouse.click(330, 170); await snap(p, '41-red-map', 900);
  await p.close();
  // English
  p = await page({ lang: 'en' });
  await snap(p, '42-en-no-camera');
  await shots(p, 4); await snap(p, '43-en-answer', 1200);
  await p.click('#aMap'); await p.waitForTimeout(1300); await p.mouse.click(330, 170); await snap(p, '44-en-map', 900);
  await p.click('#mapBack'); await p.waitForTimeout(400); await p.click('#aMethod'); await p.click('#filmRoot [data-steps]'); await p.waitForTimeout(1500);
  await p.click('.sv-chips button[data-k="9"]'); await snap(p, '45-en-steps-earth', 1600);
  await p.close();
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
