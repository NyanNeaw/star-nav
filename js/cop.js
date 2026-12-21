/* Circles of position on a globe: where the typed angles and the hand
   methods end. Each star is straight overhead at its ground point; seen at
   altitude h, you are somewhere on the circle of radius 90° − h around it.
   Two circles cross at two points: one is you (the sign of c, or Polaris,
   picks it). The globe turns to the answer, each circle draws round its
   ground point with its real numbers, then the view closes in on the
   crossing. Reduced motion shows the last frame. */
import { t, getLang } from './i18n.js';
import { esc, calm } from './ui.js';
import { loadWorld } from './world.js';

const D = Math.PI / 180;
let world = null;
const ACC = () => getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#ffb020';
const th = () => getLang() === 'th';

/* the point at angular distance r (deg) and bearing b from (lat, lon) */
function dest(lat, lon, r, b) {
  const p1 = lat * D, l1 = lon * D, d = r * D, br = b * D;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(br));
  const l2 = l1 + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [p2 / D, l2 / D];
}
const ease = k => 1 - (1 - k) ** 3, seg = (p, a, b) => Math.max(0, Math.min(1, (p - a) / (b - a)));
const DASH = [[], [6, 4], [2, 3], [9, 3, 2, 3]];

/* spec: {circles: [{name, gpLat, gpLon, h, r}], fix: {lat, lon}, sigmaKm, route: {from, to}} */
export async function mountGlobe(el, spec) {
  if (!world) world = await loadWorld('data/world.bin').catch(() => []);
  const n = spec.circles?.length || 0;
  el.innerHTML = `<canvas class="copcv"></canvas><div class="coplegend">${(spec.circles || []).map((c, i) => `
      <div class="cl"><svg viewBox="0 0 28 8" aria-hidden="true"><path d="M1 4H27" stroke-dasharray="${DASH[i % 4].join(' ')}"/></svg>
      <span><b>${esc(c.name)}</b> ${esc(th() ? 'จุดใต้ดาว' : 'ground point')} <span class="mono">${fmtLL(c.gpLat, c.gpLon)}</span><br>
      ${esc(th() ? 'รัศมี' : 'radius')} <span class="mono">90° − ${c.h.toFixed(2)}° = ${c.r.toFixed(2)}°</span> <span class="mono dim">(${Math.round(c.r * 111.2).toLocaleString('en')} ${esc(t('km'))})</span></span></div>`).join('')}
    ${spec.note ? `<p class="copnote">${esc(spec.note)}</p>` : ''}</div>`;
  const cv = el.querySelector('canvas'), g = cv.getContext('2d');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const size = () => { const w = el.clientWidth || 340, h = Math.round(w * 0.78); cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + 'px'; return [w, h]; };
  let [w, h] = size();
  const f = spec.fix || spec.route?.from;
  const total = 1.2 + n * 1.3 + 1.6;
  const draw = sec => {
    const p = calm() ? 1e9 : sec, acc = ACC();
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    // turn to the answer, then close in at the end
    const k0 = ease(seg(p, 0, 1.2)), kz = ease(seg(p, total - 1.6, total - 0.4));
    const lon0 = f.lon - 70 * (1 - k0), lat0 = f.lat - 25 * (1 - k0);
    const R0 = Math.min(w, h) * 0.44, zoomTo = spec.route ? Math.min(40, 4000 / Math.max(50, spec.routeKm || 500)) : 3.2;
    const R = R0 * (1 + (zoomTo - 1) * kz), cx = w / 2, cy = h / 2;
    const c0 = Math.cos(lat0 * D), s0 = Math.sin(lat0 * D);
    const pr = (lat, lon) => { const l = (lon - lon0) * D, q = lat * D; const x = Math.cos(q) * Math.sin(l), y = c0 * Math.sin(q) - s0 * Math.cos(q) * Math.cos(l), z = s0 * Math.sin(q) + c0 * Math.cos(q) * Math.cos(l); return [cx + R * x, cy - R * y, z]; };
    const line = pts => { g.beginPath(); let on = false; for (const q of pts) { if (q[2] < 0) { on = false; continue; } if (on) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); on = true; } g.stroke(); };
    g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.fillStyle = '#0b0d10'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.strokeStyle = '#2a2e34'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = '#1a1d22'; for (let la = -60; la <= 60; la += 30) line(Array.from({ length: 73 }, (_, i) => pr(la, i * 5)));
    for (let lo = 0; lo < 360; lo += 30) line(Array.from({ length: 37 }, (_, i) => pr(-90 + i * 5, lo)));
    g.strokeStyle = '#5d636b'; for (const r of world) line(r.map(([lo, la]) => pr(la, lo)));
    // circles of position, one after another
    (spec.circles || []).forEach((c, i) => {
      const k = ease(seg(p, 1.0 + i * 1.3, 1.0 + i * 1.3 + 1.1));
      if (k <= 0) return;
      const gp = pr(c.gpLat, c.gpLon);
      if (gp[2] > 0) { // the ground point: the star straight overhead
        g.fillStyle = '#eceef0'; g.beginPath(); for (let j = 0; j < 8; j++) { const rr = j % 2 ? 1.6 : 5, a = j * Math.PI / 4; g.lineTo(gp[0] + rr * Math.sin(a), gp[1] - rr * Math.cos(a)); } g.fill();
        g.font = `500 12px Anuphan, system-ui, sans-serif`; g.fillStyle = '#c9ced4'; g.fillText(c.name, gp[0] + 8, gp[1] - 6);
      }
      g.strokeStyle = '#eceef0'; g.lineWidth = 1.5; g.setLineDash(DASH[i % 4]);
      const m = Math.max(2, Math.round(360 * k / 2));
      line(Array.from({ length: m + 1 }, (_, j) => { const [la, lo] = dest(c.gpLat, c.gpLon, c.r, j / m * 360 * k); return pr(la, lo); }));
      g.setLineDash([]);
    });
    if (spec.route) {
      const k = ease(seg(p, 1.0, 2.6)), a = spec.route.from, b = spec.route.to;
      g.strokeStyle = acc; g.lineWidth = 2; g.setLineDash([5, 4]);
      line(Array.from({ length: 41 }, (_, j) => { const u = j / 40 * k; return pr(a.lat + (b.lat - a.lat) * u, a.lon + (b.lon - a.lon) * u); }));
      g.setLineDash([]);
      const q = pr(b.lat, b.lon); if (k >= 1 && q[2] > 0) { g.fillStyle = '#eceef0'; g.beginPath(); g.arc(q[0], q[1], 4, 0, 7); g.fill(); }
    }
    // the answer: a ring the size of the error (at least 7 px), never a dot
    const kf = seg(p, 1.0 + n * 1.3, 1.0 + n * 1.3 + 0.4);
    if (kf > 0) {
      const q = pr(f.lat, f.lon), rr = Math.max(7, (spec.sigmaKm || 0) / 6371 * R);
      g.globalAlpha = kf; g.strokeStyle = acc; g.lineWidth = 2.2; g.beginPath(); g.arc(q[0], q[1], rr, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    g.restore();
    return p < total;
  };
  let t0 = null, raf = 0, ro;
  const loop = now => { if (!el.isConnected) return; if (t0 == null) t0 = now; if (draw((now - t0) / 1000)) raf = requestAnimationFrame(loop); };
  const start = () => { t0 = null; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); };
  // play when it scrolls into view; tap to replay
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { start(); io.disconnect(); } }, { threshold: 0.4 });
  io.observe(cv); draw(0);
  cv.addEventListener('click', start);
  ro = new ResizeObserver(() => { const s = size(); if (s[0] !== w) { [w, h] = s; draw(1e9); } }); ro.observe(el);
}
const fmtLL = (la, lo) => `${Math.abs(la).toFixed(2)}° ${la >= 0 ? 'N' : 'S'}, ${Math.abs(lo).toFixed(2)}° ${lo >= 0 ? 'E' : 'W'}`;
