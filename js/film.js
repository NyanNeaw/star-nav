/* The method film ("ดูแบบหนัง"): one unbroken shot through one 3D world.

   Everything lives in one place and stays there: the lens at the origin, the
   photo plane just behind it (a real camera's sensor), the sky dome around
   it, the Earth under it and, at the end, the map. The camera glides, orbits,
   pushes in and pulls out between them on one smooth path; there are no cuts,
   titles or formulas (those are in the step view). Labels are small, sit next
   to what they name and fade in and out.

   Every pixel, star, triangle, angle and number comes from this picture's own
   solve (the trace, js/trace.js). Brightness is drawn as height; the Earth,
   the phone and the sky are not to scale, and the label says so.
   star-nav-lab/shots/film_values.cjs checks every number against the solver.

   The clock is deterministic: seek(t) draws time t. With reduced motion the
   film is a row of stills, one per part, that crossfade.

   World: Y up (the zenith), X east, -Z north; the observer (the lens) at the
   origin; the sky dome has radius 1; the Earth (radius 0.3) sits under the
   observer, so the dome surrounds it. */
import { pixelToRay, rayToPixel, kabsch } from './solve.js';
import { getLang } from './i18n.js';
import { droppedPairs, refractionExample } from './methoddata.js';
import { landMap, drawGlobe } from './globe.js';
import { starRGB } from './starcolor.js';

/* ------------------------------------------------------------ vectors */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mxv = (M, v) => [dot(M[0], v), dot(M[1], v), dot(M[2], v)];
const mtv = (M, v) => [M[0][0] * v[0] + M[1][0] * v[1] + M[2][0] * v[2], M[0][1] * v[0] + M[1][1] * v[1] + M[2][1] * v[2], M[0][2] * v[0] + M[1][2] * v[1] + M[2][2] * v[2]];
const mm = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const D2R = Math.PI / 180;
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
function axisAngle(k, a) {
  k = norm(k); const c = Math.cos(a), s = Math.sin(a), C = 1 - c, [x, y, z] = k;
  return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]];
}
/* smooth 0..1 (no jump in speed at either end) */
const ss = x => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
const ramp = (t, a, b) => ss((t - a) / (b - a));
/* in at a, out at b, each over r seconds */
const fade = (t, a, b, r = 0.6) => Math.min(ramp(t, a, a + r), 1 - ramp(t, b - r, b));

