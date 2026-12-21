// Runs inside the app page (method_values.cjs loads it). Returns every check.
(async () => {
  const S = window.__starnav, base = new URL('./', location.href).href;
  const A = await import(base + 'js/astro.js');
  const { prepareCatalog } = await import(base + 'js/catalog.js');
  const { pixelToRay } = await import(base + 'js/solve.js');
  const { luminance, detectStars } = await import(base + 'js/detect.js');
  const { stepData } = await import(base + 'js/methoddata.js');
  const { makeDov } = await import(base + 'js/dov.js');
  const dovGrid = makeDov(await (await fetch(base + 'data/dov_th.json')).json(), await (await fetch(base + 'data/dov_th.bin')).arrayBuffer());
  const eop = await (await fetch(base + 'data/eop.json')).json();
  const cat = prepareCatalog(await (await fetch(base + 'data/stars.json')).json());
  const D = 180 / Math.PI, checks = [];
  const ck = (cs, step, what, shown, want, tol) => {
    const ok = typeof want === 'string' ? shown === want : Math.abs(shown - want) <= tol;
    checks.push({ case: cs, step, what, shown, want, tol, ok });
  };
  const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  const shape = v => { const s = [ang(v[1], v[2]), ang(v[0], v[2]), ang(v[0], v[1])].sort((x, y) => x - y); return { k1: s[0] / s[2], k2: s[1] / s[2] }; };
  const logTail = (n, k, p) => { let tot = 0; for (let j = Math.max(0, k); j <= n; j++) { let lc = 0; for (let i = 1; i <= j; i++) lc += Math.log(n - i + 1) - Math.log(i); tot += Math.exp(lc + j * Math.log(p) + (n - j) * Math.log1p(-p)); } return Math.log10(tot); };
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const wrap180 = x => ((x % 360) + 540) % 360 - 180;

  async function shot(k, upDev) {
    const d = await S.call('demoShot', { k });
    const rgba = new Uint8ClampedArray(d.rgba);
    const res = await S.call('photo', { rgba: rgba.slice().buffer, w: d.w, h: d.h, utcMs: d.utcMs, upDev: upDev === undefined ? d.upDev : upDev, weather: { P: 1010, T: 25 }, budgetMs: 4000, trace: true, kind: 'demo', simulated: true });
    return { d, rgba, res };
  }
  function checkTrace(cs, { d, rgba, res }, sessions) {
    const T = res.trace, Sv = T.solve, Dt = T.detect, steps = stepData(T), row = (id, i) => steps.find(s => s.id === id)?.rows[i];
    // light
    ck(cs, 'light', 'w×h', row('light', 0)[1], `${res.w} × ${res.h}`);
    ck(cs, 'light', 'f vs solver field of view', row('light', 2)[1], Math.hypot(res.w, res.h) / 2 / Math.tan(res.fovDeg / 2 / D), 1e-6);
    // detect: run the detector again here, on the same pixels
    const det = detectStars(luminance(rgba, d.w, d.h), d.w, d.h, { sigma: 5 });
    ck(cs, 'detect', 'stars found', row('detect', 3)[1], res.detected, 0);
    ck(cs, 'detect', 'stars found (detector run again)', row('detect', 3)[1], det.stars.length, 0);
    ck(cs, 'detect', 'sky level = median of the grid', row('detect', 0)[1], med(Dt.bg), 0.051);
    ck(cs, 'detect', 'noise = median of the grid', row('detect', 1)[1], med(Dt.sg), 0.0051);
    const b = det.stars[0];
    ck(cs, 'detect', 'brightest centre', row('detect', 4)[1], `${b.x.toFixed(3)}, ${b.y.toFixed(3)}`);
    // rays and triangles: shapes worked out again from the pixels and the catalogue
    const h = Sv.hyp;
    ck(cs, 'rays', 'field of view from guessed f', row('rays', 1)[1], 2 * Math.atan(Math.hypot(T.w, T.h) / 2 / h.fGuess) * D, 1e-9);
    ck(cs, 'rays', 'guess is in the list', Sv.fGuesses.indexOf(h.fGuess) >= 0 ? 1 : 0, 1, 0);
    const cam0 = { cx: Sv.cx, cy: Sv.cy, f: h.fGuess, k1: 0 };
    const si = shape(h.img.map(i => pixelToRay(det.stars[i].x, det.stars[i].y, cam0)));
    const sc = shape(h.cat.map(i => [cat.index.vecs[3 * i], cat.index.vecs[3 * i + 1], cat.index.vecs[3 * i + 2]]));
    ck(cs, 'triangles', 's1/s3 picture', row('triangles', 1)[1], si.k1, 1e-9); ck(cs, 'triangles', 's1/s3 catalogue', row('triangles', 2)[1], sc.k1, 1e-9);
    ck(cs, 'triangles', 's2/s3 picture', row('triangles', 3)[1], si.k2, 1e-9); ck(cs, 'triangles', 's2/s3 catalogue', row('triangles', 4)[1], sc.k2, 1e-9);
    ck(cs, 'triangles', 'shapes agree within the key tolerance', Math.max(Math.abs(si.k1 - sc.k1), Math.abs(si.k2 - sc.k2)) <= 0.012 ? 1 : 0, 1, 0);
    // lock
    ck(cs, 'lock', 'centre RA vs solver', Sv.centre.ra, res.centre.ra, 1e-9); ck(cs, 'lock', 'centre Dec vs solver', Sv.centre.dec, res.centre.dec, 1e-9);
    // odds: the binomial tail again, from n, k, p
    ck(cs, 'odds', 'matched k vs solver matches', row('odds', 1)[1], res.matches.length, 0);
    ck(cs, 'odds', 'log10 (P × shapes tried) vs solver odds', row('odds', 5)[1], -res.log10Odds, 1e-9);
    ck(cs, 'odds', 'log10 P + log10 shapes tried = − solver odds', row('odds', 4)[1] + Math.log10(Math.max(1, h.hypothesesAt)), -res.log10Odds, 1e-9);
    ck(cs, 'odds', 'log10 P recomputed from n, k, p', row('odds', 4)[1], logTail(Sv.n, Sv.k - 2, Sv.p), 0.05);
    // distort
    ck(cs, 'distort', 'final RMS vs solver', steps.find(s => s.id === 'distort').rows.at(-1)[1], res.rmsPx, 1e-9);
    ck(cs, 'distort', 'f vs solver field of view', row('distort', 1)[1], Math.hypot(res.w, res.h) / 2 / Math.tan(res.fovDeg / 2 / D), 1e-6);
    if (!res.shot) { checks.push({ case: cs, step: 'stop', what: 'no tilt: the steps stop after the lens', shown: steps.map(s => s.id).join(','), want: 'light..distort', ok: steps.at(-1).id === 'distort' && !T.shot }); return; }
    // time: worked out again from the clock and the IERS table
    const ctx = A.makeContext(d.utcMs, eop), ti = T.time;
    ck(cs, 'earth', 'DUT1', row('earth', 1)[1], ctx.dut1, 1e-9); ck(cs, 'earth', 'DUT1 vs solver', ti.dut1, res.dut1, 1e-12);
    ck(cs, 'earth', 'GMST', row('earth', 2)[1], ctx.gmst * D, 1e-9);
    ck(cs, 'earth', 'equation of the equinoxes (″)', row('earth', 3)[1], ctx.eqeq * D * 3600, 1e-6);
    ck(cs, 'earth', 'GAST', row('earth', 4)[1], A.wrap2pi(ctx.gast) * D, 1e-9);
    ck(cs, 'earth', 'UTC', row('earth', 0)[1], new Date(d.utcMs).toISOString().replace('T', ' ').slice(0, 19));
    const sh = T.shot, z = T.zenith;
    // gravity
    ck(cs, 'gravity', 'camera altitude vs solver', row('gravity', 1)[1], res.shot.axisAlt, 1e-9); ck(cs, 'gravity', 'camera azimuth vs solver', row('gravity', 2)[1], res.shot.axisAz, 1e-9);
    // refraction: the lowest star's bend from the engine's refraction formula
    const rf = sh.refraction.reduce((a, b) => (b.alt < a.alt ? b : a));
    const rc = A.refco(1010, 25, 0.6);
    const want = A.refractionFromTrue(rf.alt / D, rc) / A.AS2R;
    ck(cs, 'refract', `refraction of ${T.stars[rf.cat]?.name} at ${rf.alt.toFixed(1)}° (″)`, rf.refrAs, want, 0.05 * want + 0.05);
    ck(cs, 'refract', 'passes', sh.iters.length, 6, 0);
    // land
    ck(cs, 'land', 'zenith Dec = latitude', row('land', 0)[1], z.dec, 1e-12);
    ck(cs, 'land', 'α − GAST', z.lonI, wrap180(z.ra - ti.gastDeg), 1e-9);
    ck(cs, 'land', 'polar motion x (″)', ti.xpAs, ctx.xp / A.AS2R, 1e-9); ck(cs, 'land', 'polar motion y (″)', ti.ypAs, ctx.yp / A.AS2R, 1e-9);
    ck(cs, 'land', 'after polar motion (astronomic) latitude vs solver', z.lat, res.shot.lat, 1e-9); ck(cs, 'land', 'after polar motion (astronomic) longitude vs solver', z.lon, res.shot.lon, 1e-9);
    // the gravity tilt (GGMplus grid) looked up again here, then geodetic = astronomic − deflection
    const g = dovGrid.toGeodetic(res.shot.lat, res.shot.lon);
    ck(cs, 'land', 'this shot latitude (geodetic)', z.latG, g.lat, 1e-9); ck(cs, 'land', 'this shot longitude (geodetic)', z.lonG, g.lon, 1e-9);
    if (g.dov) { ck(cs, 'land', 'ξ (″)', z.dov.xi, g.dov.xi, 1e-9); ck(cs, 'land', 'η (″)', z.dov.eta, g.dov.eta, 1e-9); }
    // shots: every prefix against the answer the solver gave after that many shots
    T.session.prefix.forEach((p, i) => { if (p && sessions[i]) ck(cs, 'shots', `± after ${i + 1} shot(s) vs solver`, p.sigmaKm, sessions[i].sigmaKm, 1e-9); });
    ck(cs, 'shots', 'answer latitude vs solver', T.session.final.lat, res.session.lat, 1e-12); ck(cs, 'shots', 'answer longitude vs solver', T.session.final.lon, res.session.lon, 1e-12);
  }

  await S.call('reset');
  const sessions = [], traces = [], all = []; let last = null;
  for (let k = 0; k < 4; k++) {
    const r = await shot(k); sessions.push(r.res.session); checkTrace(`demo shot ${k + 1}/4`, r, sessions); traces.push(r.res.trace); last = r; all.push({ d: r.d, res: r.res });
  }
  await S.call('reset');
  const nt = await shot(1, null); checkTrace('no tilt', nt, []);
  window.__mvTraces = { four: traces[3], notilt: nt.res.trace };
  window.__mvRaw = { four: last, notilt: nt, all };   // pixels and the solver's answer, for the film check (all: each shot of the session; all[0] is a session of one shot)
  return checks;
})()
