/* The method view: opened from "ดูวิธีคิด" on an answer, for that exact
   picture. It never plays by itself: the user picks the film or the steps.
   Closing returns to the answer as it was. */
import { t, getLang } from './i18n.js';
import { $, esc, icon, calm } from './ui.js';
import { Film } from './film.js';
import { Scenes } from './scenes.js';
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
  root.innerHTML = `<div class="mchoose">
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
  const f = new Film(canvas, trace, ctx.frame || null, { calm: opts.calm ?? calm(), world, map, top: opts.top ?? 0 });
  f.resize(w, h, dpr);
  return f;
}
/* the step view's scenes */
export async function makeScenes(canvas, trace, ctx, opts = {}) {
  const { w, h, dpr, map } = await prep(trace, ctx, opts);
  try { await document.fonts.load('900 40px Kanit'); } catch (e) { /* the fallback font still reads */ }
  const f = new Scenes(canvas, trace, ctx.frame || null, { style: opts.style || 'dome', calm: opts.calm ?? calm(), world, map, top: opts.top ?? 0 });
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
    <div class="fbar"><button class="rb" data-pp aria-label="${esc(t('pause'))}" title="${esc(t('pause'))}">${icon('pause')}</button><div class="fprog"><i></i></div></div>
    <div class="fend" hidden><button class="btn quiet" data-again>${icon('redo')}${esc(t('replay'))}</button><button class="btn primary" data-done>${esc(t('close'))}</button></div>`;
  const cv = root.querySelector('.fcv');
  film = await makeFilm(cv, trace, ctx, { top: safeTop() });
  const F = film;
  let t0 = performance.now(), paused = false, at = 0;
  const pp = root.querySelector('[data-pp]'), bar = root.querySelector('.fprog i');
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
    F.seek(at); bar.style.width = `${100 * Math.min(1, at / F.duration)}%`;
    if (at >= F.duration) { if (o.auto) setTimeout(() => film === F && close(), 1200); else root.querySelector('.fend').hidden = false; return; }
    raf = requestAnimationFrame(tick);
  };
  pp.onclick = () => {
    paused = !paused; if (!paused) t0 = performance.now() - at * 1000; else cancelAnimationFrame(raf);
    pp.innerHTML = icon(paused ? 'play' : 'pause'); pp.setAttribute('aria-label', t(paused ? 'play' : 'pause'));
    if (!paused) raf = requestAnimationFrame(tick);
  };
  root.querySelector('[data-x]').onclick = close; root.querySelector('[data-done]').onclick = close;
  root.querySelector('[data-again]').onclick = () => { root.querySelector('.fend').hidden = true; t0 = performance.now(); at = 0; paused = false; raf = requestAnimationFrame(tick); };
  window.__film = F;    // the video script seeks this frame by frame
  raf = requestAnimationFrame(tick);
}
