// Render the method film frame by frame (its clock is deterministic) and
// make an MP4 with ffmpeg. The data is the SIMULATED demo (worker 'demoShot').
//   node film_video.cjs OUT.mp4 [--shots 4] [--style dome|chart] [--from 0] [--to 40] [--fps 30] [--notilt] [--lang th] [--scale 2]
const { chromium, devices } = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process');
const URL = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
const args = process.argv.slice(2), out = args[0];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const N = +opt('shots', 4), style = opt('style', 'dome'), fps = +opt('fps', 30), lang = opt('lang', 'th'), scale = +opt('scale', 2), notilt = !!opt('notilt', false);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 15'], deviceScaleFactor: scale });
  await ctx.addInitScript(l => localStorage.setItem('starnav.lang', l), lang);
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto(URL); await p.waitForFunction(() => document.body.dataset.ready === '1');
  // the simulated shots, solved by the app exactly as photos are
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
  await p.click('#aMethod'); await p.click('[data-film]');
  await p.waitForFunction(() => window.__film);
  await p.click('[data-pp]');   // pause the live clock; frames are drawn by seek()
  await p.evaluate(s => { window.__film.style = s; window.__film._setup(); }, style);
  await p.addStyleTag({ content: '.fbar, .fctl, .fend { display: none !important; }' });
  const dur = await p.evaluate(() => window.__film.duration);
  const t0 = +opt('from', 0), t1 = Math.min(+opt('to', dur), dur);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-'));
  const n = Math.round((t1 - t0) * fps);
  const tt = Date.now();
  for (let i = 0; i < n; i++) {
    await p.evaluate(t => window.__film.seek(t), t0 + i / fps);
    fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 92 }));
  }
  console.log('frames', n, 'in', ((Date.now() - tt) / 1000).toFixed(0), 's');
  await b.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, '%05d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', '-preset', 'slow', '-movflags', '+faststart', out], { stdio: 'inherit' });
  fs.rmSync(dir, { recursive: true });
  console.log('wrote', out, (fs.statSync(out).size / 1e6).toFixed(1), 'MB');
})();
