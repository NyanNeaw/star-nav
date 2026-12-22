/* Offline map of Thailand from OpenStreetMap data (data/map_th.bin, built by
   star-nav-lab/build/build_map.py). Drawn on a canvas in Web Mercator.

   Gestures: drag pans, pinch and the wheel zoom, double tap zooms in.
   A tap (one finger, short, did not move) calls onTap(lon, lat): dragging or
   pinching never drops a pin. */

const LON0 = 92, LAT0 = 4;
const merc = (lon, lat) => {
  const s = Math.sin(lat * Math.PI / 180);
  return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
};
const unmerc = (x, y) => [x * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI];
export { merc, unmerc };

/* ------------------------------------------------------------ data */
function varintReader(u8, pos) {
  let p = pos;
  return {
    next() { let r = 0, s = 0, b; do { b = u8[p++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80); return r; },
    zz() { const n = this.next(); return n % 2 ? -(n + 1) / 2 : n / 2; },
    get pos() { return p; },
  };
}
export async function loadMap(url) {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  const dv = new DataView(buf.buffer);
  if (String.fromCharCode(...buf.slice(0, 4)) !== 'SNM1') throw new Error('map file');
  const n = dv.getUint32(4, true); let off = 8;
  const layers = [];
  let px = 0, py = 0;
  for (let l = 0; l < n; l++) {
    const kind = buf[off], zc = buf[off + 1], style = buf[off + 2], nf = dv.getUint32(off + 3, true), nb = dv.getUint32(off + 7, true);
    off += 11;
    const rd = varintReader(buf, off);
    const feats = [];
    for (let f = 0; f < nf; f++) {
      const nr = rd.next(), rings = [];
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      for (let r = 0; r < nr; r++) {
        const np = rd.next(), pts = new Float64Array(np * 2);
        for (let k = 0; k < np; k++) {
          px += rd.zz(); py += rd.zz();
          const [mx, my] = merc(LON0 + px / 1e5, LAT0 + py / 1e5);
          pts[2 * k] = mx; pts[2 * k + 1] = my;
          if (mx < x0) x0 = mx; if (mx > x1) x1 = mx; if (my < y0) y0 = my; if (my > y1) y1 = my;
        }
        rings.push(pts);
      }
      if (kind === 0 && rings.some(r => r.length > 128)) {
        // long lines (the border is one line of ~9,000 points) are cut into pieces of 64 points,
        // so the parts off screen are skipped and dashes are worked out only where they are seen
        for (const r of rings) for (let a = 0; a < r.length / 2 - 1; a += 63) {
          const piece = r.slice(2 * a, 2 * Math.min(r.length / 2, a + 64));
          let u0 = 1, v0 = 1, u1 = 0, v1 = 0;
          for (let k = 0; k < piece.length; k += 2) { u0 = Math.min(u0, piece[k]); u1 = Math.max(u1, piece[k]); v0 = Math.min(v0, piece[k + 1]); v1 = Math.max(v1, piece[k + 1]); }
          feats.push({ rings: [piece], bb: [u0, v0, u1, v1] });
        }
      } else feats.push({ rings, bb: [x0, y0, x1, y1] });
    }
    off += nb;
    layers.push({ kind, zc, style, feats });
  }
  return { layers };
}

export async function loadPlaces(url) {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  const dv = new DataView(buf.buffer);
  const n = dv.getUint32(4, true), sb = dv.getUint32(8, true);
  const strs = new TextDecoder().decode(buf.subarray(12, 12 + sb)).split('\n');
  let off = 12 + sb;
  const lon = new Float64Array(n), lat = new Float64Array(n), type = new Uint8Array(n), pop = new Uint32Array(n);
  const mx = new Float64Array(n), my = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    lon[i] = dv.getInt32(off, true) / 1e5; lat[i] = dv.getInt32(off + 4, true) / 1e5; type[i] = buf[off + 8]; pop[i] = dv.getUint32(off + 9, true);
    off += 13;
    const m = merc(lon[i], lat[i]); mx[i] = m[0]; my[i] = m[1];
  }
  const th = i => strs[2 * i], en = i => strs[2 * i + 1] || strs[2 * i];
  // a 0.1-degree grid for nearest-place queries
  const cell = new Map(), key = (a, b) => Math.floor(a * 10) * 4000 + Math.floor(b * 10);
  for (let i = 0; i < n; i++) { const k = key(lon[i], lat[i]); let a = cell.get(k); if (!a) cell.set(k, a = []); a.push(i); }
  return { n, lon, lat, type, pop, mx, my, th, en, cell, key };
}

