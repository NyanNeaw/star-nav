/* The record of one solve, for the method view. Built in the worker from the
   solver's own intermediate values (solve.js and locate.js fill opts.trace;
   nothing here recomputes the answer). Every number the method view shows
   comes from this object, and star-nav-lab/sim/trace_check.mjs checks it
   against a separate run of the solver. Angles: degrees unless named *Rad. */
import * as A from './astro.js';
import { starLabel } from './catalog.js';

const deg = x => x * A.R2D;
const r6 = x => Math.round(x * 1e6) / 1e6;
const vec = v => v.map(r6);
const mat = M => M.map(r => r.map(x => Math.round(x * 1e9) / 1e9));

/* The pixels around one detected star, exactly as the detector saw them, for
   the film's close-up: a (2r+1)^2 patch of brightness centred on the peak,
   the local background and noise the detector used there, its threshold
   (background + k sigma) and the centroid window. The star is a corner of the
   matched triangle when there is one (the film follows it), the brightest
   unsaturated one of those, else the brightest unsaturated star. */
function starPatch(lum, w, h, stars, k, prefer, r = 7) {
  const ok = i => stars[i] && !stars[i].saturated && stars[i].px >= r && stars[i].py >= r && stars[i].px < w - r && stars[i].py < h - r;
  let pick = (prefer || []).filter(ok).sort((a, b) => stars[b].peak - stars[a].peak)[0];
  if (pick == null) pick = stars.findIndex((_, i) => ok(i));
  if (pick == null || pick < 0) return null;
  const q = stars[pick], px = [];
  for (let y = q.py - r; y <= q.py + r; y++) for (let x = q.px - r; x <= q.px + r; x++) px.push(Math.round(lum[y * w + x] * 100) / 100);
  return { i: pick, r, x0: q.px - r, y0: q.py - r, px, peakX: q.px, peakY: q.py, wx: q.wx, wy: q.wy, rad: 3, bg: q.bg, sg: q.sg, k, thr: q.bg + k * q.sg, x: q.x, y: q.y };
}

/* Every detected star's own pixels, and the whole picture sampled sparsely,
   for the film's terrain. For each star (in T.detect.stars order): the window
   centre (the last centroid window, so the centroid can be recomputed from
   these pixels), its half-size r (3 to 6, enough for the pixels the detector
   counted), the peak pixel, and the background and noise the detector used.
   Brightness x 100, rounded, as little-endian Uint16 in base64; 65535 = off
   the picture. The floor is every `step`-th pixel of the whole picture. */
function b64(u16) { const b = new Uint8Array(u16.buffer); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
function starPeaks(lum, w, h, stars, k, step = 8) {
  const head = [], vals = [], at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 65535 : Math.round(lum[y * w + x] * 100));
  for (const q of stars) {
    const r = Math.max(3, Math.min(6, Math.ceil(Math.sqrt(q.npix / Math.PI)) + 1));
    head.push([q.wx, q.wy, r, q.px, q.py, r6(q.bg), r6(q.sg)]);
    for (let y = q.wy - r; y <= q.wy + r; y++) for (let x = q.wx - r; x <= q.wx + r; x++) vals.push(at(x, y));
  }
  const ox = step >> 1, oy = step >> 1, nx = Math.ceil((w - ox) / step), ny = Math.ceil((h - oy) / step), fl = new Uint16Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) fl[j * nx + i] = at(ox + i * step, oy + j * step);
  return { k, stars: head, px: b64(Uint16Array.from(vals)), floor: { step, ox, oy, nx, ny, px: b64(fl) } };
}

