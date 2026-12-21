/* The method film: one continuous camera move through the solve of one
   picture, drawn from the solver's own trace. Every star, triangle, number and
   angle is the user's; effects too small to see are enlarged and labelled with
   the real value. The clock is deterministic (seek(t) draws time t), so the
   same code plays in the app and renders frame by frame for the videos.

   Drawing: a 2D canvas with a small 3D camera computed on the CPU (no WebGL:
   a few hundred points and lines per frame, and it renders the same in every
   browser, headless included). */
import { stepData, brightest, droppedPairs, refractionExample } from './methoddata.js';
import { pixelToRay } from './solve.js';
import { getLang } from './i18n.js';

/* ------------------------------------------------------------ small vector kit */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mxv = (M, v) => [dot(M[0], v), dot(M[1], v), dot(M[2], v)];
const mtv = (M, v) => [M[0][0] * v[0] + M[1][0] * v[1] + M[2][0] * v[2], M[0][1] * v[0] + M[1][1] * v[1] + M[2][1] * v[2], M[0][2] * v[0] + M[1][2] * v[1] + M[2][2] * v[2]];
const mm = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const T3 = M => [0, 1, 2].map(i => [M[0][i], M[1][i], M[2][i]]);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const D2R = Math.PI / 180;
function axisAngle(k, a) {
  k = norm(k); const c = Math.cos(a), s = Math.sin(a), C = 1 - c, [x, y, z] = k;
  return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]];
}
/* rotation matrix <-> quaternion, for a smooth spin of the catalogue */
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
function slerpM(A, B, t) {
  const a = quat(A); let b = quat(B); let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (d < 0) { b = b.map(x => -x); d = -d; }
  if (d > 0.9995) { const q = a.map((x, i) => x + (b[i] - x) * t); const l = Math.hypot(...q); return qmat(q.map(x => x / l)); }
  const th = Math.acos(d), s = Math.sin(th);
  return qmat(a.map((x, i) => (Math.sin((1 - t) * th) * x + Math.sin(t * th) * b[i]) / s));
}

/* eases: whips (speed ramps) and settles */
const E = {
  out3: t => 1 - (1 - t) ** 3, in3: t => t * t * t, io3: t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  whip: t => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2),
  back: t => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
};
const seg = (p, a, b) => clamp((p - a) / (b - a));

/* ------------------------------------------------------------ the cut */
export const DUR = { light: 2.8, detect: 3.4, rays: 3.2, triangles: 4.0, lock: 3.0, odds: 3.2, distort: 3.0, gravity: 3.2, refract: 3.4, earth: 3.0, land: 3.6, shots: 4.2, ask: 4.0, nomatch: 3.0 };
const ACC = '#ffb020', INK = '#eceef0', DIM = '#8b9097', BG = '#08090b', LINE = '#2c3036', BAD = '#ff8a6b';

/* world: the observer at the origin, Y up, X east, -Z north; the sky dome has radius 1 */
const altaz = (alt, az) => [Math.sin(az * D2R) * Math.cos(alt * D2R), Math.sin(alt * D2R), -Math.cos(az * D2R) * Math.cos(alt * D2R)];

