// Records the one-tap demo as a phone would show it: node demo_video.cjs OUT.mp4 [--lang th|en] [--scale 2]
// Everything in the demo is SIMULATED and labelled so on screen. Real time,
// headless Chromium: frame pacing here says nothing about an iPhone (TESTS.md T13).
const { chromium, devices } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const args = process.argv.slice(2), out = path.resolve(args[0] || 'demo.mp4');
const opt = k => { const i = args.indexOf('--' + k); return i > 0 ? args[i + 1] : null; };
const lang = opt('lang') || 'th', scale = +(opt('scale') || 2), url = opt('url') || 'http://localhost:8765/star-nav/';
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-'));
  const vp = devices['iPhone 15'].viewport;
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 15'], deviceScaleFactor: scale, timezoneId: 'Asia/Bangkok',
    recordVideo: { dir, size: { width: vp.width * scale, height: vp.height * scale } } });
  await ctx.addInitScript(l => localStorage.setItem('starnav.lang', l), lang);
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto(url);
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  await p.waitForTimeout(1200);
  await p.click('#emptyDemo');
  await p.waitForFunction(() => !document.querySelector('.demobar'), null, { timeout: 180000, polling: 500 });
  await p.waitForTimeout(1500);
  const v = p.video(); await ctx.close(); const webm = await v.path(); await b.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', '-movflags', '+faststart', out], { stdio: 'inherit' });
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('wrote', out);
})();
