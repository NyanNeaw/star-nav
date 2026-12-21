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
    let lo = -1; if (this.ok) this._cam(34.2);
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
    this.glowW = glow('236,238,240'); this.glowA = glow('255,176,32');
    // the Earth turns to the moment of the shot: Greenwich apparent sidereal time
    this.gast = T.time ? T.time.gastDeg : 0;
  }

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
    if (T.session?.final) { F.sigmaKm = T.session.final.sigmaKm; F.nShots = T.session.shots.length; F.aLat = T.session.final.lat; F.aLon = T.session.final.lon; }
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
      here: F.lat != null && `${ns(F.lat, 'N', 'S')}  ${ns(F.lon, 'E', 'W')}`,
      circle: F.sigmaKm != null && L(`±${km(F.sigmaKm)} กม. · ${F.nShots} ภาพ`, `±${km(F.sigmaKm)} km · ${F.nShots} shots`),
      ask: L('ทางไหนคือข้างล่าง?', 'Which way is down?'),
      askSub: L('รูปนี้ไม่ได้บันทึกความเอียงของเครื่อง', 'This photo has no record of the tilt'),
      nomatch: L('ยังจับคู่ดาวไม่ได้', 'No match yet'),
    };
  }

  /* ---------------------------------------------------------- the parts */
  _plan() {
    const parts = [['push', 0, 4.5], ['terrain', 4.5, 11], ['centre', 11, 14], ['detect', 14, 18]];
    if (!this.ok) parts.push(['nomatch', 18, 21.5]);
    else {
      parts.push(['rays', 18, 22.5], ['match', 22.5, 34.4]);
      if (this.tilt) parts.push(['earth', 34.4, 38.2], ['land', 38.2, 48.6]);
      else parts.push(['ask', 34.4, 40.5]);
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
    // 4. back out to the whole picture
    ori(17.4, ob(0.97, 0.12, -0.2), pu);
    zoom(13.4, 17.6, { tg: cen, dist: 25 * u, fov: 42 }, { tg: Pc, dist: d0 * 1.05, fov: 42 }, cen);
    if (!this.ok) { ori(21.5, ob(0.97, 0.12, -0.2), pu); pos(21.5, Pc, d0 * 1.12, 42); return this._path(O, Q); }
    // 5. round to the side: the sensor behind the lens, rays out to the sky
    ori(20.6, add(add(mul(sd, 0.85), mul(Y, 0.22)), mul(a, -0.38)), Y);
    pos(20.6, mul(a, -0.03), 0.36, 50);
    ori(23.0, add(add(mul(sd, 0.82), mul(Y, 0.3)), mul(a, -0.2)), Y);
    pos(23.0, mul(a, 0.42), 1.05, 56);
    // 6. through the lens to the triangle on the dome
    const h = this.hyp, c = h ? norm(h.img.map(i => this.imgDir(i, this.camG)).reduce(add)) : a;
    const span = h ? Math.max(...h.img.map(i => Math.acos(clamp(dot(this.imgDir(i, this.camG), c))))) / D2R : 15;
    const tf = clamp(span * 3.6, 24, 60);
    this.triC = c;
    let cs = cross(c, Y); cs = len(cs) < 0.15 ? sd : norm(cs);
    ori(27.4, add(mul(c, -1), add(mul(cs, 0.06), [0, 0.04, 0])), Y);
    pos(27.4, mul(c, 0.97), 0.95, tf);     // looking out from the lens
    ori(30.8, add(mul(c, -1), add(mul(cs, -0.04), [0, 0.03, 0])), Y);
    pos(30.8, mul(c, 0.97), 0.9, tf);
    ori(33.8, add(mul(c, -1), add(mul(cs, 0.2), [0, 0.1, 0])), Y);
    pos(33.8, mul(c, 0.9), 1.25, Math.min(66, tf * 1.5));
    if (!this.tilt) {
      ori(37.6, add(mul(sd, 0.9), add(mul(a, -0.4), [0, 0.3, 0])), Y); pos(37.6, [0, 0, 0], 1.1, 50);
      ori(40.5, add(mul(sd, 0.85), add(mul(a, -0.45), [0, 0.32, 0])), Y); pos(40.5, [0, 0, 0], 1.0, 50);
      return this._path(O, Q);
    }
    // 7. out, until the dome surrounds the Earth (seen from the north, above the horizon)
    const altaz = (alt, az) => [Math.sin(az * D2R) * Math.cos(alt * D2R), Math.sin(alt * D2R), -Math.cos(az * D2R) * Math.cos(alt * D2R)];
    ori(36.6, altaz(24, 40), Y); pos(36.6, [0, -0.1, 0], 2.5, 48);
    ori(38.8, altaz(32, 28), Y); pos(38.8, [0, 0.1, 0], 3.5, 46);
    // 8. the Earth turns to the time of the shot; then down into the map
    ori(42.2, altaz(50, 14), Y); pos(42.2, [0, -0.12, 0], 2.2, 46);
    const F = this.facts, ans = this.earthPt(F.aLat, F.aLon, this.gast), N = [0, 0, -1];
    const upA = norm(sub(ans, [0, -RE, 0]));
    const kmw = EARTH_KM / RE, fov = 40, half = F.sigmaKm * 3.2 / kmw;          // the final view: about 6.4 σ from top to bottom
    ori(45.0, add(upA, mul(N, 0.1)), N); pos(44.8, ans, 0.2, fov);
    ori(47.8, upA, N);
    zoom(44.8, 47.8, { tg: ans, dist: 0.2, fov }, { tg: ans, dist: fill(half, fov), fov }, ans, 5);
    pos(48.6, ans, fill(half, fov) * 0.97, fov);
    this._path(O, Q);
  }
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
    const blur = Math.min(1.5, Math.abs(s[2] - this.V.dist) / this.V.dist), r = size * (1 + blur * 0.9) * 3.2;
    const g = this.g; g.globalAlpha = clamp(al / (1 + blur * 1.4)); g.drawImage(acc ? this.glowA : this.glowW, s[0] - r, s[1] - r, 2 * r, 2 * r); g.globalAlpha = 1;
    return s;
  }
  ring(p, r, col, al, w = 1.4) { const s = this.P(p); if (!s || al <= 0) return null; const g = this.g; g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(s[0], s[1], r, 0, 7); g.stroke(); g.globalAlpha = 1; return s; }
  /* a small label beside what it names, with a short leader. Labels are placed
     in the order they are asked for: a later one takes another side, or waits,
     rather than cover an earlier one. One whose anchor is off screen is not shown. */
  label(p, text, al, o = {}) {
    if (!text || al <= 0.01) return;
    const s = Array.isArray(p) && p.length === 2 ? p : this.P(p); if (!s) return;
    this.labels.push({ s, text, al, col: o.col || INK, dx: o.dx ?? 14, dy: o.dy ?? -14, size: o.size || 12 });
  }
  _labels() {
    const g = this.g, top = 64 + (this.o.top || 0), bot = this.h - 40, boxes = [];
    for (const L of this.labels) {
      const [sx, sy] = L.s;
      const al = L.al * clamp(Math.min(sx, this.w - sx, sy - top + 24, bot + 24 - sy) / 28);
      if (al <= 0.01) continue;
      g.font = `500 ${L.size}px Anuphan, system-ui, sans-serif`; g.textBaseline = 'middle';
      const w = g.measureText(L.text).width, hh = L.size + 10;
      let pick = null;
      for (const [dx, dy] of [[L.dx, L.dy], [-L.dx, L.dy], [L.dx, -L.dy], [-L.dx, -L.dy], [L.dx, L.dy * 2.2 || 22], [-L.dx, -(L.dy * 2.2 || 22)]]) {
        const x = clamp(dx < 0 ? sx + dx - w : sx + dx, 10, this.w - 10 - w), y = sy + dy;
        if (y < top || y > bot) continue;
        const box = [x - 4, y - hh / 2, x + w + 4, y + hh / 2];
        if (boxes.some(q => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
        pick = { x, y, dx, dy, box }; break;
      }
      if (!pick) continue;
      boxes.push(pick.box); this.drawn.push(L.text);
      const { x, y, dx, dy } = pick;
      g.globalAlpha = al * 0.55; g.strokeStyle = L.col; g.lineWidth = 1; g.beginPath();
      g.moveTo(sx + Math.sign(dx) * 3, sy + Math.sign(dy) * 3); g.lineTo(dx < 0 ? x + w + 2 : x - 2, y); g.stroke();
      g.globalAlpha = al; g.lineJoin = 'round'; g.strokeStyle = BG; g.lineWidth = 4; g.strokeText(L.text, x, y);
      g.fillStyle = L.col; g.fillText(L.text, x, y);
    }
    g.globalAlpha = 1;
  }

  /* ---------------------------------------------------------- one frame */
  seek(t) {
    t = clamp(t, 0, this.duration); this.t = t;
    if (this.calm) return this._still(t);
    this._frame(t, this.g);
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
    this.drawn = []; this.labels = [];
    this._cam(t);
    const tilt = this.tilt, ok = this.ok;
    // which lens the rays go through: the guess, then the guess corrected by the triangle, then the final lens
    this.camNow = !ok ? this.camF : t < 31.4 ? this.camG : t < 33.2 ? lerpCam(this.camG, this.camH, ramp(t, 31.4, 32.4)) : lerpCam(this.camH, this.camF, ramp(t, 33.2, 34.2));
    const mapA = this._mapAlpha(t);
    if (mapA < 1) {
      if (ok) this._sky(t);
      if (tilt) this._earth(t);
      if (ok) this._rays(t);
      this._photo(t);
      if (ok) this._match(t);
      if (ok) this._down(t);
    }
    if (tilt) this._land(t, mapA);
    this._labels();
    this._chrome(t, mapA);
    this.g = keep;
  }

  /* ---------------------------------------------------------- 1-4: the picture, one star, its pixels */
  _photo(t) {
    const a = this.ok ? 1 - ramp(t, 26.5, 28) * 0.85 - ramp(t, 34.4, 35.4) * 0.15 : 1;
    if (a <= 0.01) return;
    const T = this.T, g = this.g, f = this.camNow?.f || this.camG.f, P = this.patch;
    const zoomed = ramp(t, 3.2, 4.4) * (1 - ramp(t, 15.2, 16.6));     // the camera is among the pixels
    const pa = a * (1 - 0.55 * zoomed);
    // the picture, textured on its plane
    const corner = (x, y) => this.P(this.planePt(x, y, f));
    const C0 = this.crop, cropOn = a * ramp(t, 1.6, 3.6) * (1 - ramp(t, 15.6, 17)) > 0.99 && C0 && this._covers([corner(C0.x0 - 0.5, C0.y0 - 0.5), corner(C0.x0 + C0.n - 0.5, C0.y0 - 0.5), corner(C0.x0 + C0.n - 0.5, C0.y0 + C0.n - 0.5), corner(C0.x0 - 0.5, C0.y0 + C0.n - 0.5)]);
    if (this.tex && pa > 0.01 && !cropOn) {
      // drawn opaque, then dimmed with a dark fill over its outline: the same picture as a see-through one on the black sky, and cheaper
      g.save(); g.globalAlpha = a;
      this._mesh(this.tex, (u, v) => corner(u - 0.5, v - 0.5), T.w, T.h, 8);
      g.restore();
      this._dim(corner, -0.5, -0.5, T.w - 0.5, T.h - 0.5, a * 0.55 * zoomed);
    } else if (pa > 0.01) {
      const q = [corner(-0.5, -0.5), corner(T.w - 0.5, -0.5), corner(T.w - 0.5, T.h - 0.5), corner(-0.5, T.h - 0.5)];
      if (q.every(Boolean)) { g.globalAlpha = pa; g.fillStyle = '#0b0d10'; g.beginPath(); q.forEach((s, i) => (i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]))); g.closePath(); g.fill(); g.globalAlpha = 1; }
    }
    this.path([[-0.5, -0.5], [T.w - 0.5, -0.5], [T.w - 0.5, T.h - 0.5], [-0.5, T.h - 0.5]].map(([x, y]) => this.planePt(x, y, f)), '#3a3f46', 1, a, true);
    // the pixels around the star, sharp (nearest neighbour), as the camera gets close
    const ca = a * ramp(t, 1.6, 3.6) * (1 - ramp(t, 15.6, 17));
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
      const s = this.star(this.planePt(this.facts.x, this.facts.y, f), 3, fade(t, 11.2, 17.2), true);
      this.label(s, this.txt.xy, fade(t, 11.6, 16.8), { col: ACC });
    }
    // 4. every detection lights up
    const da = a * ramp(t, 14.6, 15.4);
    if (da > 0.01) {
      const N = this.img.length;
      for (let j = 0; j < N; j++) {
        const on = ramp(t, 14.8 + 2.2 * j / N, 15.3 + 2.2 * j / N) * da;
        if (on <= 0) continue;
        const s = this.img[j];
        this.star(this.planePt(s[0], s[1], f), 1.1 + 1.6 * Math.max(0, 1 - j / 40), on * 0.95);
      }
      this.label(this.planePt(T.w - 0.5, T.h - 0.5, f), this.txt.nDet, fade(t, 16.2, 21.6), { dx: -10, dy: 16 });
    }
    if (!this.ok) this.label(this.planePt(T.w / 2, T.h / 2, f), this.txt.nomatch, fade(t, 18.4, 21.6, 0.8), { col: ACC });
  }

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
      if (!sharp) g.imageSmoothingEnabled = m < 1.2;
      while (k + 1 < levels.length && m * 2 ** (k + 1) <= 1.4) k++;
      img = levels[k];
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

  /* 2-3: brightness as height; the background, then the threshold rising like water; the weighted centre */
  _terrain(t, a) {
    const P = this.patch, g = this.g, n = this.pn, u = this.u, hv = mul(this.axis, -1);
    const rise = ramp(t, 4.6, 7.0) * (1 - ramp(t, 14.4, 16.2));
    const on = a * ramp(t, 3.0, 4.2) * (1 - ramp(t, 15.8, 17.0));
    if (on <= 0.01) return;
    const H = v => v * this.hs * rise;                         // height, in pixel widths
    const bgA = fade(t, 7.0, 15.4, 0.7), wA = fade(t, 8.6, 15.4, 0.7);
    const bgL = H(P.bg) * ramp(t, 7.0, 8.2), wL = lerp(H(P.bg), H(P.thr), ramp(t, 8.6, 10.4));
    const p00 = this.planePt(0, 0), ex = sub(this.planePt(1, 0), p00), ey = sub(this.planePt(0, 1), p00), hu = mul(hv, u);
    const at = (x, y, h) => [p00[0] + x * ex[0] + y * ey[0] + h * hu[0], p00[1] + x * ex[1] + y * ey[1] + h * hu[1], p00[2] + x * ex[2] + y * ey[2] + h * hu[2]];
    const eye = this.V.eye;
    // the columns, far to near
    const cols = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = P.x0 + i, y = P.y0 + j, hgt = H(P.px[k]);
      cols.push({ k, x, y, hgt, d: len(sub(at(x, y, hgt / 2), eye)) });
    }
    cols.sort((p, q) => q.d - p.d);
    if (!this.pcol) {   // each pixel's colour (from the picture, else grey from its brightness) and its shades, once
      const rgbOf = k => (this.prgb ? this.prgb[k] : (v => [v, v, v])(Math.round(255 * Math.sqrt(clamp(P.px[k] / this.pmax)))));
      this.pcol = P.px.map((_, k) => { const c = rgbOf(k); return [0.55, 0.7, 0.62, 0.78, 1].map(m => `rgb(${Math.round(c[0] * m)},${Math.round(c[1] * m)},${Math.round(c[2] * m)})`); });
    }
    const quad = (pts, fill, al) => {
      const s = pts.map(p => this.P(p)); if (s.some(q => !q)) return;
      g.globalAlpha = al; g.fillStyle = fill; g.beginPath(); s.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fill();
    };
    const pxOnScreen = this.V.F * u / this.V.dist;
    const gap = clamp((pxOnScreen - 6) / 10) * 0.035;
    const segment = (lo, hi) => {
      for (const c of cols) {
        if (c.hgt <= lo && lo > 0) continue;
        const top = Math.min(c.hgt, hi), x = c.x, y = c.y, col = this.pcol[c.k];
        if ((top - lo) * pxOnScreen > 0.35) {     // the sides that face the camera (none when too short to see)
          for (const [dx, dy, s] of SIDES) {
            const mid = at(x + dx, y + dy, (lo + top) / 2), nrm = sub(at(x + dx, y + dy, 0), at(x, y, 0));
            if (dot(nrm, sub(eye, mid)) <= 0) continue;
            const ex = dx ? 0 : 0.5, ey = dy ? 0 : 0.5;
            quad([at(x + dx - ex, y + dy - ey, lo), at(x + dx + ex, y + dy + ey, lo), at(x + dx + ex, y + dy + ey, top), at(x + dx - ex, y + dy - ey, top)], col[s], on);
          }
        }
        if (c.hgt <= hi) {
          const e = 0.5 - gap;   // a thin gap round each top: the pixel grid
          quad([at(x - e, y - e, c.hgt), at(x + e, y - e, c.hgt), at(x + e, y + e, c.hgt), at(x - e, y + e, c.hgt)], col[4], on);
        }
      }
      g.globalAlpha = 1;
    };
    const x0 = P.x0 - 0.5, y0 = P.y0 - 0.5, x1 = P.x0 + n - 0.5, y1 = P.y0 + n - 0.5;
    const sheet = (lv, fill, edge, al) => {
      if (al <= 0.01) return;
      const pts = [at(x0, y0, lv), at(x1, y0, lv), at(x1, y1, lv), at(x0, y1, lv)];
      quad(pts, fill, al); this.path(pts, edge, 1.2, al * 0.8, true); g.globalAlpha = 1;
    };
    const levels = [];
    if (bgA > 0.01 && bgL > 0) levels.push([bgL, 'rgba(139,144,151,0.20)', DIM, bgA * on]);
    if (wA > 0.01) levels.push([wL, 'rgba(255,176,32,0.16)', ACC, wA * on]);
    let lo = 0;
    for (const [lv, fill, edge, al] of levels) { segment(lo, lv); sheet(lv, fill, edge, al); lo = lv; }
    segment(lo, Infinity);
    // labels on the terrain
    const pk = at(P.peakX, P.peakY, H(P.px[(n * n) >> 1]));
    this.label(pk, this.txt.peak, on * fade(t, 6.4, 10.6), { dx: 16, dy: -18 });
    this.label(at(x1, y1, bgL), this.txt.bg, on * bgA * fade(t, 7.6, 14.6), { dx: 12, dy: 18, col: DIM });
    this.label(at(x1, y0, wL), this.txt.thr, on * wA * fade(t, 9.6, 14.6), { dx: 12, dy: -12, col: ACC });
    // 3. the brightness-weighted centre: the window it is taken over, and a dot sliding from the peak pixel to it
    const cA = on * fade(t, 11.0, 15.6, 0.5);
    if (cA > 0.01) {
      const wx = P.wx, wy = P.wy, r = P.rad + 0.5;
      const lv = Math.max(bgL, 0) + 0.02;
      g.setLineDash([4, 3]); this.path([at(wx - r, wy - r, lv), at(wx + r, wy - r, lv), at(wx + r, wy + r, lv), at(wx - r, wy + r, lv)], ACC, 1.2, cA * 0.85, true); g.setLineDash([]);
      this.label(at(wx - r, wy + r, lv), this.txt.win, cA * fade(t, 11.2, 13.6), { dx: -12, dy: 16, col: DIM });
      const m = ramp(t, 11.6, 13.0), px = lerp(P.peakX, P.x, m), py = lerp(P.peakY, P.y, m);
      const dotP = at(px, py, wL + 0.05);
      this.star(dotP, 3.2, cA, true);
      this.label(dotP, this.txt.xy, on * fade(t, 12.8, 16.4), { dx: 16, dy: 18, col: ACC });
    }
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
      const k1 = clamp(k / 0.28), k2 = clamp((k - 0.28) / 0.72);
      this.line(A, lerp3(A, O, k1), INK, 0.8, 0.28 * rA);
      if (k2 > 0) this.line(O, mul(D, k2), ACC, 0.8, 0.32 * rA);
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
      const sx = C3.map(p => this.P(p)).filter(Boolean);
      if (sx.length) { const r = sx.reduce((a, b) => (b[0] > a[0] ? b : a)); this.label([r[0], r[1]], this.txt.locked, triA * fade(t, 30.9, 33.4), { dx: 16, dy: 0, col: ACC }); }
      C3.forEach((p, i) => this.label(p, T.stars[h.cat[i]]?.name, triA * fade(t, 31.1, 33.6) * (i ? 1 : 0.95), { dx: i === 1 ? -12 : 12, dy: 14, col: INK, size: 11 }));
      this.C3 = C3;
    }
    // then the whole catalogue turns the same way and locks onto the rest
    const fA = ramp(t, 31.4, 32.0) * (this.tilt ? 1 - 0.7 * ramp(t, 42.6, 44.2) - 0.3 * ramp(t, 43.6, 45) : 1);
    if (fA > 0.01) {
      for (const i of this.field) {
        const s = T.stars[i]; this.star(this.catDir(s.v, Xf), Math.max(0.7, 2.6 - s.mag * 0.38), fA * 0.9);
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
    if (dc < RE * 1.0005 || !cs) { g.fillStyle = '#0a0d11'; g.fillRect(0, 0, this.w, this.h); }
    else { const r = V.F * RE / Math.sqrt(Math.max(1e-12, dc * dc - RE * RE)) * (cs[3] * dc / V.F); g.fillStyle = '#0a0d11'; g.beginPath(); g.arc(cs[0], cs[1], r, 0, 7); g.fill(); g.strokeStyle = '#2c3138'; g.lineWidth = 1; g.stroke(); }
    g.globalAlpha = 1;
    const vis = p => dot(sub(p, C), sub(V.eye, p)) > 0;
    const draw = (pts, col, w, al) => {
      g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); let on = false;
      for (const p of pts) { if (!vis(p)) { on = false; continue; } const s = this.P(p); if (!s) { on = false; continue; } if (on) g.lineTo(s[0], s[1]); else g.moveTo(s[0], s[1]); on = true; }
      g.stroke(); g.globalAlpha = 1;
    };
    for (let lat = -60; lat <= 60; lat += 30) draw(Array.from({ length: 73 }, (_, k) => this.earthPt(lat, k * 5, th)), '#1a1e24', 1, eA);
    for (let lon = 0; lon < 360; lon += 30) draw(Array.from({ length: 37 }, (_, k) => this.earthPt(-90 + k * 5, lon, th)), '#1a1e24', 1, eA);
    if (this.world) {   // the coastlines: unit vectors once, then one rotation and one stroke per frame
      if (!this.coast) {
        const n = this.world.reduce((s, r) => s + r.length, 0), e = new Float64Array(3 * n), start = new Uint8Array(n); let k = 0;
        for (const r of this.world) r.forEach(([lo, la], i) => { const p = la * D2R, l = lo * D2R; e[3 * k] = Math.cos(p) * Math.cos(l); e[3 * k + 1] = Math.cos(p) * Math.sin(l); e[3 * k + 2] = Math.sin(p); start[k++] = i === 0; });
        this.coast = { e, start, n };
      }
      const c = Math.cos(th * D2R), sn = Math.sin(th * D2R), Rz = [[c, -sn, 0], [sn, c, 0], [0, 0, 1]], W = mm(this.Hm, Rz).map(r => r.map(x => x * RE));
      const { e, start, n } = this.coast, ex = V.eye, F = V.F, hw = this.w / 2, hh = this.h / 2;
      g.globalAlpha = eA; g.strokeStyle = '#6a7079'; g.lineWidth = 1; g.beginPath(); let on = false, lx = 0, ly = 0;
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

  /* ---------------------------------------------------------- 8: the Earth turns; down into the map */
  _mapAlpha(t) {
    if (!this.tilt || !this.o.map || t < 44) return 0;
    const wkm = this._viewKm();
    return clamp(Math.log(1400 / wkm) / Math.log(2));          // from 1400 km across to 700 km across
  }
  _viewKm() { return 2 * this.V.dist * Math.tan(this.V.fov / 2 * D2R) * (this.w / this.h) * EARTH_KM / RE; }
  _land(t, mapA) {
    const F = this.facts, g = this.g;
    const th = this.gast * ramp(t, 38.4, 42.4);
    // where the user is, on the turning Earth: it arrives under the zenith
    const hereA = fade(t, 38.6, 45.4) * (1 - mapA);
    if (hereA > 0.01 && F.lat != null) {
      const p = this.earthPt(F.lat, F.lon, th), C = [0, -RE, 0];
      if (dot(sub(p, C), sub(this.V.eye, p)) > 0) { this.ring(p, 5, ACC, hereA); }
      this.label(this.earthPt(F.lat, F.lon, th), this.txt.here, fade(t, 42.2, 45.4), { dx: 14, dy: 16, col: ACC });
    }
    const sA = ramp(t, 38.4, 38.9) * (1 - ramp(t, 41.8, 42.6));
    if (sA > 0.01) this.label(this._low(), this.txt.spin, sA, { dx: 16, dy: 22 });
    // the map, scaled to match the camera, north up
    if (mapA > 0 && this.o.map) {
      const mv = this.o.map.view, lat = F.aLat, lon = F.aLon;
      const pxkm = this.V.F / this.V.dist * RE / EARTH_KM;
      const zoom = Math.log2(pxkm * 40075.017 * Math.cos(lat * D2R) / 256);
      mv.setView(lon, lat, zoom); if (mv._raf) { cancelAnimationFrame(mv._raf); mv._raf = 0; }
      mv.draw();
      g.globalAlpha = mapA; g.drawImage(this.o.map.cv, 0, 0, this.w, this.h); g.globalAlpha = 1;
    }
    // the error circle of all the shots so far
    const cA = ramp(t, 46.2, 47.0);
    if (cA > 0 && F.sigmaKm != null) {
      const c = this.P(this.earthPt(F.aLat, F.aLon, this.gast)); if (!c) return;
      const r = this.V.F / this.V.dist * F.sigmaKm * RE / EARTH_KM;
      g.globalAlpha = cA; g.fillStyle = 'rgba(255,176,32,0.10)'; g.strokeStyle = ACC; g.lineWidth = 2;
      g.beginPath(); g.arc(c[0], c[1], Math.max(4, r), 0, 7); g.fill(); g.stroke(); g.globalAlpha = 1;
      this.label([c[0] + r * 0.71, c[1] - r * 0.71], this.txt.circle, cA * ramp(t, 46.6, 47.2), { dx: 10, dy: -12, col: ACC, size: 13 });
    }
    this._lastMapA = mapA;
  }

  /* ---------------------------------------------------------- what sits on top */
  _chrome(t, mapA) {
    const g = this.g, top = this.o.top || 0;
    if (this.T.simulated) {
      g.font = '500 11px Anuphan, sans-serif'; g.textBaseline = 'middle';
      const s = this.L('ข้อมูลจำลอง ไม่ใช่ผลจริง', 'SIMULATED, not a real result'), w = g.measureText(s).width + 12;
      g.strokeStyle = ACC; g.lineWidth = 1; g.strokeRect(16.5, 24.5 + top, w, 18); g.fillStyle = ACC; g.fillText(s, 22, 34 + top);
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
