/* The method view: opened from "ดูวิธีคิด" on an answer, for that exact
   picture. It never plays by itself: the user picks the film or the steps.
   Closing returns to the answer as it was. */
import { t, getLang } from './i18n.js';
import { $, esc, icon, calm } from './ui.js';
import { Film } from './film.js';
import { loadWorld } from './world.js';
import { loadMap, MapView } from './map.js';

let world = null, mapData = null;
const assets = () => Promise.all([
  world || loadWorld('data/world.bin').then(w => (world = w)).catch(() => null),
  mapData || loadMap('data/map_th.bin').then(m => (mapData = m)).catch(() => null),
]);

/* ctx: {frame, places, onClose} */
export function openMethod(trace, ctx = {}) {
  const root = $('filmRoot');
  root.className = 'method open';
  root.innerHTML = `<canvas class="mposter" aria-hidden="true"></canvas><div class="mchoose">
      <button class="rb mclose" data-x aria-label="${esc(t('close'))}" title="${esc(t('close'))}">${icon('close')}</button>
      <div class="mhead"><div class="k">${esc(t('method'))}</div><h2>${esc(t('methodFor'))}</h2>
        ${trace.simulated ? `<span class="tag">${esc(t('simulatedLong'))}</span>` : ''}</div>
      <button class="mpick main" data-film>${icon('film')}<span><b>${esc(t('film'))}</b><small>${esc(t('filmSub'))}</small></span></button>
      <button class="mpick" data-steps ${ctx.stepsReady === false ? 'hidden' : ''}>${icon('steps')}<span><b>${esc(t('steps'))}</b><small>${esc(t('stepsSub'))}</small></span></button>
    </div>`;
  const close = () => { stop(); root.className = 'method'; root.innerHTML = ''; ctx.onClose && ctx.onClose(); };
  root.querySelector('[data-x]').onclick = close;
  root.querySelector('[data-film]').onclick = () => playFilm(trace, ctx, close);
  const sb = root.querySelector('[data-steps]');
  if (sb) sb.onclick = async () => { const m = await import('./steps.js'); m.openSteps(trace, ctx, close); };
  root.querySelector('[data-film]').focus();
  poster(root, trace, ctx);
}
/* behind the choice: a moment of this picture's own film (its dome, the Earth and the line overhead;
   without a tilt the locked triangle; with no match the peaks), drifting into place once */
