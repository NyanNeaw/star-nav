/* Find stars in a picture.

   Input: a single-channel brightness image (Float32Array, row-major).
   Output: stars sorted brightest first, each {x, y, flux, peak, npix, round}.

   1. Background: the median of each 32 x 32 block, smoothed and spread back
      over the picture by bilinear interpolation; noise is 1.4826 x the
      median absolute deviation of the same block.
   2. A star is a local maximum more than k sigma above the background with
      at least `minPix` connected pixels over 2.5 sigma (one bright pixel is
      a hot pixel or a JPEG speck, not a star).
   3. Its position is the intensity-weighted centroid of the background-
      subtracted pixels in a small window, refined once around the new centre.
   4. Long thin blobs (aircraft, satellites, the edge of a tree) are dropped.
   5. Big bright blobs (the Moon, a street light) are measured whole: every
      peak inside one is dropped and the blob is reported in `bright`. It
      never fires on a star: the largest real star measured (D63) has 49 px
      over half its peak, a blob needs 200 and a peak of 100.
      A bright point's halo can hold faint ripples (JPEG) that look like
      stars: a peak under a tenth of a brighter one, inside its halo and
      joined to it, is marked `ripple`. `points` counts the clear points:
      not ripples, and at least 8 levels (of 255) over the sky, for the
      message a person reads when nothing matched. */

export function luminance(rgba, w, h) {
  const out = new Float32Array(w * h);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = rgba[j] * 0.3 + rgba[j + 1] * 0.59 + rgba[j + 2] * 0.11;
  return out;
}

function median(arr, n) {
  const a = arr.subarray(0, n); a.sort();
  return n ? (n & 1 ? a[n >> 1] : 0.5 * (a[(n >> 1) - 1] + a[n >> 1])) : 0;
}

export function background(img, w, h, cell = 32) {
  const gx = Math.ceil(w / cell), gy = Math.ceil(h / cell);
  const bg = new Float32Array(gx * gy), sg = new Float32Array(gx * gy);
  const buf = new Float32Array(cell * cell);
  for (let cy = 0; cy < gy; cy++) for (let cx = 0; cx < gx; cx++) {
    let n = 0;
    for (let y = cy * cell; y < Math.min(h, (cy + 1) * cell); y += 2)
      for (let x = cx * cell; x < Math.min(w, (cx + 1) * cell); x += 2) buf[n++] = img[y * w + x];
    const m = median(buf, n);
    for (let i = 0; i < n; i++) buf[i] = Math.abs(buf[i] - m);
    bg[cy * gx + cx] = m; sg[cy * gx + cx] = Math.max(1.4826 * median(buf, n), 0.5);
  }
  // 3x3 median of the grid, so a bright star or a lamp in one cell does not
  // lift the background around it
  const smooth = g => g.map((_, i) => {
    const x = i % gx, y = (i / gx) | 0, v = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < gx && yy < gy) v.push(g[yy * gx + xx]);
    }
    v.sort((a, b) => a - b); return v[v.length >> 1];
  });
  return { bg: smooth(bg), sg: smooth(sg), gx, gy, cell };
}

function sampleGrid(G, grid, x, y) {
  const fx = Math.min(Math.max(x / G.cell - 0.5, 0), G.gx - 1), fy = Math.min(Math.max(y / G.cell - 0.5, 0), G.gy - 1);
  const x0 = Math.min(fx | 0, G.gx - 2 < 0 ? 0 : G.gx - 2), y0 = Math.min(fy | 0, G.gy - 2 < 0 ? 0 : G.gy - 2);
  const x1 = Math.min(x0 + 1, G.gx - 1), y1 = Math.min(y0 + 1, G.gy - 1), tx = fx - x0, ty = fy - y0;
  return (grid[y0 * G.gx + x0] * (1 - tx) + grid[y0 * G.gx + x1] * tx) * (1 - ty) + (grid[y1 * G.gx + x0] * (1 - tx) + grid[y1 * G.gx + x1] * tx) * ty;
}

