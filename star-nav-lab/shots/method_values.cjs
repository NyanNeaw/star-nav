// The method view's numbers against the solver: node method_values.cjs
// A. Every number the steps view shows, for four SIMULATED demo shots and one
//    picture without tilt, is compared with the solver's own output or worked
//    out again here (detector run again on the same pixels, triangle shapes
//    from the pixels and the catalogue, the binomial tail, sidereal time and
//    polar motion from the IERS table, refraction from the engine's formula).
// B. The steps view is opened for those pictures and the text on screen is
//    read back and compared with the same numbers (to the digits shown).
// C. The film's big number at the end of each step, against the same numbers.
// Writes star-nav-lab/results/method_values.json; exits 1 on any mismatch.
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const URL = process.env.STARNAV_URL || 'http://localhost:8765/star-nav/';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 15'], deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(URL);
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  const A = await p.evaluate(fs.readFileSync(path.join(__dirname, 'method_values.page.js'), 'utf8'));
  // B: what is on screen
  const B = [];
  for (const which of ['four', 'notilt']) {
    const r = await p.evaluate(async which => {
      const base = new URL('./', location.href).href;
      const { stepData } = await import(base + 'js/methoddata.js');
      const { openSteps } = await import(base + 'js/steps.js');
      const T = window.__mvTraces[which], data = stepData(T);
      document.getElementById('filmRoot').className = 'method open';
      const view = await openSteps(T, { frame: null, places: window.__starnav.app.places }, () => {});
      const out = [];
      const n = document.querySelectorAll('.sv-chips button').length;
      for (let i = 0; i < n; i++) {
        view.show(i);
        const title = document.querySelector('.sv-body h2').textContent;
        const shown = [...document.querySelectorAll('.sv-rows .fact')].map(f => [f.children[0].textContent, f.children[1].textContent]);
        const st = data.find(s => s.title === title);
        if (!st) { out.push({ title, extra: true, rows: shown.length }); continue; }
        st.rows.forEach(([k, v, u, dp], j) => {
          const s = shown[j] || ['', ''];
          let ok = s[0] === k;
          if (typeof v === 'number') { const num = parseFloat(s[1].replace(/[^0-9eE+\-.]/g, '')); ok = ok && Math.abs(num - v) <= (dp != null ? 0.5 * 10 ** -dp + 1e-12 : 0); }
          else ok = ok && s[1].startsWith(String(v));
          out.push({ step: st.id, label: k, value: v, shown: s[1], ok });
        });
      }
      document.querySelector('.steps-view [data-x]').click();
      return { ids: [...document.querySelectorAll('.sv-chips button')].length, out };
    }, which);
    B.push({ which, ...r });
  }
  // C: the film's big numbers, read at the end of each step
  const C = await p.evaluate(async () => {
    const base = new URL('./', location.href).href;
    const { makeFilm } = await import(base + 'js/method.js');
    const { refractionExample } = await import(base + 'js/methoddata.js');
    const T = window.__mvTraces.four, S = T.solve, z = T.zenith;
    const f = await makeFilm(document.createElement('canvas'), T, { frame: null, places: null }, { w: 393, h: 659, dpr: 1, calm: true });
    const want = { light: [S.f], detect: [T.detect.n], rays: [S.hyp.fGuess], triangles: [S.hyp.shapeImg.k1, S.hyp.shapeCat.k1], lock: [S.stages[0].n], odds: [S.logP], distort: [S.rms],
      gravity: [z.dec], refract: [refractionExample(T).refrAs], earth: [T.time.gastDeg], land: [z.latG, z.lonG], shots: [T.session.prefix.filter(Boolean).at(-1).sigmaKm] };
    return f.ids.map((id, i) => {
      const [a, b] = f.span[i]; f.seek(a + (b - a) * 0.97); const text = f.hero(i);
      const nums = (text.match(/-?\d+(\.\d+)?/g) || []).map(Number), dps = (text.match(/-?\d+(\.\d+)?/g) || []).map(x => (x.split('.')[1] || '').length);
      const ok = (want[id] || []).every(w => nums.some((n, j) => Math.abs(n - w) <= 0.5 * 10 ** -dps[j] + 1e-9));
      return { id, text, want: want[id], ok };
    });
  });
  const bRows = B.flatMap(x => x.out.filter(o => !o.extra));
  const res = { checksSolver: A.length, failedSolver: A.filter(c => !c.ok), rowsOnScreen: bRows.length, failedScreen: bRows.filter(o => !o.ok), filmNumbers: C.length, failedFilm: C.filter(c => !c.ok), noTiltEndsAsk: B[1].out.some(o => o.extra), errors };
  fs.writeFileSync(path.join(__dirname, '../results/method_values.json'), JSON.stringify({ ...res, solver: A, screen: B, film: C }, null, 1));
  console.log(JSON.stringify({ checksSolver: res.checksSolver, failedSolver: res.failedSolver.length, rowsOnScreen: res.rowsOnScreen, failedScreen: res.failedScreen.length, filmNumbers: res.filmNumbers, failedFilm: res.failedFilm, noTiltEndsAsk: res.noTiltEndsAsk, errors }));
  if (res.failedSolver.length) console.log('solver mismatches', JSON.stringify(res.failedSolver.slice(0, 12), null, 1));
  if (res.failedScreen.length) console.log('screen mismatches', JSON.stringify(res.failedScreen.slice(0, 12), null, 1));
  await b.close();
  process.exit(res.failedSolver.length || res.failedScreen.length || res.failedFilm.length || errors.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
