/* Small UI helpers: line icons, the app's own pop-up, toasts, pull-up sheets. */
import { t, getLang } from './i18n.js';

export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* 24 x 24 line icons, 1.7 stroke, round ends */
const P = {
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
  more: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  map: '<path d="M9 4.5l-5 2v13l5-2 6 2 5-2v-13l-5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  steps: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 5.5h1.5v2M4 11.5h2l-2 2h2M4 17h2v2H4"/>',
  north: '<path d="M12 3l4 10h-8z"/><path d="M8 13l4 8 4-8"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0113 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.2"/>',
  bookmark: '<path d="M7 4h10v16l-5-4-5 4z"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
  redo: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5z"/>',
  calc: '<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8 7.5h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
  chart: '<path d="M4 19.5h16"/><path d="M6.5 16v-4M10.5 16V8M14.5 16v-6M18.5 16V5"/>',
  film: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M10 9.5v5l4.5-2.5z"/>',
  angle: '<path d="M4 19h16M4 19L17 7"/><path d="M11 19a7 7 0 00-2-4.8"/>',
  aim: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  lang: '<path d="M4 6h9M8.5 4v2M6 6c0 4 3 7 6.5 8M11 6c0 3-2.5 7-6 9"/><path d="M13 20l3.5-8 3.5 8M14.2 17.5h4.6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  dot3: '<circle cx="12" cy="5.5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="18.5" r="1.2"/>',
  arrow: '<path d="M12 3l6.5 17-6.5-4-6.5 4z"/>',
};
export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ''}</svg>`;
}
export function fillIcons(root = document) { root.querySelectorAll('[data-icon]').forEach(el => { el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)); el.removeAttribute('data-icon'); }); }

/* toast: one short line that goes by itself */
let toastT = 0;
export function toast(text) {
  const el = $('toast'); el.textContent = text; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2200);
}

/* the app's own pop-up. buttons: [[label, onClick?, kind?]] */
export function dialog({ title, text, body, buttons = [[t('close')]], kind = '' }) {
  const root = $('modal');
  root.innerHTML = `<div class="mbox ${kind}" role="dialog" aria-modal="true" aria-labelledby="mTitle"><h2 id="mTitle">${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<div class="mbody"></div><div class="mbtns"></div></div>`;
  if (body) root.querySelector('.mbody').append(body);
  const bt = root.querySelector('.mbtns');
  return new Promise(done => {
    buttons.forEach(([label, fn, k], i) => {
      const b = document.createElement('button'); b.className = 'btn ' + (k || (i === buttons.length - 1 ? 'primary' : 'quiet')); b.textContent = label;
      b.onclick = () => { root.classList.remove('open'); root.innerHTML = ''; fn && fn(); done(i); };
      bt.append(b);
    });
    root.classList.add('open');
    bt.lastElementChild?.focus();
  });
}
export async function ask(title, text, verb) { return (await dialog({ title, text, buttons: [[t('close')], [verb, null, 'danger']] })) === 1; }

/* A sheet you pull up. snaps() gives the visible heights in px, smallest
   first. A drag snaps to the nearest; a tap on the grab area steps up. */
export function pullSheet(el, snaps, onSnap) {
  const grab = el.querySelector('.grab-area') || el;
  let y0 = 0, h0 = 0, dragging = false, idx = -1;
  const vis = () => (idx < 0 ? 0 : Math.min(snaps()[idx], el.offsetHeight));
  const set = (h, anim) => {
    el.style.transition = anim && !calm() ? 'transform .45s var(--spring)' : 'none';
    el.style.transform = h <= 0 ? 'translateY(calc(100% + 24px))' : `translateY(${Math.max(0, el.offsetHeight - h)}px)`;
  };
  const go = (i, anim = true) => { idx = i; set(vis(), anim); el.dataset.snap = String(i); onSnap && onSnap(i); };
  grab.addEventListener('pointerdown', e => {
    if (idx < 0 || e.target.closest('button, input, select, a, label')) return;
    dragging = true; y0 = e.clientY; h0 = vis(); grab.setPointerCapture(e.pointerId);
  });
  grab.addEventListener('pointermove', e => { if (dragging) set(Math.max(40, h0 + y0 - e.clientY), false); });
  const up = e => {
    if (!dragging) return; dragging = false;
    const dy = y0 - e.clientY, S = snaps();
    if (Math.abs(dy) < 6) { go((idx + 1) % S.length); return; }
    const h = h0 + dy;
    let best = 0; S.forEach((v, i) => { if (Math.abs(v - h) < Math.abs(S[best] - h)) best = i; });
    go(best);
  };
  grab.addEventListener('pointerup', up); grab.addEventListener('pointercancel', up);
  addEventListener('resize', () => set(vis(), false));
  return { show: (i = 0, anim = true) => go(i, anim), hide: (anim = true) => { idx = -1; set(0, anim); el.dataset.snap = '-1'; onSnap && onSnap(-1); },
    get index() { return idx; }, refresh: () => set(vis(), false) };
}

/* numbers for people */
export function dist(km) {
  const th = getLang() === 'th';
  if (km < 1) return `${Math.max(10, Math.round(km * 1000 / 10) * 10)} ${th ? 'ม.' : 'm'}`;
  if (km < 10) return `${km.toFixed(1)} ${th ? 'กม.' : 'km'}`;
  return `${Math.round(km).toLocaleString('en-US')} ${th ? 'กม.' : 'km'}`;
}
export function dirName(deg) {
  const k = ['dirN', 'dirNE', 'dirE', 'dirSE', 'dirS', 'dirSW', 'dirW', 'dirNW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  return t(k);
}
export function latlon(lat, lon, dp = 4) {
  return [`${Math.abs(lat).toFixed(dp)}° ${lat >= 0 ? 'N' : 'S'}`, `${Math.abs(lon).toFixed(dp)}° ${lon >= 0 ? 'E' : 'W'}`];
}