export function detectStars(img, w, h, opts = {}) {
  const k = opts.sigma ?? 5, minPix = opts.minPix ?? 2, maxStars = opts.maxStars ?? 200, rad = opts.radius ?? 3;
  const mask = opts.mask || null;            // optional Uint8Array, 1 = ignore
  const G = background(img, w, h, opts.cell ?? 32);
  const cand = [];
  const edge = rad + 2;
  // the lowest threshold any pixel of a block can have, for a quick reject
  const quick = new Float32Array(G.gx * G.gy);
  for (let cy = 0; cy < G.gy; cy++) for (let cx = 0; cx < G.gx; cx++) {
    let m = Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = cx + dx, yy = cy + dy;
      if (xx >= 0 && yy >= 0 && xx < G.gx && yy < G.gy) m = Math.min(m, G.bg[yy * G.gx + xx] + k * G.sg[yy * G.gx + xx]);
    }
    quick[cy * G.gx + cx] = m;
  }
  for (let y = edge; y < h - edge; y++) {
    const fy = y, qrow = ((y / G.cell) | 0) * G.gx;
    for (let x = edge; x < w - edge; x++) {
      const i = y * w + x, v = img[i];
      if (v < quick[qrow + ((x / G.cell) | 0)]) continue;
      const b = sampleGrid(G, G.bg, x, fy), s = sampleGrid(G, G.sg, x, fy);
      if (v < b + k * s) continue;
      if (mask && mask[i]) continue;
      // local maximum in 5x5 (ties broken towards the first pixel)
      let isMax = true;
      for (let dy = -2; dy <= 2 && isMax; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (!dx && !dy) continue;
        const u = img[i + dy * w + dx];
        if (u > v || (u === v && (dy < 0 || (dy === 0 && dx < 0)))) { isMax = false; break; }
      }
      if (isMax) cand.push([x, y, v, b, s]);
    }
  }
  const out = [];
  for (const [x0, y0, v, b, s] of cand) {
    // connected pixels over 2.5 sigma in a (2*R+1)^2 box, flood from the peak
    const R = 6, lo = b + 2.5 * s, seen = new Set([y0 * w + x0]), stack = [[x0, y0]];
    let npix = 0, sat = 0;
    while (stack.length && npix < 400) {
      const [x, y] = stack.pop(); npix++;
      if (img[y * w + x] >= 254) sat++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h || Math.abs(xx - x0) > R || Math.abs(yy - y0) > R) continue;
        const j = yy * w + xx;
        if (!seen.has(j) && img[j] > lo) { seen.add(j); stack.push([xx, yy]); }
      }
    }
    if (npix < minPix || npix >= 400) continue;
    // centroid, twice
    let cx = x0, cy = y0, flux = 0, sxx = 0, syy = 0, sxy = 0, wx = x0, wy = y0;
    for (let pass = 0; pass < 2; pass++) {
      const ix = Math.round(cx), iy = Math.round(cy); wx = ix; wy = iy;
      let sx = 0, sy = 0, sw = 0; sxx = 0; syy = 0; sxy = 0;
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        const xx = ix + dx, yy = iy + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = img[yy * w + xx] - b;
        if (q <= 0) continue;
        sx += q * xx; sy += q * yy; sw += q;
      }
      if (sw <= 0) break;
      cx = sx / sw; cy = sy / sw; flux = sw;
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        const xx = ix + dx, yy = iy + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = img[yy * w + xx] - b;
        if (q <= 0) continue;
        sxx += q * (xx - cx) ** 2; syy += q * (yy - cy) ** 2; sxy += q * (xx - cx) * (yy - cy);
      }
      sxx /= sw; syy /= sw; sxy /= sw;
    }
    // elongation from the second moments: 1 = round
    const tr = sxx + syy, det = sxx * syy - sxy * sxy;
    const disc = Math.sqrt(Math.max(tr * tr / 4 - det, 0));
    const l1 = tr / 2 + disc, l2 = Math.max(tr / 2 - disc, 1e-6);
    const round = Math.sqrt(l2 / l1);
    if (npix > 8 && round < (opts.minRound ?? 0.35)) continue;
    // px, py: the peak pixel; wx, wy: the centre of the last centroid window; bg, sg: the background and noise there (for the method film)
    out.push({ x: cx, y: cy, flux, peak: v - b, npix, round, snr: (v - b) / s, saturated: sat > 0, px: x0, py: y0, wx, wy, bg: b, sg: s });
  }
  const bright = brightBlobs(img, w, h, out, opts);
  out.sort((a, b) => b.flux - a.flux);
  // merge duplicates closer than 3 px (keep the brighter)
  const kept = [];
  for (const s of out) {
    if (kept.some(t => (t.x - s.x) ** 2 + (t.y - s.y) ** 2 < 9)) continue;
    kept.push(s);
    if (kept.length >= maxStars) break;
  }
  return { stars: kept, background: G, bright: bright.blobs, dropped: bright.dropped, points: kept.filter(t => !t.ripple && t.peak >= (opts.clearPeak ?? 8)).length };
}


/* Pixels connected to (x0, y0) brighter than lo, up to `cap` of them.
   Returns the count, the centroid and the bounding box. */
function floodArea(img, w, h, x0, y0, lo, cap) {
  const seen = new Set([y0 * w + x0]), stack = [y0 * w + x0];
  let n = 0, sx = 0, sy = 0, x1 = x0, x2 = x0, y1 = y0, y2 = y0;
  while (stack.length && n < cap) {
    const i = stack.pop(), x = i % w, y = (i / w) | 0; n++; sx += x; sy += y;
    if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
    if (x > 0 && !seen.has(i - 1) && img[i - 1] > lo) { seen.add(i - 1); stack.push(i - 1); }
    if (x < w - 1 && !seen.has(i + 1) && img[i + 1] > lo) { seen.add(i + 1); stack.push(i + 1); }
    if (y > 0 && !seen.has(i - w) && img[i - w] > lo) { seen.add(i - w); stack.push(i - w); }
    if (y < h - 1 && !seen.has(i + w) && img[i + w] > lo) { seen.add(i + w); stack.push(i + w); }
  }
  return { n, cx: sx / n, cy: sy / n, x1, x2, y1, y2, capped: stack.length > 0 };
}

