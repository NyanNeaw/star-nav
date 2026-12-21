/* A small drawing beside every hand step, from that step's own numbers.
   Each is an SVG that draws itself in when the step scrolls into view
   (.play; reduced motion shows it drawn). Nothing is invented: the angles
   and lengths come from the step values (v) and the ones before them (V).
   Where something is too small to see it is enlarged, and the drawing says
   by how much. */
import { getLang } from './i18n.js';

const W = 92, H = 64, D = Math.PI / 180;
const th = () => getLang() === 'th';
const f = (x, dp = 1) => (Math.abs(x) >= 1e5 ? Math.round(x).toLocaleString('en') : x.toFixed(dp));
const ln = (x1, y1, x2, y2, c = '', d = 0) => `<path class="dr ${c}" style="--d:${d}" pathLength="1" d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}"/>`;
const pth = (d, c = '', dl = 0) => `<path class="dr ${c}" style="--d:${dl}" pathLength="1" d="${d}"/>`;
const tx = (x, y, s, a = 'middle', c = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${a}" class="${c}">${s}</text>`;
const dot = (x, y, r = 2, c = '') => `<circle class="pt ${c}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"/>`;
const ring = (x, y, r, c = '', d = 0) => `<circle class="dr ${c}" style="--d:${d}" pathLength="1" cx="${x}" cy="${y}" r="${r}"/>`;
/* a point on a dial: 0 at the top, clockwise */
const P = (cx, cy, r, a) => [cx + r * Math.sin(a * D), cy - r * Math.cos(a * D)];
function arc(cx, cy, r, a0, a1) {
  let s = a1 - a0; if (Math.abs(s) >= 360) s = 359.9 * Math.sign(s);
  const [x0, y0] = P(cx, cy, r, a0), [x1, y1] = P(cx, cy, r, a0 + s);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${Math.abs(s) > 180 ? 1 : 0} ${s > 0 ? 1 : 0} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}
/* an angle up from a horizon line at (ox, oy): 0 = right, counter-clockwise */
const E = (ox, oy, r, a) => [ox + r * Math.cos(a * D), oy - r * Math.sin(a * D)];
const svg = (body, label) => `<svg class="dg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${body}</svg>`;

/* a dial: a reference line, a turn to `a` degrees, the number */
function dial(a, label, ref = '0°', extra = '') {
  const cx = 27, cy = 36, r = 21, [x, y] = P(cx, cy, r, a);
  return svg(ring(cx, cy, r, 'faint') + ln(cx, cy, cx, cy - r, 'dim') + tx(cx, cy - r - 3, ref, 'middle', 'sm') +
    pth(arc(cx, cy, r - 6, 0, a), 'acc thick', 0.1) + ln(cx, cy, x, y, 'ink', 0.5) + extra + tx(90, 60, label, 'end', 'num'), label);
}
/* altitude above a horizon */
function elev(a, label, mark = '') {
  const ox = 10, oy = 54, r = 44, [x, y] = E(ox, oy, r, a);
  return svg(ln(4, oy, 88, oy, 'dim') + pth(`M${ox + 16} ${oy}A16 16 0 0 0 ${E(ox, oy, 16, a).map(q => q.toFixed(1)).join(' ')}`, 'acc', 0.1) +
    ln(ox, oy, x, y, 'ink', 0.4) + dot(x, y, 2.4, 'ink') + mark + tx(90, 12, label, 'end', 'num'), label);
}
/* a vector in 3D (x, y, z unit), one component picked out */
function vec3(v, pick, label) {
  const o = [30, 42], ax = [[24, 10], [-14, 10], [0, -30]];
  const pr = q => [o[0] + q[0] * ax[0][0] + q[1] * ax[1][0] + q[2] * ax[2][0], o[1] + q[0] * ax[0][1] + q[1] * ax[1][1] + q[2] * ax[2][1]];
  const [px, py] = pr(v), names = ['x', 'y', 'z'];
  let b = '';
  ax.forEach((a, i) => { b += ln(o[0], o[1], o[0] + a[0], o[1] + a[1], i === pick ? 'dim' : 'faint') + tx(o[0] + a[0] * 1.22, o[1] + a[1] * 1.22 + 3, names[i], 'middle', 'sm'); });
  // the picked component: the drop from the tip onto that axis
  const only = [0, 0, 0]; only[pick] = v[pick]; const [qx, qy] = pr(only);
  b += ln(o[0], o[1], px, py, 'ink', 0.2) + dot(px, py, 2.2, 'ink') + ln(px, py, qx, qy, 'acc dash', 0.6) + ln(o[0], o[1], qx, qy, 'acc thick', 0.7);
  return svg(b + tx(90, 60, label, 'end', 'num'), label);
}
/* two directions from one point and the angle between */
function pair(t1, t2, label, third = null) {
  const o = [26, 50], r = 40, a = t => E(o[0], o[1], r, t);
  const [x1, y1] = a(t1), [x2, y2] = a(t2);
  let b = ln(o[0], o[1], x1, y1, 'ink', 0.1) + ln(o[0], o[1], x2, y2, 'ink', 0.3) + tx(x1 + 2, y1 + 3, 'S1', 'start', 'sm') + tx(x2 - 2, y2 - 2, 'S2', 'end', 'sm') +
    pth(`M${E(o[0], o[1], 14, t1).map(q => q.toFixed(1)).join(' ')}A14 14 0 0 0 ${E(o[0], o[1], 14, t2).map(q => q.toFixed(1)).join(' ')}`, 'acc', 0.5);
  if (third) b += third(o, r);
  return svg(b + tx(90, 60, label, 'end', 'num'), label);
}

/* which drawing for which step */
export function diagram(step, V, inp) {
  const id = step.id, v = step.value, deg = '°';
  let m;
  if (id === 'jd0' || id === 'n') {
    // days since 1 Jan 2000, 12h UT on a line to the date
    const n = id === 'n' ? v : v - 2451545.0, x1 = 86, x0 = 8;
    return svg(ln(x0, 40, x1, 40, 'dim') + ln(x0, 34, x0, 46, 'dim') + tx(x0, 56, 'J2000', 'start', 'sm') +
      ln(x0, 40, x1, 40, 'acc thick', 0.2) + ln(x1, 33, x1, 47, 'ink', 0.6) + tx(x1, 56, th() ? 'วันนั้น' : 'that day', 'end', 'sm') +
      tx(48, 24, `${f(n, 1)} ${th() ? 'วัน' : 'days'}`, 'middle', 'num'), `${f(n, 1)}`);
  }
  if (id === 'ut1h') return dial(v / 24 * 360, `${v.toFixed(3)} h`, '0 h');
  if (id === 'gmstRaw') {
    const turns = Math.floor(v / 360);
    return dial(((v % 360) + 360) % 360, `${turns}×360${deg}+`, '♈');
  }
  if (id === 'gmst') return dial(v, `${v.toFixed(2)}${deg}`, '♈');
  if ((m = /^r(\d)$/.exec(id))) {
    // refraction lifts the star: drawn ×60 so it shows
    const hA = inp.stars?.[+m[1] - 1]?.hApp ?? 30, hT = hA - v / 60;
    const ox = 10, oy = 54, r = 44, [xa, ya] = E(ox, oy, r, hA), [xt, yt] = E(ox, oy, r, Math.max(0, hA - v));
    return svg(ln(4, oy, 88, oy, 'dim') + ln(ox, oy, xt, yt, 'ink', 0.1) + dot(xt, yt, 2.4, 'ink') + ln(ox, oy, xa, ya, 'dim dash', 0.3) + ring(xa, ya, 3, 'acc', 0.5) +
      pth(`M${(xt + 4).toFixed(1)} ${yt.toFixed(1)}L${(xa + 4).toFixed(1)} ${(ya + 2).toFixed(1)}`, 'acc', 0.7) +
      tx(90, 12, `${v.toFixed(2)}′`, 'end', 'num') + tx(90, 62, th() ? 'ขยาย ×60' : 'shown ×60', 'end', 'sm'), `${v.toFixed(2)}′`);
  }
  if ((m = /^h(\d)$/.exec(id))) return elev(v, `${v.toFixed(2)}${deg}`);
  if ((m = /^L(\d)$/.exec(id))) {
    // the ground point's longitude, seen from above the North Pole
    return dial(v, `${v.toFixed(2)}${deg}`, th() ? 'กรีนิช' : 'Grw');
  }
  if ((m = /^([xyz])(\d)$/.exec(id))) {
    const k = m[2], vec = [V['x' + k], V['y' + k], V['z' + k]].map(q => q ?? 0);
    return vec3(vec, 'xyz'.indexOf(m[1]), v.toFixed(4));
  }
  if (id === 's' || id === 'k') {
    const s = V.s ?? v, a = Math.acos(Math.max(-1, Math.min(1, s))) / D;
    return pair(12, 12 + a, id === 's' ? `cos ${a.toFixed(1)}${deg}` : `sin²${a.toFixed(1)}${deg}`);
  }
  if ((m = /^sh(\d)$/.exec(id))) {
    const h = V['h' + m[1]] ?? Math.asin(v) / D, ox = 10, oy = 54, r = 44, [x, y] = E(ox, oy, r, h);
    return svg(ln(4, oy, 88, oy, 'dim') + ln(ox, oy, x, y, 'ink', 0.1) + ln(x, y, x, oy, 'acc thick', 0.5) + tx(x - 3, (y + oy) / 2, 'sin h', 'end', 'sm') +
      tx(90, 12, v.toFixed(4), 'end', 'num'), v.toFixed(4));
  }
  if (id === 'a' || id === 'b') {
    // Z = a S1 + b S2 + c N: the in-plane part as a parallelogram
    const s = V.s ?? 0.5, ang = Math.acos(Math.max(-1, Math.min(1, s))) / D, a = V.a ?? 0, b = V.b ?? 0;
    return pair(12, 12 + ang, `${id} = ${v.toFixed(3)}`, (o, r) => {
      const u1 = E(0, 0, r * 0.8, 12), u2 = E(0, 0, r * 0.8, 12 + ang);
      const pa = [o[0] + u1[0] * a, o[1] + u1[1] * a], pb = [pa[0] + u2[0] * b, pa[1] + u2[1] * b];
      return ln(o[0], o[1], pa[0], pa[1], id === 'a' ? 'acc thick' : 'dim', 0.6) + ln(pa[0], pa[1], pb[0], pb[1], id === 'b' ? 'acc thick' : 'dim', 0.7);
    });
  }
  if ((m = /^N([xyz])$/.exec(id))) {
    const N = [V.Nx ?? 0, V.Ny ?? 0, V.Nz ?? 0], l = Math.hypot(...N) || 1;
    return vec3(N.map(q => q / l), 'xyz'.indexOf(m[1]), v.toFixed(4));
  }
  if (id === 'c2' || id === 'c') {
    // two circles on the sky cross twice; the sign of c picks the one you are at
    const sign = (V.c ?? v) >= 0 ? 1 : -1;
    return svg(ring(30, 32, 20, 'dim', 0.1) + ring(56, 32, 20, 'dim', 0.3) + ring(43, 32 - 15 * sign, 3.5, 'acc', 0.6) + dot(43, 32 + 15 * sign, 2, 'faint') +
      tx(90, 62, `${id} = ${v.toFixed(4)}`, 'end', 'num'), `${id} ${v}`);
  }
  if ((m = /^Z([xyz])$/.exec(id))) {
    const Z = [V.Zx ?? 0, V.Zy ?? 0, V.Zz ?? 0];
    return vec3(Z, 'xyz'.indexOf(m[1]), v.toFixed(4));
  }
  if (id === 'rxy') {
    const Z = [V.Zx ?? 0, V.Zy ?? 0, V.Zz ?? 0];
    return vec3([Z[0], Z[1], 0], 0, `r ${v.toFixed(4)}`);
  }
  if (id === 'lon' || /^lon\d$/.test(id) || id === 'lon0') return dial(v, `${v.toFixed(2)}${deg}`, th() ? 'กรีนิช' : 'Grw');
  if (id === 'lat' || /^lat\d$/.test(id)) return elev(v, `${v.toFixed(2)}${deg}`);
  if (id === 'p') {
    // Polaris circles the pole: p drawn ×10
    return svg(dot(40, 34, 1.6, 'ink') + tx(40, 52, th() ? 'ขั้วฟ้า' : 'pole', 'middle', 'sm') + ring(40, 34, Math.min(26, v * 10), 'dim', 0.2) +
      ln(40, 34, 40 + Math.min(26, v * 10), 34, 'acc thick', 0.5) + tx(90, 12, `${v.toFixed(2)}°`, 'end', 'num') + tx(90, 62, th() ? 'ขยาย ×10' : 'shown ×10', 'end', 'sm'), `${v}`);
  }
  if (/^(LHAp|LHA2_)\d$/.test(id) || /^acos\d$/.test(id)) return dial(v, `${v.toFixed(2)}${deg}`, id.startsWith('LHA') ? (th() ? 'เมริเดียน' : 'merid.') : '0°');
  if (/^cosLHA\d$/.test(id)) { const a = Math.acos(Math.max(-1, Math.min(1, v))) / D; return dial(a, v.toFixed(4), '0°'); }
  if (id === 'dphi' || id === 'dlon') {
    const dp = V.dphi ?? 0, dl = V.dlon ?? 0, sc = 30 / Math.max(Math.abs(dp), Math.abs(dl), 1e-6);
    const x0 = 46 - dl * sc / 2, y0 = 34 + dp * sc / 2, x1 = x0 + dl * sc, y1 = y0 - dp * sc;
    return svg(ring(x0, y0, 3, 'acc', 0.1) + ln(x0, y0, x1, y0, id === 'dlon' ? 'acc thick' : 'dim', 0.3) + ln(x1, y0, x1, y1, id === 'dphi' ? 'acc thick' : 'dim', 0.5) +
      dot(x1, y1, 2.4, 'ink') + tx(90, 62, `${v.toFixed(4)}°`, 'end', 'num'), `${v}`);
  }
  if (id === 'hav' || id === 'km') {
    // the distance is an arc of a great circle; drawn at a fixed size, not to scale
    const km = V.km ?? 2 * 6371 * Math.asin(Math.sqrt(v)), a = km / 6371 / D;
    const [ax, ay] = P(46, 78, 52, -22), [bx, by] = P(46, 78, 52, 22);
    return svg(pth(arc(46, 78, 52, -62, 62), 'faint') + pth(arc(46, 78, 52, -22, 22), 'acc thick', 0.2) + ring(ax, ay, 3, 'acc', 0.1) + dot(bx, by, 2.4, 'ink') + tx(46, 12, id === 'km' ? `${km.toFixed(1)} ${th() ? 'กม.' : 'km'}` : `${a.toFixed(3)}°`, 'middle', 'num') +
      tx(46, 46, th() ? 'ไม่ตามสัดส่วน' : 'not to scale', 'middle', 'sm'), `${v}`);
  }
  if (id === 'by' || id === 'bx' || id === 'brg') return dial(V.brg ?? (Math.atan2(V.by ?? 0, V.bx ?? 1) / D + 360) % 360, id === 'brg' ? `${v.toFixed(1)}°` : v.toFixed(4), th() ? 'เหนือ' : 'N');
  return '';
}

/* draw each one in as it scrolls into view */
export function playOnView(root) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('play'); io.unobserve(e.target); } }), { threshold: 0.5 });
  root.querySelectorAll('svg.dg').forEach(s => io.observe(s));
}
