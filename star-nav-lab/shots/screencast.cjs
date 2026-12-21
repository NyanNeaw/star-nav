// Records a page at full device resolution through Chrome's screencast (CDP),
// then makes an MP4 at a constant 30 fps with ffmpeg. Playwright's recordVideo
// draws the page at CSS size into a corner of a 2× frame, and the screencast of
// an emulated 2× device is CSS size too, so `phone()` makes the browser window
// itself the phone: 393 × 659 CSS px at a real device scale of 2.
// Real time, headless Chromium: a stutter here says nothing about an iPhone (TESTS.md T13).
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');

async function phone(chromium, { scale = 2, lang = 'th' } = {}) {
  const { devices } = require('playwright'); const d = devices['iPhone 15'], vp = d.viewport;
  const b = await chromium.launch({ args: [`--force-device-scale-factor=${scale}`, `--window-size=${vp.width},${vp.height}`] });
  const ctx = await b.newContext({ viewport: null, userAgent: d.userAgent, hasTouch: true, timezoneId: 'Asia/Bangkok' });
  await ctx.addInitScript(l => localStorage.setItem('starnav.lang', l), lang);
  return { b, ctx, w: vp.width * scale, h: vp.height * scale };
}

async function start(page, { w, h }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cast-'));
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async f => {
    const file = path.join(dir, `f${String(frames.length).padStart(6, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ file, t: f.metadata.timestamp });
    try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: w, maxHeight: h, everyNthFrame: 1 });
  return {
    async stop(out) {
      const tEnd = Date.now() / 1000;
      await cdp.send('Page.stopScreencast').catch(() => {});
      if (!frames.length) throw new Error('no frames');
      // each frame lasts until the next one; the page sends a frame only when it repaints
      const lines = ['ffconcat version 1.0'];
      frames.forEach((f, i) => {
        const next = i + 1 < frames.length ? frames[i + 1].t : Math.max(f.t + 0.04, tEnd);
        lines.push(`file '${f.file}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
      });
      lines.push(`file '${frames[frames.length - 1].file}'`);
      const list = path.join(dir, 'list.txt'); fs.writeFileSync(list, lines.join('\n'));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list,
        '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', out], { stdio: 'inherit' });
      fs.rmSync(dir, { recursive: true, force: true });
      return { frames: frames.length, seconds: +(frames[frames.length - 1].t - frames[0].t).toFixed(1) };
    },
  };
}
module.exports = { start, phone };