/* How far a bright point's light reaches: the first ring (1 px wide) whose
   mean is under 2.5 sigma above the background. */
// pixel offsets grouped by ring, nearest first
const RINGS = [];
for (let dy = -40; dy <= 40; dy++) for (let dx = -40; dx <= 40; dx++) {
  const r = Math.round(Math.hypot(dx, dy));
  if (r <= 40) (RINGS[r] ||= []).push(dx, dy);
}
function haloRadius(img, w, h, s, maxR) {
  for (let r = 1; r <= maxR; r++) {
    const ring = RINGS[r]; let sum = 0, n = 0;
    for (let k = 0; k < ring.length; k += 2) {
      const x = s.px + ring[k], y = s.py + ring[k + 1];
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      sum += img[y * w + x] - s.bg; n++;
    }
    if (n && sum / n < 2.5 * s.sg) return r;
  }
  return maxR;
}

/* Whether b's pixels over 2.5 sigma reach a's peak: a ripple sits on its
   star's halo, a faint star next to a bright one stands apart. */
function joined(img, w, h, b, a) {
  const lo = b.bg + 2.5 * b.sg, goal = a.py * w + a.px, seen = new Set([b.py * w + b.px]), stack = [b.py * w + b.px];
  const R = Math.hypot(a.px - b.px, a.py - b.py) + 3;
  while (stack.length) {
    const i = stack.pop();
    if (i === goal) return true;
    const x = i % w, y = (i / w) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= w * h || seen.has(j) || img[j] <= lo) continue;
      const jx = j % w, jy = (j / w) | 0;
      if (Math.hypot(jx - b.px, jy - b.py) > R && Math.hypot(jx - a.px, jy - a.py) > R) continue;
      seen.add(j); stack.push(j);
    }
  }
  return false;
}

/* Rule 5. Removes the peaks of big blobs from `out` (in place) and marks
   the ripples around bright points. Ripples stay in the list the solver
   gets, as before (D63): they only leave the count of points shown. */
function brightBlobs(img, w, h, out, opts) {
  const BIG = opts.bigBlob ?? 200, blobs = [];
  const gone = new Set(), byPeak = [...out].sort((a, b) => b.peak - a.peak);
  for (const s of byPeak) {
    if (gone.has(s) || s.npix < 100 || s.peak < 100) continue;
    const core = floodArea(img, w, h, s.px, s.py, s.bg + 0.5 * s.peak, BIG * 50);
    if (core.n < BIG) continue;
    // the blob's whole extent, at 2.5 sigma, but never more than 6 times its core's radius
    const r50 = Math.sqrt(core.n / Math.PI);
    const all = floodArea(img, w, h, s.px, s.py, s.bg + 2.5 * s.sg, 400000);
    const half = 0.5 * Math.hypot(all.x2 - all.x1 + 1, all.y2 - all.y1 + 1);
    const r = Math.min(Math.max(half, r50), 6 * r50) + 3;
    // two bright parts of one crescent are one blob
    let blob = blobs.find(b => Math.hypot(b.x - core.cx, b.y - core.cy) < b.r + r);
    if (blob) blob.r = Math.max(blob.r, Math.hypot(blob.x - core.cx, blob.y - core.cy) + r), blob.area += core.n;
    else blobs.push(blob = { x: core.cx, y: core.cy, r, area: core.n, peaks: 0 });
    for (const t of out) if (!gone.has(t) && Math.hypot(t.px - core.cx, t.py - core.cy) <= r) { gone.add(t); blob.peaks++; }
  }
  let ripples = 0;
  // candidates by 40 px cell, so each bright point only looks at its neighbours
  const cells = new Map(), key = (cx, cy) => cy * 65536 + cx;
  for (const t of out) if (!gone.has(t)) { const k = key(t.px / 40 | 0, t.py / 40 | 0); (cells.get(k) || cells.set(k, []).get(k)).push(t); }
  for (const a of byPeak) {
    if (gone.has(a) || a.ripple) continue;
    let R = -1;
    const cx = a.px / 40 | 0, cy = a.py / 40 | 0;
    for (let gy = cy - 1; gy <= cy + 1; gy++) for (let gx = cx - 1; gx <= cx + 1; gx++) for (const b of cells.get(key(gx, gy)) || []) {
      if (b === a || b.ripple || b.peak >= 0.1 * a.peak) continue;
      const d = Math.hypot(b.px - a.px, b.py - a.py);
      if (d > 40) continue;
      if (R < 0) R = haloRadius(img, w, h, a, 40);
      if (d <= R + 1.5 && joined(img, w, h, b, a)) { b.ripple = true; ripples++; }
    }
  }
  if (gone.size) { const keep = out.filter(t => !gone.has(t)); out.length = 0; out.push(...keep); }
  return { blobs, dropped: { blob: blobs.reduce((n, b) => n + b.peaks, 0), ripple: ripples } };
}
