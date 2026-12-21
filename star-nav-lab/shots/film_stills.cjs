// Stills of the method film: the start, middle and end of each part, and a contact sheet.
// The data is the SIMULATED demo (worker 'demoShot'), solved by the app exactly as photos are.
//   node film_stills.cjs OUTDIR [--shots 4] [--notilt] [--lang th] [--times 1,2,3] [--jpg]
const { openFilm } = require('./film_lib.cjs'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const args = process.argv.slice(2), out = args[0];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const N = +opt('shots', 4), lang = opt('lang', 'th'), notilt = !!opt('notilt', false), times = opt('times', null), ext = opt('jpg', false) ? 'jpg' : 'png';
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const { b, p } = await openFilm({ N, notilt, lang });
  const parts = await p.evaluate(() => window.__film.parts);
  const list = [];
  if (times) times.split(',').forEach((t, i) => list.push({ name: `t${String(i).padStart(2, '0')}_${t}`, t: +t }));
  else parts.forEach((q, i) => [['a', q.a + 0.05], ['m', (q.a + q.b) / 2], ['b', q.b - 0.05]].forEach(([k, t]) => list.push({ name: `${i + 1}${k}_${q.id}`, t, part: q.id })));
  for (const s of list) {
    await p.evaluate(t => window.__film.seek(t), s.t);
    s.file = path.join(out, s.name + '.' + ext);
    await p.screenshot({ path: s.file, ...(ext === 'jpg' ? { type: 'jpeg', quality: 88 } : {}) });
    s.labels = await p.evaluate(() => window.__film.drawn.slice());
  }
  fs.writeFileSync(path.join(out, 'stills.json'), JSON.stringify({ parts, stills: list.map(s => ({ name: s.name, t: +s.t.toFixed(2), labels: s.labels })) }, null, 1));
  await b.close();
  // contact sheet: one row per part, start | middle | end (built row by row: one ffmpeg with 24 inputs ran out of memory)
  if (!times) {
    const rows = [];
    parts.forEach((_, r) => {
      const row = path.join(out, `.row${r}.png`), three = list.slice(3 * r, 3 * r + 3);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...three.flatMap(s => ['-i', s.file]), '-filter_complex', '[0]scale=393:659[a];[1]scale=393:659[b];[2]scale=393:659[c];[a][b][c]hstack=3', '-frames:v', '1', row]);
      rows.push(row);
    });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...rows.flatMap(r => ['-i', r]), '-filter_complex', rows.map((_, i) => `[${i}]`).join('') + `vstack=${rows.length}`, '-frames:v', '1', ...(ext === 'jpg' ? ['-q:v', '3'] : []), path.join(out, 'contact.' + ext)]);
    rows.forEach(r => fs.rmSync(r));
  }
  console.log('wrote', list.length, 'stills to', out);
})();
