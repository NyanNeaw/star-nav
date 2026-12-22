/* The Earth in the method film, as a solid ball: real land and sea (data/world.bin),
   lit from where the Sun really was at the moment of the shot (js/trace.js, time.sun).

   Drawn one ray per pixel into a small canvas, then scaled up under the crisp
   coastlines. The land is kept in an octahedral map (the sphere unfolded onto a
   square), so finding what is under a pixel takes no trigonometry. */
const N = 1024, MAX = 360;

/* rings of [lon, lat] -> land (0..255) on the octahedral square */
export function landMap(rings) {
  const W = 2048, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.beginPath();
  for (const r of rings) { r.forEach(([lo, la], i) => { const x = (lo + 180) / 360 * W, y = (90 - la) / 180 * H; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); }
  g.fill('evenodd');
  g.fillRect(0, (90 + 84.9) / 180 * H, W, H);              // the coastline file stops at 85° S: Antarctica goes on to the pole
  const px = g.getImageData(0, 0, W, H).data, out = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let u = (i + 0.5) / N * 2 - 1, v = (j + 0.5) / N * 2 - 1; const z = 1 - Math.abs(u) - Math.abs(v);
    if (z < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1), b = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; v = b; }
    const lon = Math.atan2(v, u), lat = Math.atan2(z, Math.hypot(u, v));
    out[j * N + i] = px[4 * (Math.min(H - 1, (0.5 - lat / Math.PI) * H | 0) * W + Math.min(W - 1, (lon / (2 * Math.PI) + 0.5) * W | 0))];
  }
  return out;
}

const NIGHT_SEA = [13, 23, 36], NIGHT_LAND = [50, 59, 70], DAY_SEA = [38, 82, 118], DAY_LAND = [186, 188, 180];
let cv = null;

/* view: {eye, fwd, right, up, F} · centre, radius: the ball · B: world -> Earth-fixed (rows) ·
   sun: unit vector in the world, or null (an older saved result: evenly lit) */
export function drawGlobe(g, w, h, view, centre, radius, B, land, sun, alpha) {
  const { eye, fwd, right, up, F } = view, ox = eye[0] - centre[0], oy = eye[1] - centre[1], oz = eye[2] - centre[2];
  const cz = -(ox * fwd[0] + oy * fwd[1] + oz * fwd[2]), c0 = ox * ox + oy * oy + oz * oz - radius * radius;
  if (cz <= 0 || c0 <= 0) return false;
  // its box on screen (a little larger: off centre, a ball looks slightly stretched)
  const sx = w / 2 - (ox * right[0] + oy * right[1] + oz * right[2]) * F / cz, sy = h / 2 + (ox * up[0] + oy * up[1] + oz * up[2]) * F / cz;
  const r = F * radius / Math.sqrt(c0) * 1.12 + 2;
  const x0 = Math.max(0, sx - r), x1 = Math.min(w, sx + r), y0 = Math.max(0, sy - r), y1 = Math.min(h, sy + r);
  if (x1 <= x0 || y1 <= y0) return true;
  const st = Math.max(0.75, Math.max(x1 - x0, y1 - y0) / MAX), nw = Math.ceil((x1 - x0) / st), nh = Math.ceil((y1 - y0) / st);
  if (!cv) cv = document.createElement('canvas');
  if (cv.width < nw || cv.height < nh) { cv.width = Math.max(cv.width, nw); cv.height = Math.max(cv.height, nh); }
  const cg = cv.getContext('2d'), im = cg.createImageData(nw, nh), d = im.data, R2 = radius * radius, edge = F / Math.sqrt(c0 + R2) / (2 * radius) / st;
  const [b0, b1, b2] = B, s0 = sun ? sun[0] : 0, s1 = sun ? sun[1] : 0, s2 = sun ? sun[2] : 0;
  for (let j = 0, o = 0; j < nh; j++) {
    const py = h / 2 - (y0 + (j + 0.5) * st), rx = fwd[0] * F + up[0] * py, ry = fwd[1] * F + up[1] * py, rz = fwd[2] * F + up[2] * py;
    for (let i = 0; i < nw; i++, o += 4) {
      const px = x0 + (i + 0.5) * st - w / 2, dx = rx + right[0] * px, dy = ry + right[1] * px, dz = rz + right[2] * px;
      const a = dx * dx + dy * dy + dz * dz, b = ox * dx + oy * dy + oz * dz, q = b * b - a * c0;
      if (q <= 0) continue;
      const root = Math.sqrt(q), t = (-b - root) / a, nx = (ox + dx * t) / radius, ny = (oy + dy * t) / radius, nz = (oz + dz * t) / radius;
      // what is under this pixel
      const ex = b0[0] * nx + b0[1] * ny + b0[2] * nz, ey = b1[0] * nx + b1[1] * ny + b1[2] * nz, ez = b2[0] * nx + b2[1] * ny + b2[2] * nz;
      const l1 = 1 / (Math.abs(ex) + Math.abs(ey) + Math.abs(ez)); let u = ex * l1, v = ey * l1;
      if (ez < 0) { const p = (1 - Math.abs(v)) * (u < 0 ? -1 : 1); v = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = p; }
      const m = land[Math.min(N - 1, (v + 1) * 0.5 * N | 0) * N + Math.min(N - 1, (u + 1) * 0.5 * N | 0)] / 255;
      // day, dusk, night
      let k = 0.16;
      if (sun) { const c = nx * s0 + ny * s1 + nz * s2, s = Math.min(1, Math.max(0, (c + 0.12) / 0.42)); k = s * s * (3 - 2 * s) * (0.5 + 0.5 * Math.max(0, c)); }
      const face = root / Math.sqrt(a) / radius, lim = 0.62 + 0.38 * Math.min(1, face);     // darker toward its edge
      for (let c = 0; c < 3; c++) {
        const ni = NIGHT_SEA[c] + (NIGHT_LAND[c] - NIGHT_SEA[c]) * m, da = DAY_SEA[c] + (DAY_LAND[c] - DAY_SEA[c]) * m;
        d[o + c] = (ni + (da - ni) * k) * lim;
      }
      d[o + 3] = 255 * Math.min(1, q / a * edge);
    }
  }
  cg.clearRect(0, 0, nw + 1, nh + 1); cg.putImageData(im, 0, 0);
  g.globalAlpha = alpha; g.imageSmoothingEnabled = true; g.drawImage(cv, 0, 0, nw, nh, x0, y0, nw * st, nh * st); g.globalAlpha = 1;
  return true;
}