/* great-circle distance (km) and initial bearing (deg) */
export function gc(lat1, lon1, lat2, lon2) {
  const R = 6371.0088, r = Math.PI / 180;
  const p1 = lat1 * r, p2 = lat2 * r, dl = (lon2 - lon1) * r;
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const km = 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  const brg = (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / r + 360) % 360;
  return { km, brg };
}

/* nearest place of at least `minType` importance (0 city .. 4 dwelling) */
export function nearestPlace(P, lat, lon, maxType = 3, maxKm = 60) {
  let best = -1, bd = Infinity;
  const span = Math.ceil(maxKm / 11);
  const cx = Math.floor(lon * 10), cy = Math.floor(lat * 10);
  for (let dx = -span; dx <= span; dx++) for (let dy = -span; dy <= span; dy++) {
    const a = P.cell.get((cx + dx) * 4000 + (cy + dy)); if (!a) continue;
    for (const i of a) {
      if (P.type[i] > maxType) continue;
      const d = gc(lat, lon, P.lat[i], P.lon[i]).km;
      if (d < bd) { bd = d; best = i; }
    }
  }
  return best < 0 || bd > maxKm ? null : { i: best, km: bd, ...gc(lat, lon, P.lat[best], P.lon[best]) };
}

/* ------------------------------------------------------------ styles */
// zoom classes: 0 always, 1 from zoom 7.5, 2 from zoom 10.5
const ZC = [0, 7.5, 10.5];
export const MAP_STYLE = {
  sea: '#070a0e', land: '#12161a', border: '#6b7480', water: '#16344a',
  roads: { 3: ['#8f969f', 1.8], 4: ['#666d77', 1.3], 5: ['#444b54', 1], 6: ['#343a41', 0.9] }, rail: '#454a52',
  label: '#c9ced4', labelDim: '#8a9098', halo: '#06080b', font: 'Anuphan, system-ui, sans-serif',
};

/* ------------------------------------------------------------ fast drawing
   Each layer is cut into chunks of 1/256 of the Mercator square (about
   150 km); each chunk's features become one Path2D, stored relative to the
   chunk's corner so single-precision coordinates stay exact to 0.01 px. */
const FAST = typeof Path2D !== 'undefined' && !globalThis.__slowMap;
const CS = 1 / 256;
function chunks(L) {
  const m = new Map();
  for (const f of L.feats) {
    const key = Math.floor(f.bb[0] / CS) * 4096 + Math.floor(f.bb[1] / CS);
    let c = m.get(key);
    if (!c) { c = { ox: Math.floor(f.bb[0] / CS) * CS, oy: Math.floor(f.bb[1] / CS) * CS, path: new Path2D(), bb: [1, 1, 0, 0] }; m.set(key, c); }
    for (const r of f.rings) {
      const n = r.length / 2;
      c.path.moveTo(r[0] - c.ox, r[1] - c.oy);
      for (let k = 1; k < n; k++) c.path.lineTo(r[2 * k] - c.ox, r[2 * k + 1] - c.oy);
      if (L.kind === 1) c.path.closePath();
    }
    c.bb = [Math.min(c.bb[0], f.bb[0]), Math.min(c.bb[1], f.bb[1]), Math.max(c.bb[2], f.bb[2]), Math.max(c.bb[3], f.bb[3])];
  }
  return [...m.values()];
}