export function buildTrace({ m, det, ps, ptrace, ctx, catalog, s, shots, session, prefix, dov, lum }) {
  const T = { v: 1, kind: m.kind || (m.lum ? 'camera' : 'photo'), simulated: !!m.simulated, w: m.w, h: m.h, utcMs: m.utcMs };
  // 2. detection
  const G = det.background;
  const med = a => { const b = Float32Array.from(a).sort(); return b[b.length >> 1]; };
  T.detect = { k: m.sigma ?? 5, cell: G.cell, gx: G.gx, gy: G.gy, bg: Array.from(G.bg, x => Math.round(x * 10) / 10), sg: Array.from(G.sg, x => Math.round(x * 100) / 100),
    bgMed: med(G.bg), sgMed: med(G.sg), n: det.stars.length,
    stars: det.stars.map(q => [Math.round(q.x * 1000) / 1000, Math.round(q.y * 1000) / 1000, Math.round(q.flux), Math.round(q.snr * 10) / 10, q.npix]) };
  T.patch = lum ? starPatch(lum, m.w, m.h, det.stars, T.detect.k, ps.ok && ps.hyp ? ps.hyp.img : null) : null;
  T.peaks = lum ? starPeaks(lum, m.w, m.h, det.stars, T.detect.k) : null;
  if (!ps.ok) { T.ok = false; T.reason = ps.reason; return T; }
  T.ok = true;
  // 3-7. plate solve
  const used = new Set();
  const h = ps.hyp;
  const V = ps.vtrace || {};
  T.solve = {
    fGuesses: ptrace.fGuesses, nImg: ptrace.nImg, nSearch: ptrace.nSearch, hypotheses: ps.hypotheses, verified: ps.verified,
    hyp: h ? { img: h.img, cat: h.cat, shapeImg: h.shapeImg, shapeCat: h.shapeCat, scale: h.scale, fGuess: h.fGuess, f: h.f, R0: mat(h.R0), hypothesesAt: h.hypotheses, box: h.box || [], triTried: h.triTried || null, keyTol: h.keyTol ?? 0.012, fTol: h.fTol ?? null } : null,
    tested: h ? h.tested.map(t => ({ img: t.img, cat: t.cat, k: t.k, ki: t.ki })) : [],
    stages: (V.stages || []).map(st => ({ magLim: st.magLim, radius: st.radius, n: st.pairs.length, pairs: st.pairs, rmsBefore: st.rmsBefore, rmsAfter: st.rmsAfter, f: st.f, k1: st.k1, R: mat(st.R) })),
    passes: V.passes || [], brightDrop: V.brightDrop || [],
    n: V.n, k: V.k, p: V.p, spent: V.spent, logP: V.logP, logOdds: ps.logOdds, matchRadius: ps.matchRadius, magLim: V.magLim, rescued: ps.rescued || null,
    f: ps.cam.f, k1: ps.cam.k1, cx: ps.cam.cx, cy: ps.cam.cy, rms: ps.rmsPx, R: mat(ps.R), Rapp: mat(A.mxm(ctx.npb, ps.R)),
    pairs: ps.pairs.map(p => ({ img: p.img, cat: p.cat, confirmed: !!p.confirmed, ambiguous: !!p.ambiguous, dx: r6(p.dx), dy: r6(p.dy) })),
  };
  [...(h ? [...h.cat, ...h.tested.flatMap(t => t.cat), ...(h.box || []).flatMap(b => b.cat)] : []), ...ps.pairs.map(p => p.cat), ...T.solve.brightDrop.map(p => p[1])].forEach(i => used.add(i));
  // catalogue stars around the field, for the "catalogue locks on" shot (J2000 directions)
  const ax = [ps.R[0][2], ps.R[1][2], ps.R[2][2]];
  const field = [];
  for (let i = 0; i < catalog.stars.length; i++) {
    if (catalog.mags[i] > 4.8) continue;
    const d = ax[0] * catalog.vecs[3 * i] + ax[1] * catalog.vecs[3 * i + 1] + ax[2] * catalog.vecs[3 * i + 2];
    if (d > Math.cos(75 * A.D2R)) field.push(i);
  }
  field.forEach(i => used.add(i));
  T.field = field;
  // centre of the frame (apparent, of date)
  const Ra = A.mxm(ctx.npb, ps.R), axApp = [Ra[0][2], Ra[1][2], Ra[2][2]], [cra, cdec] = A.v2radec(axApp);   // the solver's final rotation, as the app reports it
  T.solve.centre = { ra: deg(cra), dec: deg(cdec) };
  T.time = { sun: vec(ctx.sunTrue), utcMs: m.utcMs, dut1: ctx.dut1, dut1Known: ctx.dut1Known, ut1Ms: m.utcMs + ctx.dut1 * 1000, gastDeg: deg(ctx.gast), gmstDeg: deg(ctx.gmst), eqeqDeg: deg(ctx.eqeq), xpAs: ctx.xp / A.AS2R, ypAs: ctx.yp / A.AS2R };
  // 8-11. the shot: gravity, refraction, the zenith, latitude and longitude
  if (s) {
    const st = s.strace;
    const Z = s.Zsky, [zra, zdec] = A.v2radec(Z);
    const latI = Math.asin(Z[2]), lonI = A.wrapPi(Math.atan2(Z[1], Z[0]) - ctx.gast);
    const g = dov ? dov.toGeodetic(deg(s.lat), deg(s.lon)) : { lat: deg(s.lat), lon: deg(s.lon), dov: null };
    T.shot = {
      up: vec(m.upDev), upSource: m.upSource || null, Zcam: vec(s.Zcam), Zsky: vec(Z), axisAlt: deg(s.axisAlt), axisAz: deg(s.axisAz),
      tiltFromVertical: deg(Math.acos(Math.max(-1, Math.min(1, -s.Zcam[2])))),
      iters: st.iters.map(it => ({ lat: deg(it.lat), lon: deg(it.lon), f: it.f, k1: it.k1, n: it.pairs })),
      refraction: st.refraction.map(r => ({ img: r.img, cat: r.cat, alt: deg(r.alt), refrAs: r.refr / A.AS2R })),
      f: s.cam.f, k1: s.cam.k1, R: mat(s.R), used: s.pairs.length,
    };
    T.zenith = { ra: deg(A.wrap2pi(zra)), dec: deg(zdec), latI: deg(latI), lonI: deg(lonI), lat: deg(s.lat), lon: deg(s.lon), dov: g.dov, latG: g.lat, lonG: g.lon };
    st.refraction.forEach(r => used.add(r.cat));
  }
  // 12. the session
  if (shots) {
    T.session = { shots: shots.map(q => { const g = dov ? dov.toGeodetic(deg(q.lat), deg(q.lon)) : { lat: deg(q.lat), lon: deg(q.lon) }; return { lat: deg(q.lat), lon: deg(q.lon), latG: g.lat, lonG: g.lon, axisAz: deg(q.axisAz), axisAlt: deg(q.axisAlt), n: q.n }; }),
      prefix: (prefix || []).map((a, k) => a && { n: k + 1, lat: a.lat, lon: a.lon, sigmaKm: a.sigmaKm, turned: a.turned, tiltDeg: a.tiltDeg }),
      final: session };
  }
  // names and catalogue directions of every star used above
  T.stars = {};
  for (const i of used) {
    const c = catalog.stars[i];
    T.stars[i] = { name: starLabel(c), proper: !!c[8], mag: c[6], bv: c[7], hip: c[0], v: vec([catalog.vecs[3 * i], catalog.vecs[3 * i + 1], catalog.vecs[3 * i + 2]]) };
  }
  return T;
}
