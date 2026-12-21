// Open the app with a SIMULATED camera (a .y4m from fake_sky_y4m.mjs) and
// SIMULATED tilt sensors that report the "up" of that simulated sky.
//   const { open } = require('./fakecam.cjs'); const { b, p } = await open({ y4m, ... })
const { chromium, devices } = require('playwright');
const URL = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
// "up" of the simulated sky in fake_sky_y4m.mjs (device frame), and the matching beta, gamma
const UP = [-0.018493915614698472, 0.5295964517353737, -0.8480480961564258];
const BETA = 180 - Math.asin(UP[1]) * 180 / Math.PI, GAMMA = Math.atan2(-UP[0], -UP[2]) * 180 / Math.PI * -1;
async function open({ y4m, lang = 'th', scale = 2, reducedMotion = 'no-preference', video = null, heading = 160 } = {}) {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(y4m ? [`--use-file-for-fake-video-capture=${y4m}`] : [])] });
  const ctx = await b.newContext({ ...devices['iPhone 15'], deviceScaleFactor: scale, timezoneId: 'Asia/Bangkok', locale: 'en-GB', permissions: ['camera'], reducedMotion,
    ...(video ? { recordVideo: { dir: video, size: { width: 393, height: 659 } } } : {}) });
  await ctx.addInitScript(([l, up, beta, gamma, heading]) => {
    localStorage.setItem('starnav.lang', l); window.__starnavSimFeed = true;
    let k = 0;
    setInterval(() => {
      k++;
      const n = () => (Math.sin(k * 1.7) + Math.sin(k * 0.61)) * 0.002;
      const g = up.map((x, i) => 9.81 * (x + n() * (i + 1)));
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: g[0], y: g[1], z: g[2] }, interval: 16 }));
      const e = new DeviceOrientationEvent('deviceorientation', { beta, gamma, alpha: 0, absolute: false });
      Object.defineProperty(e, 'webkitCompassHeading', { value: heading }); window.dispatchEvent(e);
    }, 16);
  }, [lang, UP, BETA, GAMMA, heading]);
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(Date.UTC(2026, 0, 15, 14, 30)));   // the simulated sky's time
  p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto(URL);
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  return { b, ctx, p };
}
module.exports = { open, UP, BETA, GAMMA };