/* ------------------------------------------------------------ the view */
export class MapView {
  constructor(canvas, data, places, opts = {}) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.data = data; this.places = places;
    this.style = { ...MAP_STYLE, ...(opts.style || {}) };
    this.lang = opts.lang || 'th';
    this.center = merc(101.0, 13.5); this.zoom = 5.3;
    this.overlay = null;          // (g, view) => void, drawn after the map
    this.onTap = null; this.onMove = null;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);   // 2× is sharp for lines and labels and draws in about half the time of 3×
    this._raf = 0;
    this.fixed = opts.size || null;   // {w, h}: an offscreen view (the film draws it), no resize watching
    this.lite = !!opts.lite;
    // build the native paths now, not on the first frame that needs them
    if (FAST) { const warm = () => this.data.layers.forEach(L => { L._ch = L._ch || chunks(L); }); if (this.fixed) warm(); else setTimeout(warm, 0); }
    this.resize();
    if (opts.interactive !== false) this._gestures();
    if (!this.fixed) new ResizeObserver(() => { this.resize(); this.draw(); }).observe(canvas);
  }
  resize() {
    if (this.fixed) { this.w = this.fixed.w; this.h = this.fixed.h; this.dpr = this.fixed.dpr || 1; this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr); return; }
    // the layout size, not getBoundingClientRect: that one includes CSS transforms (the map scales in)
    this.w = Math.max(1, this.cv.clientWidth); this.h = Math.max(1, this.cv.clientHeight);
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
  }
  get scale() { return 256 * 2 ** this.zoom; }
  toScreen(mx, my) { const s = this.scale; return [(mx - this.center[0]) * s + this.w / 2, (my - this.center[1]) * s + this.h / 2]; }
  toMerc(x, y) { const s = this.scale; return [(x - this.w / 2) / s + this.center[0], (y - this.h / 2) / s + this.center[1]]; }
  lonLatAt(x, y) { const m = this.toMerc(x, y); return unmerc(m[0], m[1]); }
  screenOf(lon, lat) { const m = merc(lon, lat); return this.toScreen(m[0], m[1]); }
  /* pixels per km at a latitude */
  pxPerKm(lat) { return this.scale / (40075.017 * Math.cos(lat * Math.PI / 180)); }
  setView(lon, lat, zoom) { this.center = merc(lon, lat); if (zoom != null) this.zoom = zoom; this.request(); }
  fitKm(lon, lat, km) {
    // zoom so a radius of km fills about a third of the shorter side
    const want = Math.min(this.w, this.h) / 3 / Math.max(km, 0.05);
    this.zoom = Math.max(4.5, Math.min(16, Math.log2(want * 40075.017 * Math.cos(lat * Math.PI / 180) / 256)));
    this.center = merc(lon, lat); this.request();
  }
  request() { if (!this._raf) this._raf = requestAnimationFrame(() => { this._raf = 0; if (this._snap && this._lastMs > 10) this._moveSnap(); else this.draw(); }); }
  /* while a finger is down: if a full drawing is slow, move a snapshot instead, and draw it sharp when the finger lifts */
  _grab() {
    if (this.fixed) return;
    const c = this._snapCv || (this._snapCv = document.createElement('canvas'));
    c.width = this.cv.width; c.height = this.cv.height; c.getContext('2d').drawImage(this.cv, 0, 0);
    this._snap = { c: this.center.slice(), z: this.zoom, cv: c };
  }
  _release() { if (this._snap) { this._snap = null; this.request(); } }
  _moveSnap() {
    const g = this.g, d = this.dpr, sn = this._snap, k = 2 ** (this.zoom - sn.z), s0 = 256 * 2 ** sn.z;
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = this.style.sea; g.fillRect(0, 0, this.w, this.h);
    const tx = this.w / 2 - k * this.w / 2 + k * (sn.c[0] - this.center[0]) * s0, ty = this.h / 2 - k * this.h / 2 + k * (sn.c[1] - this.center[1]) * s0;
    g.setTransform(d * k, 0, 0, d * k, d * tx, d * ty); g.drawImage(sn.cv, 0, 0, this.w, this.h);
    g.setTransform(d, 0, 0, d, 0, 0);
    if (this.overlay) this.overlay(g, this);
  }

  draw() {
    const t0 = performance.now();
    this._draw();
    this._lastMs = performance.now() - t0;
  }
  _draw() {
    const g = this.g, S = this.style, s = this.scale;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = S.sea; g.fillRect(0, 0, this.w, this.h);
    const [vx0, vy0] = this.toMerc(-20, -20), [vx1, vy1] = this.toMerc(this.w + 20, this.h + 20);
    const cx = this.center[0], cy = this.center[1], ox = this.w / 2, oy = this.h / 2;
    const path = (pts, close) => {
      // skip points closer than ~0.6 px to the last drawn one
      const n = pts.length / 2; let lx = 1e9, ly = 1e9;
      for (let k = 0; k < n; k++) {
        const x = (pts[2 * k] - cx) * s + ox, y = (pts[2 * k + 1] - cy) * s + oy;
        if (k === 0) g.moveTo(x, y);
        else if (k === n - 1 || Math.abs(x - lx) + Math.abs(y - ly) > 0.6) g.lineTo(x, y); else continue;
        lx = x; ly = y;
      }
      if (close) g.closePath();
    };
    const visible = f => !(f.bb[2] < vx0 || f.bb[0] > vx1 || f.bb[3] < vy0 || f.bb[1] > vy1);
    // a feature smaller than a pixel is skipped
    const big = f => (f.bb[2] - f.bb[0] + f.bb[3] - f.bb[1]) * s > 1.2;
    const d = this.dpr;
    for (const L of this.data.layers) {
      if (this.zoom < ZC[L.zc]) continue;
      if (L.kind === 0 && L.style === 5 && this.zoom < 8.5) continue;          // minor roads: from zoom 8.5
      const minor = this.lite && L.kind === 0 && L.style >= 5;                    // a backdrop (the film): main roads only, the small ones as it comes down close
      if (minor && this.zoom <= 10.6) continue;
      g.globalAlpha = minor ? Math.min(1, this.zoom - 10.6) : 1;
      if (FAST && (L.kind === 1 || this.zoom >= 9)) {   // lines below zoom 9 go through the loop below: it skips points closer than 0.6 px
        // native paths built once per chunk, drawn through a transform: the per-point work stays out of JavaScript
        const ch = L._ch || (L._ch = chunks(L));
        const lw = L.kind === 1 ? 0 : L.style === 1 ? 1.2 : L.style === 7 ? 1 : (S.roads[L.style] || ['#444', 1])[1] * Math.max(0.7, Math.min(2, (this.zoom - 5) / 4));
        if (L.kind === 1) g.fillStyle = L.style === 0 ? S.land : S.water;
        else {
          g.strokeStyle = L.style === 1 ? S.border : L.style === 7 ? S.rail : (S.roads[L.style] || ['#444', 1])[0];
          g.lineWidth = lw / s; g.setLineDash(L.style === 1 ? [5 / s, 3 / s] : L.style === 7 ? [2 / s, 3 / s] : []);
          g.lineJoin = 'round'; g.lineCap = 'round';
        }
        for (const c of ch) {
          if (c.bb[2] < vx0 || c.bb[0] > vx1 || c.bb[3] < vy0 || c.bb[1] > vy1) continue;
          g.setTransform(d * s, 0, 0, d * s, d * ((c.ox - cx) * s + ox), d * ((c.oy - cy) * s + oy));
          if (L.kind === 1) g.fill(c.path, 'evenodd'); else g.stroke(c.path);
        }
        g.setLineDash([]); g.setTransform(d, 0, 0, d, 0, 0);
        continue;
      }
      g.beginPath();
      if (L.kind === 1) {
        for (const f of L.feats) if (visible(f) && big(f)) for (const r of f.rings) path(r, true);
        g.fillStyle = L.style === 0 ? S.land : S.water; g.fill('evenodd');
      } else {
        for (const f of L.feats) if (visible(f) && big(f)) for (const r of f.rings) path(r, false);
        if (L.style === 1) { g.strokeStyle = S.border; g.lineWidth = 1.2; g.setLineDash([5, 3]); }
        else if (L.style === 7) { g.strokeStyle = S.rail; g.lineWidth = 1; g.setLineDash([2, 3]); }
        else { const [c, w] = S.roads[L.style] || ['#444', 1]; g.strokeStyle = c; g.lineWidth = w * Math.max(0.7, Math.min(2, (this.zoom - 5) / 4)); g.setLineDash([]); }
        g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); g.setLineDash([]);
      }
    }
    g.globalAlpha = 1;
    if (this.overlay) this.overlay(g, this);
    // the names go over the overlay's circle and line, clear of whatever stands on the map (its buttons, the pin), and fade out before the sides
    if (this.places && this.showLabels !== false) this.names(g, { edge: 18, avoid: this.avoid ? this.avoid(this) : [] });
  }
  /* the place names, onto g. o: avoid (boxes to stay clear of), alpha, edge (fade out within this many px of the
     sides, so no name is cut off), top (none above it), dt (seconds since the frame before: names then fade in and out as
     room comes and goes, instead of appearing at once) */
  names(g, o = {}) {
    const P = this.places, S = this.style, z = this.zoom, [vx0, vy0] = this.toMerc(-20, -20), [vx1, vy1] = this.toMerc(this.w + 20, this.h + 20);
    const maxType = Math.min(this.lite ? (z > 11 ? 2 : 1) : 3, z < 7 ? 0 : z < 9.5 ? 1 : z < 12.6 ? 2 : 3);   // a backdrop (the film) names towns only until it is close, so its words stay readable
    const a0 = o.alpha ?? 1;
    const cand = [];
    for (let i = 0; i < P.n; i++) {
      if (P.type[i] > maxType) continue;
      const mx = P.mx[i], my = P.my[i];
      if (mx < vx0 || mx > vx1 || my < vy0 || my > vy1) continue;
      cand.push(i);
    }
    // bigger places first
    cand.sort((a, b) => P.type[a] - P.type[b] || P.pop[b] - P.pop[a]);
    const taken = (o.avoid || []).slice();
    let drawn = 0;
    g.textBaseline = 'middle'; g.lineJoin = 'round';
    const was = o.dt != null && this._names || new Map(), now = new Map(), step = o.dt != null ? o.dt / 0.3 : 1;
    for (const i of cand) {
      if (drawn > 40 && !was.has(i)) continue;
      const [x, y] = this.toScreen(P.mx[i], P.my[i]);
      const big = P.type[i] <= Math.max(0, maxType - 1);
      const fs = big ? 14 : 12;
      g.font = `${big ? 600 : 500} ${fs}px ${S.font}`;
      const txt = this.lang === 'th' ? P.th(i) : P.en(i);
      const w = g.measureText(txt).width;
      const box = [x + 6, y - fs * 0.7, x + 10 + w, y + fs * 0.7];
      const room = drawn <= 40 && !taken.some(b => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]));
      const seen = Math.max(0, Math.min(1, (was.get(i) || 0) + (room ? step : -step)));
      if (seen <= 0) continue;
      now.set(i, seen);
      const al = seen * (o.edge ? a0 * Math.max(0, Math.min(1, Math.min(x - 4, this.w - box[2], y - (o.top || 0), this.h - y) / o.edge)) : a0);
      if (al <= 0.01) continue;
      if (room) taken.push([box[0] - 14, box[1] - 10, box[2] + 12, box[3] + 10]);
      g.globalAlpha = al;
      g.fillStyle = big ? S.label : S.labelDim;
      g.beginPath(); g.arc(x, y, big ? 2.6 : 2, 0, 7); g.fill();
      g.strokeStyle = S.halo; g.lineWidth = 3.5; g.strokeText(txt, x + 7, y);
      g.fillText(txt, x + 7, y);
      if (room) drawn++;
    }
    this._names = now; g.globalAlpha = 1;
  }

  /* ------------------------------------------------------------ gestures */
  _gestures() {
    const cv = this.cv, pts = new Map();
    let start = null, pinch = null, moved = false, lastTap = 0;
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (pts.size === 1) { start = { x: e.offsetX, y: e.offsetY, t: performance.now(), c: this.center.slice() }; moved = false; this._grab(); }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: this.zoom, m: this.toMerc((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; moved = true; }
    });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        this.zoom = Math.max(4.5, Math.min(17, pinch.z + Math.log2(d / pinch.d)));
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = this.scale;
        this.center = [pinch.m[0] - (mid[0] - this.w / 2) / s, pinch.m[1] - (mid[1] - this.h / 2) / s];
        this.request(); this.onMove && this.onMove();
      } else if (pts.size === 1 && start) {
        const dx = e.offsetX - start.x, dy = e.offsetY - start.y;
        if (Math.hypot(dx, dy) > 8) moved = true;
        if (moved) { const s = this.scale; this.center = [start.c[0] - dx / s, start.c[1] - dy / s]; this.request(); this.onMove && this.onMove(); }
      }
    });
    const end = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size === 1) { const [p] = [...pts.values()]; start = { x: p[0], y: p[1], t: performance.now(), c: this.center.slice() }; pinch = null; return; }
      if (pts.size === 0) {
        this._release();
        const now = performance.now();
        if (!moved && start && now - start.t < 350 && e.type === 'pointerup') {
          if (now - lastTap < 300) { this.zoomAt(e.offsetX, e.offsetY, 1); lastTap = 0; this._cancelTap && clearTimeout(this._cancelTap); return; }
          lastTap = now;
          const x = e.offsetX, y = e.offsetY;
          // wait a moment: a second tap makes it a double tap (zoom), not a pin
          this._cancelTap = setTimeout(() => { const [lon, lat] = this.lonLatAt(x, y); this.onTap && this.onTap(lon, lat, x, y); }, 260);
        }
        start = null; pinch = null;
      }
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.offsetX, e.offsetY, -e.deltaY / 300); }, { passive: false });
  }
  zoomAt(x, y, dz) {
    const m = this.toMerc(x, y);
    this.zoom = Math.max(4.5, Math.min(17, this.zoom + dz));
    const s = this.scale;
    this.center = [m[0] - (x - this.w / 2) / s, m[1] - (y - this.h / 2) / s];
    this.request(); this.onMove && this.onMove();
  }
}