function quat(M) {
  const t = M[0][0] + M[1][1] + M[2][2];
  let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [0.25 * s, (M[2][1] - M[1][2]) / s, (M[0][2] - M[2][0]) / s, (M[1][0] - M[0][1]) / s]; }
  else if (M[0][0] > M[1][1] && M[0][0] > M[2][2]) { const s = Math.sqrt(1 + M[0][0] - M[1][1] - M[2][2]) * 2; q = [(M[2][1] - M[1][2]) / s, 0.25 * s, (M[0][1] + M[1][0]) / s, (M[0][2] + M[2][0]) / s]; }
  else if (M[1][1] > M[2][2]) { const s = Math.sqrt(1 + M[1][1] - M[0][0] - M[2][2]) * 2; q = [(M[0][2] - M[2][0]) / s, (M[0][1] + M[1][0]) / s, 0.25 * s, (M[1][2] + M[2][1]) / s]; }
  else { const s = Math.sqrt(1 + M[2][2] - M[0][0] - M[1][1]) * 2; q = [(M[1][0] - M[0][1]) / s, (M[0][2] + M[2][0]) / s, (M[1][2] + M[2][1]) / s, 0.25 * s]; }
  return q;
}
function qmat([w, x, y, z]) {
  return [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
}
export function slerpM(A, B, t) {
  const a = quat(A); let b = quat(B); let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (d < 0) { b = b.map(x => -x); d = -d; }
  if (d > 0.99995) { const q = a.map((x, i) => x + (b[i] - x) * t); const l = Math.hypot(...q); return qmat(q.map(x => x / l)); }
  const th = Math.acos(d), s = Math.sin(th);
  return qmat(a.map((x, i) => (Math.sin((1 - t) * th) * x + Math.sin(t * th) * b[i]) / s));
}
/* the angle a rotation matrix turns by, degrees */
export const rotAngle = R => Math.acos(clamp((R[0][0] + R[1][1] + R[2][2] - 1) / 2, -1, 1)) / D2R;

/* Monotone cubic through (t, y) keys (Fritsch-Carlson): no overshoot, speed
   continuous everywhere, zero speed at the first and last key. */
function curve(ts, ys) {
  const n = ts.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (ts[i + 1] - ts[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return t => {
    if (t <= ts[0]) return ys[0];
    if (t >= ts[n - 1]) return ys[n - 1];
    let i = 0; while (t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

const SIDES = [[-0.5, 0, 0], [0.5, 0, 1], [0, -0.5, 2], [0, 0.5, 3]];
const BG = '#040506', INK = '#eceef0', DIM = '#8b9097', FAINT = '#4a5058', LINE = '#1e2228', ACC = '#ffb020';
const RE = 0.3, EARTH_KM = 6371.0088;

/* a soft round glow, drawn once */
function glow(rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.1, `rgba(${rgb},0.95)`); gr.addColorStop(0.22, `rgba(${rgb},0.35)`);
  gr.addColorStop(0.5, `rgba(${rgb},0.08)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c;
}
/* the same glow in a star's own colour (its B−V), its core nearly white as the eye sees it: one per 0.2 of B−V */
const tints = new Map();
function starGlow(bv) {
  const k = Math.round(clamp(bv ?? 0.6, -0.3, 1.7) * 5);
  if (!tints.has(k)) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32), rgb = starRGB(k / 5), hot = rgb.map(v => Math.round(lerp(v, 255, 0.6)));
    gr.addColorStop(0, `rgba(${hot},1)`); gr.addColorStop(0.1, `rgba(${hot},0.95)`); gr.addColorStop(0.2, `rgba(${rgb},0.45)`);
    gr.addColorStop(0.5, `rgba(${rgb},0.11)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); tints.set(k, c);
  }
  return tints.get(k);
}

export class Film {
  constructor(canvas, T, frame, opts = {}) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.T = T; this.frame = frame; this.o = opts;
    this.calm = !!opts.calm; this.world = opts.world || null; this.th = getLang() === 'th';
    this._world();
    this._facts();
    this._plan();
  }
  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr; this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this._keys(); this._stills = null;
    const mv = this.o.map && this.o.map.view; if (mv && mv.fixed && mv.fixed.dpr !== dpr) { mv.fixed = { ...mv.fixed, dpr }; mv.resize(); }   // the map follows the film's resolution
    // the "n matched" label sits by the matched star lowest on screen as the catalogue locks
    let lo = -1; if (this.ok) this._cam(40.7);
    if (this.ok) this.pairs.forEach((q, k) => { const s = this.P(this.imgDir(q.img, this.camF)); if (s && s[0] > 60 && s[0] < this.w - 120 && s[1] < this.h - 110 && (lo < 0 || s[1] > this.P(this.imgDir(this.pairs[lo].img, this.camF))[1])) lo = k; });
    this.pairAnchor = lo < 0 ? null : lo;
  }
  L(th, en) { return this.th ? th : en; }

  /* ---------------------------------------------------------- the world */
  _world() {
    const T = this.T, S = T.solve || {}, h = S.hyp || null;
    this.tilt = !!T.shot; this.ok = !!T.ok;
    const cx = S.cx ?? (T.w - 1) / 2, cy = S.cy ?? (T.h - 1) / 2;
    this.camF = { f: S.f || 1000, cx, cy, k1: S.k1 || 0 };                    // the solver's final lens
    this.camG = { f: h ? h.fGuess : this.camF.f, cx, cy, k1: 0 };              // the guess the triangle search used
    this.camH = { f: h ? h.f : this.camF.f, cx, cy, k1: 0 };                   // the guess corrected by the triangle's scale
    this.hyp = h;
    // camera -> world. With a tilt: the horizon frame of the answer (up = the zenith the solver found), so the dome is the real sky.
    if (this.tilt) {
      const up = norm(T.shot.Zsky), N = norm(sub([0, 0, 1], mul(up, up[2]))), E = cross(N, up);
      this.Hm = [E, up, mul(N, -1)];                                           // apparent equator & equinox of date -> world
      this.M = mm(this.Hm, S.Rapp);
    } else {
      // no tilt: "down" is unknown; the picture is placed looking 50° up, its top edge up
      const fr = (a, u) => { const e1 = norm(a), e2 = norm(sub(u, mul(e1, dot(u, e1)))); return [e1, e2, cross(e1, e2)]; };
      const C = fr([0, 0, 1], [0, -1, 0]), W = fr([0, Math.sin(50 * D2R), -Math.cos(50 * D2R)], [0, 1, 0]);
      this.M = [0, 1, 2].map(i => [0, 1, 2].map(j => W[0][i] * C[0][j] + W[1][i] * C[1][j] + W[2][i] * C[2][j]));
      this.Hm = null;
    }
    this.R = S.R || I3; this.R0 = h ? h.R0 : this.R;
    // the catalogue comes in along the solver's own rotation I -> R0, seen over its last 40° (or less)
    this.Rin = slerpM(I3, this.R0, Math.max(0, 1 - 40 / Math.max(1e-6, rotAngle(this.R0))));
    this.axis = mxv(this.M, [0, 0, 1]);
    this.picUp = mxv(this.M, [0, 1, 0]);      // seen from behind the sensor, this way is the picture's top
    this.DP = 0.08;                            // the sensor, behind the lens
    this.u = this.DP / this.camG.f;            // one pixel on the photo plane, in world units
    this.img = T.detect.stars;                 // [x, y, flux, snr, npix], brightest first
    this.NR = Math.min(60, this.img.length);
    this.pairs = S.pairs || [];
    this.named = this.pairs.filter(p => T.stars[p.cat]?.proper).sort((a, b) => T.stars[a.cat].mag - T.stars[b.cat].mag).slice(0, 6);
    this.field = (T.field || []).filter(i => T.stars[i]?.v);
    // the star the camera dives into, and its pixels as the detector saw them
    const P = T.patch;
    this.patch = P || null;
    const st = P ? [P.x, P.y] : this.img[0] ? [this.img[0][0], this.img[0][1]] : [cx, cy];
    this.starXY = st;
    if (P) {
      const n = 2 * P.r + 1; this.pn = n; this.pmax = Math.max(...P.px);
      this.hs = 7 / this.pmax;               // the brightest pixel stands 7 pixel-widths tall (height = brightness)
    }
    // the picture as a texture, and a sharp crop of its pixels around the star
    if (this.frame && this.frame.width) {
      const sc = Math.min(1, 2048 / Math.max(this.frame.width, this.frame.height));
      const c = document.createElement('canvas'); c.width = Math.round(this.frame.width * sc); c.height = Math.round(this.frame.height * sc);
      c.getContext('2d').drawImage(this.frame, 0, 0, c.width, c.height);
      // halved copies (a mip chain), for when the picture is drawn small
      this.tex = [c];
      while (this.tex.at(-1).width > 160) { const p = this.tex.at(-1), q = document.createElement('canvas'); q.width = Math.ceil(p.width / 2); q.height = Math.ceil(p.height / 2); q.getContext('2d').drawImage(p, 0, 0, q.width, q.height); this.tex.push(q); }
      if (this.frame.width === T.w && this.frame.height === T.h) {
        const cr = 40, x0 = Math.round(st[0]) - cr, y0 = Math.round(st[1]) - cr, n = 2 * cr + 1;
        const k = document.createElement('canvas'); k.width = n; k.height = n;
        k.getContext('2d').drawImage(this.frame, x0, y0, n, n, 0, 0, n, n);
        this.crop = { c: k, x0, y0, n };
        if (P) { // the patch's own colours, as the picture shows them
          const d = k.getContext('2d').getImageData(P.x0 - x0, P.y0 - y0, this.pn, this.pn).data;
          this.prgb = Array.from({ length: this.pn * this.pn }, (_, i) => [d[4 * i], d[4 * i + 1], d[4 * i + 2]]);
        }
      }
    }
    // triangles: image corners, the matched catalogue triangle, the ones it was compared with
    if (h) {
      this.triImg = h.img; this.triCat = h.cat.map(i => T.stars[i]?.v);
      this.cC = norm(h.img.map(i => pixelToRay(this.img[i][0], this.img[i][1], this.camG)).reduce(add));
      const seen = new Set([h.img.join()]);
      this.tried = (S.tested || []).map(q => q.img).filter(q => { const k = q.join(); if (seen.has(k) || q.some(i => !this.img[i])) return false; seen.add(k); return true; }).slice(0, 3);
    }
    this._peaks();
    // the other shots of the session: this one is the last; more than one, turned round, gives the shared answer
    const ss = T.session;
    this.more = !!(ss && ss.shots.length > 1 && ss.final && ss.final.turned && ss.final.fixed);
    this.glowW = glow('236,238,240'); this.glowA = glow('255,176,32');
    // the Earth turns to the moment of the shot: Greenwich apparent sidereal time
    this.gast = T.time ? T.time.gastDeg : 0;
    // the ball itself, and where the Sun was (none in an older saved result: the ball is then evenly lit)
    this.land = this.tilt && this.world && !this.o.bareEarth ? (this.world.land || (this.world.land = landMap(this.world))) : null;
    this.sun = this.tilt && T.time?.sun ? norm(mxv(this.Hm, T.time.sun)) : null;
  }

  /* Every detection's own pixels and the picture's floor (T.peaks, js/trace.js),
     for the whole-picture terrain. Brightness, exactly as the detector saw it. */
  _peaks() {
    const T = this.T, Q = T.peaks, G = T.detect;
    this.pk = null;
    if (!Q || !this.patch) return;
    const dec = b64 => { const b = atob(b64), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); return new Uint16Array(u8.buffer); };
    // the detector's background and noise, between its cell centres (detect.js sampleGrid)
    const grid = (a, x, y) => {
      const fx = Math.min(Math.max(x / G.cell - 0.5, 0), G.gx - 1), fy = Math.min(Math.max(y / G.cell - 0.5, 0), G.gy - 1);
      const x0 = Math.min(fx | 0, Math.max(0, G.gx - 2)), y0 = Math.min(fy | 0, Math.max(0, G.gy - 2)), x1 = Math.min(x0 + 1, G.gx - 1), y1 = Math.min(y0 + 1, G.gy - 1), tx = fx - x0, ty = fy - y0;
      return (a[y0 * G.gx + x0] * (1 - tx) + a[y0 * G.gx + x1] * tx) * (1 - ty) + (a[y1 * G.gx + x0] * (1 - tx) + a[y1 * G.gx + x1] * tx) * ty;
    };
    this.bgAt = (x, y) => grid(G.bg, x, y);
    this.thrAt = (x, y) => grid(G.bg, x, y) + Q.k * grid(G.sg, x, y);
    const v = dec(Q.px), stars = []; let o = 0;
    Q.stars.forEach(([wx, wy, r, px, py, bg, sg], j) => {
      const n = 2 * r + 1, vals = new Float32Array(n * n);
      for (let i = 0; i < n * n; i++) vals[i] = v[o + i] === 65535 ? bg : v[o + i] / 100;
      o += n * n;
      // seen from the bottom of the picture: the tallest pixel of each column of the window
      const prof = new Float32Array(n);
      for (let i = 0; i < n; i++) { let m = 0; for (let jj = 0; jj < n; jj++) m = Math.max(m, vals[jj * n + i]); prof[i] = m; }
      stars.push({ j, wx, wy, r, n, x0: wx - r, y0: wy - r, vals, prof, px, py, bg, sg, thr: bg + Q.k * sg, peak: Math.max(...prof), x: this.img[j] ? this.img[j][0] : wx, y: this.img[j] ? this.img[j][1] : wy });
    });
    // the floor: every step-th pixel; inside a detection's window that star's own pixels stand instead
    const F = Q.floor, fv = dec(F.px), fl = new Float32Array(F.nx * F.ny), fb = new Float32Array(F.nx * F.ny), ft = new Float32Array(F.nx * F.ny);
    const rows = new Uint8Array(F.ny);
    for (let jj = 0; jj < F.ny; jj++) for (let i = 0; i < F.nx; i++) {
      const k = jj * F.nx + i, x = F.ox + i * F.step, y = F.oy + jj * F.step;
      fb[k] = this.bgAt(x, y); ft[k] = this.thrAt(x, y);
      fl[k] = fv[k] === 65535 ? fb[k] : fv[k] / 100;
    }
    for (const q of stars) {
      const i0 = Math.max(0, Math.ceil((q.x0 - 0.5 - F.ox) / F.step)), i1 = Math.min(F.nx - 1, Math.floor((q.x0 + q.n - 0.5 - F.ox) / F.step));
      const j0 = Math.max(0, Math.ceil((q.y0 - 0.5 - F.oy) / F.step)), j1 = Math.min(F.ny - 1, Math.floor((q.y0 + q.n - 0.5 - F.oy) / F.step));
      for (let jj = j0; jj <= j1; jj++) for (let i = i0; i <= i1; i++) fl[jj * F.nx + i] = fb[jj * F.nx + i];
    }
    for (let jj = 0; jj < F.ny; jj++) for (let i = 0; i < F.nx; i++) if (fl[jj * F.nx + i] > ft[jj * F.nx + i]) rows[jj] = 1;   // a bump over the threshold the detector did not keep
    this.pk = { k: Q.k, stars, floor: { ...F, v: fl, bg: fb, thr: ft, over: rows }, hero: stars.find(q => q.j === this.patch.i) || null };
    // how much the heights are stretched to see the whole picture: the typical threshold stands 3% of the picture's height
    const thrMed = G.bgMed + Q.k * G.sgMed;
    this.Emax = Math.max(1, Math.round(0.022 * T.h / (thrMed * this.hs)));
  }
  /* the stretch of the heights at time t */
  _E(t) { return this.pk ? Math.exp(Math.log(this.Emax) * ramp(t, 14.6, 18.8)) : 1; }

  /* where things are */
  planePt(x, y, f = this.camG.f) { return mul(mxv(this.M, [x - this.camG.cx, y - this.camG.cy, f]), -this.DP / this.camG.f); }
  imgDir(j, cam) { const s = this.img[j]; return mxv(this.M, pixelToRay(s[0], s[1], cam)); }
  catDir(v, X) { return mxv(this.M, mtv(X, v)); }                         // a catalogue direction with the camera->sky rotation X
  /* a catalogue star under the triangle's rotation R0, seen through the lens `cam` (the scale step) */
  catThrough(v, cam) { const p = rayToPixel(mtv(this.R0, v), this.camH); return p ? mxv(this.M, pixelToRay(p[0], p[1], cam)) : this.catDir(v, this.R0); }
  earthPt(lat, lon, theta, r = RE) {
    const p = lat * D2R, l = (lon + theta) * D2R, c = [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
    return add([0, -RE, 0], mul(mxv(this.Hm, c), r));
  }

  /* ---------------------------------------------------------- the numbers it shows */
  _facts() {
    const T = this.T, S = T.solve || {}, P = T.patch, h = this.hyp, F = {};
    F.w = T.w; F.h = T.h;
    if (P) { F.peak = P.px[(this.pn * this.pn) >> 1]; F.bg = P.bg; F.sg = P.sg; F.thr = P.thr; F.k = P.k; F.x = P.x; F.y = P.y; F.win = 2 * P.rad + 1; }
    else if (this.img[0]) { F.x = this.img[0][0]; F.y = this.img[0][1]; }
    F.nDet = T.detect.n;
    if (h) { F.fGuess = h.fGuess; F.turn = rotAngle(h.R0); F.scale = h.scale; this.decoys = this._decoys(); F.decoyScale = this.decoys.map(d => d.sc); }
    if (T.ok) F.nPairs = this.pairs.length;
    if (T.zenith) { F.ra = T.zenith.ra; F.dec = T.zenith.dec; F.lat = T.zenith.latG; F.lon = T.zenith.lonG; F.gast = T.time.gastDeg; F.utc = new Date(T.time.utcMs).toISOString().slice(11, 19); }
    if (T.session?.final) {
      const ss = T.session;
      F.sigmaKm = ss.final.sigmaKm; F.nShots = ss.shots.length; F.aLat = ss.final.lat; F.aLon = ss.final.lon;
      F.sigmaOne = ss.prefix?.[0]?.sigmaKm ?? (ss.shots.length === 1 ? ss.final.sigmaKm : null);   // one shot alone: the app's error for an un-turned answer
      if (this.more) { F.tiltDeg = ss.final.tiltDeg; F.shots = ss.shots.map(q => [q.latG ?? q.lat, q.lonG ?? q.lon]); F.fixed = ss.final.fixed; }
    }
    if (this.pk) { F.Emax = this.Emax; F.floorStep = T.peaks.floor.step; }
    if (F.nShots) { F.oneShot = 1; F.nOther = F.nShots - 1; }
    this.facts = F;
    const L = (a, b) => this.L(a, b), f = (v, d) => v.toFixed(d), ns = (v, p, n) => `${f(Math.abs(v), 4)}° ${v >= 0 ? p : n}`;
    const km = s => (s < 10 ? f(s, 2) : f(s, 0));
    this.txt = {
      photo: L(`ภาพของคุณ ${F.w} × ${F.h} px`, `Your photo ${F.w} × ${F.h} px`),
      peak: P && L(`ยอด ${f(F.peak, 2)}`, `Peak ${f(F.peak, 2)}`),
      bg: P && L(`พื้นหลัง ${f(F.bg, 2)} · σ ${f(F.sg, 2)}`, `Background ${f(F.bg, 2)} · σ ${f(F.sg, 2)}`),
      thr: P && L(`เกณฑ์ ${f(F.thr, 2)} (${F.k}σ)`, `Threshold ${f(F.thr, 2)} (${F.k}σ)`),
      win: P && L(`หน้าต่าง ${F.win} × ${F.win} px`, `${F.win} × ${F.win} px window`),
      xy: F.x != null && `x ${f(F.x, 3)} · y ${f(F.y, 3)}`,
      nDet: L(`พบ ${F.nDet} จุด`, `${F.nDet} found`),
      lens: h && L(`เลนส์ · เดา f ${f(F.fGuess, 0)} px`, `Lens · guess f ${f(F.fGuess, 0)} px`),
      turn: h && L(`หมุน ${f(F.turn, 1)}° · ขนาด ×${f(F.scale, 3)}`, `Turn ${f(F.turn, 1)}° · size ×${f(F.scale, 3)}`),
      locked: L('ล็อกแล้ว', 'Locked'),
      pairs: F.nPairs != null && L(`จับคู่ได้ ${F.nPairs} ดวง`, `${F.nPairs} stars matched`),
      earth: L('โลก · ไม่ตามสัดส่วน', 'Earth · not to scale'),
      gravity: L('แรงโน้มถ่วง', 'Gravity'),
      zenith: F.ra != null && L(`จุดเหนือศีรษะ · α ${f(F.ra, 2)}° δ ${f(F.dec, 2)}°`, `Straight overhead · α ${f(F.ra, 2)}° δ ${f(F.dec, 2)}°`),
      spin: F.gast != null && L(`เวลาถ่าย ${F.utc} UTC · โลกหมุน ${f(F.gast, 2)}°`, `Shot at ${F.utc} UTC · Earth turned ${f(F.gast, 2)}°`),
      here: F.lat != null && L(`${ns(F.lat, 'N', 'S')}  ${ns(F.lon, 'E', 'W')} · ภาพเดียว`, `${ns(F.lat, 'N', 'S')}  ${ns(F.lon, 'E', 'W')} · one shot`),
      final: F.aLat != null && `${ns(F.aLat, 'N', 'S')}  ${ns(F.aLon, 'E', 'W')}`,
      circleOne: F.sigmaOne != null && L(`±${km(F.sigmaOne)} กม. · 1 ภาพ`, `±${km(F.sigmaOne)} km · 1 shot`),
      oneMore: L('หมุนเครื่องแล้วถ่ายเพิ่ม วงจะเล็กลง', 'Turn the phone and shoot again to shrink it'),
      others: F.nShots > 1 && L(`อีก ${F.nShots - 1} ภาพ · หันเครื่องไปทางอื่น`, `${F.nShots - 1} more shots · phone turned`),
      tilt: F.tiltDeg != null && L(`หักความเอียงคลาด ${f(F.tiltDeg, 2)}° ที่ทุกภาพมีร่วมกัน`, `Shared tilt error ${f(F.tiltDeg, 2)}° taken out`),
      stretch: F.Emax != null && L(`ความสูงขยาย ×${F.Emax}`, `Height ×${F.Emax}, exaggerated`),
      thrAll: P && L(`เกณฑ์ ${F.k}σ ทั่วทั้งภาพ`, `${F.k}σ threshold, whole photo`),
      noise: L(`สัญญาณรบกวน · แสดงทุก ${T.peaks?.floor?.step ?? 8} px`, `Noise · every ${T.peaks?.floor?.step ?? 8}th px shown`),
      circle: F.sigmaKm != null && L(`±${km(F.sigmaKm)} กม. · ${F.nShots} ภาพ`, `±${km(F.sigmaKm)} km · ${F.nShots} shots`),
      ask: L('ทางไหนคือข้างล่าง?', 'Which way is down?'),
      askSub: L('รูปนี้ไม่ได้บันทึกความเอียงของเครื่อง', 'This photo has no record of the tilt'),
      nomatch: L('ยังจับคู่ดาวไม่ได้', 'No match yet'),
    };
  }

  /* ---------------------------------------------------------- the parts */
  _plan() {
    const parts = [['push', 0, 4.5], ['terrain', 4.5, 11], ['centre', 11, 14], ['field', 14, 20.5], ['detect', 20.5, 24.5]];
    if (!this.ok) parts.push(['nomatch', 24.5, 28]);
    else {
      parts.push(['rays', 24.5, 29], ['match', 29, 40.9]);
      if (!this.tilt) parts.push(['ask', 40.9, 47]);
      else {
        parts.push(['earth', 40.9, 44.7], ['land', 44.7, 49.4], ['descend', 49.4, 53.6]);
        // more shots: they land around this one, the shared tilt error comes out, and the circle shrinks
        if (this.more) parts.push(['shots', 53.6, 58.4], ['final', 58.4, 63.2]);
        else parts.at(-1)[2] = 55.4;
      }
    }
    this.parts = parts.map(([id, a, b]) => ({ id, a, b }));
    this.duration = parts.at(-1)[2];
  }

  /* ---------------------------------------------------------- the camera path
     Two sets of keys: where the camera looks from (orientation) and what it
     looks at, how far and how wide (position). Each runs through a monotone
     cubic, so the speed never jumps. Zooms pivot about a point (the star), so
     that point drifts smoothly across the frame and never leaves it. */
  _keys() {
    const T = this.T, a = this.axis, pu = this.picUp, Y = [0, 1, 0], u = this.u;
    let sd = cross(a, Y); sd = len(sd) < 0.15 ? [1, 0, 0] : norm(sd);
    this.side = sd;
    const Pc = this.planePt(this.camG.cx, this.camG.cy), sp = this.planePt(this.starXY[0], this.starXY[1]), hv = mul(a, -1);
    const aspect = this.w / this.h, fill = (half, fov) => half / Math.tan(fov / 2 * D2R);
    // the whole picture in view, with a margin
    const d0 = Math.max(fill(T.h / 2 * u, 40), fill(T.w / 2 * u / aspect, 40)) * 1.12;
    const O = [], Q = [];
    const ori = (t, back, up) => O.push({ t, back: norm(back), up });
    const pos = (t, tg, dist, fov) => Q.push({ t, tg, dist, fov });
    const zoom = (t0, t1, A, B, anchor, n = 7) => {         // A, B: {tg, dist, fov}; anchor stays steady on screen
      const o0 = mul(sub(anchor, A.tg), 1 / A.dist), o1 = mul(sub(anchor, B.tg), 1 / B.dist);
      for (let k = 1; k <= n; k++) {
        const s = ss(k / n), d = Math.exp(lerp(Math.log(A.dist), Math.log(B.dist), s));
        pos(lerp(t0, t1, k / n), sub(anchor, mul(lerp3(o0, o1, s), d)), d, lerp(A.fov, B.fov, s));
      }
    };
    const wl = this.patch ? (this.patch.thr * this.hs) * u : 0;    // the water's height
    const cen = add(this.planePt(this.facts.x, this.facts.y), mul(hv, wl));
    const ob = (x, y, z) => add(add(mul(a, -x), mul(pu, -y)), mul(sd, z));
    // 1. the whole picture, then into one star
    ori(0, mul(a, -1), pu); ori(4.2, mul(a, -1), pu);
    pos(0, Pc, d0, 40);
    zoom(0.4, 4.4, { tg: Pc, dist: d0, fov: 40 }, { tg: sp, dist: 30 * u, fov: 40 }, sp);
    // 2. the pixels rise; the camera tilts to look across them and slowly turns
    ori(7.4, ob(0.62, 0.72, 0.28), hv); ori(10.6, ob(0.6, 0.62, -0.5), hv);
    pos(7.4, add(sp, mul(hv, 2.2 * u)), 38 * u, 42); pos(10.6, add(sp, mul(hv, 1.6 * u)), 35 * u, 42);
    // 3. the centre: a little higher, to see the dot slide
    ori(13.2, ob(0.82, 0.42, -0.4), hv); pos(13.2, cen, 25 * u, 42);
    // 4. back out, the heights still up: the whole picture becomes terrain, seen from below its bottom edge
    const n = hv, eyDir = norm(sub(this.planePt(0, 1), this.planePt(0, 0))), exDir = norm(sub(this.planePt(1, 0), this.planePt(0, 0)));
    const at0 = (x, y, hh) => add(this.planePt(x, y), mul(n, hh * u));
    const el = 24 * D2R, backF = norm(add(add(mul(n, Math.sin(el)), mul(eyDir, Math.cos(el))), mul(exDir, -0.14)));
    const upF = n;
    const lift = this.pk ? this.Emax * this.hs : 1;
    const tgF = at0(T.w / 2, T.h * 0.42, (this.pk ? T.detect.bgMed + 5 * T.detect.sgMed : 0) * lift * 1.2);
    // the far corners and the close-up star's top in the frame; the near edge may run off the bottom
    const fitPts = [at0(-0.5, -0.5, 0), at0(T.w - 0.5, -0.5, 0), at0(T.w * 0.12, T.h * 0.8, 0), at0(T.w * 0.88, T.h * 0.8, 0), at0(this.starXY[0], this.starXY[1], (this.pmax || 0) * lift)];
    const dF = this._fit(backF, upF, tgF, 42, fitPts, 0.97);
    if (this.pk) {
      ori(16.2, norm(add(ob(0.7, 0.6, -0.1), mul(backF, 0.6))), hv);
      ori(18.9, backF, upF);
      ori(20.5, norm(add(backF, mul(exDir, 0.08))), upF);
      zoom(13.6, 18.9, { tg: cen, dist: 25 * u, fov: 42 }, { tg: tgF, dist: dF, fov: 42 }, cen, 9);
      pos(20.5, tgF, dF * 0.97, 42);
    } else {
      ori(18.9, ob(0.97, 0.12, -0.2), pu);
      zoom(13.6, 18.9, { tg: cen, dist: 25 * u, fov: 42 }, { tg: Pc, dist: d0 * 1.05, fov: 42 }, cen);
      pos(20.5, Pc, d0 * 1.06, 42);
    }
    // the peaks shrink into their centres; the camera rises to face the picture
    ori(24.0, ob(0.97, 0.12, -0.2), pu);
    pos(24.2, Pc, d0 * 1.05, 42);
    if (!this.ok) { ori(28, ob(0.97, 0.12, -0.2), pu); pos(28, Pc, d0 * 1.12, 42); return this._path(O, Q); }
    const D = 6.5;     // everything after this point runs 6.5 s later than the parts before the terrain grew
    // 5. round to the side: the sensor behind the lens, rays out to the sky
    ori(20.6 + D, add(add(mul(sd, 0.85), mul(Y, 0.22)), mul(a, -0.38)), Y);
    pos(20.6 + D, mul(a, -0.03), 0.36, 50);
    ori(23.0 + D, add(add(mul(sd, 0.82), mul(Y, 0.3)), mul(a, -0.2)), Y);
    pos(23.0 + D, mul(a, 0.42), 1.05, 56);
    // 6. through the lens to the triangle on the dome
    const h = this.hyp, c = h ? norm(h.img.map(i => this.imgDir(i, this.camG)).reduce(add)) : a;
    const span = h ? Math.max(...h.img.map(i => Math.acos(clamp(dot(this.imgDir(i, this.camG), c))))) / D2R : 15;
    const tf = clamp(span * 3.6, 24, 60);
    this.triC = c;
    let cs = cross(c, Y); cs = len(cs) < 0.15 ? sd : norm(cs);
    ori(27.4 + D, add(mul(c, -1), add(mul(cs, 0.06), [0, 0.04, 0])), Y);
    pos(27.4 + D, mul(c, 0.97), 0.95, tf);     // looking out from the lens
    ori(30.8 + D, add(mul(c, -1), add(mul(cs, -0.04), [0, 0.03, 0])), Y);
    pos(30.8 + D, mul(c, 0.97), 0.9, tf);
    ori(33.8 + D, add(mul(c, -1), add(mul(cs, 0.2), [0, 0.1, 0])), Y);
    pos(33.8 + D, mul(c, 0.9), 1.25, Math.min(66, tf * 1.5));
    if (!this.tilt) {
      ori(37.6 + D, add(mul(sd, 0.9), add(mul(a, -0.4), [0, 0.3, 0])), Y); pos(37.6 + D, [0, 0, 0], 1.1, 50);
      ori(40.5 + D, add(mul(sd, 0.85), add(mul(a, -0.45), [0, 0.32, 0])), Y); pos(40.5 + D, [0, 0, 0], 1.0, 50);
      return this._path(O, Q);
    }
    // 7. out, until the dome surrounds the Earth (seen from the north, above the horizon)
    const altaz = (alt, az) => [Math.sin(az * D2R) * Math.cos(alt * D2R), Math.sin(alt * D2R), -Math.cos(az * D2R) * Math.cos(alt * D2R)];
    ori(43.1, altaz(24, 40), Y); pos(43.1, [0, -0.1, 0], 2.5, 48);
    ori(45.3, altaz(32, 28), Y); pos(45.3, [0, 0.1, 0], 3.5, 46);
    // 8. the Earth turns to the time of the shot and the line lands
    ori(48.7, altaz(50, 14), Y); pos(48.9, [0, -0.12, 0], 2.2, 46);
    // 9. one dive, straight down onto the landing; the map comes in under the globe's lines
    const F = this.facts, th = this.gast, kmw = EARTH_KM / RE, fov = 40;
    const L0 = this.earthPt(F.lat, F.lon, th), N0 = this._north(F.lat, F.lon), U0 = norm(sub(L0, [0, -RE, 0]));
    const ans = this.earthPt(F.aLat, F.aLon, th), Na = this._north(F.aLat, F.aLon), Ua = norm(sub(ans, [0, -RE, 0]));
    const usable = Math.max(0.3, (this.h - 104 - (this.o.top || 0)) / this.h);          // the height labels can use (D53)
    const widthKm = w => w / kmw / (2 * Math.tan(fov / 2 * D2R) * Math.min(aspect, usable));   // the distance at which the screen's narrower usable side is w km across
    // the regional view: the one-shot circle and all the shots in view
    let spanKm = 2.3 * (F.sigmaOne ?? F.sigmaKm ?? 100);
    if (this.more) for (const [la, lo] of F.shots) spanKm = Math.max(spanKm, 2.6 * this._km(F.lat, F.lon, la, lo));
    const dReg = widthKm(Math.min(spanKm, 900));
    ori(51.6, add(U0, mul(N0, 0.02)), N0);
    // a steady descent in log of the height: it passes the 2400 to 700 km where the map comes in at an even pace
    const g0 = [0, -0.12, 0], gt = k => lerp3(g0, L0, k);
    pos(50.3, gt(0.55), widthKm(9000), 43);
    pos(51.4, gt(0.9), widthKm(2800), 41);
    pos(52.8, L0, widthKm(Math.max(700, 1.6 * Math.min(spanKm, 900))), fov);
    pos(53.6, L0, dReg, fov);
    if (!this.more) { ori(55.4, U0, N0); pos(55.4, L0, dReg * 0.95, fov); return this._path(O, Q); }
    // 10. the other shots land; their shared tilt error comes out and the answers meet
    ori(56.2, add(U0, mul(N0, 0.01)), N0); pos(56.2, L0, dReg * 0.95, fov);
    const mid = this.earthPt((F.lat + F.aLat) / 2, (F.lon + F.aLon) / 2, th);
    pos(58.2, mid, dReg * 0.82, fov);
    // 11. down to the answer: about 6.4 sigma from top to bottom
    ori(59.2, Ua, Na);
    const half = F.sigmaKm * 3.2 / kmw;
    zoom(58.6, 62.6, { tg: mid, dist: dReg * 0.8, fov }, { tg: ans, dist: fill(half, fov), fov }, ans, 9);
    ori(63.2, Ua, Na); pos(63.2, ans, fill(half, fov) * 0.97, fov);
    this._path(O, Q);
  }
  /* the distance that fits the points pts in the frame, looking along -back with up, at fov */
  _fit(back, up, tg, fov, pts, m = 0.9) {
    const f = norm(mul(back, -1)), r = norm(cross(f, up)), uu = cross(r, f), F = 1 / Math.tan(fov / 2 * D2R), asp = this.w / this.h;
    const ok = d => { const eye = add(tg, mul(back, d)); return pts.every(p => { const q = sub(p, eye), z = dot(q, f); if (z <= 0) return false; return Math.abs(dot(q, r) * F / z) <= m * asp && Math.abs(dot(q, uu) * F / z) <= m; }); };
    let lo = 1e-6, hi = 1; while (!ok(hi) && hi < 1e3) hi *= 2;
    for (let i = 0; i < 50; i++) { const md = Math.sqrt(lo * hi); if (ok(md)) hi = md; else lo = md; }
    return hi;
  }
  /* north along the ground at a place, in the world, at the moment of the shot */
  _north(lat, lon) { return norm(sub(this.earthPt(lat + 0.01, lon, this.gast), this.earthPt(lat - 0.01, lon, this.gast))); }
  _km(la1, lo1, la2, lo2) { const p = D2R, c = Math.sin(la1 * p) * Math.sin(la2 * p) + Math.cos(la1 * p) * Math.cos(la2 * p) * Math.cos((lo2 - lo1) * p); return Math.acos(clamp(c, -1, 1)) * EARTH_KM; }
  _path(O, Q) {
    const qs = O.map(k => {
      const f = mul(k.back, -1), r = norm(cross(f, k.up)), up = cross(r, f);
      return quat([[r[0], up[0], k.back[0]], [r[1], up[1], k.back[1]], [r[2], up[2], k.back[2]]]);
    });
    for (let i = 1; i < qs.length; i++) if (qs[i].reduce((s, x, j) => s + x * qs[i - 1][j], 0) < 0) qs[i] = qs[i].map(x => -x);
    const to = O.map(k => k.t), tq = Q.map(k => k.t);
    this.cq = [0, 1, 2, 3].map(j => curve(to, qs.map(q => q[j])));
    this.ct = [0, 1, 2].map(j => curve(tq, Q.map(k => k.tg[j])));
    this.cd = curve(tq, Q.map(k => Math.log(k.dist)));
    this.cf = curve(tq, Q.map(k => k.fov));
    this.K = { O, Q };
  }
  _cam(t) {
    const q = this.cq.map(c => c(t)), l = Math.hypot(...q), m = qmat(q.map(x => x / l));
    const right = [m[0][0], m[1][0], m[2][0]], up = [m[0][1], m[1][1], m[2][1]], back = [m[0][2], m[1][2], m[2][2]];
    const tg = this.ct.map(c => c(t)), dist = Math.exp(this.cd(t)), fov = this.cf(t);
    this.V = { eye: add(tg, mul(back, dist)), fwd: mul(back, -1), right, up, F: (this.h / 2) / Math.tan(fov / 2 * D2R), dist, tg, fov, near: dist * 0.02 };
  }
  P(p) {
    const V = this.V, d = sub(p, V.eye), z = dot(d, V.fwd);
    if (z < V.near) return null;
    const s = V.F / z;
    return [this.w / 2 + dot(d, V.right) * s, this.h / 2 - dot(d, V.up) * s, z, s];
  }

  /* ---------------------------------------------------------- drawing kit */
  line(a, b, col, w = 1, al = 1) {
    const V = this.V, za = dot(sub(a, V.eye), V.fwd), zb = dot(sub(b, V.eye), V.fwd);
    if (za < V.near && zb < V.near) return;
    if (za < V.near) a = lerp3(a, b, (V.near - za) / (zb - za)); else if (zb < V.near) b = lerp3(b, a, (V.near - zb) / (za - zb));
    const A = this.P(a), B = this.P(b); if (!A || !B || al <= 0) return;
    const g = this.g; g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); g.globalAlpha = 1;
  }
  path(pts, col, w = 1, al = 1, close = false) {
    if (al <= 0) return;
    const g = this.g; g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); let on = false, first = null;
    for (const q of pts) { const s = this.P(q); if (!s) { on = false; continue; } if (on) g.lineTo(s[0], s[1]); else { g.moveTo(s[0], s[1]); if (!first) first = s; } on = true; }
    if (close && first && on) g.lineTo(first[0], first[1]);
    g.stroke(); g.globalAlpha = 1;
  }
  arc(a, b, n = 14) { return Array.from({ length: n + 1 }, (_, k) => norm(lerp3(a, b, k / n))); }
  /* a star: a soft glow, softer and wider away from the focus (a gentle depth of field) */
  star(p, size, al, acc = false) {
    const s = this.P(p); if (!s || al <= 0) return null;
    if (this.earthA > 0.01) { al *= 1 - this.earthA * this._behind(p); if (al <= 0.01) return null; }
    const blur = Math.min(1.5, Math.abs(s[2] - this.V.dist) / this.V.dist), r = size * (1 + blur * 0.9) * 3.2;
    const g = this.g; g.globalAlpha = clamp(al / (1 + blur * 1.4)); g.drawImage(acc === true ? this.glowA : acc || this.glowW, s[0] - r, s[1] - r, 2 * r, 2 * r); g.globalAlpha = 1;
    return s;
  }
  /* 1 when the Earth's ball stands between the camera and p */
  _behind(p) {
    const e = this.V.eye, d = sub(p, e), a = dot(d, d), o = [e[0], e[1] + RE, e[2]], b = dot(o, d), c = dot(o, o) - RE * RE * 0.985, q = b * b - a * c;
    if (q <= 0) return 0; const t = (-b - Math.sqrt(q)) / a; return t > 0 && t < 0.999 ? 1 : 0;
  }
  ring(p, r, col, al, w = 1.4) { const s = this.P(p); if (!s || al <= 0) return null; const g = this.g; g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(s[0], s[1], r, 0, 7); g.stroke(); g.globalAlpha = 1; return s; }
  /* a small label beside what it names, with a short leader. Labels are placed
     in the order they are asked for: a later one takes another side, or waits,
     rather than cover an earlier one. One whose anchor is off screen is not shown. */
  label(p, text, al, o = {}) {
    if (!text || al <= 0.01) return;
    const s = Array.isArray(p) && p.length === 2 ? p : this.P(p); if (!s) return;
    this.labels.push({ s, text, al, col: o.col || INK, dx: o.dx ?? 14, dy: o.dy ?? -14, size: o.size || (o.col === DIM ? 12 : 13) });
  }
  /* A label keeps its side of the point while there is room; when it has to change sides, or make way for another,
     the old one fades out where it stands and the new one fades in. That needs the frame before: after a jump in
     time (a seek, a still) the labels simply stand where they belong. */
  _labels(mapA = 0, t = 0) {
    const g = this.g, step = !!this.o.step, top = (step ? 18 : 64) + (this.o.top || 0), bot = this.h - (step ? 16 : 40), boxes = [], put = [];
    const sim = this.simBox(); if (sim) boxes.push(sim);
    const was = this._lab || { t: -9, m: new Map(), ghosts: [] }, dt = t - was.t, flow = dt >= 0 && dt < 0.2 && !step && !this.o.calm, now = new Map(), ghosts = [];
    const place = (L, [dx, dy], w, hh) => {
      const [sx, sy] = L.s, x = clamp(dx < 0 ? sx + dx - w : sx + dx, 14, this.w - 14 - w), min = hh / 2 + 10;
      // pushed in from the side of the screen, a plate can end up over the very point it names: it moves clear, above or below
      const y = sy + (Math.abs(dy) < min ? lerp(dy, (dy < 0 ? -1 : 1) * min, clamp((Math.min(sx - x, x + w - sx) + 16) / 16)) : dy);
      return { x, y, box: [x - 7, y - hh / 2, x + w + 7, y + hh / 2] };
    };
    for (const L of this.labels) {
      const [sx, sy] = L.s;
      const al = L.al * clamp(Math.min(sx, this.w - sx, sy - top + 24, bot + 24 - sy) / 28);
      if (al <= 0.01) continue;
      g.font = `500 ${L.size}px Anuphan, system-ui, sans-serif`;
      const w = g.measureText(L.text).width, hh = L.size + 11;
      const sides = [[L.dx, L.dy], [-L.dx, L.dy], [L.dx, -L.dy], [-L.dx, -L.dy], [L.dx, L.dy * 2.2 || 22], [-L.dx, -(L.dy * 2.2 || 22)]];
      const old = flow ? was.m.get(L.text) : null, order = [0, 1, 2, 3, 4, 5]; if (old) order.sort((p, q) => (q === old.k) - (p === old.k));
      let pick = null;
      for (const k of order) {
        const q = place(L, sides[k], w, hh);
        if (q.y < top || q.y > bot || boxes.some(b => q.box[0] < b[2] && q.box[2] > b[0] && q.box[1] < b[3] && q.box[3] > b[1])) continue;
        pick = { L, w, dx: sides[k][0], ...q, k }; break;
      }
      if (!pick) continue;
      const a = !flow ? 1 : old && old.k === pick.k ? Math.min(1, old.a + dt / 0.22) : 0;
      if (old && old.k !== pick.k) ghosts.push(old);
      now.set(L.text, { L, k: pick.k, a, w, hh, side: sides[pick.k], al });
      boxes.push(pick.box); this.drawn.push(L.text); put.push({ ...pick, al: al * a });
    }
    if (flow) {
      for (const [n, o] of was.m) if (!now.has(n)) ghosts.push(o);
      for (const o of [...was.ghosts, ...ghosts]) {
        const a = o.a - dt / 0.22; if (a <= 0 || o.al < 0.05) continue;
        const cur = this.labels.find(q => q.text === o.L.text), L = cur ? { ...o.L, s: cur.s } : o.L;
        put.unshift({ L, dx: o.side[0], ...place(L, o.side, o.w, o.hh), al: o.al * a });
        if (was.ghosts.includes(o)) o.a = a;
      }
    }
    this._lab = { t, m: now, ghosts: flow ? [...was.ghosts, ...ghosts.map(o => ({ ...o, a: o.a - dt / 0.22 }))].filter(o => o.a > 0) : [] };
    this.boxes = boxes;
    // the map's own names go in now, around the film's words
    if (mapA > 0.01 && this.o.map && this.o.map.view.places) {
      const mv = this.o.map.view;
      mv.names(g, { avoid: [...boxes, ...this.keep, [this.w - 170, this.h - 26, this.w, this.h]], alpha: mapA, edge: 26, top: top - 34, dt: flow ? dt : null });
    }
    // each label on a small dark plate, tied to what it names by a short line
    g.textBaseline = 'middle';
    for (const { L, al, x, y, dx, box } of put) {
      const [sx, sy] = L.s, ex = clamp(sx, box[0] + 6, box[2] - 6), ey = sy < box[1] ? box[1] : sy > box[3] ? box[3] : y;
      const ax = sy >= box[1] && sy <= box[3] ? (dx < 0 ? box[2] : box[0]) : ex, d = Math.hypot(ax - sx, ey - sy);
      if (d > 7) { g.globalAlpha = al * 0.7; g.strokeStyle = L.col; g.lineWidth = 1; g.beginPath(); g.moveTo(sx + (ax - sx) * 5 / d, sy + (ey - sy) * 5 / d); g.lineTo(ax, ey); g.stroke(); }
      g.globalAlpha = al * 0.8; g.fillStyle = '#0b0d10'; g.beginPath(); g.roundRect(box[0], box[1], box[2] - box[0], box[3] - box[1], 6); g.fill();
      g.globalAlpha = al; g.font = `500 ${L.size}px Anuphan, system-ui, sans-serif`; g.fillStyle = L.col; g.fillText(L.text, x, y + 0.5);
    }
    g.globalAlpha = 1;
  }

  /* ---------------------------------------------------------- one frame */
  seek(t) {
    t = clamp(t, 0, this.duration); this.t = t;
    if (this.calm) return this._still(t);
    this._frame(t, this.g);
  }
  /* ---------------------------------------------------------- the step view (ดูทีละขั้น)
     Each step is a stretch of this same film, played and held: [a, b] in film seconds. Three
     steps are not spelled out by the film (the odds, the lens bend, refraction): they hold one
     moment of it (a = b) and draw an extra in the same world, from the solver's own numbers. */
  stepSpans(ids) {
    const D = this.duration, more = this.more;
    const S = {
      light: [0, 4.5], detect: [4.5, 24.5], rays: [24.5, 29.2], triangles: [29.0, 35.8], lock: [34.6, 38.6],
      odds: [40.6, 40.6], distort: [24.3, 24.3], gravity: [41.0, 46.0], refract: [46.0, 46.0], earth: [44.4, 49.2],
      land: [48.6, more ? 53.6 : D], shots: more ? [53.6, D] : [D, D], ask: [40.9, D], nomatch: [24.5, D],
    };
    return ids.map(id => S[id] || [D, D]);
  }
  /* one frame for a step: film time t, the step's extra at p (0..1). Drawn directly, reduced motion or not */
  stepFrame(t, id, p) { this.t = t = clamp(t, 0, this.duration); this.extra = { id, p }; this._frame(t, this.g); this.extra = null; }
  _extra(id, p, tl) {
    const T = this.T, S = T.solve || {}, g = this.g;
    if (id === 'odds') {
      // the pairs the check dropped fall away; the chance of the rest by luck
      const dr = droppedPairs(T), fall = ss(ramp(p, 0.25, 0.6)), on = ramp(p, 0, 0.15);
      let first = null;
      for (const [im] of dr) {
        if (!this.img[im]) continue;
        const d = this.imgDir(im, this.camNow), s = this.P(d); if (!s) continue;
        const q = [s[0], s[1] + 26 * fall], al = on * (1 - fall);
        if (al > 0.01) { g.globalAlpha = al; g.strokeStyle = DIM; g.lineWidth = 1.2; g.beginPath(); g.moveTo(q[0] - 4, q[1] - 4); g.lineTo(q[0] + 4, q[1] + 4); g.moveTo(q[0] + 4, q[1] - 4); g.lineTo(q[0] - 4, q[1] + 4); g.stroke(); g.globalAlpha = 1; }
        if (!first) first = q;
      }
      if (first) this.label(first, this.L(`ตัดออก ${dr.length} คู่`, `${dr.length} pairs dropped`), on * (1 - ramp(p, 0.6, 0.75)), { dx: 12, dy: 12, col: DIM });
      const an = this.pairAnchor != null ? this.P(this.imgDir(this.pairs[this.pairAnchor].img, this.camNow)) : null;
      const at = an ? [an[0], an[1]] : [this.w * 0.3, this.h * 0.6];
      if (S.logP != null) this.label(at, `P = 10^${S.logP.toFixed(1)} · ${this.L(`ตรง ${S.k} จาก ${S.n} จุด`, `${S.k} of ${S.n} dots match`)}`, ramp(p, 0.4, 0.55), { dx: 12, dy: 40, col: ACC });
    } else if (id === 'distort') {
      // the lens's real bend (×20) on a grid over the picture; each pair's miss (×40) shrinking round by round
      const st = S.stages || [], f = this.camNow?.f || this.camG.f, cam = this.camF, EX = 20, R40 = 40;
      const k1 = (S.k1 || 0) * EX * ss(ramp(p, 0.05, 0.4));
      const warp = (x, y) => { const X = (x - cam.cx) / cam.f, Y = (y - cam.cy) / cam.f, sc = 1 + k1 * (X * X + Y * Y); return [cam.cx + X * sc * cam.f, cam.cy + Y * sc * cam.f]; };
      const at = (x, y) => this.P(this.planePt(x, y, f));
      g.globalAlpha = 0.45 * ramp(p, 0, 0.12); g.strokeStyle = DIM; g.lineWidth = 1; g.beginPath();
      for (let k = 0; k <= 6; k++) for (const horiz of [0, 1]) {
        let on = false;
        for (let j = 0; j <= 12; j++) { const s = at(...(horiz ? warp(T.w * j / 12, T.h * k / 6) : warp(T.w * k / 6, T.h * j / 12))); if (!s) { on = false; continue; } if (on) g.lineTo(s[0], s[1]); else g.moveTo(s[0], s[1]); on = true; }
      }
      g.stroke(); g.globalAlpha = 1;
      // the miss after each round, as the solver measured it: before the first, then round by round
      const seq = [st[0]?.rmsBefore ?? S.rms, ...st.map(q => q.rmsAfter)].filter(x => x != null);
      if (S.rms != null && Math.abs(seq.at(-1) - S.rms) > 1e-9) seq.push(S.rms);
      const rN = seq.at(-1), kk = ramp(p, 0.3, 0.85) * (seq.length - 1), ri = Math.min(seq.length - 1, Math.round(kk));
      const i0 = Math.floor(kk), sc = lerp(seq[i0], seq[Math.min(seq.length - 1, i0 + 1)], ss(kk - i0)) / Math.max(rN, 1e-6);
      g.strokeStyle = ACC; g.lineWidth = 1.2; g.globalAlpha = ramp(p, 0.2, 0.32); g.beginPath();
      for (const q of this.pairs) {
        const s0 = this.img[q.img]; if (!s0 || q.dx == null) continue;
        const a = at(s0[0], s0[1]), b = at(s0[0] + q.dx * R40 * sc, s0[1] + q.dy * R40 * sc); if (!a || !b) continue;
        g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
      }
      g.stroke(); g.globalAlpha = 1;
      const c = at(...warp(T.w, T.h * 0.3));
      if (c) this.label([c[0], c[1]], this.L(`ความโค้งเลนส์ ×${EX}`, `Lens bend ×${EX}`), ramp(p, 0.1, 0.25), { dx: 12, dy: 0, col: DIM });
      const c2 = at(T.w * 0.5, T.h * 0.62);
      const rl = ri === 0 ? this.L('ก่อนปรับ', 'before') : this.L(`รอบ ${ri}`, `round ${ri}`);
      if (c2 && rN != null) this.label([c2[0], c2[1]], this.L(`${rl} · คลาดเฉลี่ย ${seq[ri].toFixed(2)} px · ขยาย ×${R40}`, `${rl} · RMS miss ${seq[ri].toFixed(2)} px · ×${R40}`), ramp(p, 0.25, 0.4), { dx: -40, dy: 0, col: ACC });
    } else if (id === 'refract' && T.shot) {
      // every star used, from where the air shows it (higher, ×120) down to where it is
      const EX = 120, slide = ss(ramp(p, 0.15, 0.6)), ex = refractionExample(T);
      let exAt = null;
      for (const r of T.shot.refraction || []) {
        if (!this.img[r.img]) continue;
        const d = this.imgDir(r.img, this.camNow), h = Math.asin(clamp(d[1], -1, 1)), az = Math.atan2(d[0], -d[2]);
        const dir = hh => [Math.sin(az) * Math.cos(hh), Math.sin(hh), -Math.cos(az) * Math.cos(hh)];
        const lift = r.refrAs / 3600 * D2R * EX, seen = dir(h + lift), q = dir(h + lift * (1 - slide));
        this.line(seen, dir(h), ACC, 1, 0.4 * ramp(p, 0.05, 0.15));
        this.star(q, 2, ramp(p, 0, 0.1), true);
        if (ex && r.img === ex.img) exAt = seen;
      }
      if (exAt && ex) this.label(exAt, this.L(`ขยาย ×${EX} · จริง ${ex.refrAs.toFixed(1)}″ ที่มุมเงย ${ex.alt.toFixed(1)}°`, `×${EX} · real ${ex.refrAs.toFixed(1)}″ at ${ex.alt.toFixed(1)}° up`), ramp(p, 0.1, 0.25), { dx: 14, dy: -16, col: ACC });
      const it = T.shot.iters || [], n = Math.max(1, Math.ceil(ramp(p, 0.6, 0.95) * it.length)), last = it[n - 1];
      if (last) this.label([0, 0, 0], this.L(`รอบ ${n} · ${last.lat.toFixed(5)}, ${last.lon.toFixed(5)}`, `Pass ${n} · ${last.lat.toFixed(5)}, ${last.lon.toFixed(5)}`), ramp(p, 0.6, 0.7), { dx: 16, dy: 20, col: INK });
    }
  }
  /* reduced motion: one still per part, crossfading */
  _still(t) {
    const n = this.parts.length, d = this.duration / n, k = Math.min(n - 1, Math.floor(t / d)), x = (t - k * d) / d;
    if (!this._stills) this._stills = [];
    const shot = i => {
      if (this._stills[i]) return this._stills[i];
      const c = document.createElement('canvas'); c.width = this.cv.width; c.height = this.cv.height;
      const p = this.parts[i]; this._frame(i === n - 1 ? p.b : p.b - 0.35, c.getContext('2d'));
      return (this._stills[i] = { c, drawn: this.drawn });
    };
    const g = this.g, cur = shot(k);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(cur.c, 0, 0);
    if (k > 0 && x < 0.16) { g.globalAlpha = 1 - x / 0.16; g.drawImage(shot(k - 1).c, 0, 0); g.globalAlpha = 1; }
    this.drawn = cur.drawn;
  }
  _frame(t, g) {
    const keep = this.g; this.g = g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = BG; g.fillRect(0, 0, this.w, this.h);
    this.drawn = []; this.labels = []; this.keep = [];
    this._cam(t);
    const tilt = this.tilt, ok = this.ok;
    // The rays, the triangles, the sky and the Earth keep their own clock, which runs 6.5 s behind the
    // film's since the whole-picture terrain (14 to 24.5 s) took the place of a 4 s pull-back.
    const tl = t - 6.5;
    this.camNow = !ok ? this.camF : tl < 31.4 ? this.camG : tl < 33.2 ? lerpCam(this.camG, this.camH, ramp(tl, 31.4, 32.4)) : lerpCam(this.camH, this.camF, ramp(tl, 33.2, 34.2));
    this.earthA = tilt && ok ? ramp(tl, 35.0, 36.4) : 0;     // the Earth's ball hides what is behind it
    const mapA = this._mapAlpha(t);
    if (mapA < 1) {
      if (ok) this._sky(tl);
      if (tilt) this._earth(tl);
      if (ok) this._rays(tl);
      this._photo(t, tl);
      if (ok) this._match(tl);
      if (ok) this._down(tl);
    }
    if (tilt) this._land(t, mapA);
    if (this.extra) this._extra(this.extra.id, this.extra.p, tl);
    if (this.o.bare) this.labels = []; else { this._labels(mapA, t); this._chrome(t, mapA); }
    this.g = keep;
  }

  /* ---------------------------------------------------------- 1-4: the picture, one star, its pixels */
  _photo(t, tl) {
    const a = this.ok ? 1 - ramp(tl, 26.5, 28) * 0.85 - ramp(tl, 34.4, 35.4) * 0.15 : 1;
    if (a <= 0.01) return;
    const T = this.T, g = this.g, f = this.camNow?.f || this.camG.f, P = this.patch, hv = mul(this.axis, -1);
    const zoomed = ramp(t, 3.2, 4.4) * (1 - ramp(t, 15.0, 16.4));     // the camera is among the pixels
    const under = this.pk ? ramp(t, 14.4, 15.8) * (1 - ramp(t, 21.0, 22.6)) : 0;   // the terrain stands over the whole picture
    const pa = a * (1 - 0.55 * zoomed) * (1 - under);          // under the whole terrain the picture is its floor: not drawn
    // the picture, textured on its plane
    const corner = (x, y) => this.P(this.planePt(x, y, f));
    const crop = ramp(t, 1.6, 3.6) * (1 - ramp(t, 15.0, 16.4));
    const C0 = this.crop, cropOn = a * crop > 0.99 && C0 && this._covers([corner(C0.x0 - 0.5, C0.y0 - 0.5), corner(C0.x0 + C0.n - 0.5, C0.y0 - 0.5), corner(C0.x0 + C0.n - 0.5, C0.y0 + C0.n - 0.5), corner(C0.x0 - 0.5, C0.y0 + C0.n - 0.5)]);
    if (this.tex && pa > 0.03 && !cropOn) {
      // drawn opaque, then dimmed with a dark fill over its outline: the same picture as a see-through one on the black sky, and cheaper
      g.save(); g.globalAlpha = a;
      this._mesh(this.tex, (u, v) => corner(u - 0.5, v - 0.5), T.w, T.h, 8);
      g.restore();
      this._dim(corner, -0.5, -0.5, T.w - 0.5, T.h - 0.5, a * (1 - pa / a));
    } else if (a > 0.01) {
      const q = [corner(-0.5, -0.5), corner(T.w - 0.5, -0.5), corner(T.w - 0.5, T.h - 0.5), corner(-0.5, T.h - 0.5)];
      if (q.every(Boolean)) { g.globalAlpha = cropOn ? pa : a; g.fillStyle = '#0b0d10'; g.beginPath(); q.forEach((s, i) => (i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]))); g.closePath(); g.fill(); g.globalAlpha = 1; }
    }
    this.path([[-0.5, -0.5], [T.w - 0.5, -0.5], [T.w - 0.5, T.h - 0.5], [-0.5, T.h - 0.5]].map(([x, y]) => this.planePt(x, y, f)), '#3a3f46', 1, a, true);
    // the pixels around the star, sharp (nearest neighbour), as the camera gets close
    const ca = a * crop;
    if (this.crop && ca > 0.01) {
      const C = this.crop;
      g.save(); g.imageSmoothingEnabled = false; g.globalAlpha = ca;
      this._mesh([C.c], (u, v) => corner(C.x0 + u - 0.5, C.y0 + v - 0.5), C.n, C.n, 6, true);
      g.restore();
      this._dim(corner, C.x0 - 0.5, C.y0 - 0.5, C.x0 + C.n - 0.5, C.y0 + C.n - 0.5, ca * 0.45 * ramp(t, 4.6, 6.2) * (1 - ramp(t, 14.2, 15.6)));
    }
    this.label(this.planePt(T.w - 0.5, -0.5, f), this.txt.photo, a * fade(t, 0.5, 3.0), { dx: -10, dy: -16, col: DIM });
    if (P) this._terrain(t, a);
    else if (this.facts.x != null) {   // an older saved result: no pixels kept, the centre only
      const s = this.star(this.planePt(this.facts.x, this.facts.y, f), 3, fade(t, 11.2, 21.6), true);
      this.label(s, this.txt.xy, fade(t, 11.6, 16.8), { col: ACC });
    }
    // 4. every detection: a peak that has shrunk into one bright point at its weighted centre
    const da = a * ramp(t, 20.6, 21.2);
    if (da > 0.01) {
      const N = this.img.length, lift = this._lift(t), pk = this.pk;
      for (let j = 0; j < N; j++) {
        const on = (pk ? ramp(t, 20.8, 22.2) : ramp(t, 20.8 + 2.2 * j / N, 21.3 + 2.2 * j / N)) * da;
        if (on <= 0) continue;
        const s = this.img[j], q = pk && pk.stars[j];
        const p = add(this.planePt(s[0], s[1], f), mul(hv, (q ? q.thr * lift : 0) * this.u));
        this.star(p, 1.1 + 1.6 * Math.max(0, 1 - j / 40), on * 0.95);
      }
      this.label(this.planePt(T.w - 0.5, T.h - 0.5, f), this.txt.nDet, fade(t, 22.4, 28.1), { dx: -10, dy: 16 });
    }
    if (!this.ok) this.label(this.planePt(T.w / 2, T.h / 2, f), this.txt.nomatch, fade(tl, 18.4, 21.6, 0.8), { col: ACC });
  }
  /* the height of one unit of brightness, in pixel widths, once risen: stretched while the whole picture is shown, then flattened */
  _lift(t) { return this.hs * this._E(t) * (1 - ramp(t, 20.6, 22.6)); }

  /* an image on the photo plane: split into triangles so the perspective holds
     (fewer when the plane faces the camera), each drawn from its own patch of
     the image, and only those on screen */
  _mesh(levels, at, W, H, nMax, sharp = false) {
    const g = this.g, c4 = [at(0, 0), at(W, 0), at(0, H), at(W, H)];
    // screen pixels per image pixel. Magnified: nearest neighbour, so each pixel shows as a square
    // (and it costs less to draw). Shrunk: the copy halved enough times to be about the size it is drawn.
    let img = levels[0], k = 0;
    if (c4[0] && c4[1] && c4[2]) {
      const m = Math.max(Math.hypot(c4[1][0] - c4[0][0], c4[1][1] - c4[0][1]) / W, Math.hypot(c4[2][0] - c4[0][0], c4[2][1] - c4[0][1]) / H) * this.dpr;
      while (k + 1 < levels.length && m * 2 ** (k + 1) <= 1.4) k++;
      img = levels[k];
      // smoothing only where the copy used is still shrunk by more than a little: near 1:1 nearest looks the same and costs a fraction
      if (!sharp) g.imageSmoothingEnabled = m * 2 ** k < 0.85;
    }
    const sx = img.width / W, sy = img.height / H;
    let n = nMax;
    if (c4.every(Boolean)) { const z = c4.map(q => q[2]), r = Math.max(...z) / Math.min(...z); n = Math.max(1, Math.min(nMax, Math.ceil((r - 1) * 20))); }   // the more the depth varies, the more pieces
    const pts = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pts.push(at(W * i / n, H * j / n));
    const tw = W / n, th = H / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const A = pts[j * (n + 1) + i], B = pts[j * (n + 1) + i + 1], C = pts[(j + 1) * (n + 1) + i], D = pts[(j + 1) * (n + 1) + i + 1];
      if (!A || !B || !C || !D) continue;
      const xs = [A[0], B[0], C[0], D[0]], ys = [A[1], B[1], C[1], D[1]];
      if (Math.max(...xs) < 0 || Math.min(...xs) > this.w || Math.max(...ys) < 0 || Math.min(...ys) > this.h) continue;
      const u0 = i * tw * sx, u1 = (i + 1) * tw * sx, v0 = j * th * sy, v1 = (j + 1) * th * sy;
      tex(g, img, [u0, v0], [u1, v0], [u0, v1], A, B, C);
      tex(g, img, [u1, v0], [u1, v1], [u0, v1], B, D, C);
    }
  }

  /* does this screen quad cover the whole screen? */
  _covers(q) {
    if (!q.every(Boolean)) return false;
    const inside = (x, y) => { let sg = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (c === 0) continue; if (sg && Math.sign(c) !== sg) return false; sg = Math.sign(c); } return true; };
    return inside(0, 0) && inside(this.w, 0) && inside(this.w, this.h) && inside(0, this.h);
  }
  /* a dark fill over a rectangle of the photo plane */
  _dim(corner, x0, y0, x1, y1, al) {
    if (al <= 0.01) return;
    const q = [corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)]; if (!q.every(Boolean)) return;
    const g = this.g; g.globalAlpha = al; g.fillStyle = BG; g.beginPath(); q.forEach((s, i) => (i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]))); g.closePath(); g.fill(); g.globalAlpha = 1;
  }

  /* 2-4: brightness as height. First one star close up, its pixels as columns;
     the background, then the threshold rising like water; the weighted centre.
     Then, pulling back with the heights still up, the whole picture: every
     detection rises as its own peak (its own pixels, as stepped rows), the
     floor between them (every 8th pixel) stays under the threshold, which now
     spans the picture, and only the peaks above it light up. Last, every peak
     shrinks into one point at its weighted centre and the terrain settles flat. */
  _terrain(t, a) {
    const P = this.patch, g = this.g, n = this.pn, u = this.u, hv = mul(this.axis, -1), T = this.T, pk = this.pk, V = this.V;
    const on = a * ramp(t, 3.0, 4.2) * (1 - ramp(t, 22.0, 22.8));
    if (on <= 0.01) return;
    const rise = ramp(t, 4.6, 7.0), lift = this._lift(t);                // pixel widths per unit of brightness
    const H = v => v * lift * rise;                                       // the close-up star's heights
    const bgA = fade(t, 7.0, 15.4, 0.7), wA = ramp(t, 8.6, 9.3) * (1 - ramp(t, 21.0, 22.6));
    const wk = ramp(t, 8.6, 10.4);                                        // the water: from the background up to the threshold
    const bgL = H(P.bg) * ramp(t, 7.0, 8.2), wL = lerp(H(P.bg), H(P.thr), wk);
    const p00 = this.planePt(0, 0), ex = sub(this.planePt(1, 0), p00), ey = sub(this.planePt(0, 1), p00), hu = mul(hv, u);
    const at = (x, y, h) => [p00[0] + x * ex[0] + y * ey[0] + h * hu[0], p00[1] + x * ex[1] + y * ey[1] + h * hu[1], p00[2] + x * ex[2] + y * ey[2] + h * hu[2]];
    const eye = V.eye, Fz = V.F, hw = this.w / 2, hh = this.h / 2, Rt = V.right, Up = V.up, Fw = V.fwd, near = V.near;
    const proj = (x, y, h) => {
      const qx = p00[0] + x * ex[0] + y * ey[0] + h * hu[0] - eye[0], qy = p00[1] + x * ex[1] + y * ey[1] + h * hu[1] - eye[1], qz = p00[2] + x * ex[2] + y * ey[2] + h * hu[2] - eye[2];
      const z = qx * Fw[0] + qy * Fw[1] + qz * Fw[2]; if (z < near) return null;
      return [hw + (qx * Rt[0] + qy * Rt[1] + qz * Rt[2]) * Fz / z, hh - (qx * Up[0] + qy * Up[1] + qz * Up[2]) * Fz / z, z];
    };
    const e0 = sub(eye, p00), eyeY = dot(e0, ey) / (u * u);
    // how far the rising has spread from the star, as the camera pulls back
    const cx = P.x0 + (n - 1) / 2, cy = P.y0 + (n - 1) / 2;
    const half = Math.exp(lerp(Math.log(n / 2), Math.log(2 * Math.max(T.w, T.h)), ramp(t, 14.2, 16.4)));
    const X0 = Math.max(-0.5, cx - half), X1 = Math.min(T.w - 0.5, cx + half), Y0 = Math.max(-0.5, cy - half), Y1 = Math.min(T.h - 0.5, cy + half);
    const reach = (x, y) => { const d = Math.max(Math.abs(x - cx), Math.abs(y - cy)); return ss(clamp((half - d) / (0.3 * d + 6))); };
    // ---- the rows: the floor's, and each detection's own (its outline alone when it is small on screen).
    // They go into a few shared paths, one per kind, not one shape per row: thousands of shapes a frame
    // is more than a phone can fill. The cost: the floor's lines do not hide each other.
    let colA = 1;
    const hair = 1 / this.dpr;     // one device pixel: many long thin lines are cheap at this width, and slow at any other
    const S = this._tb || (this._tb = { xs: new Float64Array(400), top: new Float64Array(400), base: new Float64Array(400), sx: new Float64Array(400), sy: new Float64Array(400), bx: new Float64Array(400), by: new Float64Array(400) });
    const kit = () => ({ uF: new Path2D(), uS: new Path2D(), lF: new Path2D(), lS: new Path2D(), n: 0 });
    const main = kit(), heroK = kit(), floor = [new Path2D(), new Path2D()], flOver = { F: new Path2D(), S: new Path2D(), n: 0 };
    let heroA = 0, flA = 0, flFade = 0;
    // project np points of row y into S.sx/sy (the profile) and S.bx/by (its base); false if behind the camera or off screen
    const project = (np, y) => {
      let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
      for (let i = 0; i < np; i++) {
        const x = S.xs[i];
        for (let k = 0; k < 2; k++) {
          const h = k ? S.base[i] : S.top[i];
          const qx = p00[0] + x * ex[0] + y * ey[0] + h * hu[0] - eye[0], qy = p00[1] + x * ex[1] + y * ey[1] + h * hu[1] - eye[1], qz = p00[2] + x * ex[2] + y * ey[2] + h * hu[2] - eye[2];
          const z = qx * Fw[0] + qy * Fw[1] + qz * Fw[2]; if (z < near) return false;
          const px = hw + (qx * Rt[0] + qy * Rt[1] + qz * Rt[2]) * Fz / z, py = hh - (qx * Up[0] + qy * Up[1] + qz * Up[2]) * Fz / z;
          if (k) { S.bx[i] = px; S.by[i] = py; } else { S.sx[i] = px; S.sy[i] = py; }
          if (px < mnx) mnx = px; if (px > mxx) mxx = px; if (py < mny) mny = py; if (py > mxy) mxy = py;
        }
      }
      return !(mxx < 0 || mnx > this.w || mxy < 0 || mny > this.h);
    };
    const profile = (p, np) => { p.moveTo(S.sx[0], S.sy[0]); let lx = S.sx[0], ly = S.sy[0]; for (let i = 1; i < np; i++) { if (i < np - 1 && Math.abs(S.sx[i] - lx) + Math.abs(S.sy[i] - ly) < 0.8) continue; p.lineTo(S.sx[i], S.sy[i]); lx = S.sx[i]; ly = S.sy[i]; } };
    const shape = (p, np) => { profile(p, np); for (let i = np - 1; i >= 0; i--) p.lineTo(S.bx[i], S.by[i]); p.closePath(); };
    if (pk) {
      const pxc = Fz * u / V.dist;
      // the floor, every 8th pixel; rows thinned out when they would crowd on screen
      const Fl = pk.floor;
      flA = on * ramp(t, 14.4, 15.4) * (1 - ramp(t, 21.0, 22.2));
      if (flA > 0.01) {
        const need = Math.max(1, 4 / (Fl.step * pxc)), m0 = 2 ** Math.floor(Math.log2(need));
        flFade = 1 - (Math.log2(need) - Math.log2(m0));
        for (let jj = 0; jj < Fl.ny; jj += m0) {
          const y = Fl.oy + jj * Fl.step; if (y < Y0 || y > Y1) continue;
          const odd = jj % (2 * m0) !== 0, row = jj * Fl.nx;
          let np = 0, over = false;
          for (let i = 0; i < Fl.nx; i++) {
            const x = Fl.ox + i * Fl.step; if (x < X0 || x > X1) continue;
            const k = row + i, hgt = Fl.v[k] * lift * reach(x, y), w = wA > 0.01 ? lerp(Fl.bg[k], Fl.thr[k], wk) * lift : Infinity;
            if (hgt > w) over = true;
            S.xs[np] = x; S.top[np] = Math.min(hgt, w); S.base[np] = 0; np++;
          }
          if (np < 2 || !project(np, y)) continue;
          profile(floor[odd ? 1 : 0], np);
          if (over && Fl.over[jj]) {      // a bump over the threshold that the detector did not keep (it keeps the 200 brightest)
            let m = 0;
            for (let i = 0; i < Fl.nx; i++) {
              const x = Fl.ox + i * Fl.step; if (x < X0 || x > X1) continue;
              const k = row + i, hgt = Fl.v[k] * lift * reach(x, y), w = lerp(Fl.bg[k], Fl.thr[k], wk) * lift;
              S.xs[m] = x; S.top[m] = Math.max(hgt, w); S.base[m] = w; m++;
            }
            if (project(m, y)) { shape(flOver.F, m); flOver.n++; }
          }
        }
      }
      // the close-up star: its columns while it is big on screen, then rows like the rest
      if (pk.hero) { const c = proj(pk.hero.wx, pk.hero.wy, pk.hero.thr * lift * rise); colA = c ? clamp((Fz * u / c[2] - 2.5) / 2.5) : 0; }
      heroA = on * (1 - colA);
      // each detection, under the water and above it
      for (const q of pk.stars) {
        const hero = q === pk.hero;
        if (hero && heroA <= 0.01) continue;
        const rs = hero ? rise : reach(q.wx, q.wy);
        if (rs <= 0.01) continue;
        const c = proj(q.wx, q.wy, q.thr * lift * rs); if (!c) continue;
        if (c[0] < -60 || c[0] > this.w + 60 || c[1] < -this.h * 0.6 || c[1] > this.h + 60) continue;
        const K = hero ? heroK : main, rows = Fz * u / c[2] >= 0.95 || hero, w = wA > 0.01 ? lerp(q.bg, q.thr, wk) * lift : Infinity, kk = lift * rs;
        const one = jj => {
          const y = jj < 0 ? q.py : q.y0 + jj;
          let np = 0, over = false;
          for (let i = 0; i < q.n; i++) {
            const v = (jj < 0 ? q.prof[i] : q.vals[jj * q.n + i]) * kk, x = q.x0 + i;
            if (v > w) over = true;
            const top = Math.min(v, w);
            S.xs[np] = x - 0.5; S.top[np] = top; S.base[np] = 0; np++;
            S.xs[np] = x + 0.5; S.top[np] = top; S.base[np] = 0; np++;
          }
          if (!project(np, y)) return;
          shape(K.uF, np); profile(K.uS, np);
          if (!over) return;
          for (let i = 0; i < q.n; i++) {
            const v = (jj < 0 ? q.prof[i] : q.vals[jj * q.n + i]) * kk;
            S.top[2 * i] = S.top[2 * i + 1] = Math.max(v, w); S.base[2 * i] = S.base[2 * i + 1] = w;
          }
          if (project(np, y)) { shape(K.lF, np); profile(K.lS, np); K.n++; }
        };
        // rows from the far side in, so each nearer row's line is drawn last
        if (rows) { const fwd = q.y0 + q.n / 2 < eyeY; for (let a = 0; a < q.n; a++) one(fwd ? a : q.n - 1 - a); }
        else one(-1);
      }
    }
    const fillK = (K, al, lit) => {
      if (al <= 0.01) return;
      if (!lit) { g.globalAlpha = al; g.fillStyle = '#0d1014'; g.fill(K.uF); g.globalAlpha = al * 0.8; g.strokeStyle = '#8b9097'; g.lineWidth = hair; g.stroke(K.uS); }
      else if (K.n) { g.globalAlpha = al; g.fillStyle = '#f2ede2'; g.fill(K.lF); g.globalAlpha = al * 0.6; g.strokeStyle = '#a49e92'; g.lineWidth = hair; g.stroke(K.lS); }
      g.globalAlpha = 1;
    };
    // ---- the close-up star's columns, far to near
    const cols = [];
    if (colA > 0.01) {
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = j * n + i, x = P.x0 + i, y = P.y0 + j, hgt = H(P.px[k]);
        cols.push({ k, x, y, hgt, d: len(sub(at(x, y, hgt / 2), eye)) });
      }
      cols.sort((p, q) => q.d - p.d);
    }
    if (!this.pcol) {   // each pixel's colour (from the picture, else grey from its brightness) and its shades, once; lit: warmed toward white
      const rgbOf = k => (this.prgb ? this.prgb[k] : (v => [v, v, v])(Math.round(255 * Math.sqrt(clamp(P.px[k] / this.pmax)))));
      const shades = (c, m) => `rgb(${Math.round(c[0] * m)},${Math.round(c[1] * m)},${Math.round(c[2] * m)})`;
      this.pcol = P.px.map((_, k) => { const c = rgbOf(k); return [0.55, 0.7, 0.62, 0.78, 1].map(m => shades(c, m)); });
      this.pcolL = P.px.map((_, k) => { const c = rgbOf(k).map(v => lerp(v, 246, 0.5)); return [0.62, 0.78, 0.7, 0.86, 1].map(m => shades(c, m)); });
    }
    const quad = (pq, fill, al) => {
      const s = pq.map(p => this.P(p)); if (s.some(q => !q)) return;
      g.globalAlpha = al; g.fillStyle = fill; g.beginPath(); s.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fill();
    };
    const pxOnScreen = this.V.F * u / this.V.dist;
    const gap = clamp((pxOnScreen - 6) / 10) * 0.035;
    const colOn = on * colA;
    const segment = (lo, hi, lit) => {
      if (colOn <= 0.01) return;
      for (const c of cols) {
        if (c.hgt <= lo && lo > 0) continue;
        const top = Math.min(c.hgt, hi), x = c.x, y = c.y, col = (lit ? this.pcolL : this.pcol)[c.k];
        if ((top - lo) * pxOnScreen > 0.35) {     // the sides that face the camera (none when too short to see)
          for (const [dx, dy, s] of SIDES) {
            const mid = at(x + dx, y + dy, (lo + top) / 2), nrm = sub(at(x + dx, y + dy, 0), at(x, y, 0));
            if (dot(nrm, sub(eye, mid)) <= 0) continue;
            const ex = dx ? 0 : 0.5, ey = dy ? 0 : 0.5;
            quad([at(x + dx - ex, y + dy - ey, lo), at(x + dx + ex, y + dy + ey, lo), at(x + dx + ex, y + dy + ey, top), at(x + dx - ex, y + dy - ey, top)], col[s], colOn);
          }
        }
        if (c.hgt <= hi) {
          const e = 0.5 - gap;   // a thin gap round each top: the pixel grid
          quad([at(x - e, y - e, c.hgt), at(x + e, y - e, c.hgt), at(x + e, y + e, c.hgt), at(x - e, y + e, c.hgt)], col[4], colOn);
        }
      }
      g.globalAlpha = 1;
    };
    const x0 = P.x0 - 0.5, y0 = P.y0 - 0.5, x1 = P.x0 + n - 0.5, y1 = P.y0 + n - 0.5;
    const sheet = (lv, fill, edge, al) => {
      if (al <= 0.01) return;
      const pq = [at(x0, y0, lv), at(x1, y0, lv), at(x1, y1, lv), at(x0, y1, lv)];
      quad(pq, fill, al); this.path(pq, edge, 1.2, al * 0.8, true); g.globalAlpha = 1;
    };
    // ---- under the water, the water, above it
    if (flA > 0.01) { g.strokeStyle = '#59606a'; g.lineWidth = hair; g.globalAlpha = flA * 0.9; g.stroke(floor[0]); g.globalAlpha = flA * 0.9 * flFade; g.stroke(floor[1]); g.globalAlpha = 1; }
    fillK(main, on, false); fillK(heroK, heroA, false);
    const bgOn = bgA > 0.01 && bgL > 0 ? bgA * on : 0;
    if (bgOn) { segment(0, bgL, false); sheet(bgL, 'rgba(139,144,151,0.20)', DIM, bgOn); segment(bgL, wA > 0.01 ? wL : Infinity, false); }
    else segment(0, wA > 0.01 ? wL : Infinity, false);
    if (wA > 0.01) {
      this._water(t, proj, X0, X1, Y0, Y1, wk, lift, wA * on);
      if (flOver.n) { g.globalAlpha = flA; g.fillStyle = '#4a5058'; g.fill(flOver.F); g.globalAlpha = 1; }   // filled only: its outline would run along the water
      fillK(main, on, true); fillK(heroK, heroA, true);
      segment(wL, Infinity, true);
    }
    // ---- labels on the terrain
    const pk0 = at(P.peakX, P.peakY, H(P.px[(n * n) >> 1]));
    this.label(pk0, this.txt.peak, on * fade(t, 6.4, 10.6), { dx: 16, dy: -18 });
    this.label(at(x1, y1, bgL), this.txt.bg, on * bgA * fade(t, 7.6, 14.6), { dx: 12, dy: 18, col: DIM });
    this.label(at(x1, y0, wL), this.txt.thr, on * wA * fade(t, 9.6, 14.6), { dx: 12, dy: -12, col: ACC });
    if (pk) {
      this.label(pk0, this.txt.stretch, on * fade(t, 17.8, 20.8), { dx: 14, dy: -16, col: DIM });
      const wx = T.w * 0.78, wy = T.h * 0.55;
      this.label(at(wx, wy, this.thrAt(wx, wy) * lift), this.txt.thrAll, on * wA * fade(t, 16.6, 20.8), { dx: -12, dy: 18, col: ACC });
      const nx = T.w * 0.2, ny = T.h - 24;
      this.label(at(nx, ny, this.bgAt(nx, ny) * lift), this.txt.noise, on * fade(t, 17.2, 20.8), { dx: 12, dy: 22, col: DIM });
    }
    // 3. the brightness-weighted centre: the window it is taken over, and a dot sliding from the peak pixel to it
    const cA = on * fade(t, 11.0, 15.6, 0.5);
    if (cA > 0.01) {
      const wx = P.wx, wy = P.wy, r = P.rad + 0.5;
      const lv = Math.max(bgL, 0) + 0.02;
      g.setLineDash([4, 3]); this.path([at(wx - r, wy - r, lv), at(wx + r, wy - r, lv), at(wx + r, wy + r, lv), at(wx - r, wy + r, lv)], ACC, 1.2, cA * 0.85, true); g.setLineDash([]);
      this.label(at(wx - r, wy + r, lv), this.txt.win, cA * fade(t, 11.2, 13.6), { dx: -12, dy: 16, col: DIM });
    }
    const dA = on * fade(t, 11.0, 22.4, 0.5);
    if (dA > 0.01) {
      const m = ramp(t, 11.6, 13.0), px = lerp(P.peakX, P.x, m), py = lerp(P.peakY, P.y, m);
      const dotP = at(px, py, wL + 0.05);
      this.star(dotP, 3.2, dA, true);
      this.label(dotP, this.txt.xy, on * fade(t, 12.8, 16.4), { dx: 16, dy: 18, col: ACC });
    }
  }
  /* the threshold as a sheet of water over the part of the picture that has risen: the detector's
     own background + k sigma, which changes slowly across the picture (its 32-pixel cells) */
  _water(t, proj, X0, X1, Y0, Y1, wk, lift, al) {
    const g = this.g, cell = this.T.detect.cell, pk = this.pk, P = this.patch;
    const level = pk ? (x, y) => lerp(this.bgAt(x, y), this.thrAt(x, y), wk) * lift : () => lerp(P.bg, P.thr, wk) * lift * ramp(t, 4.6, 7.0);
    const cuts = (a, b) => { const o = [a]; for (let v = Math.ceil((a + 0.5) / cell) * cell - 0.5; v < b; v += cell) if (v > a) o.push(v); o.push(b); return o; };
    const xs = cuts(X0, X1), ys = cuts(Y0, Y1);
    const S = ys.map(y => xs.map(x => proj(x, y, level(x, y))));
    g.globalAlpha = al; g.fillStyle = 'rgba(255,176,32,0.13)';
    const p = new Path2D();     // one shape: the strips' shared edges do not show as seams
    for (let j = 0; j + 1 < ys.length; j++) {
      const A = S[j], B = S[j + 1]; if (A.some(q => !q) || B.some(q => !q)) continue;
      let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
      for (const s of A.concat(B)) { mnx = Math.min(mnx, s[0]); mxx = Math.max(mxx, s[0]); mny = Math.min(mny, s[1]); mxy = Math.max(mxy, s[1]); }
      if (mxx < 0 || mnx > this.w || mxy < 0 || mny > this.h) continue;
      A.forEach((s, i) => (i ? p.lineTo(s[0], s[1]) : p.moveTo(s[0], s[1]))); for (let i = B.length - 1; i >= 0; i--) p.lineTo(B[i][0], B[i][1]); p.closePath();
    }
    g.fill(p, 'nonzero');
    // its edge
    const edge = [...S[0], ...S.map(r => r.at(-1)), ...S.at(-1).slice().reverse(), ...S.map(r => r[0]).reverse()].filter(Boolean);
    g.globalAlpha = al * 0.8; g.strokeStyle = ACC; g.lineWidth = 1.2; g.beginPath(); edge.forEach((s, i) => (i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]))); g.closePath(); g.stroke();
    g.globalAlpha = 1;
  }

  /* ---------------------------------------------------------- 5: rays through the lens to the dome */
  _sky(t) {
    const g = this.g;
    // the dome: an alt-az grid (the real horizon when the tilt is known), faint
    const dA = ramp(t, 18.6, 20.6) * (this.tilt ? 1 - 0.4 * ramp(t, 42.6, 44.2) * 1 - 0.6 * ramp(t, 43.6, 45) : 1);
    if (dA > 0.01) {
      if (this.tilt) {   // the real horizon and the zenith
        const altaz = (alt, az) => [Math.sin(az * D2R) * Math.cos(alt * D2R), Math.sin(alt * D2R), -Math.cos(az * D2R) * Math.cos(alt * D2R)];
        for (const alt of [-60, -30, 0, 30, 60]) this.path(Array.from({ length: 73 }, (_, k) => altaz(alt, k * 5)), alt === 0 ? '#2c3138' : LINE, 1, dA * (alt < 0 ? 0.45 : 0.9));
        for (let az = 0; az < 360; az += 30) this.path(Array.from({ length: 37 }, (_, k) => altaz(-90 + k * 5, az)), LINE, 1, dA * 0.7);
      } else {           // no tilt: the horizon is unknown, so the dome is drawn around the lens's axis only
        const a = this.axis, e1 = this.side, e2 = cross(e1, a);
        const ring = (r, th) => add(mul(a, Math.cos(r * D2R)), add(mul(e1, Math.sin(r * D2R) * Math.cos(th * D2R)), mul(e2, Math.sin(r * D2R) * Math.sin(th * D2R))));
        for (const r of [30, 60, 90, 120, 150]) this.path(Array.from({ length: 73 }, (_, k) => ring(r, k * 5)), LINE, 1, dA * 0.8);
        for (let th = 0; th < 360; th += 30) this.path(Array.from({ length: 37 }, (_, k) => ring(k * 5, th)), LINE, 1, dA * 0.6);
      }
      // from outside, the dome's edge
      const out = this.V.dist > 1.2 && len(this.V.eye) > 1.05;
      if (out) { const c = this.P([0, 0, 0]); if (c) { const r = this.V.F / len(this.V.eye) / Math.sqrt(1 - 1 / dot(this.V.eye, this.V.eye)); g.globalAlpha = dA * 0.7; g.strokeStyle = '#2c3138'; g.lineWidth = 1; g.beginPath(); g.arc(c[0], c[1], r, 0, 7); g.stroke(); g.globalAlpha = 1; } }
    }
  }
  _rays(t) {
    const g = this.g, f = this.camNow.f, NR = this.NR;
    const rA = 1 - ramp(t, 24.6, 26.4);
    for (let j = 0; j < NR && rA > 0.01; j++) {
      const s = this.img[j], k = ramp(t, 18.8 + 1.8 * j / NR, 20.6 + 1.8 * j / NR);
      if (k <= 0) continue;
      const A = this.planePt(s[0], s[1], f), D = this.imgDir(j, this.camNow), O = [0, 0, 0];
      const k1 = clamp(k / 0.28), k2 = clamp((k - 0.28) / 0.72), b = 1.7 - 1.15 * Math.sqrt(j / NR);   // brightest first: the brighter the star, the stronger its ray
      this.line(A, lerp3(A, O, k1), INK, 0.8, 0.28 * b * rA);
      if (k2 > 0) this.line(O, mul(D, k2), ACC, 0.7 + 0.4 * b, 0.3 * b * rA);
      if (k2 > 0 && k2 < 1) this.star(mul(D, k2), 1.1, 0.8 * rA, true);
    }
    // the lens
    const lA = ramp(t, 18.6, 19.6) * (1 - ramp(t, 24.8, 26.2));
    if (lA > 0.01) {
      const a = this.axis, e1 = norm(cross(a, [0, 1, 0])), e2 = cross(e1, a), r = 0.012;
      this.path(Array.from({ length: 33 }, (_, k) => add(mul(e1, r * Math.cos(k * Math.PI / 16)), mul(e2, r * Math.sin(k * Math.PI / 16)))), INK, 1.4, lA * 0.9);
      this.label(add(mul(e2, r), [0, 0, 0]), this.txt.lens, lA * fade(t, 19.4, 24.4), { dx: 12, dy: -20 });
    }
  }

  /* ---------------------------------------------------------- 6: triangles; the catalogue locks on */
  _match(t) {
    const T = this.T, g = this.g, h = this.hyp, f = this.camNow.f;
    // the picture's stars on the dome (where the rays land)
    const dA = ramp(t, 20.0, 21.6) * (this.tilt ? 1 - ramp(t, 42.6, 44.2) : 1);
    if (dA > 0.01) for (let j = 0; j < this.NR; j++) this.star(this.imgDir(j, this.camNow), 1.3, dA * 0.8, true);
    if (!h) return;
    const P3 = h.img.map(i => this.imgDir(i, this.camNow));
    // triangles drawn on the picture
    const tr = [...this.tried, h.img];
    tr.forEach((q, k) => {
      const main = k === tr.length - 1, e = ramp(t, 22.6 + 0.5 * k, 23.3 + 0.5 * k);
      const al = e * (main ? 1 - ramp(t, 27.0, 28.0) : 1 - ramp(t, 24.6, 25.4));
      if (al <= 0.01) return;
      const pts = q.map(i => this.planePt(this.img[i][0], this.img[i][1], f));
      for (let s = 0; s < 3; s++) { const A = pts[s], B = pts[(s + 1) % 3], x = clamp(e * 3 - s); if (x > 0) this.line(A, lerp3(A, B, x), main ? ACC : DIM, main ? 1.6 : 1, al); }
    });
    // ... and the same triangle on the dome
    const skyT = ramp(t, 23.6, 24.6) * (this.tilt ? 1 - ramp(t, 42.6, 44.2) : 1);
    const locked = ramp(t, 30.6, 31.2);
    if (skyT > 0.01) for (let s = 0; s < 3; s++) this.path(this.arc(P3[s], P3[(s + 1) % 3]), ACC, 1.3 + locked * 0.4, skyT * (0.75 - 0.35 * locked));
    // catalogue triangles the search compared this one with, each turned onto it (its best rotation,
    // at its own size); each is turned down for the reason the solver turned it down
    this.decoys.forEach((d, k) => {
      const t0 = 25.3 + 0.9 * k, m = ramp(t, t0, t0 + 0.7), al = fade(t, t0, t0 + 1.5, 0.35);
      if (al <= 0.01) return;
      const X = mm(d.R, axisAngle(this.cC, (1 - m) * 0.9)), pts = d.v.map(v => this.catDir(v, X));
      this.path([...pts.flatMap((p, i) => this.arc(p, pts[(i + 1) % 3], 8))], INK, 1.2, al * 0.75);
      pts.forEach(p => this.ring(p, 3, DIM, al * 0.8, 1));
      this.label(pts[0], d.why, al * ramp(t, t0 + 0.7, t0 + 0.9), { dx: 12, dy: -14, col: DIM });
    });
    // the one that fits: the solver's rotation R0 (a turn from no rotation), then its scale
    const w = ramp(t, 28.2, 30.0), sca = ramp(t, 30.0, 30.6), back = ramp(t, 31.4, 32.4), Xf = this._Xfield(t);
    const triA = ramp(t, 28.2, 28.6) * (this.tilt ? 1 - ramp(t, 42.6, 44.2) : 1);
    if (triA > 0.01) {
      let C3;
      if (t < 30.0) { const X = slerpM(this.Rin, this.R0, w); C3 = this.triCat.map(v => this.catDir(v, X)); }
      else if (t < 33.2) { const cam = t < 31.4 ? lerpCam(this.camH, this.camG, sca) : lerpCam(this.camG, this.camH, back); C3 = this.triCat.map(v => this.catThrough(v, cam)); }
      else C3 = this.triCat.map(v => this.catDir(v, Xf));
      for (let s = 0; s < 3; s++) this.path(this.arc(C3[s], C3[(s + 1) % 3]), INK, 1.4 + locked * 0.9, triA * (0.7 + 0.3 * locked));
      // the lock: the corners settle onto the three stars
      const rr = lerp(14, 6, ramp(t, 30.5, 31.3));
      C3.forEach((p, i) => this.ring(p, rr, ACC, triA * ramp(t, 30.3, 30.7) * (1 - 0.5 * ramp(t, 34, 35)), 1.4));
      this.label(C3[0], this.txt.turn, triA * fade(t, 28.7, 30.9), { dx: 14, dy: -18, col: DIM });
      // on the corner furthest right when it appears, and it stays on that one as the camera moves
      const sx = C3.map(p => this.P(p)), dt = t - (this._lockT ?? -9); this._lockT = t;
      if (!(dt >= 0 && dt < 0.2 && t > 30.9 && sx[this._lockI])) this._lockI = sx.reduce((m, q, i) => (q && (m < 0 || q[0] > sx[m][0]) ? i : m), -1);
      if (this._lockI >= 0) { const r = sx[this._lockI]; this.label([r[0], r[1]], this.txt.locked, triA * fade(t, 30.9, 33.4), { dx: 16, dy: 0, col: ACC }); }
      C3.forEach((p, i) => this.label(p, T.stars[h.cat[i]]?.name, triA * fade(t, 31.1, 33.6) * (i ? 1 : 0.95), { dx: i === 1 ? -12 : 12, dy: 14, col: INK, size: 11 }));
      this.C3 = C3;
    }
    // then the whole catalogue turns the same way and locks onto the rest
    const fA = ramp(t, 31.4, 32.0) * (this.tilt ? 1 - 0.7 * ramp(t, 42.6, 44.2) - 0.3 * ramp(t, 43.6, 45) : 1);
    if (fA > 0.01) {
      const eyeL = len(this.V.eye), eyeD = mul(this.V.eye, 1 / eyeL), outK = clamp((eyeL - 1.05) / 0.5);
      for (const i of this.field) {
        // its real colour and brightness; seen from outside, the near half of the dome steps back so the far half and the Earth read
        const s = T.stars[i], p = this.catDir(s.v, Xf), near = outK > 0 ? outK * clamp((dot(p, eyeD) - 0.05) / 0.4) : 0;
        this.star(p, clamp(3.3 - s.mag * 0.52, 0.62, 4), fA * clamp(1.12 - 0.13 * s.mag, 0.45, 1) * (1 - 0.4 * near), starGlow(s.bv));
      }
      const ringA = (this.tilt ? 1 - ramp(t, 36.6, 37.6) : 1);
      this.pairs.forEach((q, k) => { const on = ramp(t, 33.6 + 0.8 * k / this.pairs.length, 34.0 + 0.8 * k / this.pairs.length); if (on > 0) this.ring(this.imgDir(q.img, this.camNow), 4.2, ACC, on * 0.85 * ringA, 1.1); });
      const low = this.pairAnchor != null && this.P(this.imgDir(this.pairs[this.pairAnchor].img, this.camNow));
      this.named.forEach((q, k) => this.label(this.catDir(T.stars[q.cat].v, Xf), T.stars[q.cat].name, fade(t, 33.8 + 0.15 * k, this.tilt ? 37.0 : 40.4), { dx: 10, dy: -10, size: 11 }));
      if (low) this.label([low[0], low[1]], this.txt.pairs, fade(t, 34.0, this.tilt ? 37.2 : 40.4), { dx: 12, dy: 16, col: ACC });
    }
  }
  _Xfield(t) { return t < 33.2 ? slerpM(this.Rin, this.R0, ramp(t, 31.4, 33.2)) : slerpM(this.R0, this.R, ramp(t, 33.2, 34.2)); }
  /* Up to three catalogue triangles from the index bucket the picture's triangle
     was looked up in (the trace keeps them), with the check that turned each
     down, in the solver's order: mirror image, shape, size, then two more
     stars that must land on catalogue stars. Shown at their own size, turned
     by their best rotation (Kabsch) onto the picture's triangle through the
     guessed lens: a mirror image or a wrong size cannot be made to fit. */
  _decoys() {
    const T = this.T, h = this.hyp, out = [], si = h.shapeImg, kt = h.keyTol ?? 0.012, ft = h.fTol;
    const A = h.img.map(i => pixelToRay(this.img[i][0], this.img[i][1], this.camG));
    const seen = new Set([h.cat.join()]), L = (a, b) => this.L(a, b);
    const cand = [];
    for (const b of h.box || []) {
      const key = b.cat.join(); if (seen.has(key)) continue; seen.add(key);
      const v = b.cat.map(i => T.stars[i]?.v); if (v.some(x => !x)) continue;
      const sc = si.s3 / b.s3;
      let why, rank;
      if (!b.hand) { why = L('ไม่เข้า · กลับด้าน', 'No fit · mirror image'); rank = 0; }
      else if (Math.abs(b.k[0] - si.k1) > kt || Math.abs(b.k[1] - si.k2) > kt) { why = L('ไม่เข้า · รูปต่าง', 'No fit · shape'); rank = 2; }
      else if (ft != null && (sc < 1 / (1 + ft) || sc > 1 + ft)) { why = L(`ไม่เข้า · ขนาด ×${sc.toFixed(2)}`, `No fit · size ×${sc.toFixed(2)}`); rank = 1; }
      else { why = L('ไม่เข้า · ดาวอื่นไม่ตรง', 'No fit · other stars miss'); rank = 3; }
      cand.push({ v, R: kabsch(A, v), why, rank, sc, cat: b.cat });
    }
    cand.sort((p, q) => p.rank - q.rank);
    for (const c of cand) { if (out.length >= 3) break; if (out.filter(o => o.rank === c.rank).length < 2) out.push(c); }
    return out;
  }

  /* ---------------------------------------------------------- 7: the Earth, gravity, straight overhead */
  _earth(t) {
    const g = this.g, eA = ramp(t, 35.0, 36.4); if (eA <= 0.01) return;
    const V = this.V, C = [0, -RE, 0], th = this.theta = this.gast * ramp(t, 38.4, 42.4);
    const dc = len(sub(V.eye, C)), cs = this.P(C);
    g.globalAlpha = eA;
    let ball = false;
    if (this.land && dc > RE * 1.0005 && cs) {
      const c = Math.cos(th * D2R), n = Math.sin(th * D2R), H = this.Hm;      // world -> Earth-fixed: undo the horizon frame, then the turn
      const B = [[0, 1, 2].map(k => H[k][0] * c + H[k][1] * n), [0, 1, 2].map(k => -H[k][0] * n + H[k][1] * c), [0, 1, 2].map(k => H[k][2])];
      ball = drawGlobe(g, this.w, this.h, V, C, RE, B, this.land, this.sun, eA);
    }
    g.globalAlpha = eA;
    if (dc < RE * 1.0005 || !cs) { g.fillStyle = '#0a0d11'; g.fillRect(0, 0, this.w, this.h); }
    else if (!ball) { const r = V.F * RE / Math.sqrt(Math.max(1e-12, dc * dc - RE * RE)) * (cs[3] * dc / V.F); g.fillStyle = '#0a0d11'; g.beginPath(); g.arc(cs[0], cs[1], r, 0, 7); g.fill(); g.strokeStyle = '#2c3138'; g.lineWidth = 1; g.stroke(); }
    g.globalAlpha = 1;
    const vis = p => dot(sub(p, C), sub(V.eye, p)) > 0;
    const draw = (pts, col, w, al) => {
      g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); let on = false;
      for (const p of pts) { if (!vis(p)) { on = false; continue; } const s = this.P(p); if (!s) { on = false; continue; } if (on) g.lineTo(s[0], s[1]); else g.moveTo(s[0], s[1]); on = true; }
      g.stroke(); g.globalAlpha = 1;
    };
    for (let lat = -60; lat <= 60; lat += 30) draw(Array.from({ length: 73 }, (_, k) => this.earthPt(lat, k * 5, th)), '#8b9097', 1, eA * 0.14);
    for (let lon = 0; lon < 360; lon += 30) draw(Array.from({ length: 37 }, (_, k) => this.earthPt(-90 + k * 5, lon, th)), '#8b9097', 1, eA * 0.14);
    if (this.world) {   // the coastlines: unit vectors once, then one rotation and one stroke per frame
      if (!this.coast) {
        const n = this.world.reduce((s, r) => s + r.length, 0), e = new Float64Array(3 * n), start = new Uint8Array(n); let k = 0;
        for (const r of this.world) r.forEach(([lo, la], i) => { const p = la * D2R, l = lo * D2R; e[3 * k] = Math.cos(p) * Math.cos(l); e[3 * k + 1] = Math.cos(p) * Math.sin(l); e[3 * k + 2] = Math.sin(p); start[k++] = i === 0; });
        this.coast = { e, start, n };
      }
      const c = Math.cos(th * D2R), sn = Math.sin(th * D2R), Rz = [[c, -sn, 0], [sn, c, 0], [0, 0, 1]], W = mm(this.Hm, Rz).map(r => r.map(x => x * RE));
      const { e, start, n } = this.coast, ex = V.eye, F = V.F, hw = this.w / 2, hh = this.h / 2;
      g.globalAlpha = eA; g.strokeStyle = '#7d848d'; g.lineWidth = 0.8; g.beginPath(); let on = false, lx = 0, ly = 0;
      for (let k = 0; k < n; k++) {
        const x = e[3 * k], y = e[3 * k + 1], z = e[3 * k + 2];
        const qx = W[0][0] * x + W[0][1] * y + W[0][2] * z, qy = W[1][0] * x + W[1][1] * y + W[1][2] * z, qz = W[2][0] * x + W[2][1] * y + W[2][2] * z;   // from the Earth's centre
        if (start[k]) on = false;
        const px = qx, py = qy - RE, pz = qz, dx = px - ex[0], dy = py - ex[1], dz = pz - ex[2];
        if (-(qx * dx + qy * dy + qz * dz) <= 0) { on = false; continue; }          // the far side
        const zz = dx * V.fwd[0] + dy * V.fwd[1] + dz * V.fwd[2]; if (zz < V.near) { on = false; continue; }
        const sx = hw + (dx * V.right[0] + dy * V.right[1] + dz * V.right[2]) * F / zz, sy = hh - (dx * V.up[0] + dy * V.up[1] + dz * V.up[2]) * F / zz;
        if (on) { if (Math.abs(sx - lx) + Math.abs(sy - ly) < 1.2) continue; g.lineTo(sx, sy); } else g.moveTo(sx, sy);   // closer than a pixel to the last point: skipped
        on = true; lx = sx; ly = sy;
      }
      g.stroke(); g.globalAlpha = 1;
    }
    this.label(this._low(), this.txt.earth, eA * fade(t, 35.6, 38.6), { dx: 16, dy: 10, col: DIM });
  }
  /* the longitude on the Earth that faces the camera's side, for a label */
  /* a point on the lower part of the Earth as seen, for its labels */
  _low() { return add([0, -RE, 0], mul(this.V.up, -RE * 0.72)); }
  _down(t) {
    if (!this.tilt) { this._ask(t); return; }
    const O = [0, 0, 0], C = [0, -RE, 0], Z = [0, 1, 0];
    const fadeAll = 1 - ramp(t, 42.6, 44.2);
    // the phone: a mark at the origin
    this.star(O, 2.2, ramp(t, 34.6, 35.4) * fadeAll);
    const gk = ramp(t, 36.0, 36.9), gA = fadeAll * (1 - 0.5 * ramp(t, 40, 41));
    if (gk > 0) { this.line(O, lerp3(O, C, gk), INK, 1.6, gA * 0.9); this.label(lerp3(O, C, 0.55 * gk), this.txt.gravity, gA * fade(t, 36.4, 39.4), { dx: -14, dy: 0 }); }
    const zk = ramp(t, 36.9, 37.9);
    if (zk > 0) {
      this.line(O, lerp3(O, Z, zk), ACC, 1.8, fadeAll);
      if (zk > 0.98) { this.star(Z, 3, fadeAll, true); this.ring(Z, 7, ACC, fadeAll); }
      this.label(Z, this.txt.zenith, fade(t, 37.6, 42.4), { dx: 14, dy: -6, col: ACC });
    }
  }
  _ask(t) {
    const O = [0, 0, 0], a = ramp(t, 35.2, 36.6);
    if (a <= 0.01) return;
    this.star(O, 2.4, a);
    // any way could be down: faint candidate plumb lines all round
    this.g.setLineDash([3, 4]);
    for (let k = 0; k < 14; k++) { const z = 1 - (2 * k + 1) / 14, r = Math.sqrt(1 - z * z), ph = k * 2.39996; this.line(O, mul([r * Math.cos(ph), z, r * Math.sin(ph)], 0.2), DIM, 1, a * 0.5); }
    this.g.setLineDash([]);
    this.label(O, this.txt.ask, fade(t, 35.8, this.duration + 1), { dx: 16, dy: -22, col: ACC, size: 13 });
    this.label(O, this.txt.askSub, fade(t, 36.4, this.duration + 1), { dx: 16, dy: 6, col: DIM });
  }

  /* ---------------------------------------------------------- 8-11: the Earth turns, the line lands; one dive down into the map,
     the other shots land, their shared tilt error comes out, the circle shrinks to the answer */
  _mapAlpha(t) {
    if (!this.tilt || !this.o.map || t < 50) return 0;
    return ss(Math.log(2400 / this._viewKm()) / Math.log(2400 / 700));      // from 2400 km across to 700 km across
  }
  _viewKm() { return 2 * this.V.dist * Math.tan(this.V.fov / 2 * D2R) * (this.w / this.h) * EARTH_KM / RE; }
  /* latitude and longitude under a point of the world, at the moment of the shot */
  _ground(p) {
    const c = mtv(this.Hm, norm(sub(p, [0, -RE, 0])));
    return [Math.asin(clamp(c[2], -1, 1)) / D2R, ((Math.atan2(c[1], c[0]) / D2R - this.gast) % 360 + 540) % 360 - 180];
  }
  /* a circle of r km on the ground, as a closed path */
  _circle(lat, lon, r, th) {
    const d = r / EARTH_KM, p = lat * D2R, out = [];
    for (let k = 0; k <= 72; k++) {
      const b = k * 5 * D2R, la = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b));
      const lo = lon * D2R + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(la));
      out.push(this.earthPt(la / D2R, lo / D2R, th));
    }
    return out;
  }
  _land(t, mapA) {
    const F = this.facts, g = this.g, th = this.gast * ramp(t, 44.9, 48.9), C = [0, -RE, 0];
    // the map, under what follows, scaled to the camera and north up; the globe's own lines fade into it
    if (mapA > 0 && this.o.map) {
      const mv = this.o.map.view, [lat, lon] = this._ground(this.V.tg);
      const pxkm = this.V.F / this.V.dist * RE / EARTH_KM;
      const zoom = Math.log2(pxkm * 40075.017 * Math.cos(lat * D2R) / 256);
      mv.setView(lon, lat, zoom); if (mv._raf) { cancelAnimationFrame(mv._raf); mv._raf = 0; }
      mv.showLabels = false; mv.draw();
      g.globalAlpha = mapA; g.drawImage(this.o.map.cv, 0, 0, this.w, this.h); g.globalAlpha = 1;
    }
    if (F.lat == null) return;
    const front = p => dot(sub(p, C), sub(this.V.eye, p)) > 0;
    const ringAt = (la, lo, r, col, al, w = 1.6) => { const p = this.earthPt(la, lo, th); if (front(p)) { const s = this.ring(p, r, col, al, w); if (s) this.keep.push([s[0] - r - 3, s[1] - r - 3, s[0] + r + 3, s[1] + r + 3]); } return p; };
    const cv = this.more ? ramp(t, 56.4, 58.0) : 0;                     // the shared tilt error taken out
    // this shot: where its line lands
    const hereA = ramp(t, 45.1, 45.9);
    const me = this.more ? [lerp(F.lat, F.fixed.at(-1)[0], cv), lerp(F.lon, F.fixed.at(-1)[1], cv)] : [F.lat, F.lon];
    if (hereA > 0.01) {
      const p = ringAt(me[0], me[1], 5, INK, hereA);
      this.label(p, this.txt.here, fade(t, 48.7, this.more ? 56.6 : this.duration + 1), { dx: 14, dy: 16, col: INK });
    }
    const sA = ramp(t, 44.9, 45.4) * (1 - ramp(t, 48.3, 49.1));
    if (sA > 0.01) this.label(this._low(), this.txt.spin, sA, { dx: 16, dy: 22 });
    // the circle: one shot alone, then all of them
    const one = F.sigmaOne ?? F.sigmaKm, cs = this.more ? ramp(t, 56.6, 58.2) : 0;
    const cA = ramp(t, 51.6, 52.6);
    if (cA > 0.01 && one != null) {
      const r = Math.exp(lerp(Math.log(one), Math.log(F.sigmaKm), cs));
      const cla = lerp(F.lat, F.aLat ?? F.lat, cs), clo = lerp(F.lon, F.aLon ?? F.lon, cs);
      this.circle = { lat: cla, lon: clo, km: r };
      const pts = this._circle(cla, clo, r, th).filter(front).map(p => this.P(p)).filter(Boolean);
      if (pts.length > 8) {
        g.globalAlpha = cA; g.fillStyle = 'rgba(255,176,32,0.10)'; g.strokeStyle = ACC; g.lineWidth = 2;
        g.beginPath(); pts.forEach((s, i) => (i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]))); g.closePath(); g.fill(); g.stroke(); g.globalAlpha = 1;
        const q = pts[Math.round(pts.length * 45 / 360)] || pts[0], ne = [q[0], q[1]];   // its north-east edge, on screen
        this.label(ne, this.txt.circleOne, cA * fade(t, 52.4, this.more ? 56.8 : this.duration + 1), { dx: 10, dy: -12, col: ACC, size: 13 });
        if (!this.more) this.label(ne, this.txt.oneMore, fade(t, 53.4, this.duration + 1), { dx: 10, dy: 12, col: DIM });
        else this.label(ne, this.txt.circle, fade(t, 60.6, this.duration + 1), { dx: 10, dy: -12, col: ACC, size: 13 });
      }
    }
    if (!this.more) return;
    // the other shots land around it, one by one; then each moves to where it lands with the shared error taken out
    const n = F.shots.length, trail = 1 - ramp(t, 59.0, 60.2);
    let last = null;
    for (let i = 0; i < n - 1; i++) {
      const t0 = 54.0 + 0.7 * i, k = ramp(t, t0, t0 + 0.6); if (k <= 0) continue;
      const [la, lo] = F.shots[i], [fa, fo] = F.fixed[i];
      const cla = lerp(la, fa, cv), clo = lerp(lo, fo, cv);
      if (cv > 0) this.line(this.earthPt(la, lo, th), this.earthPt(cla, clo, th), DIM, 1, 0.55 * trail);
      const p = ringAt(cla, clo, lerp(16, 5, k), INK, k); if (i === Math.min(1, n - 2)) last = p;      // the words stay with one of them
    }
    if (cv > 0) this.line(this.earthPt(F.lat, F.lon, th), this.earthPt(me[0], me[1], th), DIM, 1, 0.55 * trail);
    if (last) this.label(last, this.txt.others, fade(t, 55.0, 56.8), { dx: 12, dy: -14, col: INK });
    // the answer: its own point, and its coordinates
    const A = this.earthPt(F.aLat, F.aLon, th), fin = ramp(t, 60.0, 61.2);
    if (fin > 0) { this.star(A, 4, fin, true); this.label(A, this.txt.final, fin, { dx: 14, dy: 34, col: INK, size: 15 }); }
    this.label(A, this.txt.tilt, fade(t, 56.8, 59.6), { dx: 14, dy: 22, col: INK });
  }

  /* ---------------------------------------------------------- what sits on top */
  simText() { return this.L('ข้อมูลจำลอง ไม่ใช่ผลจริง', 'SIMULATED, not a real result'); }
  /* where the simulated tag stands (the step view has its own, in the panel) */
  simBox() {
    if (!this.T.simulated || this.o.step) return null;
    const g = this.g, y = 23.5 + (this.o.top || 0); g.font = '500 12px Anuphan, sans-serif';
    return [16.5, y, 16.5 + Math.round(g.measureText(this.simText()).width) + 18, y + 23];
  }
  _chrome(t, mapA) {
    const g = this.g;
    const q = this.simBox();
    if (q) {
      const s = this.simText();
      g.globalAlpha = 0.86; g.fillStyle = '#0b0d10'; g.beginPath(); g.roundRect(q[0], q[1], q[2] - q[0], q[3] - q[1], 8); g.fill(); g.globalAlpha = 1;
      g.strokeStyle = ACC; g.lineWidth = 1; g.stroke(); g.font = '500 12px Anuphan, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = ACC; g.fillText(s, q[0] + 9, (q[1] + q[3]) / 2 + 0.5);
      this.drawn.push(s);
    }
    if (mapA > 0) {
      g.font = '10px Anuphan, sans-serif'; const tx = '© OpenStreetMap contributors', tw = g.measureText(tx).width;
      g.globalAlpha = mapA; g.fillStyle = 'rgba(4,5,6,.7)'; g.fillRect(this.w - tw - 16, this.h - 20, tw + 8, 15);
      g.fillStyle = '#8a9098'; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.fillText(tx, this.w - 12, this.h - 9); g.textAlign = 'left'; g.globalAlpha = 1;
      this.drawn.push(tx);
    }
  }
}