export class Film {
  /* T: trace; frame: the picture (canvas/bitmap) or null; opts: {style: 'dome'|'chart', calm, world, map: {data, places, MapView}} */
  constructor(canvas, T, frame, opts = {}) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.T = T; this.frame = frame; this.o = opts;
    this.style = opts.style || 'dome'; this.calm = !!opts.calm;
    this.steps = stepData(T);
    const ids = this.steps.map(s => s.id);
    if (T.ok && !T.shot) ids.push('ask');          // no tilt: stop at "which way is down?"
    if (!T.ok) ids.push('nomatch');
    this.ids = ids;
    let t = 0; this.span = ids.map(id => { const a = t; t += DUR[id]; return [a, t]; });
    this.duration = t;
    this._setup();
  }
  stepAt(t) { for (let i = 0; i < this.span.length; i++) if (t < this.span[i][1]) return i; return this.span.length - 1; }
  resize(w, h, dpr) { this.w = w; this.h = h; this.dpr = dpr; this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr); }

  _setup() {
    const T = this.T, S = T.solve || {};
    // the picture's pose in the world: from gravity and the solved axis if known
    const sh = T.shot;
    const upC = sh ? sh.Zcam : [0, -1, 0], aW = sh ? altaz(sh.axisAlt, sh.axisAz) : altaz(50, 180);
    const aC = [0, 0, 1];
    const tri = (a, u) => { const e1 = norm(a), e2 = norm(sub(u, mul(e1, dot(u, e1)))); return [e1, e2, cross(e1, e2)]; };
    const C = tri(aC, upC), W = tri(aW, [0, 1, 0]);
    // M: camera frame -> world
    this.M = [0, 1, 2].map(i => [0, 1, 2].map(j => W[0][i] * C[0][j] + W[1][i] * C[1][j] + W[2][i] * C[2][j]));
    this.axisW = aW;
    this.cam = { f: S.f || 1000, cx: S.cx ?? (T.w - 1) / 2, cy: S.cy ?? (T.h - 1) / 2, k1: S.k1 || 0 };
    this.camGuess = { f: S.hyp?.fGuess || this.cam.f, cx: this.cam.cx, cy: this.cam.cy, k1: 0 };
    this.DP = 0.42;                                         // photo plane distance in front of the lens
    this.img = T.detect.stars;                              // [x, y, flux, snr, npix]
    // directions of the image stars (world), final and guessed lens
    this.rayF = this.img.map(s => mxv(this.M, pixelToRay(s[0], s[1], this.cam)));
    this.rayG = this.img.map(s => mxv(this.M, pixelToRay(s[0], s[1], this.camGuess)));
    // catalogue: J2000 -> camera (R^T) -> world
    this.R = S.R; this.R0 = S.hyp?.R0 || S.R;
    if (this.R) {
      const ax = [this.R[0][2], this.R[1][2], this.R[2][2]];
      this.Rspin = mm(axisAngle(ax, 2.4), mm(axisAngle(cross(ax, [0, 0, 1]), 0.9), this.R0));
    }
    this.pairs = S.pairs || [];
    this.dropped = T.ok ? droppedPairs(T) : [];
    this.named = this.pairs.filter(p => T.stars[p.cat]?.proper).sort((a, b) => T.stars[a.cat].mag - T.stars[b.cat].mag).slice(0, 6);
    // the picture, made easy to read on a small plane: stretched and shrunk once
    if (this.frame) {
      const sc = Math.min(1, 720 / Math.max(this.frame.width, this.frame.height));
      const c = document.createElement('canvas'); c.width = Math.round(this.frame.width * sc); c.height = Math.round(this.frame.height * sc);
      const g = c.getContext('2d'); g.drawImage(this.frame, 0, 0, c.width, c.height);
      // dots for the detected stars on top, so they read at any size
      g.fillStyle = '#ffffff';
      for (const s of this.img.slice(0, 80)) { g.globalAlpha = 0.5; g.beginPath(); g.arc(s[0] * sc, s[1] * sc, Math.max(1, 2.2 * sc * 2), 0, 7); g.fill(); }
      g.globalAlpha = 1; this.tex = c; this.texScale = sc;
    }
    // the world coastline for the globe
    this.world = this.o.world || null;
    // camera keys: where the camera holds during each step
    const back = mul(this.axisW, -1), side = norm(cross(this.axisW, [0, 1, 0]));
    const plane = mul(this.axisW, this.DP);
    const yawOf = v => Math.atan2(v[0], v[2]), pitchOf = v => Math.asin(clamp(v[1], -1, 1));
    const look = (target, dir, dist, fov = 50) => ({ t: target, yaw: yawOf(dir), pitch: pitchOf(dir), dist, fov });
    const behind = norm(add(back, [0, 0.15, 0]));
    const sideV = norm(add(add(mul(side, 0.9), mul(back, 0.55)), [0, 0.35, 0]));
    const high = norm(add(mul(back, 0.35), [0, 1, 0]));
    const wide = norm(add(add(mul(side, 0.7), mul(back, 0.8)), [0, 0.55, 0]));
    const planeH = this.DP * Math.max(T.w, T.h) / this.cam.f;
    // the matched triangle: the camera frames it in step 4
    const hi = S.hyp?.img || [];
    const triC = hi.length ? norm(hi.map(i => this.rayG[i]).reduce(add)) : this.axisW;
    const triR = hi.length ? Math.max(...hi.map(i => Math.acos(clamp(dot(this.rayG[i], triC))))) : 0.3;
    this.keys = {
      light: look([0, 0, 0], behind, 0.9, 62), detect: look(plane, back, planeH * 1.25, 46), rays: look(mul(this.axisW, 0.45), sideV, 2.1, 52),
      triangles: look(mul(triC, 0.95), mul(triC, -1), clamp(triR * 3.2, 0.35, 1.4), 50), lock: look(mul(this.axisW, 0.6), wide, 2.2, 56), odds: look(mul(this.axisW, 0.85), back, 0.6, 52),
      distort: look(plane, back, planeH * 1.25, 46), gravity: look([0, 0.2, 0], norm(add(mul(side, 1), [0, 0.25, 0])), 2.6, 58), ask: look([0, 0.2, 0], norm(add(mul(side, 1), [0, 0.25, 0])), 2.6, 58),
      refract: look([0, 0.35, 0], norm(add(mul(side, 0.8), mul(back, 0.6))), 2.4, 58), earth: look([0, 0, 0], high, 5, 58), land: look([0, 0, 0], high, 5, 58), shots: look([0, 0, 0], high, 5, 58),
      nomatch: look(plane, back, planeH * 1.25, 46),
    };
    // style B, "chart": steps 3-5 seen face-on, the sky as a flat chart in front of the lens
    if (this.style === 'chart') {
      const face = mul(this.axisW, -1);
      this.keys.rays = look(mul(this.axisW, 0.7), norm(add(face, mul(side, 0.12))), 1.25, 70);
      this.keys.triangles = look(mul(triC, 1 / Math.max(0.3, dot(triC, this.axisW))), face, clamp(triR * 3.4, 0.35, 1.4), 50);
      this.keys.lock = look(mul(this.axisW, 1), face, 1.5, 70);
    }
  }

  /* ---------------------------------------------------------- camera */
  _camAt(i, p) {
    const k1 = this.keys[this.ids[i]], k0 = i ? this.keys[this.ids[i - 1]] : { ...k1, dist: k1.dist * 1.5, yaw: k1.yaw - 0.3 };
    const w = this.calm ? E.io3(seg(p, 0, 0.3)) : E.whip(seg(p, 0, 0.26));
    let dy = k1.yaw - k0.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const drift = this.calm ? 0 : (p - 0.26) * 0.06;
    return { t: lerp3(k0.t, k1.t, w), yaw: k0.yaw + dy * w + drift, pitch: lerp(k0.pitch, k1.pitch, w), dist: Math.exp(lerp(Math.log(k0.dist), Math.log(k1.dist), w)) * (1 - drift * 0.4), fov: lerp(k0.fov, k1.fov, w) };
  }
  _view(c) {
    const dir = [Math.cos(c.pitch) * Math.sin(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch) * Math.cos(c.yaw)];
    const eye = add(c.t, mul(dir, c.dist)), fwd = norm(sub(c.t, eye));
    let right = cross(fwd, [0, 1, 0]); if (Math.hypot(...right) < 1e-6) right = [1, 0, 0]; right = norm(right);
    const up = cross(right, fwd), F = (this.h / 2) / Math.tan(c.fov * D2R / 2);
    this.V = { eye, fwd, right, up, F };
  }
  P(p) {
    const V = this.V, d = sub(p, V.eye), z = dot(d, V.fwd);
    if (z < 0.02) return null;
    const s = V.F / z;
    return [this.w / 2 + dot(d, V.right) * s + this.shx, this.h / 2 - dot(d, V.up) * s + this.shy, z, s];
  }

  /* ---------------------------------------------------------- the frame at time t */
  seek(t) {
    t = clamp(t, 0, this.duration - 1e-6);
    const i = this.stepAt(t), [a, b] = this.span[i], p = (t - a) / (b - a);
    this.t = t; this.i = i; this.p = p;
    const g = this.g; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = BG; g.fillRect(0, 0, this.w, this.h);
    // impacts: a short shake, never a flash
    this.shx = 0; this.shy = 0;
    const imp = this._impact(this.ids[i]);
    if (imp != null && !this.calm) { const dt = (p - imp) * (b - a); if (dt > 0 && dt < 0.35) { const k = Math.exp(-dt / 0.07) * 7; this.shx = k * Math.sin(dt * 90); this.shy = k * Math.cos(dt * 70); } }
    this._view(this._camAt(i, p));
    this['s_' + this.ids[i]](g, p, this.steps[i] || {});
    if (!this.bare) this._overlay(g, i, p);
  }
  _impact(id) { return { triangles: 0.62, lock: 0.58, land: 0.42, odds: 0.78 }[id] ?? null; }

  /* ---------------------------------------------------------- pieces */
  dome(g, alpha, grid = false) {
    if (alpha <= 0) return;
    g.save(); g.globalAlpha = alpha; g.strokeStyle = LINE; g.lineWidth = 1;
    // horizon and altitude rings, a few meridians (the alt-az grid)
    for (const alt of grid ? [0, 30, 60] : [0]) this.ring(g, a => altaz(alt, a), 72, alt === 0 ? '#3a3f46' : LINE);
    for (let az = 0; az < 360; az += grid ? 30 : 90) this.path(g, Array.from({ length: 19 }, (_, k) => altaz(k * 5, az)), LINE);
    if (this.style === 'chart') this._chartFrame(g);
    g.restore();
  }
  _chartFrame(g) {
    // the flat chart: a plane at distance 1 along the picture's axis
    const a = this.axisW, u = norm(sub([0, 1, 0], mul(a, a[1]))), r = cross(a, u), s = 0.9;
    const c = [add(add(a, mul(r, -s)), mul(u, -s)), add(add(a, mul(r, s)), mul(u, -s)), add(add(a, mul(r, s)), mul(u, s)), add(add(a, mul(r, -s)), mul(u, s))];
    this.path(g, [...c, c[0]], '#3a3f46');
    for (let k = 1; k < 6; k++) { const f = -s + 2 * s * k / 6; this.path(g, [add(add(a, mul(r, f)), mul(u, -s)), add(add(a, mul(r, f)), mul(u, s))], LINE); this.path(g, [add(add(a, mul(r, -s)), mul(u, f)), add(add(a, mul(r, s)), mul(u, f))], LINE); }
  }
  /* where a world direction lands on the sky surface of this style */
  sky(d) {
    if (this.style === 'chart') { const c = dot(d, this.axisW); return c > 0.2 ? mul(d, 1 / c) : mul(d, 5); }
    return d;
  }
  ring(g, fn, n, col) { this.path(g, Array.from({ length: n + 1 }, (_, k) => fn(k * 360 / n)), col); }
  path(g, pts, col, w = 1) {
    g.strokeStyle = col; g.lineWidth = w; g.beginPath(); let on = false;
    for (const q of pts) { const s = this.P(q); if (!s) { on = false; continue; } if (on) g.lineTo(s[0], s[1]); else g.moveTo(s[0], s[1]); on = true; }
    g.stroke();
  }
  line(g, a, b, col, w = 1, alpha = 1) { const A = this.P(a), B = this.P(b); if (!A || !B) return; g.globalAlpha = alpha; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); g.globalAlpha = 1; }
  dot(g, p, r, col, alpha = 1, ring = false) { const s = this.P(p); if (!s) return null; g.globalAlpha = alpha; g.beginPath(); g.arc(s[0], s[1], r, 0, 7); if (ring) { g.strokeStyle = col; g.lineWidth = 1.5; g.stroke(); } else { g.fillStyle = col; g.fill(); } g.globalAlpha = 1; return s; }
  label(g, s, text, col = INK, size = 12, dx = 8, dy = 0) {
    if (!s) return; g.font = `500 ${size}px Anuphan, system-ui, sans-serif`; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = BG; g.lineWidth = 4; g.strokeText(text, s[0] + dx, s[1] + dy); g.fillStyle = col; g.fillText(text, s[0] + dx, s[1] + dy);
  }
  planePt(x, y, cam = this.cam, dp = this.DP) { return mxv(this.M, mul([(x - cam.cx) / cam.f, (y - cam.cy) / cam.f, 1], dp)); }
  /* the picture on its plane in 3D: an 8 x 8 grid of affine triangles */
  photo(g, alpha, cam = this.cam, warp = null) {
    if (alpha <= 0) return;
    const T = this.T, n = 8, pts = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      let x = T.w * i / n, y = T.h * j / n;
      if (warp) [x, y] = warp(x, y);
      pts.push(this.P(this.planePt(x, y, cam)));
    }
    g.save(); g.globalAlpha = alpha;
    const edge = () => { g.strokeStyle = '#5a6068'; g.lineWidth = 1; g.beginPath(); [[0, 0], [n, 0], [n, n], [0, n], [0, 0]].forEach(([i, j], k) => { const q = pts[j * (n + 1) + i]; if (q) k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.stroke(); };
    if (!this.tex) {
      // no picture kept (saved without one): the frame outline and the stars
      g.strokeStyle = '#3a3f46'; g.lineWidth = 1; g.beginPath();
      [[0, 0], [n, 0], [n, n], [0, n], [0, 0]].forEach(([i, j], k) => { const s = pts[j * (n + 1) + i]; if (s) k ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); }); g.stroke();
      g.fillStyle = '#0d0f12'; g.fill();
    } else {
      const tw = this.tex.width / n, th = this.tex.height / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = pts[j * (n + 1) + i], b = pts[j * (n + 1) + i + 1], c = pts[(j + 1) * (n + 1) + i], d = pts[(j + 1) * (n + 1) + i + 1];
        if (!a || !b || !c || !d) continue;
        tex(g, this.tex, [i * tw, j * th], [(i + 1) * tw, j * th], [i * tw, (j + 1) * th], a, b, c);
        tex(g, this.tex, [(i + 1) * tw, j * th], [(i + 1) * tw, (j + 1) * th], [i * tw, (j + 1) * th], b, d, c);
      }
    }
    edge();
    g.restore();
  }
  catDir(i, R = this.R) { const v = this.T.stars[i]?.v; return v ? mxv(this.M, mtv(R, v)) : null; }

  /* ---------------------------------------------------------- 1. starlight */
  s_light(g, p) {
    this.dome(g, 0.6);
    const fall = E.out3(seg(p, 0.15, 0.8));
    this.photo(g, E.out3(seg(p, 0.45, 0.9)));
    const list = this.pairs.slice(0, 40);
    for (const q of list) {
      const d = this.rayF[q.img]; if (!d) continue;
      const top = this.sky(d), land = this.planePt(this.img[q.img][0], this.img[q.img][1]);
      this.dot(g, top, 1.8, INK, 0.9);
      const head = lerp3(top, land, fall);
      this.line(g, top, head, ACC, 1, 0.35 * (1 - seg(p, 0.85, 1)));
      if (fall > 0.98) this.dot(g, land, 1.6, ACC, 0.9);
    }
    this.dot(g, [0, 0, 0], 3, INK, 0.8);
  }

  /* ---------------------------------------------------------- 2. find the stars */
  s_detect(g, p) {
    const T = this.T, D = T.detect;
    this.photo(g, 1 - 0.75 * E.out3(seg(p, 0.3, 0.6)));
    // the sky's glow, measured in 32 px blocks, drops away
    const drop = E.in3(seg(p, 0.15, 0.55));
    if (drop < 1) {
      const step = Math.max(1, Math.round(D.gx / 12));
      for (let j = 0; j < D.gy; j += step) for (let i = 0; i < D.gx; i += step) {
        const v = D.bg[j * D.gx + i], x = (i + 0.5) * D.cell, y = (j + 0.5) * D.cell;
        const s = this.P(this.planePt(x, y + drop * T.h * (0.3 + 0.5 * ((i * 7 + j * 3) % 5) / 5)));
        if (!s) continue;
        const L = clamp(v / (D.bgMed * 2 || 1)), sz = s[3] * D.cell * step * this.DP / this.cam.f;
        g.globalAlpha = 0.55 * (1 - drop); g.fillStyle = `rgb(${40 + 80 * L},${44 + 80 * L},${52 + 80 * L})`; g.fillRect(s[0] - sz / 2, s[1] - sz / 2, sz * 0.92, sz * 0.92);
      }
      g.globalAlpha = 1;
    }
    // each star snaps to its exact centre
    const k = E.out3(seg(p, 0.45, 0.8));
    for (const s of this.img.slice(0, 120)) {
      const q = this.P(this.planePt(s[0], s[1])); if (!q) continue;
      g.strokeStyle = ACC; g.globalAlpha = k * 0.9; g.lineWidth = 1;
      const r = 3 + 6 * (1 - k);
      g.beginPath(); g.moveTo(q[0] - r - 3, q[1]); g.lineTo(q[0] - r + 1, q[1]); g.moveTo(q[0] + r - 1, q[1]); g.lineTo(q[0] + r + 3, q[1]); g.moveTo(q[0], q[1] - r - 3); g.lineTo(q[0], q[1] - r + 1); g.moveTo(q[0], q[1] + r - 1); g.lineTo(q[0], q[1] + r + 3); g.stroke();
    }
    g.globalAlpha = 1;
    // close-up of the brightest star: its 7 x 7 window and the weighted centre
    const b = brightest(T); if (!b) return;
    const zin = E.out3(seg(p, 0.55, 0.75));
    if (zin > 0) this._centroidInset(g, b, zin);
  }
  _centroidInset(g, b, a) {
    const box = Math.min(this.w * 0.42, 170), x0 = this.w - box - 16, y0 = this.h * 0.56 - box / 2;
    g.save(); g.globalAlpha = a; g.fillStyle = '#0d0f12'; g.fillRect(x0, y0, box, box); g.strokeStyle = '#3a3f46'; g.strokeRect(x0 + 0.5, y0 + 0.5, box, box);
    const cx = Math.round(b[0]), cy = Math.round(b[1]), c = box / 7;
    let px = null;
    if (this.frame && this.frame.getContext) { try { px = this.frame.getContext('2d').getImageData(cx - 3, cy - 3, 7, 7).data; } catch (e) { px = null; } }
    for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) {
      let v = 0.15;
      if (px) { const k = 4 * (j * 7 + i); v = (0.2126 * px[k] + 0.7152 * px[k + 1] + 0.0722 * px[k + 2]) / 255; }
      const L = Math.round(255 * Math.sqrt(clamp(v)));
      g.fillStyle = `rgb(${L},${L},${L})`; g.fillRect(x0 + i * c + 1, y0 + j * c + 1, c - 2, c - 2);
    }
    // the centre found by the detector (sub-pixel)
    const fx = x0 + (b[0] - cx + 3.5) * c, fy = y0 + (b[1] - cy + 3.5) * c;
    g.strokeStyle = ACC; g.lineWidth = 2; g.beginPath(); g.moveTo(fx - 12, fy); g.lineTo(fx + 12, fy); g.moveTo(fx, fy - 12); g.lineTo(fx, fy + 12); g.stroke();
    g.font = '500 11px "Plex Mono", monospace'; g.fillStyle = INK; g.textBaseline = 'top';
    g.fillText(`${b[0].toFixed(3)}, ${b[1].toFixed(3)}`, x0, y0 + box + 6);
    g.fillStyle = DIM; g.fillText(px ? '7 × 7 px' : '7 × 7 px (no picture saved)', x0, y0 + box + 22);
    g.restore();
  }

  /* ---------------------------------------------------------- 3. rays back to the sky (guessed lens) */
  s_rays(g, p) {
    this.dome(g, E.out3(seg(p, 0, 0.4)) * 0.9);
    this.photo(g, 0.85, this.camGuess);
    const k = E.out3(seg(p, 0.25, 0.85)), n = Math.min(60, this.img.length);
    for (let j = 0; j < n; j++) {
      const s = this.img[j], from = this.planePt(s[0], s[1], this.camGuess), d = this.rayG[j];
      const kj = clamp((k * n - j * 0.5) / 6);
      if (kj <= 0) continue;
      const to = lerp3(from, this.sky(d), kj);
      this.line(g, [0, 0, 0], from, INK, 0.6, 0.18);
      this.line(g, from, to, ACC, 1, 0.55);
      if (kj >= 1) this.dot(g, this.sky(d), 2, ACC, 0.95);
    }
    this.dot(g, [0, 0, 0], 3, INK);
  }

  /* ---------------------------------------------------------- 4. triangles */
  s_triangles(g, p) {
    const T = this.T, h = T.solve.hyp; if (!h) return;
    this.dome(g, 0.5);
    for (let j = 0; j < Math.min(60, this.img.length); j++) this.dot(g, this.sky(this.rayG[j]), 1.6, ACC, 0.5);
    // the picture's triangle
    const A = h.img.map(i => this.sky(this.rayG[i]));
    const sA = A.map(q => this.P(q));
    if (sA.every(Boolean)) {
      g.globalAlpha = E.out3(seg(p, 0.02, 0.18)); g.strokeStyle = ACC; g.lineWidth = 2; g.beginPath(); sA.forEach((s, i) => (i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]))); g.closePath(); g.stroke(); g.globalAlpha = 1;
    }
    if (!sA.every(Boolean)) return;
    const cx = (sA[0][0] + sA[1][0] + sA[2][0]) / 3, cy = (sA[0][1] + sA[1][1] + sA[2][1]) / 3;
    const size = Math.max(...sA.map(s => Math.hypot(s[0] - cx, s[1] - cy)));
    // catalogue triangles the search compared it with fly past (real entries from the index)
    const box = (h.box || []).filter(b => b.cat.join() !== h.cat.join()).slice(0, 10);
    const fly = seg(p, 0.15, 0.58);
    box.forEach((b, k) => {
      const tt = fly * (box.length + 3) - k; if (tt < 0 || tt > 3) return;
      const xs = this._shape2d(b.cat); if (!xs) return;
      const x = this.w * (1.2 - 0.5 * tt), y = cy + Math.sin(k * 2.1) * size * 0.8, sc = size * 0.9;
      g.globalAlpha = 0.65; g.strokeStyle = b.hand ? INK : DIM; g.lineWidth = 1.2; g.beginPath();
      xs.forEach((q, i) => (i ? g.lineTo(x + q[0] * sc, y + q[1] * sc) : g.moveTo(x + q[0] * sc, y + q[1] * sc))); g.closePath(); g.stroke();
      g.font = '400 10px "Plex Mono", monospace'; g.fillStyle = DIM; g.fillText(`${b.k[0].toFixed(3)} · ${b.k[1].toFixed(3)}`, x - sc * 0.4, y + sc * 1.25);
    });
    g.globalAlpha = 1;
    // the one that matched slams in
    const sl = seg(p, 0.5, 0.62), hold = p >= 0.62;
    const xs = this._shape2d(h.cat);
    if (xs && sl > 0) {
      const t = E.in3(sl), sc = size * lerp(3.2, 1, t);
      // align its 2D shape on the picture triangle by its first vertex direction
      const fit = this._fit2d(xs, sA);
      g.strokeStyle = INK; g.lineWidth = hold ? 2.4 : 1.6; g.globalAlpha = 0.95; g.beginPath();
      fit.forEach((q, i) => { const X = cx + (q[0] - cx) * sc / size, Y = cy + (q[1] - cy) * sc / size; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.stroke();
      g.globalAlpha = 1;
      if (hold) {
        const r = (p - 0.62) * 900; if (r < 140 && !this.calm) { g.strokeStyle = ACC; g.globalAlpha = 1 - r / 140; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, size + r, 0, 7); g.stroke(); g.globalAlpha = 1; }
        h.cat.forEach((ci, i) => this.label(g, sA[i], T.stars[ci]?.name || '', INK, 12));
      }
    }
  }
  _shape2d(cat) {
    const v = cat.map(i => this.T.stars[i]?.v); if (v.some(x => !x)) return null;
    const c = norm(add(add(v[0], v[1]), v[2])), e1 = norm(sub(v[0], mul(c, dot(v[0], c)))), e2 = cross(c, e1);
    const q = v.map(x => { const d = dot(x, c); return [dot(x, e1) / d, -dot(x, e2) / d]; });
    const mx = (q[0][0] + q[1][0] + q[2][0]) / 3, my = (q[0][1] + q[1][1] + q[2][1]) / 3, r = Math.max(...q.map(a => Math.hypot(a[0] - mx, a[1] - my)));
    return q.map(a => [(a[0] - mx) / r, (a[1] - my) / r]);
  }
  /* similarity fit of a unit 2D shape onto three screen points (same vertex order) */
  _fit2d(xs, sA) {
    const cx = (sA[0][0] + sA[1][0] + sA[2][0]) / 3, cy = (sA[0][1] + sA[1][1] + sA[2][1]) / 3;
    let a = 0, b = 0, n = 0;
    for (let i = 0; i < 3; i++) { const X = sA[i][0] - cx, Y = sA[i][1] - cy, x = xs[i][0], y = xs[i][1]; a += x * X + y * Y; b += x * Y - y * X; n += x * x + y * y; }
    a /= n; b /= n;
    return xs.map(([x, y]) => [cx + a * x - b * y, cy + b * x + a * y]);
  }

  /* ---------------------------------------------------------- 5. the catalogue locks on */
  s_lock(g, p) {
    const T = this.T; if (!this.R) return;
    this.dome(g, 0.6);
    const k = E.io3(seg(p, 0.08, 0.58));
    const R = k < 1 ? slerpM(this.Rspin, this.R0, k) : slerpM(this.R0, this.R, seg(p, 0.58, 0.8));
    for (const i of T.field) {
      const d = this.catDir(i, R); if (!d) continue;
      const m = T.stars[i].mag; this.dot(g, this.sky(d), Math.max(0.8, 2.6 - m * 0.35), INK, 0.75);
    }
    const lock = p > 0.58;
    for (const q of this.pairs) {
      const s = this.dot(g, this.sky(this.rayF[q.img]), lock ? 4.5 : 3.5, ACC, lock ? 0.95 : 0.4, true);
    }
    if (lock) for (const q of this.named.slice(0, 4)) this.label(g, this.P(this.sky(this.rayF[q.img])), T.stars[q.cat].name, INK, 12, 9);
  }

  /* ---------------------------------------------------------- 6. wrong pairs drop, the chance falls */
  s_odds(g, p) {
    const T = this.T;
    this.dome(g, 0.4);
    for (const i of T.field) { const d = this.catDir(i); if (d) this.dot(g, this.sky(d), 1, DIM, 0.6); }
    const fall = E.in3(seg(p, 0.1, 0.5));
    for (const [im] of this.dropped) {
      const d = this.rayF[im]; if (!d) continue;
      const q = add(this.sky(d), [0, -fall * 0.8, 0]);
      this.dot(g, q, 4, BAD, 1 - fall, true);
    }
    for (const q of this.pairs) this.dot(g, this.sky(this.rayF[q.img]), 4, ACC, 0.9, true);
  }

  /* ---------------------------------------------------------- 7. the lens bends, errors shrink */
  s_distort(g, p) {
    const T = this.T, S = T.solve, st = S.stages || [];
    const EX = 20;                                                // the bend, enlarged x20 (labelled)
    const flex = Math.sin(seg(p, 0.05, 0.45) * Math.PI * 2) * (1 - seg(p, 0.35, 0.55));
    const k1 = (S.k1 || 0) * (1 + flex) * EX, cx = this.cam.cx, cy = this.cam.cy, f = this.cam.f;
    const warp = (x, y) => { const X = (x - cx) / f, Y = (y - cy) / f, r2 = X * X + Y * Y, s = 1 + k1 * r2 * (1 - seg(p, 0.5, 0.7)); return [cx + X * s * f, cy + Y * s * f]; };
    this.photo(g, 0.6, this.cam, warp);
    // a grid on the picture that bends with the lens
    g.globalAlpha = 0.5;
    for (let k = 0; k <= 6; k++) {
      this.path(g, Array.from({ length: 13 }, (_, j) => this.planePt(...warp(T.w * k / 6, T.h * j / 12))), LINE);
      this.path(g, Array.from({ length: 13 }, (_, j) => this.planePt(...warp(T.w * j / 12, T.h * k / 6))), LINE);
    }
    g.globalAlpha = 1;
    // residual of every pair, enlarged x40, shrinking from the first round to the last
    const R40 = 40, r0 = st[0]?.rmsBefore || S.rms, rN = S.rms;
    const sc = lerp(r0 / Math.max(rN, 1e-6), 1, E.out3(seg(p, 0.3, 0.85)));
    for (const q of this.pairs) {
      const s = this.img[q.img], a = this.P(this.planePt(s[0], s[1])), b = this.P(this.planePt(s[0] + q.dx * R40 * sc, s[1] + q.dy * R40 * sc));
      if (!a || !b) continue;
      g.strokeStyle = ACC; g.lineWidth = 1.2; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(a[0], a[1], 1.6, 0, 7); g.fill();
    }
    this.tag(g, getLang() === 'th' ? `ความโค้ง ขยาย ×${EX} · เส้นคลาด ขยาย ×${R40}` : `Bend enlarged ×${EX} · errors enlarged ×${R40}`);
  }

  /* ---------------------------------------------------------- 8. gravity: which way is up */
  s_gravity(g, p) {
    const T = this.T, sh = T.shot;
    this.dome(g, 0.8, true);
    this.photo(g, 0.7);
    for (const q of this.pairs) this.dot(g, this.sky(this.rayF[q.img]), 2, ACC, 0.6);
    // the plumb line drops, then shoots up to the zenith
    const o = this.planePt(this.cam.cx, this.cam.cy), down = E.out3(seg(p, 0.08, 0.35)), up = E.whip(seg(p, 0.38, 0.62));
    const bottom = add(o, [0, -0.5 * down, 0]);
    this.line(g, o, bottom, INK, 2, 0.9);
    if (down > 0.9) { const s = this.P(bottom); if (s) { g.fillStyle = INK; g.beginPath(); g.moveTo(s[0] - 6, s[1] - 8); g.lineTo(s[0] + 6, s[1] - 8); g.lineTo(s[0], s[1] + 2); g.fill(); } }
    if (up > 0) {
      const top = lerp3([0, 0, 0], [0, 1, 0], up);
      this.line(g, [0, 0, 0], top, ACC, 2.4, 1);
      if (up >= 1) { const s = this.dot(g, [0, 1, 0], 6, ACC, 1, true); this.label(g, s, getLang() === 'th' ? 'จุดเหนือศีรษะ' : 'Zenith', ACC, 13, 12); }
    }
    this.dot(g, [0, 0, 0], 3, INK);
  }
  /* no tilt: the film stops here and asks */
  s_ask(g, p) {
    this.dome(g, 0.8, true); this.photo(g, 0.7);
    for (const q of this.pairs) this.dot(g, this.sky(this.rayF[q.img]), 2, ACC, 0.6);
    const o = this.planePt(this.cam.cx, this.cam.cy), a = Math.sin(p * Math.PI * 3) * 0.6 * (this.calm ? 0 : 1);
    for (const d of [[0, -1, 0], [Math.sin(a), -Math.cos(a), 0], [-Math.sin(a + 1), -Math.cos(a + 1), 0]]) this.line(g, o, add(o, mul(d, 0.35)), DIM, 1.5, 0.6);
  }
  s_nomatch(g, p) { this.photo(g, 0.6); }

  /* ---------------------------------------------------------- 9. refraction, then again (6 passes) */
  s_refract(g, p) {
    const T = this.T, sh = T.shot, EX = 120;
    this.dome(g, 0.8, true);
    const slide = E.io3(seg(p, 0.1, 0.55));
    // every star used: from where it appears (higher) to where it is
    for (const r of sh.refraction) {
      const d = this.rayF[r.img]; if (!d) continue;
      const h = Math.asin(clamp(d[1], -1, 1)), lift = r.refrAs / 3600 * D2R * EX * (1 - slide);
      const az = Math.atan2(d[0], -d[2]), hh = h + lift - r.refrAs / 3600 * D2R * EX * 0;
      const q = [Math.sin(az) * Math.cos(hh), Math.sin(hh), -Math.cos(az) * Math.cos(hh)];
      this.dot(g, q, 2.2, ACC, 0.9);
      if (slide < 1) this.line(g, q, [Math.sin(az) * Math.cos(h), Math.sin(h), -Math.cos(az) * Math.cos(h)], ACC, 1, 0.35);
    }
    this.line(g, [0, 0, 0], [0, 1, 0], ACC, 1.6, 0.8);
    this.dot(g, [0, 1, 0], 5, ACC, 1, true);
    const ex = refractionExample(T);
    if (ex) this.tag(g, getLang() === 'th' ? `ขยาย ×${EX} · จริง ${ex.refrAs.toFixed(1)}″ ที่มุมเงย ${ex.alt.toFixed(1)}°` : `Enlarged ×${EX} · real ${ex.refrAs.toFixed(1)}″ at ${ex.alt.toFixed(1)}° up`);
    // the passes: the answer settles
    const k = seg(p, 0.55, 0.95), n = Math.ceil(k * sh.iters.length);
    g.font = '500 12px "Plex Mono", monospace'; g.textBaseline = 'top';
    sh.iters.slice(0, n).forEach((it, i) => { g.fillStyle = i === n - 1 ? INK : DIM; g.fillText(`${i + 1}  ${it.lat.toFixed(5)}  ${it.lon.toFixed(5)}`, 20, this.h * 0.5 + i * 17); });
  }

  /* ---------------------------------------------------------- the globe (10-12) */
  globe(g, cx, cy, R, lon0, lat0, spin = 0, alpha = 1) {
    g.save(); g.globalAlpha = alpha;
    g.fillStyle = '#0b0d10'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.strokeStyle = '#3a3f46'; g.lineWidth = 1; g.stroke();
    const c0 = Math.cos(lat0 * D2R), s0 = Math.sin(lat0 * D2R);
    const pr = (lon, lat) => {
      const l = (lon + spin - lon0) * D2R, p = lat * D2R, x = Math.cos(p) * Math.sin(l), y = c0 * Math.sin(p) - s0 * Math.cos(p) * Math.cos(l), z = s0 * Math.sin(p) + c0 * Math.cos(p) * Math.cos(l);
      return [cx + R * x, cy - R * y, z];
    };
    this.gp = pr;
    // graticule
    g.strokeStyle = '#1c1f24'; g.lineWidth = 1;
    for (let lat = -60; lat <= 60; lat += 30) this._gline(g, Array.from({ length: 73 }, (_, k) => pr(k * 5, lat)));
    for (let lon = 0; lon < 360; lon += 30) this._gline(g, Array.from({ length: 37 }, (_, k) => pr(lon, -90 + k * 5)));
    // coastlines
    if (this.world) { g.strokeStyle = '#6a7079'; g.lineWidth = 1; for (const r of this.world) this._gline(g, r.map(([lo, la]) => pr(lo, la))); }
    // Greenwich
    g.strokeStyle = '#4a5058'; g.setLineDash([3, 3]); this._gline(g, Array.from({ length: 37 }, (_, k) => pr(0, -90 + k * 5))); g.setLineDash([]);
    g.restore();
    return pr;
  }
  _gline(g, pts) { g.beginPath(); let on = false; for (const q of pts) { if (q[2] < 0) { on = false; continue; } if (on) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); on = true; } g.stroke(); }

  /* ---------------------------------------------------------- 10. the Earth turns to the time of the shot */
  s_earth(g, p) {
    const T = this.T, z = T.zenith, ti = T.time;
    const k = E.out3(seg(p, 0, 0.35)), R = lerp(this.w * 3, this.w * 0.36, k), cy = lerp(this.h * 2.2, this.h * 0.47, k);
    const turn = (this.calm ? E.io3 : E.out3)(seg(p, 0.25, 0.85)) * ti.gastDeg;
    // view the Earth from the zenith's direction in the sky (RA fixed); the Earth turns under it by GAST
    this.globe(g, this.w / 2, cy, R, z.ra, z.dec, turn);
    const s = this.gp(z.ra - turn, z.dec);
    if (s[2] > 0) { g.strokeStyle = ACC; g.lineWidth = 2; g.beginPath(); g.arc(s[0], s[1], 7, 0, 7); g.stroke(); }
    g.font = '500 13px "Plex Mono", monospace'; g.fillStyle = ACC; g.textBaseline = 'top';
    g.fillText(`θ = ${turn.toFixed(4)}°`, 20, this.h * 0.73);
  }

  /* ---------------------------------------------------------- 11. touchdown: Dec -> latitude, RA - GAST -> longitude */
  s_land(g, p) {
    const T = this.T, z = T.zenith, ti = T.time;
    const R = lerp(this.w * 0.36, this.w * 1.6, E.io3(seg(p, 0.45, 1)));
    this.globe(g, this.w / 2, this.h * 0.47 + (R - this.w * 0.36) * 0.0, R, z.lonI, z.latI, 0);
    const pr = this.gp;
    // latitude line and meridian of the answer
    g.strokeStyle = ACC; g.globalAlpha = 0.6; g.lineWidth = 1;
    this._gline(g, Array.from({ length: 73 }, (_, k) => pr(k * 5, z.latI)));
    this._gline(g, Array.from({ length: 37 }, (_, k) => pr(z.lonI, -90 + k * 5))); g.globalAlpha = 1;
    const drop = E.in3(seg(p, 0.1, 0.42)), s = pr(z.lonI, z.latI);
    const y = lerp(s[1] - this.h * 0.5, s[1], drop);
    g.fillStyle = ACC; g.beginPath(); g.arc(s[0], y, 5, 0, 7); g.fill();
    if (drop >= 1 && !this.calm) { const r = (p - 0.42) * 600; if (r < 80) { g.strokeStyle = ACC; g.globalAlpha = 1 - r / 80; g.beginPath(); g.arc(s[0], s[1], 6 + r, 0, 7); g.stroke(); g.globalAlpha = 1; } }
    // the two small corrections, enlarged and labelled: polar motion, then the local tilt of gravity
    if (p > 0.6) {
      const th = getLang() === 'th';
      const pm = Math.hypot(z.lat - z.latI, (z.lon - z.lonI) * Math.cos(z.latI * D2R)) * 111320, dv = Math.hypot(z.latG - z.lat, (z.lonG - z.lon) * Math.cos(z.lat * D2R)) * 111320;
      this.tag(g, th ? `ขั้วโลกเคลื่อน ${pm.toFixed(1)} ม. · แรงโน้มถ่วงเอียง ${dv.toFixed(0)} ม.` : `Polar motion ${pm.toFixed(1)} m · gravity tilt ${dv.toFixed(0)} m`);
    }
  }

  /* ---------------------------------------------------------- 12. more shots; dive into the map */
  s_shots(g, p) {
    const T = this.T, ss = T.session, fin = ss?.final; if (!fin) return;
    const pre = ss.prefix.filter(Boolean);
    const mv = this.o.map;
    const dive = E.io3(seg(p, 0, 0.3));
    const sigFin = pre[pre.length - 1].sigmaKm;
    // show the map around the answer, wide enough for the first (widest) circle
    const mid = Math.max(sigFin * 4, Math.min(400, pre[0].sigmaKm * 2.6));
    const showKm = p < 0.8 ? lerp(1200, mid, dive) : Math.exp(lerp(Math.log(mid), Math.log(Math.max(sigFin * 3.5, 2)), E.io3(seg(p, 0.8, 0.97))));
    if (mv) {
      mv.view.fitKm(fin.lon, fin.lat, showKm); mv.view.draw();
      g.globalAlpha = E.out3(seg(p, 0, 0.2)); g.drawImage(mv.cv, 0, 0, this.w, this.h); g.globalAlpha = 1;
    } else this.globe(g, this.w / 2, this.h / 2, this.w * 0.45, fin.lon, fin.lat);
    const view = mv ? mv.view : null;
    const toS = (lat, lon) => (view ? view.screenOf(lon, lat) : [this.w / 2, this.h / 2]);
    const pxkm = view ? view.pxPerKm(fin.lat) : 1;
    // each shot's own answer, and the shared answer shrinking as shots are added
    const k = seg(p, 0.25, 0.9), n = Math.max(1, Math.ceil(k * pre.length));
    ss.shots.slice(0, n).forEach((q, i) => { const s = toS(q.lat, q.lon); g.strokeStyle = DIM; g.lineWidth = 1.5; g.beginPath(); g.arc(s[0], s[1], 4, 0, 7); g.stroke(); });   // each shot alone: a small ring
    const cur = pre[n - 1], s = toS(cur.lat, cur.lon), r = cur.sigmaKm * pxkm;
    g.fillStyle = 'rgba(255,176,32,0.10)'; g.strokeStyle = ACC; g.lineWidth = 2;
    g.beginPath(); g.arc(s[0], s[1], Math.max(4, r), 0, 7); g.fill(); g.stroke();
    if (mv) {   // bottom right: the play button holds the bottom left
      g.font = '10px Anuphan, sans-serif'; const tx = '© OpenStreetMap contributors', tw = g.measureText(tx).width;
      g.fillStyle = 'rgba(8,9,11,.7)'; g.fillRect(this.w - tw - 16, this.h - 20, tw + 8, 15);
      g.fillStyle = '#8a9098'; g.textAlign = 'right'; g.fillText(tx, this.w - 12, this.h - 12); g.textAlign = 'left';
    }
  }

  /* ---------------------------------------------------------- words over the picture */
  tag(g, text) {
    g.font = '500 12px Anuphan, system-ui, sans-serif'; const w = g.measureText(text).width + 16;
    const x = 16, y = this.h * 0.66;
    g.fillStyle = BG; g.globalAlpha = 0.85; g.fillRect(x, y, w, 22); g.globalAlpha = 1;
    g.strokeStyle = ACC; g.strokeRect(x + 0.5, y + 0.5, w, 22); g.fillStyle = ACC; g.textBaseline = 'middle'; g.fillText(text, x + 8, y + 11.5);
  }
  hero(i) {
    const T = this.T, S = T.solve || {}, id = this.ids[i], th = getLang() === 'th', z = T.zenith, ti = T.time, p = this.p;
    const count = (a, b, k, d) => (lerp(a, b, E.out3(clamp(k)))).toFixed(d);
    switch (id) {
      case 'light': return T.ok ? `f = ${S.f.toFixed(1)} px` : `${T.w} × ${T.h}`;
      case 'detect': return th ? `${Math.round(T.detect.n * E.out3(seg(p, 0.45, 0.8)))} ดวง` : `${Math.round(T.detect.n * E.out3(seg(p, 0.45, 0.8)))} stars`;
      case 'rays': return `f ≈ ${S.hyp.fGuess.toFixed(0)} px`;
      case 'triangles': return p > 0.62 ? `${S.hyp.shapeImg.k1.toFixed(3)} ≈ ${S.hyp.shapeCat.k1.toFixed(3)}` : `${S.hyp.shapeImg.k1.toFixed(3)} : ${S.hyp.shapeImg.k2.toFixed(3)}`;
      case 'lock': return th ? `${p > 0.58 ? S.stages[0].n : 0} คู่` : `${p > 0.58 ? S.stages[0].n : 0} pairs`;
      case 'odds': return `P = 10^${count(0, S.logP, seg(p, 0.35, 0.78), 1)}`;
      case 'distort': return `${count(S.stages[0].rmsBefore, S.rms, seg(p, 0.3, 0.85), 2)} px`;
      case 'gravity': return `δ = ${z.dec.toFixed(4)}°`;
      case 'refract': { const e = refractionExample(T); return e ? `${e.refrAs.toFixed(1)}″` : ''; }
      case 'earth': return `GAST ${ti.gastDeg.toFixed(4)}°`;
      case 'land': return `${z.latG.toFixed(4)}°  ${z.lonG.toFixed(4)}°`;
      case 'shots': { const pre = T.session.prefix.filter(Boolean), n = Math.max(1, Math.ceil(seg(p, 0.25, 0.9) * pre.length)); const s = pre[n - 1].sigmaKm; return `±${s < 10 ? s.toFixed(2) : s.toFixed(0)} ${th ? 'กม.' : 'km'}`; }
      case 'ask': return th ? `จำดาวได้ ${this.pairs.filter(q => q.confirmed).length} ดวง` : `${this.pairs.filter(q => q.confirmed).length} stars named`;
      case 'nomatch': return th ? 'จับคู่ไม่ได้' : 'No match';
    }
    return '';
  }
  _overlay(g, i, p) {
    const st = this.steps[i] || {}, id = this.ids[i], th = getLang() === 'th', W = this.w;
    const n = this.ids.length;
    g.textBaseline = 'alphabetic';
    // counter
    g.font = '500 12px "Plex Mono", monospace'; g.fillStyle = DIM; g.fillText(`${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`, 20, 34 + (this.o.top || 0));
    // the big word: slams in at the start of the step, then holds
    const title = id === 'ask' ? (th ? 'ทางไหนคือข้างล่าง?' : 'Which way is down?') : id === 'nomatch' ? (th ? 'ยังจับคู่ดาวไม่ได้' : 'No match yet') : st.title;
    const k = this.calm ? 1 : E.back(seg(p, 0.12, 0.26)), a = seg(p, 0.1, 0.18) * (1 - seg(p, 0.94, 1));
    let size = Math.min(56, W * 0.135);
    g.font = `900 ${size}px Kanit, Anuphan, sans-serif`; const tw = g.measureText(title || '').width;
    if (tw > W - 40) size *= (W - 40) / tw;           // long titles shrink to fit, never run off
    g.save(); g.globalAlpha = a; g.translate(20, 92 + (this.o.top || 0)); g.scale(lerp(1.35, 1, k), lerp(1.35, 1, k));
    g.font = `900 ${size}px Kanit, Anuphan, sans-serif`; g.fillStyle = INK; g.fillText(title || '', 0, 0); g.restore();
    // the formula
    if (st.formula) { g.globalAlpha = seg(p, 0.22, 0.32); g.font = '400 14px "Plex Mono", monospace'; g.fillStyle = DIM; g.fillText(st.formula, 20, 120 + (this.o.top || 0)); g.globalAlpha = 1; }
    // the number that matters, big
    const hero = this.hero(i);
    if (hero) { g.globalAlpha = seg(p, 0.28, 0.4); g.font = `500 ${Math.min(30, W * 0.075)}px "Plex Mono", monospace`; g.fillStyle = ACC; g.fillText(hero, 20, this.h - 118); g.globalAlpha = 1; }
    // one sentence
    const text = id === 'ask' ? (th ? 'รูปนี้ไม่ได้บันทึกความเอียงของเครื่อง จึงหาจุดเหนือศีรษะไม่ได้ ชื่อดาวถูกต้อง แต่ยังบอกตำแหน่งไม่ได้' : 'This picture has no record of the phone’s tilt, so the zenith can’t be found. The star names are right, but there is no position.')
      : id === 'nomatch' ? (th ? 'จุดในภาพยังไม่ตรงกับสามเหลี่ยมใดในแคตตาล็อก' : 'The dots did not match any catalogue triangle.') : st.text;
    if (text) { g.globalAlpha = seg(p, 0.3, 0.42) * (1 - seg(p, 0.95, 1)); g.font = '400 15px Anuphan, system-ui, sans-serif'; g.fillStyle = INK; wrapText(g, text, 20, this.h - 88, W - 40, 21); g.globalAlpha = 1; }
    if (this.T.simulated) { g.font = '500 11px Anuphan, sans-serif'; const s = th ? 'ข้อมูลจำลอง ไม่ใช่ผลจริง' : 'SIMULATED, not a real result'; const w = g.measureText(s).width + 12; g.strokeStyle = ACC; g.lineWidth = 1; g.strokeRect(80.5, 21.5 + (this.o.top || 0), w, 18); g.fillStyle = ACC; g.fillText(s, 86, 34.5 + (this.o.top || 0)); }
  }
}

