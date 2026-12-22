/* The sky behind the no-camera screen: the catalogue's own stars around the north
   celestial pole, as an hour of the Earth's turning draws them (15°). The pole stands
   where the big aim icon is. A chart, not a photo: nothing here is read as a result. */
import { calm } from './ui.js';
import { starRGB } from './starcolor.js';

const TURN = 15 * Math.PI / 180;
let stars = null, raf = 0;
async function load() {
  if (stars) return stars;
  const j = await (await fetch('data/stars.json')).json();
  // [angle, distance from the pole, magnitude, colour]: an even-angle chart (distance on screen = angle from the pole)
  stars = j.stars.filter(s => s[2] > 10 && s[6] < 5.2).map(s => [s[1] * Math.PI / 180, (90 - s[2]) / 90, s[6], starRGB(s[7])]);
  return stars;
}
function draw(cv, at, k) {
  const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  const [cx, cy] = at, R = Math.max(w, h) * 0.95; g.lineCap = 'round';
  for (const [ra, r, m, c] of stars) {
    const a1 = -ra, a0 = a1 - TURN * k, rr = r * R;           // facing north the sky turns anticlockwise; on screen angles grow clockwise
    if (rr < 36) continue;                                       // the icon's own place
    const y = cy + rr * Math.sin((a0 + a1) / 2), quiet = y > cy + 40 && y < cy + 330 ? 0.3 : 1;      // quieter behind the words
    const al = Math.max(0.1, Math.min(0.75, 0.62 - 0.1 * m)) * quiet;
    g.strokeStyle = `rgba(${c},${al})`; g.lineWidth = Math.max(0.7, 2.1 - 0.3 * m);
    g.beginPath(); g.arc(cx, cy, rr, a0, a1 + 0.0005); g.stroke();
  }
}
/* el: the no-camera screen; icon: what stands at the pole */
export async function showPole(el, icon) {
  cancelAnimationFrame(raf);
  let cv = el.querySelector('canvas.pole');
  if (!cv) { cv = document.createElement('canvas'); cv.className = 'pole'; cv.setAttribute('aria-hidden', 'true'); el.prepend(cv); }
  try { await load(); } catch { return; }
  const at = () => { const q = icon.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; };
  let done = false; const t0 = performance.now(), len = calm() ? 0 : 1600;
  const step = now => {
    if (el.hidden) return;
    const x = len ? Math.min(1, (now - t0) / len) : 1;
    draw(cv, at(), 1 - (1 - x) ** 3);
    if (x < 1) raf = requestAnimationFrame(step); else done = true;
  };
  raf = requestAnimationFrame(step);
  if (!cv._sized) { cv._sized = true; addEventListener('resize', () => { if (!el.hidden && stars) draw(cv, at(), 1); }); }
}
