// Runs inside the app page (method_values.cjs loads it, after method_values.page.js).
// The one-shot film against the solver: every pixel, star, triangle, angle and
// number it draws, worked out again here from the pixels, the catalogue and the
// solver's answer. Returns every check.
(async () => {
  const base = new URL('./', location.href).href;
  const A = await import(base + 'js/astro.js');
  const { prepareCatalog } = await import(base + 'js/catalog.js');
  const { pixelToRay, rayToPixel } = await import(base + 'js/solve.js');
  const { luminance, detectStars } = await import(base + 'js/detect.js');
  const { makeFilm } = await import(base + 'js/method.js');
  const { rotAngle } = await import(base + 'js/film.js');
  const eop = await (await fetch(base + 'data/eop.json')).json();
  const cat = prepareCatalog(await (await fetch(base + 'data/stars.json')).json());
  const D = 180 / Math.PI, checks = [];
  const ck = (cs, part, what, shown, want, tol) => {
    const ok = typeof want === 'string' ? shown === want : Math.abs(shown - want) <= tol;
    checks.push({ case: cs, part, what, shown, want, tol, ok });
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
  const mtv = (M, v) => [0, 1, 2].map(j => M[0][j] * v[0] + M[1][j] * v[1] + M[2][j] * v[2]);
  const catV = i => [cat.index.vecs[3 * i], cat.index.vecs[3 * i + 1], cat.index.vecs[3 * i + 2]];
  const film = (T, calm = false) => makeFilm(document.createElement('canvas'), T, { frame: null, places: window.__starnav.app.places }, { w: 393, h: 659, dpr: 1, calm });

  /* ---------------------------------------------------------------- four shots */
  {
    const cs = 'demo shot 4/4', { d, rgba, res } = window.__mvRaw.four, T = res.trace, S = T.solve, h = S.hyp;
    const F = await film(T), f = F.facts;
    // 1-3. the star's pixels, the background, the threshold and the centre: the detector run again on the same pixels
    const lum = luminance(rgba, d.w, d.h), det = detectStars(lum, d.w, d.h, { sigma: 5 }), P = T.patch, q = det.stars[P.i];
    let worst = 0;
    for (let j = 0; j < 2 * P.r + 1; j++) for (let i = 0; i < 2 * P.r + 1; i++) worst = Math.max(worst, Math.abs(P.px[j * (2 * P.r + 1) + i] - lum[(P.y0 + j) * d.w + P.x0 + i]));
    ck(cs, 'terrain', `${P.px.length} pixel heights = luminance 0.3R+0.59G+0.11B (worst error)`, worst, 0, 0.005);
    ck(cs, 'terrain', 'the star is the one the triangle used, or the brightest clean one', h.img.includes(P.i) || P.i === det.stars.findIndex(s => !s.saturated) ? 1 : 0, 1, 0);
    ck(cs, 'terrain', 'peak pixel = detector peak', P.peakX * 1e4 + P.peakY, q.px * 1e4 + q.py, 0);
    ck(cs, 'terrain', 'background', f.bg, q.bg, 1e-9); ck(cs, 'terrain', 'σ', f.sg, q.sg, 1e-9);
    ck(cs, 'terrain', 'threshold = background + 5σ', f.thr, q.bg + 5 * q.sg, 1e-9);
    ck(cs, 'terrain', 'peak brightness', f.peak, Math.round(lum[q.py * d.w + q.px] * 100) / 100, 1e-9);
    ck(cs, 'terrain', 'peak is over the threshold', f.peak > f.thr ? 1 : 0, 1, 0);
    // the centre: the brightness-weighted mean over the 7 x 7 window, worked out here
    let sx = 0, sy = 0, sw = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = P.wx + dx, y = P.wy + dy, w = lum[y * d.w + x] - q.bg; if (w > 0) { sx += w * x; sy += w * y; sw += w; } }
    ck(cs, 'centre', 'x = Σ(I−b)x / Σ(I−b)', f.x, sx / sw, 1e-6); ck(cs, 'centre', 'y = Σ(I−b)y / Σ(I−b)', f.y, sy / sw, 1e-6);
    ck(cs, 'centre', 'x vs detector', f.x, q.x, 1e-9); ck(cs, 'centre', 'y vs detector', f.y, q.y, 1e-9);
    ck(cs, 'centre', 'window = 7 px', f.win, 7, 0);
    // 4. the whole picture as terrain: every detection's own pixels, the floor between them, the threshold everywhere
    {
      const Q = T.peaks, pk = F.pk;
      let worstW = 0, worstC = 0, worstB = 0, lit = 0, wpx = 0, worstT = 0;
      pk.stars.forEach((q, j) => {
        const ds = det.stars[j];
        for (let jj = 0; jj < q.n; jj++) for (let i = 0; i < q.n; i++) { const x = q.x0 + i, y = q.y0 + jj; if (x < 0 || y < 0 || x >= d.w || y >= d.h) continue; worstW = Math.max(worstW, Math.abs(q.vals[jj * q.n + i] - lum[y * d.w + x])); wpx++; }
        worstB = Math.max(worstB, Math.abs(q.bg - ds.bg), Math.abs(q.sg - ds.sg));
        let sx = 0, sy = 0, sw = 0;   // the centre, from the window's own pixels
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = q.wx + dx, y = q.wy + dy, w = q.vals[(y - q.y0) * q.n + (x - q.x0)] - q.bg; if (w > 0) { sx += w * x; sy += w * y; sw += w; } }
        worstC = Math.max(worstC, Math.hypot(sx / sw - ds.x, sy / sw - ds.y));
        if (q.peak > q.thr) lit++;
        worstT = Math.max(worstT, Math.abs(F.thrAt(q.px, q.py) - (ds.bg + Q.k * ds.sg)));
      });
      ck(cs, 'field', 'every detection rises as its own peak', pk.stars.length, det.stars.length, 0);
      ck(cs, 'field', `each peak's pixels (${wpx} px in ${pk.stars.length} windows) = luminance (worst)`, worstW, 0, 0.005);
      ck(cs, 'field', "each peak's background and σ = the detector's (worst)", worstB, 0, 1e-6);
      ck(cs, 'field', 'each peak is above its own threshold (lit)', lit, det.stars.length, 0);
      ck(cs, 'field', 'the water at each peak pixel = background + 5σ there (the grid is kept to 0.1 and 0.01; worst)', worstT, 0, 0.08);
      ck(cs, 'detect', 'each peak shrinks into Σ(I−b)x/Σ(I−b) of its own pixels = the detector centre (worst, px)', worstC, 0, 1e-4);
      ck(cs, 'detect', 'every detection is drawn as a point', T.detect.stars.length, det.stars.length, 0);
      // the floor: every 8th pixel, except inside a detection's window, where that star's own pixels stand
      const Fl = Q.floor, b = atob(Fl.px), u8 = Uint8Array.from(b, c => c.charCodeAt(0)), raw = new Uint16Array(u8.buffer);
      let worstF = 0, swapped = 0, inside = 0;
      for (let j = 0; j < Fl.ny; j++) for (let i = 0; i < Fl.nx; i++) {
        const k = j * Fl.nx + i, x = Fl.ox + i * Fl.step, y = Fl.oy + j * Fl.step;
        worstF = Math.max(worstF, Math.abs(raw[k] / 100 - lum[y * d.w + x]));
        if (pk.floor.v[k] !== Math.fround(raw[k] / 100)) swapped++;
        if (pk.stars.some(q => x >= q.x0 - 0.5 && x <= q.x0 + q.n - 0.5 && y >= q.y0 - 0.5 && y <= q.y0 + q.n - 0.5)) inside++;
      }
      ck(cs, 'field', `floor: every ${Fl.step}th pixel (${Fl.nx * Fl.ny}) = luminance (worst)`, worstF, 0, 0.005);
      ck(cs, 'field', 'floor samples changed = those inside a detection\'s window', swapped, inside, 0);
      F.seek(19.6);
      ck(cs, 'field', 'the stretch of the heights is labelled', F.drawn.some(x => x.includes('×' + F.Emax)) ? 1 : 0, 1, 0);
      ck(cs, 'field', 'the threshold over the whole picture is labelled', F.drawn.some(x => /ทั่วทั้งภาพ|whole photo/.test(x)) ? 1 : 0, 1, 0);
      ck(cs, 'field', 'the sparse floor is labelled', F.drawn.some(x => x.includes(`${Fl.step} px`) || x.includes(`${Fl.step}th px`)) ? 1 : 0, 1, 0);
    }
    // 4. every detection
    ck(cs, 'detect', 'stars found vs detector run again', f.nDet, det.stars.length, 0); ck(cs, 'detect', 'stars found vs solver', f.nDet, res.detected, 0);
    ck(cs, 'detect', 'dots drawn = detector centres, kept to 0.001 px (worst, px)', Math.max(...T.detect.stars.map((s, i) => Math.hypot(s[0] - det.stars[i].x, s[1] - det.stars[i].y))), 0, 0.0005 * Math.SQRT2);
    // 5. rays: through the guessed lens, from the sensor behind it
    ck(cs, 'rays', 'guessed f is one the search tried', S.fGuesses.includes(f.fGuess) ? 1 : 0, 1, 0);
    { const j = 0, s = T.detect.stars[j], A0 = F.planePt(s[0], s[1], F.camG.f), dir = F.imgDir(j, F.camG);
      const n = Math.hypot(...A0), back = A0.map(x => -x / n);
      ck(cs, 'rays', 'a dot, the lens and its sky point are on one line (rad)', ang(back, dir), 0, 1e-9);
      ck(cs, 'rays', 'the photo is behind the lens', dot(A0, F.axis) < 0 ? 1 : 0, 1, 0); }
    // 6. the triangle: its rotation and scale, worked out again from the pixels and the catalogue
    const camG = { cx: S.cx, cy: S.cy, f: h.fGuess, k1: 0 }, camH = { ...camG, f: h.f };
    const side3 = v => Math.max(ang(v[1], v[2]), ang(v[0], v[2]), ang(v[0], v[1]));
    const ri = h.img.map(i => pixelToRay(det.stars[i].x, det.stars[i].y, camG)), cv = h.cat.map(catV);
    ck(cs, 'match', 'scale = longest side, picture / catalogue', f.scale, side3(ri) / side3(cv), 1e-9);
    ck(cs, 'match', 'corrected f = guess × scale', h.f, h.fGuess * f.scale, 1e-6);
    const R0 = h.R0, tr = R0[0][0] + R0[1][1] + R0[2][2];
    ck(cs, 'match', 'turn = angle of R0', f.turn, Math.acos((tr - 1) / 2) * D, 1e-9);
    ck(cs, 'match', 'R0 is a rotation (det)', R0[0][0] * (R0[1][1] * R0[2][2] - R0[1][2] * R0[2][1]) - R0[0][1] * (R0[1][0] * R0[2][2] - R0[1][2] * R0[2][0]) + R0[0][2] * (R0[1][0] * R0[2][1] - R0[1][1] * R0[2][0]), 1, 1e-9);
    const corner = h.img.map((i, k) => { const p = rayToPixel(mtv(R0, cv[k]), camH); return Math.hypot(p[0] - det.stars[i].x, p[1] - det.stars[i].y); });
    ck(cs, 'match', 'R0 puts each catalogue corner on its star (worst, px)', Math.max(...corner), 0, 3);
    // the lock as drawn: catalogue corners on the picture's corners, on screen
    F.seek(37.5);
    const scr = h.img.map((i, k) => { const a = F.P(F.C3[k]), b = F.P(F.imgDir(i, F.camNow)); return Math.hypot(a[0] - b[0], a[1] - b[1]); });
    ck(cs, 'match', 'locked corners on screen vs picture corners (worst, screen px)', Math.max(...scr), 0, 1.5);
    // the triangles it was compared with: each check redone here
    F.decoys.forEach((dc, k) => {
      const b = h.box.find(x => x.cat.join() === dc.cat.join()), cvb = b.cat.map(catV);
      ck(cs, 'match', `decoy ${k + 1}: size ratio`, dc.sc, side3(ri) / side3(cvb), 1e-6);
      const why = !b.hand ? 'mirror' : (Math.abs(b.k[0] - h.shapeImg.k1) > h.keyTol || Math.abs(b.k[1] - h.shapeImg.k2) > h.keyTol) ? 'shape' : (h.fTol != null && (dc.sc < 1 / (1 + h.fTol) || dc.sc > 1 + h.fTol)) ? 'size' : 'stars';
      const said = /กลับด้าน|mirror/.test(dc.why) ? 'mirror' : /รูปต่าง|shape/.test(dc.why) ? 'shape' : /ขนาด|size/.test(dc.why) ? 'size' : 'stars';
      ck(cs, 'match', `decoy ${k + 1}: reason`, said, why);
      if (why === 'mirror') { // a mirror image: the triple product has the other sign
        const tp = v => Math.sign(dot([v[1][1] * v[2][2] - v[1][2] * v[2][1], v[1][2] * v[2][0] - v[1][0] * v[2][2], v[1][0] * v[2][1] - v[1][1] * v[2][0]], v[0]) - 0);
        const tri = v => [v[0], v[1].map((x, j) => x - v[0][j]), v[2].map((x, j) => x - v[0][j])];
        ck(cs, 'match', `decoy ${k + 1}: handedness differs`, tp(tri(ri)) !== tp(tri(cvb)) ? 1 : 0, 1, 0);
      }
    });
    // the whole catalogue locks: every matched pair as drawn, against the solver's residual
    const camF = { cx: S.cx, cy: S.cy, f: S.f, k1: S.k1 };
    const pr = S.pairs.map(p => { const v = rayToPixel(mtv(S.R, catV(p.cat)), camF), s = det.stars[p.img]; return Math.hypot(v[0] - s.x, v[1] - s.y) - Math.hypot(p.dx, p.dy); });
    ck(cs, 'match', 'pairs drawn: catalogue minus star = solver residual (worst, px)', Math.max(...pr.map(Math.abs)), 0, 0.01);
    ck(cs, 'match', 'pairs matched', f.nPairs, res.matches.length, 0);
    // 7-8. the Earth
    const ctx = A.makeContext(d.utcMs, eop), z = T.zenith;
    ck(cs, 'earth', 'GAST (the Earth turns by)', f.gast, A.wrap2pi(ctx.gast) * D, 1e-9);
    ck(cs, 'earth', 'time shown', f.utc, new Date(d.utcMs).toISOString().slice(11, 19));
    ck(cs, 'earth', 'zenith RA', f.ra, z.ra, 0); ck(cs, 'earth', 'zenith Dec', f.dec, z.dec, 0);
    { const Z = T.shot.Zsky, n = Math.hypot(...Z); ck(cs, 'earth', 'world up = the zenith the solver found (rad)', ang(F.Hm[1], Z.map(x => x / n)), 0, 1e-7); }
    const o = F.earthPt(z.latI, z.lonI, f.gast);
    // (the trace keeps the zenith vector to 6 decimals: about 20 m on the film's Earth)
    ck(cs, 'earth', 'turned by GAST, the zenith point lands on the phone (km on the Earth)', Math.hypot(...o) / 0.3 * 6371.0088, 0, 0.05);
    const o0 = F.earthPt(z.latI, z.lonI, 0);
    ck(cs, 'earth', 'before the turn it does not', Math.hypot(...o0) > 0.01 ? 1 : 0, 1, 0);
    ck(cs, 'land', 'latitude shown vs solver', f.lat, z.latG, 0); ck(cs, 'land', 'longitude shown vs solver', f.lon, z.lonG, 0);
    ck(cs, 'land', '±σ vs solver', f.sigmaKm, res.session.sigmaKm, 1e-12); ck(cs, 'land', 'shots', f.nShots, 4, 0);
    ck(cs, 'land', 'map centre latitude vs solver', f.aLat, res.session.lat, 1e-12); ck(cs, 'land', 'map centre longitude vs solver', f.aLon, res.session.lon, 1e-12);
    // 9-11. the other shots land around this one; the shared tilt error comes out; the circle shrinks
    {
      const all = window.__mvRaw.all, ss = T.session, fin = ss.final;
      all.forEach((r, i) => {
        ck(cs, 'shots', `shot ${i + 1} lands where its own solve put it (latitude)`, f.shots[i][0], r.res.trace.zenith.latG, 1e-12);
        ck(cs, 'shots', `shot ${i + 1} lands where its own solve put it (longitude)`, f.shots[i][1], r.res.trace.zenith.lonG, 1e-12);
      });
      ck(cs, 'shots', 'this shot is the last: its landing is the line\'s', f.shots.at(-1)[0] * 1e3 + f.shots.at(-1)[1], f.lat * 1e3 + f.lon, 1e-9);
      ck(cs, 'shots', 'one shot alone: ± = the solver\'s for a session of one shot (km)', f.sigmaOne, all[0].res.session.sigmaKm, 1e-12);
      // the shared error taken out, redone here: each shot's zenith with the fit's tilt and bias removed
      const { rotDev, devToCam } = await import(base + 'js/locate.js');
      const nrm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, mxv = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
      const km = (a, b) => { const c = Math.sin(a[0] / D) * Math.sin(b[0] / D) + Math.cos(a[0] / D) * Math.cos(b[0] / D) * Math.cos((b[1] - a[1]) / D); return Math.acos(Math.min(1, c)) * 6371.0088; };
      const off = [fin.lat - fin.astro.lat, fin.lon - fin.astro.lon];
      all.forEach((r, i) => {
        const Ti = r.res.trace, ctx = A.makeContext(r.d.utcMs, eop), up = nrm(Ti.shot.up.map((x, k) => x - fin.bias[k]));
        const [la, lo] = A.latLonFromZenith(nrm(mxv(Ti.shot.R, devToCam(rotDev(up, fin.tilt)))), ctx);
        ck(cs, 'shots', `shot ${i + 1}: where it lands with the shared error out, redone here (km)`, km([la * D + off[0], lo * D + off[1]], f.fixed[i]), 0, 0.05);
        ck(cs, 'shots', `shot ${i + 1}: that is inside the final circle (km, less than σ)`, km(f.fixed[i], [f.aLat, f.aLon]), 0, f.sigmaKm);
        ck(cs, 'shots', `shot ${i + 1}: and was far from it alone (km, more than 20)`, km(f.shots[i], [f.aLat, f.aLon]) > 20 ? 1 : 0, 1, 0);
      });
      ck(cs, 'shots', 'tilt error shown = the fit\'s', f.tiltDeg, Math.hypot(...fin.tilt) * D, 1e-9);
      F.seek(53.6);
      ck(cs, 'shots', 'circle before the other shots: ± one shot (km)', F.circle.km, f.sigmaOne, 1e-9);
      ck(cs, 'shots', 'circle before the other shots: around this shot', km([F.circle.lat, F.circle.lon], [f.lat, f.lon]), 0, 1e-6);
      F.seek(F.duration);
      ck(cs, 'shots', 'circle at the end: ± all shots (km)', F.circle.km, f.sigmaKm, 1e-9);
      ck(cs, 'shots', 'circle at the end: around the answer', km([F.circle.lat, F.circle.lon], [f.aLat, f.aLon]), 0, 1e-6);
    }
    // the error circle on screen: radius in screen px = σ in px at the map's scale
    F.seek(F.duration);
    const c = F.P(F.earthPt(f.aLat, f.aLon, f.gast)), mv = F.o.map && F.o.map.view;
    ck(cs, 'land', 'the answer is the centre of the last frame (px)', Math.hypot(c[0] - 393 / 2, c[1] - 659 / 2), 0, 0.5);
    if (mv) {
      const pxkm = F.V.F / F.V.dist * 0.3 / 6371.0088, mpp = 40075016.7 * Math.cos(f.aLat / D) / (256 * 2 ** mv.zoom);
      ck(cs, 'land', 'map scale = film scale (px per km)', pxkm, 1000 / mpp, 1e-6 * pxkm);
    }
    // every number in every label, through the whole film
    const nums = [], flat = Object.entries(f).flatMap(([k, v]) => (Array.isArray(v) ? v.map(x => [k, x]) : typeof v === 'number' ? [[k, v]] : []));
    const seen = new Set(), names = new Set(Object.values(T.stars).map(s => s.name));
    for (let t = 0; t <= F.duration + 1e-9; t += 0.05) { F.seek(t); F.drawn.forEach(x => seen.add(x)); }
    for (const text of seen) {
      let s = text.replace(f.utc, '');
      if (names.has(s)) { checks.push({ case: cs, part: 'labels', what: 'star name from the catalogue', shown: s, ok: true }); continue; }
      const toks = s.match(/\d+(\.\d+)?/g) || [];
      for (const tk of toks) {
        const n = +tk, dp = (tk.split('.')[1] || '').length, hit = flat.find(([, v]) => Math.abs(Math.abs(v) - n) <= 0.5 * 10 ** -dp + 1e-9);
        checks.push({ case: cs, part: 'labels', what: `"${text}" → ${tk}`, shown: n, want: hit ? hit[0] : 'no matching value', ok: !!hit });
        nums.push(n);
      }
      if (!toks.length) checks.push({ case: cs, part: 'labels', what: 'label with no number', shown: text, ok: !/\d/.test(text) });
    }
    ck(cs, 'labels', 'the shot time is shown', [...seen].some(x => x.includes(f.utc)) ? 1 : 0, 1, 0);
    ck(cs, 'labels', 'simulated shots are labelled simulated', [...seen].some(x => /ข้อมูลจำลอง|SIMULATED/.test(x)) ? 1 : 0, 1, 0);
    // one shot: parts back to back, about 45 s, the camera's speed never jumps
    ck(cs, 'shot', 'parts', F.parts.map(p => p.id).join(','), 'push,terrain,centre,field,detect,rays,match,earth,land,descend,shots,final');
    ck(cs, 'shot', 'parts are back to back', F.parts.every((p, i) => i === 0 ? p.a === 0 : p.a === F.parts[i - 1].b) ? 1 : 0, 1, 0);
    ck(cs, 'shot', 'length (s)', F.duration, 62, 3);
    // speed per frame at 60 fps: of the eye (relative to how far it is from what it looks at), of its turning and of its zoom
    const sp = [];
    for (let i = 0; i <= F.duration * 60; i++) {
      F._cam(i / 60); const V = F.V;
      sp.push({ eye: V.eye, fwd: V.fwd, up: V.up, dist: V.dist, fov: V.fov, map: F._mapAlpha(i / 60) });
    }
    // the map comes in under the globe as the camera dives: no frame jumps
    const mapStep = Math.max(...sp.slice(1).map((v, i) => Math.abs(v.map - sp[i].map)));
    ck(cs, 'final', 'globe to map: largest change of the map\'s opacity in one frame', mapStep, 0, 0.04);
    ck(cs, 'final', 'globe to map: frames over which it comes in', sp.filter(v => v.map > 0.02 && v.map < 0.98).length, 60, 30);
    const speed = sp.slice(1).map((v, i) => { const u = sp[i]; return { m: Math.hypot(...v.eye.map((x, j) => x - u.eye[j])) / Math.min(v.dist, u.dist), r: ang(v.fwd, u.fwd) + ang(v.up, u.up), z: Math.abs(Math.log(v.dist / u.dist)) + Math.abs(v.fov - u.fov) / 60 }; });
    const jump = k => Math.max(...speed.slice(1).map((v, i) => Math.abs(v[k] - speed[i][k])));
    const top = k => Math.max(...speed.map(v => v[k]));
    // a jump in speed from one frame to the next, as a share of the fastest speed in the film
    ck(cs, 'shot', 'eye: largest frame-to-frame change in speed / top speed', jump('m') / top('m'), 0, 0.03);
    ck(cs, 'shot', 'turning: largest frame-to-frame change in speed / top speed', jump('r') / top('r'), 0, 0.03);
    ck(cs, 'shot', 'zoom: largest frame-to-frame change in speed / top speed', jump('z') / top('z'), 0, 0.03);
    ck(cs, 'shot', 'starts and ends at rest', speed[0].m + speed[0].r + speed.at(-1).m + speed.at(-1).r, 0, 1e-3);
    // the light on the Earth: the Sun's height at the answer, from the film's own light, against a formula that shares no code with the app (Meeus ch. 25, low accuracy, 0.01°)
    {
      const r = Math.PI / 180, n = T.time.utcMs / 864e5 + 2440587.5 - 2451545, g = (357.52911 + 0.98560028 * n) * r, L = 280.46646 + 0.98564736 * n;
      const lam = (L + 1.9146 * Math.sin(g) + 0.02 * Math.sin(2 * g) - 0.0057) * r, eps = (23.4393 - 3.56e-7 * n) * r;
      const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
      const H = (280.46062 + 360.98564737 * n + f.aLon) * r - ra, alt = Math.asin(Math.sin(f.aLat * r) * Math.sin(dec) + Math.cos(f.aLat * r) * Math.cos(dec) * Math.cos(H)) / r;
      const p = F.earthPt(f.aLat, f.aLon, F.gast), up = p.map((v, i) => v - F.earthPt(0, 0, 0, 0)[i]), l = Math.hypot(...up);
      ck(cs, 'earth', `the Sun is ${(-alt).toFixed(1)}° under the horizon at the answer: night there`, Math.asin(dot(F.sun, up) / l) / r, alt, 0.05);
      ck(cs, 'earth', 'and it is night', alt < 0 ? 1 : 0, 1, 0);
      // what the ball shows under a point, against the coastline: five places on land, five at sea
      const at = (la, lo) => { const c = Math.cos(la * r), v = [c * Math.cos(lo * r), c * Math.sin(lo * r), Math.sin(la * r)], s = Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]); let u = v[0] / s, w = v[1] / s; if (v[2] < 0) { const q = (1 - Math.abs(w)) * (u < 0 ? -1 : 1); w = (1 - Math.abs(u)) * (w < 0 ? -1 : 1); u = q; } return F.land[Math.min(1023, (w + 1) * 512 | 0) * 1024 + Math.min(1023, (u + 1) * 512 | 0)] > 127 ? 1 : 0; };
      ck(cs, 'earth', 'land where there is land (Loei, Cairo, Denver, Alice Springs, the South Pole)', [[17.49, 101.73], [30, 31], [39.7, -105], [-23.7, 133.9], [-89.9, 0]].map(q => at(...q)).join(''), '11111', 0);
      ck(cs, 'earth', 'sea where there is sea (Gulf of Thailand, mid Atlantic, mid Pacific, Indian Ocean, the North Pole)', [[10, 101.5], [30, -40], [0, -150], [-30, 80], [89.9, 0]].map(q => at(...q)).join(''), '00000', 0);
    }
    // reduced motion: stills, one per part
    const Fc = await film(T, true); Fc.seek(1); const d1 = Fc.drawn.slice(); Fc.seek(2); const same = Fc.drawn.join() === d1.join();
    ck(cs, 'calm', 'reduced motion holds a still within a part', same ? 1 : 0, 1, 0);
    // the step view (ดูทีละขั้น) draws with this film: each step a stretch of it, and three steps an extra from the solver's numbers
    {
      const { stepData, droppedPairs, refractionExample } = await import(base + 'js/methoddata.js');
      const Sv = T.solve, ids = stepData(T).map(s => s.id), sp = F.stepSpans(ids);
      ck(cs, 'steps', 'every step is a stretch of the film', sp.every(([a, b]) => a >= 0 && a <= b && b <= F.duration + 1e-9) ? ids.length : -1, 12, 0);
      const has = (id, t, p, re) => { F.stepFrame(t, id, p); return F.drawn.some(x => x.includes(re)) ? 1 : 0; };
      const [oA] = sp[ids.indexOf('odds')], [dA] = sp[ids.indexOf('distort')], [rA] = sp[ids.indexOf('refract')];
      ck(cs, 'steps', `odds: P = 10^${Sv.logP.toFixed(1)} shown`, has('odds', oA, 1, `P = 10^${Sv.logP.toFixed(1)}`), 1, 0);
      ck(cs, 'steps', `odds: ${Sv.k} of ${Sv.n} dots`, has('odds', oA, 1, `${Sv.k}`) * has('odds', oA, 1, `${Sv.n}`), 1, 0);
      ck(cs, 'steps', `odds: ${droppedPairs(T).length} pairs dropped`, has('odds', oA, 0.3, `${droppedPairs(T).length}`), 1, 0);
      const st = Sv.stages;
      ck(cs, 'steps', `lens bend: miss before the first round ${st[0].rmsBefore.toFixed(2)} px`, has('distort', dA, 0.3, `${st[0].rmsBefore.toFixed(2)} px`), 1, 0);
      st.forEach((q, i) => ck(cs, 'steps', `lens bend: round ${i + 1} ${q.rmsAfter.toFixed(2)} px`, [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85].some(p => has('distort', dA, p, `${q.rmsAfter.toFixed(2)} px`)) ? 1 : 0, 1, 0));
      ck(cs, 'steps', `lens bend: final ${Sv.rms.toFixed(2)} px`, has('distort', dA, 1, `${Sv.rms.toFixed(2)} px`), 1, 0);
      const ex = refractionExample(T), it = T.shot.iters;
      ck(cs, 'steps', `refraction: ${ex.refrAs.toFixed(1)}″ at ${ex.alt.toFixed(1)}°`, has('refract', rA, 1, `${ex.refrAs.toFixed(1)}″`) * has('refract', rA, 1, `${ex.alt.toFixed(1)}°`), 1, 0);
      ck(cs, 'steps', `refraction: pass ${it.length} ${it.at(-1).lat.toFixed(5)}, ${it.at(-1).lon.toFixed(5)}`, has('refract', rA, 1, `${it.at(-1).lat.toFixed(5)}, ${it.at(-1).lon.toFixed(5)}`), 1, 0);
    }
  }
  /* ---------------------------------------------------------------- no tilt */
  {
    const cs = 'no tilt', T = window.__mvRaw.notilt.res.trace, F = await film(T);
    ck(cs, 'shot', 'parts', F.parts.map(p => p.id).join(','), 'push,terrain,centre,field,detect,rays,match,ask');
    F.seek(F.duration);
    ck(cs, 'ask', 'ends asking which way is down', F.drawn.some(x => /ทางไหนคือข้างล่าง|Which way is down/.test(x)) ? 1 : 0, 1, 0);
    ck(cs, 'ask', 'no Earth, no place, no map', F.Hm === null && F.facts.lat == null && F.facts.sigmaKm == null ? 1 : 0, 1, 0);
  }
  /* ---------------------------------------------------------------- one shot only: it stops at its landing, with its real error */
  {
    const cs = 'one shot', r = window.__mvRaw.all[0], T = r.res.trace, F = await film(T), z = T.zenith;
    ck(cs, 'shot', 'parts', F.parts.map(p => p.id).join(','), 'push,terrain,centre,field,detect,rays,match,earth,land,descend');
    F.seek(F.duration);
    ck(cs, 'land', 'ends on its own landing: circle ± (km) = solver', F.circle.km, r.res.session.sigmaKm, 1e-9);
    ck(cs, 'land', 'circle around the landing (latitude)', F.circle.lat, z.latG, 1e-12);
    ck(cs, 'land', 'labelled as one shot, and how to shrink it', F.drawn.some(x => /1 ภาพ|1 shot/.test(x)) && F.drawn.some(x => /ถ่ายเพิ่ม|shoot again/.test(x)) ? 1 : 0, 1, 0);
    ck(cs, 'land', 'no other shots shown', F.drawn.some(x => /อีก \d+ ภาพ|more shots/.test(x)) ? 0 : 1, 1, 0);
  }
  /* ---------------------------------------------------------------- an older saved result: no pixels kept */
  {
    const cs = 'saved before pixels were kept', T = { ...window.__mvRaw.four.res.trace, patch: null, peaks: null }, F = await film(T);
    let ok = true; try { for (let t = 0; t < F.duration; t += 0.5) F.seek(t); } catch (e) { ok = false; }
    ck(cs, 'shot', 'plays without the star\'s pixels', ok ? 1 : 0, 1, 0);
  }
  return checks;
})()