function wrapText(g, text, x, y, maxW, lh) {
  // Thai has no spaces between words: break at word boundaries (Intl.Segmenter), else by characters
  const parts = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter(getLang(), { granularity: 'word' }).segment(text)].map(x => x.segment) : [...text];
  let line = '', yy = y;
  for (const w of parts) {
    const test = line + w;
    if (g.measureText(test).width > maxW && line) { g.fillText(line.trim(), x, yy); yy += lh; line = w.trimStart(); } else line = test;
  }
  if (line) g.fillText(line.trim(), x, yy);
}

/* one textured triangle: the source triangle s0 s1 s2 of img onto the screen triangle d0 d1 d2 */
function tex(g, img, s0, s1, s2, d0, d1, d2) {
  const [x0, y0] = s0, [x1, y1] = s1, [x2, y2] = s2, [u0, v0] = d0, [u1, v1] = d1, [u2, v2] = d2;
  const den = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(den) < 1e-9) return;
  const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / den, b = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / den;
  const c = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / den, d = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / den;
  const e = u0 - a * x0 - c * y0, f = v0 - b * x0 - d * y0;
  // grow the clip by half a pixel so the seams between triangles don't show
  const mx = (u0 + u1 + u2) / 3, my = (v0 + v1 + v2) / 3, gr = q => { const dx = q[0] - mx, dy = q[1] - my, l = Math.hypot(dx, dy) || 1; return [q[0] + dx / l * 0.6, q[1] + dy / l * 0.6]; };
  const [A, B, C] = [gr(d0), gr(d1), gr(d2)];
  g.save(); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.closePath(); g.clip();
  g.transform(a, b, c, d, e, f); g.drawImage(img, 0, 0); g.restore();
}

/* the world coastline (data/world.bin) as rings of [lon, lat] */
export async function loadWorld(url) {
  const buf = await (await fetch(url)).arrayBuffer(), dv = new DataView(buf);
  const n = dv.getUint32(4, true); let off = 8; const rings = [];
  for (let r = 0; r < n; r++) {
    const m = dv.getUint32(off, true); off += 4; const pts = [];
    for (let k = 0; k < m; k++) { pts.push([dv.getInt16(off, true) / 150, dv.getInt16(off + 2, true) / 150]); off += 4; }
    rings.push(pts);
  }
  return rings;
}