async function poster(root, trace, ctx) {
  const cv = root.querySelector('.mposter'), h = Math.round(root.querySelector('.mhead').getBoundingClientRect().top) - 6;
  if (h < 160) { cv.remove(); return; }
  cv.style.height = h + 'px';
  const f = await makeFilm(cv, trace, ctx, { h, bare: true, calm: false });
  if (!cv.isConnected) return;
  const end = !f.ok ? 20 : f.tilt ? 46.6 : 41, len = calm() ? 0 : 2600, t0 = performance.now();
  const step = now => {
    if (!cv.isConnected) return;
    const x = len ? Math.min(1, (now - t0) / len) : 1;
    f.seek(end - 1.6 * (1 - x) ** 3); cv.classList.add('on');
    if (x < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

let raf = 0, film = null;
function safeTop() {
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;height:env(safe-area-inset-top,0px);width:1px;visibility:hidden';
  document.body.append(d); const h = d.offsetHeight; d.remove(); return h;
}
function stop() { cancelAnimationFrame(raf); raf = 0; film = null; }

async function prep(trace, ctx, opts) {
  await assets();
  const w = opts.w || innerWidth, h = opts.h || innerHeight, dpr = opts.dpr || Math.min(devicePixelRatio || 1, 2);
  let map = null;
  if (mapData && trace.session?.final) {
    const cv = document.createElement('canvas');
    const view = new MapView(cv, mapData, ctx.places || null, { interactive: false, size: { w, h, dpr }, lang: getLang(), lite: true });
    map = { cv, view };
  }
  return { w, h, dpr, map };
}
/* the film: one unbroken shot */
export async function makeFilm(canvas, trace, ctx, opts = {}) {
  const { w, h, dpr, map } = await prep(trace, ctx, opts);
  const f = new Film(canvas, trace, ctx.frame || null, { calm: opts.calm ?? calm(), world, map, top: opts.top ?? 0, step: !!opts.step, bare: !!opts.bare });
  f.resize(w, h, dpr);
  return f;
}
/* The demo plays the film on its own (the judge tapped "the whole story");
   it closes itself at the end and resolves. */
let closer = null;
export function playAlone(trace, ctx = {}) {
  return new Promise(res => {
    const root = $('filmRoot');
    root.className = 'method open';
    const close = () => { stop(); root.className = 'method'; root.innerHTML = ''; closer = null; res(); };
    closer = close;
    playFilm(trace, ctx, close, { auto: true });
  });
}
export function closeAll() { if (closer) closer(); }

async function playFilm(trace, ctx, close, o = {}) {
  const root = $('filmRoot');
  root.innerHTML = `<canvas class="fcv"></canvas>
    <div class="fctl">
      <button class="rb" data-x aria-label="${esc(t('close'))}" title="${esc(t('close'))}">${icon('close')}</button>
    </div>
    <div class="fbar"><button class="rb" data-pp aria-label="${esc(t('pause'))}" title="${esc(t('pause'))}">${icon('pause')}</button><div class="fprog" role="slider" tabindex="0" aria-label="${esc(t('film'))}" aria-valuemin="0" aria-valuemax="100"></div></div>
    <div class="fend" hidden><button class="btn quiet" data-again>${icon('redo')}${esc(t('replay'))}</button><button class="btn primary" data-done>${esc(t('close'))}</button></div>`;
  const cv = root.querySelector('.fcv');
  film = await makeFilm(cv, trace, ctx, { top: safeTop() });
  const F = film;
  let t0 = performance.now(), paused = false, at = 0;
  const pp = root.querySelector('[data-pp]'), bar = root.querySelector('.fprog');
  // one piece per part of the film: they fill in turn; tap or drag to go to any moment
  bar.innerHTML = F.parts.map(q => `<span style="flex:${(q.b - q.a).toFixed(2)}"><i></i></span>`).join('');
  const fills = [...bar.querySelectorAll('i')], showBar = () => { F.parts.forEach((q, k) => { fills[k].style.width = `${100 * Math.max(0, Math.min(1, (at - q.a) / (q.b - q.a)))}%`; }); bar.setAttribute('aria-valuenow', String(Math.round(100 * at / F.duration))); };
  // If this device cannot keep up (5 of the last 30 frames missed their turn), draw
  // the film at a lower resolution, a step at a time: 2x, 1.5x, 1x. The shot is the same.
  let last = 0, gaps = [], lastDrop = 0;
  const keepUp = now => {
    if (last && now - last < 250) gaps.push(now - last); last = now;   // (a pause or a hidden tab is not a slow frame)
    if (gaps.length < 30) return;
    const slow = gaps.filter(x => x > 25).length; gaps = [];
    if (slow >= 5 && F.dpr > 1 && now - lastDrop > 1000) { lastDrop = now; F.resize(F.w, F.h, Math.max(1, F.dpr - 0.5)); }
  };
  const tick = now => {
    if (film !== F) return;
    if (!paused) { at = (now - t0) / 1000; keepUp(now); }
    F.seek(at); showBar();
    if (at >= F.duration) { if (o.auto) setTimeout(() => film === F && close(), 1200); else root.querySelector('.fend').hidden = false; return; }
    raf = requestAnimationFrame(tick);
  };
  pp.onclick = () => {
    paused = !paused; if (!paused) t0 = performance.now() - at * 1000; else cancelAnimationFrame(raf);
    pp.innerHTML = icon(paused ? 'play' : 'pause'); pp.setAttribute('aria-label', t(paused ? 'play' : 'pause'));
    if (!paused) raf = requestAnimationFrame(tick);
  };
  const go = to => {
    at = Math.max(0, Math.min(F.duration - 0.05, to)); t0 = performance.now() - at * 1000; root.querySelector('.fend').hidden = true;
    F.seek(at); showBar(); if (!paused) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
  };
  const scrub = e => { const q = bar.getBoundingClientRect(); go((e.clientX - q.left) / q.width * F.duration); };
  bar.addEventListener('pointerdown', e => { bar.setPointerCapture(e.pointerId); scrub(e); });
  bar.addEventListener('pointermove', e => { if (bar.hasPointerCapture(e.pointerId)) scrub(e); });
  bar.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 3 : e.key === 'ArrowLeft' ? -3 : 0; if (d) { e.preventDefault(); go(at + d); } });
  root.querySelector('[data-x]').onclick = close; root.querySelector('[data-done]').onclick = close;
  root.querySelector('[data-again]').onclick = () => { root.querySelector('.fend').hidden = true; t0 = performance.now(); at = 0; paused = false; raf = requestAnimationFrame(tick); };
  window.__film = F;    // the video script seeks this frame by frame
  raf = requestAnimationFrame(tick);
}