function lerpCam(a, b, t) { return { f: lerp(a.f, b.f, t), cx: a.cx, cy: a.cy, k1: lerp(a.k1 || 0, b.k1 || 0, t) }; }

/* one textured triangle: the source triangle s0 s1 s2 of img onto the screen triangle d0 d1 d2 */
function tex(g, img, s0, s1, s2, d0, d1, d2) {
  const [x0, y0] = s0, [x1, y1] = s1, [x2, y2] = s2, [u0, v0] = d0, [u1, v1] = d1, [u2, v2] = d2;
  const den = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(den) < 1e-9) return;
  const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / den, b = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / den;
  const c = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / den, d = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / den;
  const e = u0 - a * x0 - c * y0, f = v0 - b * x0 - d * y0;
  const mx = (u0 + u1 + u2) / 3, my = (v0 + v1 + v2) / 3, gr = q => { const dx = q[0] - mx, dy = q[1] - my, l = Math.hypot(dx, dy) || 1; return [q[0] + dx / l * 0.6, q[1] + dy / l * 0.6]; };
  const [A, B, C] = [gr(d0), gr(d1), gr(d2)];
  g.save(); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.closePath(); g.clip();
  const sx = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - 1), sy = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 1);
  const sw = Math.min(img.width, Math.ceil(Math.max(x0, x1, x2)) + 1) - sx, sh = Math.min(img.height, Math.ceil(Math.max(y0, y1, y2)) + 1) - sy;
  g.transform(a, b, c, d, e, f); if (sw > 0 && sh > 0) g.drawImage(img, sx, sy, sw, sh, sx, sy, sw, sh); g.restore();
}
