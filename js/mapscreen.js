/* The map: where you are, as an error circle (never a dot), on an offline
   OpenStreetMap of Thailand. A tap drops a pin, draws a line to it and opens
   a card: the nearest place, how far, which way, and an arrow that turns
   with the phone. Another tap moves the pin; dragging and pinching never
   drop one (MapView decides). No turn-by-turn directions. */
import { t, getLang } from './i18n.js';
import { $, esc, icon, toast, dist, dirName, calm } from './ui.js';
import { loadMap, MapView, gc, nearestPlace } from './map.js';
import { Compass } from './compass.js';

let data = null, view = null, me = null, pin = null, ctx = {}, raf = 0;
const compass = new Compass();
const ACC = () => getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#ffb020';

/* answer: {lat, lon, sigmaKm, simulated, ...}; c: {places, back, onPin, label} */
export async function openMap(answer, c = {}) {
  ctx = c;
  if (!answer || answer.lat == null) { toast(t('noMapText')); return; }
  me = answer;
  document.body.dataset.screen = 'map';
  $('mapText').textContent = t('mapLoading');
  if (!data) {
    try { data = await loadMap('data/map_th.bin'); }
    catch (e) { $('mapText').textContent = t('mapFailed'); return; }
  }
  if (!view) {
    view = new MapView($('mapcv'), data, c.places || null, { lang: getLang() });
    view.overlay = drawOverlay;
    view.avoid = standing;
    view.onTap = (lon, lat) => setPin(lat, lon);
    $('mapBack').onclick = closeMap;
    $('mapMe').onclick = () => fit(true);
    addEventListener('langchange', () => { if (view) { view.lang = getLang(); view.request(); if (pin) card(); } });
  }
  view.places = c.places || view.places; view.lang = getLang();
  view.resize();
  pin = null; $('pinCard').className = 'mapcard away'; $('pinCard').innerHTML = '';
  $('mapRead').classList.toggle('sim', !!me.simulated);
  $('mapText').innerHTML = `${me.simulated ? `<span class="tag">${esc(t('simulated'))}</span> ` : ''}${esc(c.label || t('youAreHere'))}`;
  $('mapSub').textContent = `±${dist(me.sigmaKm)}`;
  fit(false);
  compass.start();
  compass.onChange = () => { if (pin) turnArrow(); };
  if (!c.quiet) toast(t('tapMap'));
}

