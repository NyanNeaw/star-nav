// Render the method film frame by frame (its clock is deterministic) and make an
// MP4 with ffmpeg. The data is the SIMULATED demo (worker 'demoShot'), solved by
// the app exactly as photos are.
//   node film_video.cjs OUT.mp4 [--shots 4] [--from 0] [--to 49] [--fps 60] [--notilt] [--lang th] [--scale 2] [--calm]
const { openFilm } = require('./film_lib.cjs'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process');
const args = process.argv.slice(2), out = args[0];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const N = +opt('shots', 4), fps = +opt('fps', 60), lang = opt('lang', 'th'), scale = +opt('scale', 2), notilt = !!opt('notilt', false), calm = !!opt('calm', false);
(async () => {
  const { b, p } = await openFilm({ N, notilt, lang, scale, calm });
  const dur = await p.evaluate(() => window.__film.duration);
  const t0 = +opt('from', 0), t1 = Math.min(+opt('to', dur), dur);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-'));
  const n = Math.round((t1 - t0) * fps) + 1;
  const tt = Date.now();
  for (let i = 0; i < n; i++) {
    await p.evaluate(t => window.__film.seek(t), Math.min(t1, t0 + i / fps));
    fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 92 }));
  }
  console.log('frames', n, 'in', ((Date.now() - tt) / 1000).toFixed(0), 's');
  await b.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, '%05d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-preset', 'slow', '-movflags', '+faststart', out], { stdio: 'inherit' });
  fs.rmSync(dir, { recursive: true });
  console.log('wrote', out, (fs.statSync(out).size / 1e6).toFixed(1), 'MB');
})();