function fit(anim) {
  const km = Math.max(me.sigmaKm * 1.8, 1.2);
  if (!anim || calm()) { view.fitKm(me.lon, me.lat, km); return; }
  // glide back to yourself
  const from = { c: view.center.slice(), z: view.zoom };
  view.fitKm(me.lon, me.lat, km); const to = { c: view.center.slice(), z: view.zoom };
  const t0 = performance.now();
  cancelAnimationFrame(raf);
  const step = now => {
    const k = Math.min(1, (now - t0) / 500), e = 1 - (1 - k) ** 3;
    view.center = [from.c[0] + (to.c[0] - from.c[0]) * e, from.c[1] + (to.c[1] - from.c[1]) * e];
    view.zoom = from.z + (to.z - from.z) * e; view.draw();
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

function closeMap() {
  compass.onChange = null; compass.stop();
  ctx.back && ctx.back();
}

/* what stands on the map, as boxes the place names keep clear of: buttons, the line at the top, the card, the pin, the credit */
function standing(v) {
  const o = $('mapcv').getBoundingClientRect(), out = [[0, v.h - 30, 175, v.h]];
  for (const id of ['mapBack', 'mapMe', 'mapRead', 'pinCard']) {
    const el = $(id); if (id === 'pinCard' && (!pin || el.classList.contains('away'))) continue;
    const q = el.getBoundingClientRect(); if (q.width) out.push([q.left - o.left - 6, q.top - o.top - 6, q.right - o.left + 6, q.bottom - o.top + 6]);
  }
  if (pin) { const [x, y] = v.screenOf(pin.lon, pin.lat); out.push([x - 11, y - 33, x + 11, y + 3]); }
  return out;
}
/* the circle, the line and the pin */
function drawOverlay(g, v) {
  if (!me) return;
  const acc = ACC();
  const [x, y] = v.screenOf(me.lon, me.lat);
  const r = Math.max(9, me.sigmaKm * v.pxPerKm(me.lat));
  g.save();
  g.globalAlpha = 0.1; g.fillStyle = acc; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.globalAlpha = 1; g.strokeStyle = acc; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
  if (pin) {
    const [px, py] = v.screenOf(pin.lon, pin.lat);
    // the line leaves the circle's edge, not its middle: the middle is not more you than the rest
    const L = Math.hypot(px - x, py - y);
    if (L > r + 4) {
      const ux = (px - x) / L, uy = (py - y) / L;
      g.strokeStyle = '#eceef0'; g.lineWidth = 1.6; g.setLineDash([6, 5]);
      g.beginPath(); g.moveTo(x + ux * r, y + uy * r); g.lineTo(px, py); g.stroke(); g.setLineDash([]);
    }
    // the pin: a head on a short stem, its point on the spot
    g.fillStyle = '#eceef0'; g.strokeStyle = '#08090b'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - 16); g.stroke();
    g.fillRect(px - 0.9, py - 16, 1.8, 16);
    g.beginPath(); g.arc(px, py - 22, 7.5, 0, 7); g.fill(); g.stroke();
    g.fillStyle = acc; g.beginPath(); g.arc(px, py - 22, 3, 0, 7); g.fill();
  }
  g.restore();
}

function setPin(lat, lon) {
  pin = { lat, lon };
  ctx.onPin && ctx.onPin(pin);
  view.request(); card();
}

function card() {
  const el = $('pinCard'), P = ctx.places;
  const { km, brg } = gc(me.lat, me.lon, pin.lat, pin.lon);
  const inside = km <= me.sigmaKm;
  let name = null;
  if (P) {
    const near = nearestPlace(P, pin.lat, pin.lon, 3, 3);
    if (near) name = getLang() === 'th' ? P.th(near.i) : P.en(near.i);
    else { const tw = nearestPlace(P, pin.lat, pin.lon, 1, 40); if (tw) name = t('nearPlace', { n: getLang() === 'th' ? P.th(tw.i) : P.en(tw.i), d: dist(tw.km) }); }
  }
  name = name || `${pin.lat.toFixed(3)}°, ${pin.lon.toFixed(3)}°`;
  el.innerHTML = `<div class="arrowdial" id="pinDial"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 19 20.5 12 16.5 5 20.5Z"/></svg><small id="pinPm"></small></div>
    <div class="mc-t"><div class="nm">${esc(name)}</div>
      <div class="d">${inside ? esc(t('alreadyThere')) : esc(t('pinDir', { b: Math.round(brg), dir: dirName(brg) }))}</div>
      <div class="d" id="pinCmp"></div></div>
    <div class="big">${inside ? `<small>${esc(t('within'))}</small> ${esc(dist(me.sigmaKm))}` : esc(dist(km))}<small class="pm">${inside ? '' : `±${esc(dist(me.sigmaKm))}`}</small></div>
    <button class="rb x" id="pinX" aria-label="${esc(t('removePin'))}" title="${esc(t('removePin'))}">${icon('close')}</button>`;
  el.className = 'mapcard' + (inside ? ' inside' : '');
  el.dataset.brg = brg;
  $('pinX').onclick = () => { pin = null; el.className = 'mapcard away'; view.request(); };
  turnArrow();
}

/* the arrow: true bearing minus where the phone points; north up without a compass */
function turnArrow() {
  const el = $('pinCard'); if (!pin || !el.dataset.brg) return;
  const brg = +el.dataset.brg, rd = compass.reading(me.lat, me.lon);
  const dial = $('pinDial'), svg = dial.querySelector('svg');
  const rot = rd ? brg - rd.deg : brg;
  svg.style.transform = `rotate(${rot}deg)`;
  dial.classList.toggle('north', !rd);
  $('pinPm').textContent = rd ? `±${Math.round(rd.pm)}°` : t('nShort');
  const c = $('pinCmp');
  if (rd) c.textContent = rd.source === 'stars' ? t('compassFix') : t('compassRaw');
  else if (compass.canAsk) { c.innerHTML = `<button class="linkbtn" id="pinAsk">${esc(t('compassAsk'))}</button>`; $('pinAsk').onclick = async () => { await compass.ask(); compass.start(); }; }
  else c.textContent = t('compassNone');
}

/* the demo drops a pin on the nearest town 5–40 km away, as a tap would */
export function demoPin() {
  if (!me || !view) return;
  const P = ctx.places;
  let best = null;
  if (P) for (let i = 0; i < P.n; i++) {
    if (P.type[i] > 1) continue;
    const { km } = gc(me.lat, me.lon, P.lat[i], P.lon[i]);
    if (km > 5 && km < 40 && (!best || km < best.km)) best = { i, km };
  }
  if (best) {
    setPin(P.lat[best.i], P.lon[best.i]);
    view.fitKm((me.lon + pin.lon) / 2, (me.lat + pin.lat) / 2, best.km * 0.75);
  }
}
export const mapOpen = () => document.body.dataset.screen === 'map';
