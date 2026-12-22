/* Star Nav: shoot, answer, map. One continuous space: the live sky fills the
   screen, the shot becomes the photo, the photo's stars light up, the answer
   rises over it, and (later) the sky becomes the map. */
import { showPole } from './pole.js';
import { t, setLang, getLang, applyStrings } from './i18n.js';
import { $, esc, calm, icon, fillIcons, toast, dialog, ask, pullSheet, dist, dirName, latlon } from './ui.js';
import { readExif, upFromAppleAccel, orientUp } from './exif.js';
import { Sky, topEdgeAltitude } from './camera.js';
import { upFromOrientation, axisAltitude } from './locate.js';
import { renderHand } from './handview.js';
import { circlesOf } from './hand.js';
import { mountGlobe } from './cop.js';
import { loadPlaces, nearestPlace, gc } from './map.js';
import * as store from './store.js';
import * as compass from './compass.js';

/* What is built so far. The method view, the demo and the map switch on in
   later commits; until then the answer screen works without them. */
export const FEATURES = { method: true, map: true, demo: true };

/* ------------------------------------------------------------ worker */
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let seq = 0; const pending = new Map();
worker.onmessage = e => {
  const m = e.data, p = pending.get(m.id); if (!p) return;
  if (m.type === 'progress') { p.onProgress && p.onProgress(m); return; }
  pending.delete(m.id);
  if (m.type === 'error') p.reject(Object.assign(new Error(m.message), { detail: m.stack })); else p.resolve(m);
};
export const call = (type, payload = {}, onProgress, transfer = []) => new Promise((resolve, reject) => {
  const id = ++seq; pending.set(id, { resolve, reject, onProgress }); worker.postMessage({ id, type, ...payload }, transfer);
});

/* ------------------------------------------------------------ settings */
const S = Object.assign({ P: 1010, T: 25, dut1: null, dov: true, red: false }, JSON.parse(localStorage.getItem('starnav.settings') || '{}'));
const saveS = () => localStorage.setItem('starnav.settings', JSON.stringify(S));
const weather = () => ({ P: S.P, T: S.T });
const applyRed = () => document.documentElement.classList.toggle('red', !!S.red);

/* ------------------------------------------------------------ state */
const app = {
  screen: 'sky', ready: false, busy: false,
  frame: null,          // the picture on screen: a canvas at solve resolution
  matches: null,        // matched stars (image px) for the lights
  answer: null,         // what the answer sheet shows
  trace: null,          // the solver's record, for the method view
  photo: null,          // an opened photo: {w, h, time, up, ...}
  dirs: [false, false, false, false],   // N E S W covered by camera shots
  shots: 0, places: null, starList: [], info: null,
};
const setScreen = s => { app.screen = s; document.body.dataset.screen = s; syncSky(); };
/* a photo is open (no live camera): the way back to the camera takes the shutter's place, and the result can be seen again */
function syncSky() {
  const photo = document.body.dataset.cam === 'photo';
  $('camBack').hidden = !photo; $('ansShow').hidden = !(photo && app.answer);
}
/* A test hook: a headless browser with a SIMULATED camera feed sets this, so
   every result from it is labelled simulated (star-nav-lab/shots/fakecam.cjs). */
const SIMFEED = !!window.__starnavSimFeed;
const phoneTzH = () => -new Date().getTimezoneOffset() / 60;

/* ------------------------------------------------------------ status chip */
function status(key, vars, sub = '', accent = false) {
  $('stText').textContent = t(key, vars); $('stText').dataset.t = key;
  if (SIMFEED && key === 'stReady') { key = 'stSimFeed'; accent = true; $('stText').textContent = t(key); }
  $('stSub').textContent = sub; $('read').classList.toggle('sim', accent);
  document.body.dataset.state = key;
}

/* ------------------------------------------------------------ the world: cover mapping */
const dpr = () => Math.min(devicePixelRatio || 1, 3);
function cover(w, h) {
  const W = innerWidth, H = innerHeight, s = Math.max(W / w, H / h);
  return { s, ox: (W - w * s) / 2, oy: (H - h * s) / 2, W, H };
}
function sizeCanvas(cv) {
  const d = dpr(), W = innerWidth, H = innerHeight;
  if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return g;
}
function drawFrame() {
  const cv = $('photo'), g = sizeCanvas(cv);
  g.clearRect(0, 0, innerWidth, innerHeight);
  if (!app.frame) { cv.classList.remove('on'); return; }
  const c = cover(app.frame.width, app.frame.height);
  g.drawImage(app.frame, c.ox, c.oy, app.frame.width * c.s, app.frame.height * c.s);
  cv.classList.add('on');
}
function setFrame(canvas) { app.frame = canvas; if (canvas) $('empty').hidden = true; drawFrame(); }

/* the stacked camera frames as a picture: stretched so stars show */
function lumToCanvas(lum, w, h, fixed = null) {
  const sample = []; for (let i = 0; i < lum.length; i += 97) sample.push(lum[i]);
  sample.sort((a, b) => a - b);
  const lo = fixed ? fixed[0] : sample[Math.floor(sample.length * 0.85)], hi = fixed ? fixed[1] : Math.max(lo + 4, sample[Math.floor(sample.length * 0.999)]);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let i = 0, j = 0; i < lum.length; i++, j += 4) {
    const v = Math.max(0, Math.min(1, (lum[i] - lo) / (hi - lo)));
    const c = Math.round(255 * Math.sqrt(v)); d[j] = c; d[j + 1] = c; d[j + 2] = c; d[j + 3] = 255;
  }
  g.putImageData(im, 0, 0); return cv;
}

/* ------------------------------------------------------------ the lights: matched stars ring in, under 1 s */
let lightsAnim = 0, lightsT0 = 0;
function drawLights(now) {
  const cv = $('lights'), g = sizeCanvas(cv);
  g.clearRect(0, 0, innerWidth, innerHeight);
  if (!app.matches || !app.frame) return false;
  const c = cover(app.frame.width, app.frame.height);
  const el = calm() ? 1e9 : now - lightsT0;
  const ms = app.matches, n = ms.length;
  const order = ms.map((m, i) => i).sort((a, b) => ms[a].mag - ms[b].mag);
  const named = order.filter(i => ms[i].confirmed && ms[i].proper).slice(0, 10);
  const acc = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#ffb020';
  let busy = false;
  order.forEach((i, rank) => {
    const m = ms[i], x = c.ox + m.x * c.s, y = c.oy + m.y * c.s;
    const k = Math.max(0, Math.min(1, (el - 450 * rank / Math.max(1, n)) / 300));
    if (k < 1) busy = true; if (k <= 0) return;
    const e = 1 - (1 - k) ** 3, hero = named.includes(i), r = (hero ? 7 : 4.5) + 16 * (1 - e);
    g.globalAlpha = e * (hero ? 1 : m.confirmed ? 0.5 : 0.25);      // the named stars lead, the rest stay quiet
    g.strokeStyle = hero ? acc : '#eceef0'; g.lineWidth = hero ? 1.8 : 1;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
  });
  // the names, brightest first: each takes the first free side of its star; one with no room is left out (it is in the list below)
  const kl = Math.max(0, Math.min(1, (el - 550) / 250)); if (kl < 1) busy = true;
  g.globalAlpha = kl; g.font = '500 14px Anuphan, system-ui, sans-serif'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  // what stands over the picture, in the picture's own place: on the answer screen it sits 16vh higher (.media in app.css)
  const up = document.body.dataset.screen === 'answer' ? innerHeight * 0.16 : 0, back = $('ansBack').getBoundingClientRect();
  const taken = [[0, 0, innerWidth, up + 4], [0, 0, Math.max(76, back.right + 8), Math.max(76, back.bottom + 8) + up],
    [0, innerHeight - $('sheet').querySelector('.grab-area').offsetHeight - 16 - safeBottom() + up, innerWidth, innerHeight * 2]];      // above the screen, the back button's corner, the sheet at its first stop
  for (const i of named) { const m = ms[i], x = c.ox + m.x * c.s, y = c.oy + m.y * c.s; taken.push([x - 8, y - 8, x + 8, y + 8]); }
  for (const i of named) {
    const m = ms[i], sx = c.ox + m.x * c.s, sy = c.oy + m.y * c.s, w = g.measureText(m.name).width;
    for (const [x, y] of [[sx + 13, sy], [sx - 13 - w, sy], [sx - w / 2, sy - 19], [sx - w / 2, sy + 19]]) {
      const q = [x - 3, y - 9, x + w + 3, y + 9];
      if (q[0] < 6 || q[2] > innerWidth - 6 || taken.some(b => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1])) continue;
      taken.push(q); g.strokeStyle = '#08090b'; g.lineWidth = 4; g.strokeText(m.name, x, y); g.fillStyle = '#eceef0'; g.fillText(m.name, x, y); break;
    }
  }
  g.globalAlpha = 1;
  return busy;
}
function lightUp(matches) {
  app.matches = matches; lightsT0 = performance.now(); cancelAnimationFrame(lightsAnim);
  const step = now => { if (drawLights(now)) lightsAnim = requestAnimationFrame(step); };
  lightsAnim = requestAnimationFrame(step);
}
addEventListener('resize', () => { drawFrame(); drawLights(performance.now() + 1e6); renderTape(); });

/* ------------------------------------------------------------ camera */
const sky = new Sky($('video'));
// whenever the no-camera screen comes up, the stars around the pole come up behind it
new MutationObserver(() => { if (!$('empty').hidden) showPole($('empty'), $('empty').querySelector('svg.big')); }).observe($('empty'), { attributes: true, attributeFilter: ['hidden'] });
async function startCamera() {
  try {
    await sky.startVideo();
    $('empty').hidden = true; $('video').hidden = false; document.body.dataset.cam = 'on'; $('shutter').disabled = false;
    sky.listen();
    return true;
  } catch (e) {
    $('video').hidden = true; $('shutter').disabled = true; document.body.dataset.cam = app.frame && app.photo ? 'photo' : 'off';
    if (!app.frame) $('empty').hidden = false;
    syncSky();
    if (app.ready) status('stNoCam');
    return false;
  }
}
let motionAsked = false, motionOk = false;
async function shoot() {
  if (app.busy) return;
  if (!motionAsked) {
    motionAsked = true; motionOk = await sky.askMotion();   // without it the answer says why there is no position
  }
  if (!sky.stream && !(await startCamera())) return;
  app.busy = true;
  const btn = $('shutter'), ring = btn.querySelector('.prog circle'), secs = 3;
  btn.classList.add('busy'); btn.disabled = true;
  try {
    status('stHold');
    const shot = await sky.shoot(secs, left => {
      $('shutN').textContent = Math.ceil(left) || '';
      ring.style.strokeDashoffset = String(260 * left / secs);
    });
    $('shutN').textContent = ''; ring.style.strokeDashoffset = '260';
    // the photo becomes the sky
    setFrame(lumToCanvas(shot.lum, shot.w, shot.h)); clearLights();
    status('stSolving');
    const res = await call('photo', { lum: shot.lum.buffer, w: shot.w, h: shot.h, utcMs: shot.utcMs, upDev: shot.upDev, upSource: shot.upSource,
      weather: weather(), dut1: S.dut1, budgetMs: 750, trace: true, kind: 'camera' }, null, [shot.lum.buffer]);
    solved(res, { source: 'camera', utcMs: shot.utcMs, tzH: phoneTzH(), simulated: SIMFEED, noUp: !shot.upDev, heading: shot.heading });
  } catch (e) { fail(e); }
  finally { app.busy = false; btn.classList.remove('busy'); btn.disabled = false; $('shutN').textContent = ''; }
}
$('shutter').addEventListener('click', shoot);
$('emptyRetry').addEventListener('click', async () => { if (await startCamera()) { $('shutter').disabled = false; status('stReady'); } });

/* live readout: how high the camera points and where it faces */
function renderTape(altDeg) {
  const el = $('tape');
  if (!el.children.length) {
    let h = '';
    for (let a = 0; a <= 90; a += 10) h += `<i style="top:${(1 - a / 90) * 100}%;width:${a % 30 ? 8 : 14}px"></i>${a % 30 ? '' : `<span style="top:${(1 - a / 90) * 100}%">${a}</span>`}`;
    el.innerHTML = h + '<b class="now"></b><b class="nowl"></b>';
  }
  const on = altDeg != null && app.screen === 'sky';
  el.querySelector('.now').hidden = !on; el.querySelector('.nowl').hidden = !on;
  if (!on) return;
  const a = Math.max(0, Math.min(90, altDeg)), top = `${(1 - a / 90) * 100}%`;
  el.querySelector('.now').style.top = top; const l = el.querySelector('.nowl'); l.style.top = top; l.textContent = Math.round(altDeg) + '°';
}
setInterval(() => {
  if (!app.ready || app.busy || app.screen !== 'sky' || !sky.stream) return;
  const o = sky.orient;
  if (!o) { renderTape(null); return; }
  const alt = axisAltitude(upFromOrientation(o.beta, o.gamma)) * 180 / Math.PI;
  renderTape(alt);
  const parts = [t('tilt', { a: Math.round(alt) })];
  if (o.heading != null) parts.push(t('facing', { d: dirName(o.heading) }));
  status('stReady', null, parts.join(' · '));
}, 200);

/* the four directions: shots taken round the sky */
function renderPips(pop = -1) {
  $('pips').innerHTML = ['pipN', 'pipE', 'pipS', 'pipW'].map((k, i) => `<em class="${app.dirs[i] ? 'on' : ''} ${i === pop ? 'pop' : ''}">${t(k)}</em>`).join('');
  const left = app.dirs.filter(x => !x).length;
  if (!app.shots) { $('guideText').textContent = t('aimHint'); $('guideSub').textContent = t('aimSub'); }
  else if (left) { $('guideText').textContent = t('aimNext'); $('guideSub').textContent = t('aimLeft', { n: left }); }
  else { $('guideText').textContent = t('aimDone'); $('guideSub').textContent = ''; }
}
const quadrant = az => Math.round((((az % 360) + 360) % 360) / 90) % 4;

/* ------------------------------------------------------------ answer sheet */
const sheet = pullSheet($('sheet'), () => [$('sheet').querySelector('.grab-area').offsetHeight + 8 + safeBottom(), innerHeight * 0.92]);
const tools = pullSheet($('toolsSheet'), () => [Math.min(innerHeight * 0.8, $('toolsSheet').scrollHeight)], i => { if (i < 0 && app.screen === 'tools') setScreen(app.prev || 'sky'); });
const sbProbe = Object.assign(document.createElement('div'), { style: 'position:fixed;bottom:0;height:env(safe-area-inset-bottom,0px);width:1px;visibility:hidden;pointer-events:none' });
document.body.append(sbProbe);
function safeBottom() { return sbProbe.offsetHeight; }
function clearLights() { app.matches = null; drawLights(0); }

/* the best-known town (most people) within km of a point */
function biggestNear(P, lat, lon, km) {
  let best = -1; const span = Math.ceil(km / 11), cx = Math.floor(lon * 10), cy = Math.floor(lat * 10);
  for (let dx = -span; dx <= span; dx++) for (let dy = -span; dy <= span; dy++) {
    for (const i of P.cell.get((cx + dx) * 4000 + (cy + dy)) || []) {
      if (P.type[i] > 1 || gc(lat, lon, P.lat[i], P.lon[i]).km > km) continue;
      if (best < 0 || P.type[i] < P.type[best] || (P.type[i] === P.type[best] && P.pop[i] > P.pop[best])) best = i;
    }
  }
  return best;
}

/* a place, in words, honest about the error */
function describe(lat, lon, sig) {
  const P = app.places;
  if (!P) return { kind: 'none' };
  if (!nearestPlace(P, lat, lon, 4, 40)) return { kind: 'outside' };
  const name = i => (getLang() === 'th' ? P.th(i) : P.en(i));
  const kindOf = i => t('placeKind')[P.type[i]];
  if (sig > 30) { const c = biggestNear(P, lat, lon, 30); return { kind: 'wide', centre: c >= 0 ? { name: name(c) } : null }; }
  const pick = sig <= 2 ? nearestPlace(P, lat, lon, 3, 12) : nearestPlace(P, lat, lon, 1, 60);
  if (!pick) return { kind: 'wide' };
  const back = gc(P.lat[pick.i], P.lon[pick.i], lat, lon);   // from the place to you
  const out = { kind: sig <= 2 ? 'near' : 'around', name: name(pick.i), placeKind: kindOf(pick.i), km: pick.km, brgFromPlace: back.brg, i: pick.i };
  if (P.type[pick.i] > 1) { const tw = nearestPlace(P, lat, lon, 1, 80); if (tw) out.town = { name: name(tw.i), km: tw.km, brg: tw.brg }; }
  return out;
}

const fmtLocal = (utcMs, tzH) => { const d = new Date(utcMs + tzH * 3600e3); return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)}`; };
const tzLabel = tzH => `UTC${tzH >= 0 ? '+' : '−'}${Math.abs(tzH)}`;
const toInput = (utcMs, tzH) => new Date(utcMs + tzH * 3600e3).toISOString().slice(0, 16);
const fromInput = (v, tzH) => { if (!v) return null; const [d, tm] = v.split('T'); const [Y, M, D] = d.split('-').map(Number); const [hh, mm] = tm.split(':').map(Number); return Date.UTC(Y, M - 1, D, hh, mm) - tzH * 3600e3; };

function timeBox(msg, utcMs, tzH) {
  return `<div class="timefix" id="timefix"><p>${esc(msg)}</p><div class="r">
    <input class="field" type="datetime-local" id="tfTime" value="${toInput(utcMs, tzH)}" aria-label="${esc(t('takenAt'))}" style="flex:1">
    <input class="field" type="number" id="tfTz" step="0.25" value="${tzH}" aria-label="${esc(t('tz'))}" style="width:76px">
    <button class="btn small primary" id="tfGo">${esc(t('useTime'))}</button></div></div>`;
}

function renderAnswer(a) {
  app.answer = a;
  const head = $('ansHead'), body = $('ansBody');
  const sim = a.simulated ? `<span class="tag">${esc(t('simulatedLong'))}</span>` : '';
  let h = '', b = '';
  const buttons = (primary) => {
    const btns = [];
    if (primary === 'map' && FEATURES.map) btns.push(`<button class="btn primary" id="aMap">${icon('map')}${esc(t('showMap'))}</button>`);
    if (primary === 'again') btns.push(`<button class="btn primary" id="aAgain">${icon('redo')}${esc(t('shootAgain'))}</button>`);
    if (FEATURES.method && app.trace && !['nostars', 'few', 'bright'].includes(a.kind)) btns.push(`<button class="btn ${btns.length ? 'quiet' : 'primary'}" id="aMethod">${icon('steps')}${esc(t('showMethod'))}</button>`);
    if (!btns.length) btns.push(`<button class="btn quiet" id="aBack2">${icon('back')}${esc(t('backToSky'))}</button>`);
    return `<div class="row2">${btns.join('')}</div>`;
  };
  if (a.kind === 'nostars' || a.kind === 'toofew' || a.kind === 'few' || a.kind === 'bright') {
    const n = a.points ?? a.detected;
    const title = { nostars: t('noStars'), toofew: t('tooFew', { n }), few: t('fewStars', { n }), bright: t('glare') }[a.kind];
    const text = { nostars: t('noStarsText'), toofew: t('tooFewText'), few: t('fewStarsText'), bright: t('glareText', { n }) }[a.kind];
    h = `${sim}<div class="place small">${esc(title)}</div><div class="rel warn">${esc(text)}</div>${buttons('again')}`;
  } else if (a.kind === 'notime') {
    h = `${sim}<div class="k">${esc(t('namedStars', { n: a.named.length }))}</div><div class="place small">${esc(t('noTimeTitle'))}</div>
      ${timeBox(t('timeMissing'), a.guessUtc, a.tzH)}`;
  } else if (a.kind === 'notilt') {
    h = `${sim}<div class="k">${esc(t('namedStars', { n: a.named.length }))}</div><div class="place small" id="ansPlace">${esc(t('noTiltTitle'))}</div>
      <div class="rel">${esc(t(a.noUp ? 'motionText' : 'noTiltText'))}</div>
      <div class="timefix"><p>${esc(t('tiltManual'))}</p><div class="r">
        <input class="field" id="tiltB" type="number" step="0.01" inputmode="decimal" placeholder="β" aria-label="β" style="flex:1">
        <input class="field" id="tiltG" type="number" step="0.01" inputmode="decimal" placeholder="γ" aria-label="γ" style="flex:1">
        <button class="btn small primary" id="tiltGo">${esc(t('findMe'))}</button></div></div>${buttons('none')}`;
  } else if (a.kind === 'polaris') {
    const p = a.polaris;
    h = `${sim}<div class="k">${esc(t('yourLat'))}</div><div class="place mono">${p.lat != null ? p.lat.toFixed(3) + '°' : `${p.min.toFixed(2)}° – ${p.max.toFixed(2)}°`}</div>
      <div class="rel">${esc(p.lat != null ? t('polarisLonNeed') : t('polarisOnly', { a: p.min.toFixed(2), b: p.max.toFixed(2) }))}</div>${buttons('none')}`;
  } else {
    // a position
    const d = describe(a.lat, a.lon, a.sigmaKm);
    const [la, lo] = latlon(a.lat, a.lon);
    let k, place, rel = '';
    if (d.kind === 'near' || d.kind === 'around') {
      k = t(d.kind === 'near' ? 'nearYou' : 'around'); place = d.name;
      rel = d.km < 0.3 ? t('placeHere', { k: d.placeKind }) : t('placeAway', { k: d.placeKind, d: dist(d.km), dir: dirName(d.brgFromPlace) });
      if (d.town) rel += `<br>${esc(t('nearestTown', { n: d.town.name, d: dist(d.town.km) }))}`;
    } else if (d.kind === 'outside') { k = ''; place = t('outside'); rel = esc(t('outsideSub')); }
    else if (d.kind === 'wide') { k = ''; place = t('tooWide'); rel = esc(t('tooWideSub')) + (d.centre ? `<br>${esc(t('centreNear', { n: d.centre.name }))}` : ''); }
    else { k = ''; place = t('yourPos'); }
    const one = !a.turned && a.kind === 'shot';
    h = `${sim}${k ? `<div class="k">${esc(k)}</div>` : ''}<div class="place ${d.kind === 'wide' || d.kind === 'outside' || d.kind === 'none' ? 'small' : ''}" id="ansPlace">${esc(place)}</div>
      ${rel ? `<div class="rel">${d.kind === 'near' || d.kind === 'around' ? rel.replace(/^[^<]*/, s => esc(s)) : rel}</div>` : ''}
      <div class="coord mono"><span>${la}</span><span>${lo}</span></div>
      <div class="err">${icon('aim')}<span>${esc(t('errLine', { d: dist(a.sigmaKm) }))}</span></div>
      ${a.timeWrong != null ? timeBox(t('timeWrong', { a: a.timeWrong.toFixed(0) }), a.utcMs, a.tzH) : ''}
      ${one ? `<button class="advice" id="aMore"><div class="pips">${['pipN', 'pipE', 'pipS', 'pipW'].map((q, i) => `<em class="${app.dirs[i] ? 'on' : ''}">${t(q)}</em>`).join('')}</div><span>${esc(t('errOneShot', { d: dist(a.sigmaKm), n: app.dirs.filter(x => !x).length || 1 }))}</span></button>` : ''}
      ${a.kind === 'photo' && !a.turned ? `<div class="advice"><span>${esc(t('errOnePhoto', { d: dist(a.sigmaKm) }))}</span></div>` : ''}
      ${a.mirror ? `<div class="advice"><span>${esc(t('mirror', { p: a.mirror }))}</span></div>` : ''}
      ${a.kind === 'angles' && a.cop ? `<h3 class="sub">${esc(t('copTitle'))}</h3><div class="copbox" id="ansGlobe"></div>` : ''}
      ${buttons('map')}`;
  }
  // details
  const facts = [];
  if (a.shots) facts.push([t('shotsUsed'), t('fromShots', { n: a.shots, m: a.used ?? a.named?.length ?? 0 })]);
  if (a.named && a.named.length) facts.push([t('named'), `<div class="names">${a.named.slice(0, 16).map(n => `<i>${esc(n)}</i>`).join('')}</div>`, true]);
  if (a.utcMs && a.kind !== 'notime') facts.push([t('takenAt'), `${fmtLocal(a.utcMs, a.tzH)} <span class="mono" style="color:var(--dim)">${tzLabel(a.tzH)}</span>`, true]);
  if (a.dov !== undefined && a.lat != null) facts.push([t('gravity'), a.dov ? dist(Math.hypot(a.dov.xi, a.dov.eta) * 0.03087) : t('gravityOff')]);
  b = `<div class="facts">${facts.map(([k, v, raw]) => `<div class="fact"><span>${esc(k)}</span><b>${raw ? v : esc(v)}</b></div>`).join('')}</div>
    <div class="actions">${a.lat != null && !a.simulated ? `<button class="btn small quiet" id="aSave">${icon('bookmark')}${esc(t('save'))}</button>` : ''}
    <button class="btn small quiet" id="aNew">${icon('redo')}${esc(t('newSession'))}</button></div>`;
  head.innerHTML = h; body.innerHTML = b;
  if ($('ansGlobe')) { const c = circlesOf(a.cop); mountGlobe($('ansGlobe'), { circles: c.circles, fix: { lat: a.lat, lon: a.lon }, sigmaKm: a.sigmaKm, note: t('copNoteAngles') }); }
  wireAnswer();
  setScreen('answer');
  sheet.show(0);
}
function wireAnswer() {
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
  on('aAgain', () => (document.body.dataset.cam === 'photo' ? backToCamera() : backToSky())); on('aBack2', backToSky); on('aMore', backToSky);
  on('aMap', () => openMap());
  on('aMethod', () => openMethod());
  on('aNew', startOver);
  on('aSave', saveCurrent);
  on('tfGo', () => {
    const tz = parseFloat($('tfTz').value), utc = fromInput($('tfTime').value, Number.isFinite(tz) ? tz : phoneTzH());
    if (utc == null) { $('tfTime').focus(); return; }
    if (app.photo) { app.photo.time = { utcMs: utc, tzH: Number.isFinite(tz) ? tz : phoneTzH(), source: 'typed' }; solvePhoto(); }
  });
  on('tiltGo', () => {
    const b = parseFloat($('tiltB').value), g = parseFloat($('tiltG').value);
    if (!Number.isFinite(b) || !Number.isFinite(g)) { $('tiltB').focus(); return; }
    if (app.photo) { app.photo.up = upFromOrientation(b, g); app.photo.upSource = 'typed'; solvePhoto(); }
  });
}
function backToSky() {
  sheet.hide(); setScreen('sky');
  if (sky.stream) { app.frame = null; drawFrame(); clearLights(); }
  else if (!app.frame) $('empty').hidden = false;
  renderPips();
}
$('ansBack').addEventListener('click', backToSky);
/* close the open photo and go back to the live camera (or, with no camera, to the screen that says what to do) */
async function backToCamera() {
  if (app.busy) return;
  app.photo = null; app.frame = null; app.answer = null; app.trace = null;
  sheet.hide(); drawFrame(); clearLights(); setScreen('sky');
  const ok = await startCamera();
  if (ok) status('stReady');
  renderPips(); syncSky();
}
$('camBack').addEventListener('click', backToCamera);
$('ansShow').addEventListener('click', () => { if (app.answer) { setScreen('answer'); sheet.show(0); } });
async function startOver() {
  if (app.shots && !(await ask(t('newQ'), t('newText', { n: app.shots }), t('newGo')))) return;
  await call('reset'); compass.clearFixes();
  app.shots = 0; app.dirs = [false, false, false, false]; app.photo = null; app.trace = null; app.answer = null;
  app.frame = null; drawFrame(); clearLights();
  if (!sky.stream) startCamera();
  backToSky();
}

/* a solve came back: light the stars, then the answer, straight away */
async function solved(res, src) {
  app.trace = res.trace || null;
  if (res.trace && src.simulated) res.trace.simulated = true;
  const named = (res.matches || []).filter(m => m.confirmed).sort((x, y) => x.mag - y.mag).map(m => m.name);
  const base = { utcMs: src.utcMs, tzH: src.tzH, simulated: !!src.simulated, named, detected: res.detected, noUp: !!src.noUp };
  if (!res.ok) {
    // why it failed, in the order a person can fix it (D63): glare, too few points, no match
    const n = res.points ?? res.detected;
    const kind = res.bright?.length ? 'bright' : n === 0 ? 'nostars' : n < 8 ? 'few' : 'toofew';
    clearLights(); status({ bright: 'stBright', nostars: 'stNoStarsSt', few: 'stFew', toofew: 'stNoMatch' }[kind]);
    renderAnswer({ ...base, kind, points: n }); return;
  }
  lightUp(res.matches);
  if (src.noTime) { status('stNamed', { n: named.length }); renderAnswer({ ...base, kind: 'notime', guessUtc: src.utcMs }); return; }
  if (!res.session) { status('stNamed', { n: named.length }); renderAnswer({ ...base, kind: 'notilt' }); return; }
  const s = res.session;
  if (src.source === 'camera') {
    if (src.heading != null && !src.simulated) compass.addFix(res.shot.axisAz, src.heading);   // the stars correct the compass
    app.shots = s.shots; const q = quadrant(res.shot.axisAz); const fresh = !app.dirs[q]; app.dirs[q] = true; renderPips(fresh ? q : -1);
  }
  status('stFound');
  const a = { ...base, kind: src.source === 'camera' ? 'shot' : 'photo', lat: s.lat, lon: s.lon, sigmaKm: s.sigmaKm, shots: s.shots, turned: s.turned, used: res.shot.used, dov: s.dov ?? null, timeWrong: null };
  renderAnswer(a);
  // is the time plausible? the Sun must be down at the answer
  try {
    const sk = await call('sky', { utcMs: src.utcMs, lat: s.lat, lon: s.lon, magLimit: -30 });
    if (sk.sunAltDeg > -6 && app.answer === a) { a.timeWrong = sk.sunAltDeg; renderAnswer(a); }
  } catch (e) { /* the check is a courtesy */ }
}

/* ------------------------------------------------------------ photos */
function parseTz(s) { const m = /^([+-])(\d\d):(\d\d)/.exec(s || ''); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] + m[3] / 60) : null; }
async function openPhoto(file) {
  try {
    tools.hide(); closePanel();
    const buf = await file.arrayBuffer();
    let ex = null; try { ex = readExif(buf); } catch (e) { ex = null; }
    let bmp;
    try { bmp = await createImageBitmap(new Blob([buf]), { imageOrientation: 'from-image' }); }
    catch (e) { dialog({ title: t('badPhotoTitle'), text: t('badPhotoText') }); return; }   // not a picture this browser can read: say so plainly
    const sc = Math.min(1, 2016 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    cv.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0, w, h);
    sky.stop(); $('video').hidden = true; $('empty').hidden = true; document.body.dataset.cam = 'photo';
    setFrame(cv); clearLights();
    const tzEx = parseTz(ex?.offsetTimeOriginal);
    const time = ex?.localMs ? { utcMs: ex.localMs - (tzEx ?? phoneTzH()) * 3600e3, tzH: tzEx ?? phoneTzH(), source: 'exif' } : null;
    const up = ex?.appleAccel ? orientUp(upFromAppleAccel(ex.appleAccel), ex.orientation) : null;
    app.photo = { w, h, time, up, upSource: up ? 'exif' : null, name: file.name, lastModified: file.lastModified || Date.now() };
    await solvePhoto();
  } catch (e) { fail(e); }
}
async function solvePhoto() {
  const P = app.photo; if (!P) return;
  const noTime = !P.time;
  const utcMs = P.time ? P.time.utcMs : P.lastModified, tzH = P.time ? P.time.tzH : phoneTzH();
  const d = app.frame.getContext('2d').getImageData(0, 0, P.w, P.h);
  status('stSolving'); sheet.hide(false);
  try {
    await call('reset'); app.shots = 0;
    const res = await call('photo', { rgba: d.data.buffer, w: P.w, h: P.h, utcMs, upDev: noTime ? null : P.up, upSource: P.upSource,
      weather: weather(), dut1: S.dut1, budgetMs: 4000, trace: true, kind: 'photo' }, null, [d.data.buffer]);
    await solved(res, { source: 'photo', utcMs, tzH, noTime });
  } catch (e) { fail(e); }
}
$('fileIn').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) openPhoto(f); });
$('emptyPhoto').querySelector('input').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) openPhoto(f); });

/* ------------------------------------------------------------ save */
async function saveCurrent() {
  try {
    const a = app.answer; if (!a) return;
    let jpeg = null;
    if (app.frame) {
      const sc = Math.min(1, 900 / Math.max(app.frame.width, app.frame.height));
      const c = document.createElement('canvas'); c.width = Math.round(app.frame.width * sc); c.height = Math.round(app.frame.height * sc);
      c.getContext('2d').drawImage(app.frame, 0, 0, c.width, c.height);
      jpeg = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.8));
    }
    await store.saveResult({ answer: a, trace: app.trace, matches: app.matches, frameW: app.frame?.width, frameH: app.frame?.height, jpeg });
    toast(t('saved'));
  } catch (e) { fail(e); }
}
async function openSaved(id) {
  const r = await store.getResult(id); if (!r) return;
  closePanel(); sky.stop(); $('video').hidden = true; $('empty').hidden = true;
  if (r.jpeg) {
    const bmp = await createImageBitmap(r.jpeg);
    const cv = document.createElement('canvas'); cv.width = r.frameW; cv.height = r.frameH;
    cv.getContext('2d').drawImage(bmp, 0, 0, r.frameW, r.frameH);
    setFrame(cv);
  } else setFrame(null);
  app.trace = r.trace; app.photo = null;
  if (r.matches) lightUp(r.matches); else clearLights();
  renderAnswer(r.answer);
}

/* ------------------------------------------------------------ method view and map: later commits plug in here */
let methodMod = null, mapMod = null;
async function openMethod() {
  if (!app.trace) return;
  methodMod = methodMod || await import('./method.js');
  methodMod.openMethod(app.trace, { frame: app.frame, places: app.places, onClose: () => {} });
}
async function openMap(quiet = false) {
  mapMod = mapMod || await import('./mapscreen.js');
  const a = app.answer; if (!a || a.lat == null) { toast(t('noMapText')); return; }
  const k = $('ansHead').querySelector('.k')?.textContent, pl = $('ansPlace')?.textContent;
  sheet.hide();
  await mapMod.openMap(a, { quiet, places: app.places, label: pl && !$('ansPlace').classList.contains('small') ? pl : t('youAreHere'),
    onPin: p => { app.pin = p; }, back: () => { setScreen('answer'); sheet.show(0); } });
}

/* ------------------------------------------------------------ tools */
const TOOLS = [
  ['image', 'tPhoto', 'tPhotoSub', () => $('fileIn').click()],
  ['angle', 'tAngles', 'tAnglesSub', () => openPanel('angles')],
  ['calc', 'tHand', 'tHandSub', () => openPanel('hand')],
  ['chart', 'tSim', 'tSimSub', () => openPanel('sim')],
  ['bookmark', 'tSaved', 'tSavedSub', () => openPanel('saved')],
  ['film', 'tDemo', 'tDemoSub', () => runDemo(), 'demo'],
  ['lang', 'tLang', 'tLangSub', () => { setLang(getLang() === 'th' ? 'en' : 'th'); }],
];
function renderTools() {
  $('toolList').innerHTML = TOOLS.filter(x => !x[4] || FEATURES[x[4]]).map(([ic, k, sub], i) => `<button class="item" data-i="${TOOLS.findIndex(x => x[1] === k)}"><span class="ii">${icon(ic)}</span><span><b>${esc(t(k))}</b><small>${esc(t(sub))}</small></span>${icon('chev', 'chev')}</button>`).join('');
  $('toolList').querySelectorAll('.item').forEach(b => b.onclick = () => { const f = TOOLS[+b.dataset.i][3]; if (TOOLS[+b.dataset.i][1] !== 'tPhoto') tools.hide(); f(); });
}
$('toolsBtn').addEventListener('click', () => { renderTools(); app.prev = app.screen; setScreen('tools'); tools.show(0); });
$('shade').addEventListener('click', () => { if (app.screen === 'tools') tools.hide(); });
/* the demo for judges: everything it shows is SIMULATED and says so (demo.js) */
let demoMod = null;
async function runDemo() {
  demoMod = demoMod || await import('./demo.js');
  demoMod.runDemo({
    call, solved, setFrame, status, app, hasMap: () => FEATURES.map,
    async begin() {
      await call('reset'); clearLights(); compass.clearFixes();
      app.shots = 0; app.dirs = [false, false, false, false]; app.photo = null; app.trace = null; app.answer = null;
      app.busy = true; app.demo = document.body.dataset.cam || 'off'; document.body.dataset.cam = 'demo'; $('shutter').disabled = true; $('empty').hidden = true;
    },
    end() { app.busy = false; document.body.dataset.cam = app.demo; app.demo = false; $('shutter').disabled = !sky.stream; if (app.screen === 'sky' && !sky.stream && !app.frame) $('empty').hidden = false; },
    stretch(rgba, w, h) {   // shown the way a camera frame is shown; the solver gets the raw picture
      const lum = new Float32Array(w * h);
      for (let i = 0, j = 0; i < lum.length; i++, j += 4) lum[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
      return lumToCanvas(lum, w, h, [12, 200]);
    },
    toSky() { if (app.screen !== 'sky') { sheet.hide(); setScreen('sky'); } clearLights(); renderPips(); },
    aim(alt, az) { renderTape(alt); status('stDemo', null, t('facing', { d: dirName(az) }), true); },
    countdown(secs) {
      const btn = $('shutter'), ring = btn.querySelector('.prog circle');
      btn.classList.add('busy');
      return new Promise(res => {
        const t0 = performance.now();
        const step = now => {
          const left = Math.max(0, secs - (now - t0) / 1000);
          $('shutN').textContent = Math.ceil(left) || ''; ring.style.strokeDashoffset = String(260 * left / secs);
          if (left > 0 && app.demo) requestAnimationFrame(step);
          else { btn.classList.remove('busy'); $('shutN').textContent = ''; ring.style.strokeDashoffset = '260'; res(); }
        };
        requestAnimationFrame(step);
      });
    },
    async film(trace) {
      methodMod = methodMod || await import('./method.js');
      return methodMod.playAlone(trace, { frame: app.frame, places: app.places });
    },
    closeFilm() { methodMod && methodMod.closeAll(); },
    openMap: () => openMap(true), demoPin: () => mapMod && mapMod.demoPin && mapMod.demoPin(),
  });
}
$('emptyDemo').addEventListener('click', () => runDemo());

/* ------------------------------------------------------------ panels */
let panelKind = null;
function openPanel(kind) {
  panelKind = kind;
  const titles = { angles: 'anglesTitle', hand: 'handTitle', sim: 'simTitle', saved: 'savedTitle', settings: 'settingsTitle' };
  $('panelH').textContent = t(titles[kind]);
  const body = $('panelBody'); body.innerHTML = '';
  ({ angles: panelAngles, hand: panelHand, sim: panelSim, saved: panelSaved, settings: panelSettings })[kind](body);
  $('panel').hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => $('panel').classList.add('open')));
}
function closePanel() {
  if ($('panel').hidden) return;
  $('panel').classList.remove('open'); panelKind = null;
  setTimeout(() => { if (!panelKind) $('panel').hidden = true; }, calm() ? 0 : 460);
}
$('panelBack').addEventListener('click', closePanel);
$('gearBtn').addEventListener('click', () => openPanel('settings'));
$('redBtn').addEventListener('click', () => { S.red = !S.red; saveS(); applyRed(); $('redBtn').classList.toggle('on', S.red); });

const segHtml = (items, cur) => `<div class="seg" role="tablist">${items.map(([v, k]) => `<button role="tab" data-v="${v}" aria-selected="${v === cur}">${esc(t(k))}</button>`).join('')}</div>`;
function wireSeg(root, fn) { root.querySelectorAll('.seg button').forEach(b => b.onclick = () => { root.querySelectorAll('.seg button').forEach(x => x.setAttribute('aria-selected', String(x === b))); fn(b.dataset.v); }); }

/* star angles */
function panelAngles(body) {
  body.innerHTML = `<p class="intro">${esc(t('anglesIntro'))}</p><div id="aRows"></div>
    <button class="btn small quiet" id="aAdd">${icon('plus')}${esc(t('addStar'))}</button>
    <div class="set"><div>${esc(t('when'))}<small>${esc(t('whenSub'))}</small></div><div style="display:flex;gap:8px"><input class="field" type="datetime-local" id="aTime" style="width:auto"><button class="iconbtn" id="aNow" aria-label="${esc(t('now'))}" title="${esc(t('now'))}">${icon('clock')}</button></div></div>
    <div class="actions"><button class="btn primary" id="aSolve" style="flex:1">${icon('aim')}${esc(t('findMe'))}</button></div>`;
  const setNow = () => { $('aTime').value = toInput(Date.now(), phoneTzH()); };
  setNow(); $('aNow').onclick = setNow;
  const add = hip => {
    const row = document.createElement('div'); row.className = 'arow';
    const opts = app.starList.filter(s => s[4]).sort((a, b) => a[2].localeCompare(b[2])).map(s => `<option value="${s[1]}" ${s[1] === hip ? 'selected' : ''}>${esc(s[2])} (${s[3].toFixed(1)})</option>`).join('');
    row.innerHTML = `<select class="field" aria-label="${esc(t('star'))}">${opts}</select><input class="field" type="number" step="0.01" inputmode="decimal" placeholder="${esc(t('altitude'))}" aria-label="${esc(t('altitude'))}">
      <button class="iconbtn" title="${esc(t('measure'))}" aria-label="${esc(t('measure'))}">${icon('aim')}</button><button class="iconbtn" aria-label="${esc(t('del'))}" title="${esc(t('del'))}">${icon('trash')}</button>`;
    const [, inp, meas, del] = row.children;
    meas.onclick = async () => {
      if (!motionAsked) { motionAsked = true; motionOk = await sky.askMotion(); } else sky.listen();
      setTimeout(() => { const a = topEdgeAltitude(sky.orient); if (a != null) inp.value = a.toFixed(2); else toast(t('motionTitle')); }, 150);
    };
    del.onclick = () => row.remove();
    $('aRows').append(row);
  };
  add(11767); add();
  $('aAdd').onclick = () => add();
  $('aSolve').onclick = async () => {
    const rows = [...$('aRows').children].map(r => ({ hip: +r.children[0].value, altDeg: parseFloat(r.children[1].value) })).filter(r => Number.isFinite(r.altDeg));
    const utcMs = fromInput($('aTime').value, phoneTzH());
    if (!rows.length) { toast(t('anglesNeed')); return; }
    try {
      const res = await call('altitudes', { rows, utcMs, weather: weather(), dut1: S.dut1 });
      const base = { utcMs, tzH: phoneTzH(), named: [], simulated: false };
      if (res.polaris) { closePanel(); renderAnswer({ ...base, kind: 'polaris', polaris: res.polaris }); return; }
      if (!res.best) { toast(t('anglesNeed')); return; }
      const m = res.others[0];
      app.trace = null; app.anglesTable = res.table; app.anglesInp = { utcMs, dut1: res.dut1, P: S.P, T: S.T, stars: res.table };
      closePanel();
      renderAnswer({ ...base, kind: 'angles', lat: res.best.lat, lon: res.best.lon, sigmaKm: Math.max(0.05, Math.hypot(res.best.sigmaNkm || 0, res.best.sigmaEkm || 0) / Math.SQRT2),
        turned: true, cop: app.anglesInp, mirror: m ? `${m.lat.toFixed(3)}°, ${m.lon.toFixed(3)}°` : '', named: res.table.map(r => r.name), dov: undefined });
      if (res.hand) { app.hand = res.hand; app.handExample = false; }
    } catch (e) { fail(e); }
  };
}

/* by hand */
let handMethod = 'two';
async function panelHand(body) {
  body.innerHTML = segHtml([['two', 'handTwo'], ['polaris', 'handPolaris'], ['dest', 'handDest']], handMethod) + `<p class="intro" id="handSrc"></p><div id="handBody"></div>`;
  wireSeg(body, v => { handMethod = v; draw(); });
  const draw = async () => {
    if (!app.hand) { app.hand = await call('example'); app.handExample = true; }
    let inp = app.hand, ex = app.handExample;
    if (handMethod === 'polaris' && !inp.polaris) { inp = await call('example'); ex = true; }
    $('handSrc').innerHTML = ex ? `<span class="tag">${esc(t('simulated'))}</span> ${esc(t('handExample'))}` : esc(t('handFromLast'));
    renderHand($('handBody'), inp, handMethod, app.pin || null);
  };
  draw();
}

/* simulator */
const SIMP = {
  stand: { faces: 8, secondsPerShot: 60, biasWander: 20, clockS: 0.1, sway: 0 },
  hand: { faces: 4, secondsPerShot: 3, biasWander: 20, clockS: 0.1, sway: 700 },
};
const SLIDERS = [['faces', 'simShots', 1, 16, 1], ['secondsPerShot', 'simSecs', 1, 300, 1], ['biasWander', 'simWander', 1, 100, 1], ['clockS', 'simClock', 0, 1, 0.01], ['sway', 'simSway', 0, 3000, 50]];
let simKind = 'hand', simVals = { ...SIMP.hand }, simGrid = true;
function panelSim(body) {
  body.innerHTML = `<p class="intro"><span class="tag">${esc(t('simulated'))}</span> ${esc(t('simIntro'))}</p>` + segHtml([['stand', 'simStand'], ['hand', 'simHand']], simKind) +
    `<div id="simSliders"></div><div class="set"><div>${esc(t('simGrid'))}</div><button class="switch" id="simGrid" role="switch" aria-checked="${simGrid}"><i></i></button></div>
    <div class="actions"><button class="btn primary" id="simRun" style="flex:1">${icon('play')}${esc(t('simRun'))}</button></div><div id="simOut"></div>`;
  const sliders = () => {
    $('simSliders').innerHTML = SLIDERS.map(([k, lab, a, b, st]) => `<div class="sl"><label for="sl-${k}">${esc(t(lab))}<output id="o-${k}">${simVals[k]}</output></label><input type="range" id="sl-${k}" min="${a}" max="${b}" step="${st}" value="${simVals[k]}" style="--p:${100 * (simVals[k] - a) / (b - a)}%"></div>`).join('');
    SLIDERS.forEach(([k, , a, b]) => $('sl-' + k).addEventListener('input', e => { simVals[k] = +e.target.value; e.target.style.setProperty('--p', `${100 * (simVals[k] - a) / (b - a)}%`); $('o-' + k).textContent = e.target.value; }));
  };
  sliders();
  wireSeg(body, k => { simKind = k; simVals = { ...SIMP[k] }; sliders(); });
  $('simGrid').onclick = () => { simGrid = !simGrid; $('simGrid').setAttribute('aria-checked', String(simGrid)); };
  $('simRun').onclick = async () => {
    const btn = $('simRun'); btn.disabled = true;
    const N = simKind === 'stand' ? 24 : 40;
    const params = { ...simVals, ...(simKind === 'hand' ? { rollJitter: 4, altJitter: 4, turn: 90, syncDeg: 0.01, centroidPx: 0.35, magLimit: 4, alt: 65 } : { turn: 180 }), dov: simGrid ? 'loei-grid' : 'loei' };
    $('simOut').innerHTML = `<div class="bar100"><i id="simBar"></i></div><p class="intro" id="simProg">${esc(t('simRunning', { a: 0, b: N }))}</p>`;
    try {
      const res = await call('simulate', { params, n: N, seed: Date.now() % 1000 }, m => { $('simBar') && ($('simBar').style.width = (100 * m.done / m.of) + '%'); $('simProg') && ($('simProg').textContent = t('simRunning', { a: m.done, b: m.of })); });
      drawHist(res.trials);
    } catch (e) { fail(e); }
    btn.disabled = false;
  };
}
function drawHist(errs) {
  if (!errs.length) { $('simOut').innerHTML = `<p class="intro">${esc(t('simNone'))}</p>`; return; }
  const s = [...errs].sort((a, b) => a - b), med = s[s.length >> 1], p90 = s[Math.min(s.length - 1, Math.floor(0.9 * s.length))];
  const lo = Math.log10(Math.max(1, s[0] / 1.5)), hi = Math.log10(s[s.length - 1] * 1.5), nb = 16, bins = new Array(nb).fill(0);
  for (const e of s) bins[Math.min(nb - 1, Math.floor((Math.log10(e) - lo) / (hi - lo) * nb))]++;
  const W = 320, H = 150, mx = Math.max(...bins), bw = W / nb, x = v => (Math.log10(v) - lo) / (hi - lo) * W;
  const ticks = [10, 30, 100, 300, 1000, 3000, 10000, 30000, 100000].filter(v => Math.log10(v) > lo && Math.log10(v) < hi);
  $('simOut').innerHTML = `<div class="simrow"><div><span>${esc(t('simMedian'))}</span><b class="simbig">${dist(med / 1000)}</b></div><div><span>${esc(t('simP90'))}</span><b class="simbig">${dist(p90 / 1000)}</b></div></div>
    <svg class="hist" viewBox="0 0 ${W} ${H + 18}">${bins.map((c, i) => `<rect x="${i * bw + 1}" width="${bw - 2}" y="${H - c / mx * (H - 8)}" height="${c / mx * (H - 8)}" rx="2"/>`).join('')}
    <line x1="${x(med)}" x2="${x(med)}" y1="0" y2="${H}"/>${ticks.map(v => `<text x="${x(v)}" y="${H + 14}" text-anchor="middle">${v >= 1000 ? v / 1000 + ' km' : v + ' m'}</text>`).join('')}</svg>
    <p class="intro">${esc(t('simTrials', { n: s.length }))} · ${esc(t('simBanner'))}</p>`;
}

/* saved results */
async function panelSaved(body) {
  let list = [];
  try { list = await store.listResults(); } catch (e) { list = []; }
  if (!list.length) { body.innerHTML = `<div class="none">${icon('bookmark')}<p>${esc(t('savedNone'))}</p></div>`; return; }
  body.innerHTML = `<div class="list">${list.map(r => {
    const a = r.answer, d = a.lat != null ? describe(a.lat, a.lon, a.sigmaKm) : null;
    const title = d && d.name ? d.name : a.lat != null ? latlon(a.lat, a.lon, 3).join(', ') : t('noTiltTitle');
    return `<div class="item"><button class="ii" data-open="${r.id}" aria-label="${esc(t('open'))}">${icon(r.trace ? 'film' : 'pin')}</button>
      <button data-open="${r.id}" style="text-align:left;flex:1"><b>${esc(title)}</b><small>${esc(new Date(r.savedAt).toLocaleString(getLang() === 'th' ? 'th-TH' : 'en-GB'))}${a.sigmaKm ? ' · ±' + esc(dist(a.sigmaKm)) : ''}</small></button>
      <button class="iconbtn" data-del="${r.id}" aria-label="${esc(t('del'))}" title="${esc(t('del'))}">${icon('trash')}</button></div>`;
  }).join('')}</div>`;
  body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openSaved(+b.dataset.open));
  body.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!(await ask(t('delQ'), t('delText'), t('del')))) return;
    await store.deleteResult(+b.dataset.del); panelSaved(body);
  });
}

/* settings */
let log = null;
function panelSettings(body) {
  const sw = (id, on) => `<button class="switch" id="${id}" role="switch" aria-checked="${!!on}"><i></i></button>`;
  const info = app.info;
  body.innerHTML = `
    <div class="set"><div>${esc(t('lang'))}</div>${segHtml([['th', 'langTh'], ['en', 'langEn']], getLang()).replace('class="seg"', 'class="seg" style="margin:0"')}</div>
    <div class="set"><div>${esc(t('red'))}<small>${esc(t('redSub'))}</small></div>${sw('sRed', S.red)}</div>
    <div class="set"><div>${esc(t('grid'))}</div>${sw('sDov', S.dov)}</div>
    <h3 class="sub">${esc(t('weather'))}</h3>
    <div class="set"><div>${esc(t('pressure'))}</div><input class="field" id="sP" type="number" inputmode="decimal" value="${S.P}"></div>
    <div class="set"><div>${esc(t('temp'))}</div><input class="field" id="sT" type="number" inputmode="decimal" value="${S.T}"></div>
    <h3 class="sub">${esc(t('tech'))}</h3>
    <div class="set"><div>${esc(t('dut1'))}<small>${esc(t('dut1Sub'))}</small></div><input class="field" id="sD" type="number" step="0.001" inputmode="decimal" value="${S.dut1 ?? ''}" placeholder="IERS"></div>
    <div class="set"><div>${esc(t('sensorLog'))}</div><button class="btn small quiet" id="logBtn">${esc(log ? t('logStop') : t('logStart'))}</button></div>
    <div class="set"><div>${esc(t('speed'))}<pre class="small" id="benchOut"></pre></div><button class="btn small quiet" id="benchBtn">${esc(t('speedRun'))}</button></div>
    <div class="set"><div>${esc(t('offlineRow'))}</div><span class="offst" id="offState">…</span></div>
    <div class="credits">${info ? `${esc(t('iers', { d: info.iersEnd }))}<br>${esc(t('catalog', { n: info.stars.toLocaleString('en-US') }))}<br>` : ''}
      ${esc(t('creditsText'))}</div>`;
  offlineState().then(ok => { const e = $('offState'); if (e) { e.textContent = t(ok ? 'offline' : 'offlineNot'); e.classList.toggle('ok', ok); } });
  wireSeg(body, v => setLang(v));
  const tog = (id, key, after) => { $(id).onclick = () => { S[key] = !S[key]; saveS(); $(id).setAttribute('aria-checked', String(S[key])); after && after(); }; };
  tog('sRed', 'red', () => { applyRed(); $('redBtn').classList.toggle('on', S.red); }); tog('sDov', 'dov');
  const num = (id, key, def, nullable) => $(id).addEventListener('change', e => { const v = e.target.value; S[key] = v === '' ? (nullable ? null : def) : (+v || def); saveS(); toast(t('saved')); });
  num('sP', 'P', 1010); num('sT', 'T', 25); num('sD', 'dut1', null, true);
  $('logBtn').onclick = () => toggleLog($('logBtn'));
  $('benchBtn').onclick = async () => {
    const bb = $('benchBtn'), bo = $('benchOut'); bb.disabled = true;
    try {
      const r = await call('bench', { n: 200 }, m => { bo.textContent = t('simRunning', { a: m.done, b: m.of }); });
      bo.textContent = `${r.answered}/${r.n} · correct ${r.correct}/${r.answered} · p50 ${r.p50.toFixed(0)} ms · p99 ${r.p99.toFixed(0)} ms · max ${r.max.toFixed(0)} ms\n${r.ua}`;
    } catch (e) { fail(e); }
    bb.disabled = false;
  };
}
function toggleLog(btn) {
  if (!log) {
    log = []; const on = e => { const g = e.accelerationIncludingGravity; if (g) log.push([performance.now().toFixed(1), g.x, g.y, g.z, e.rotationRate?.alpha, e.rotationRate?.beta, e.rotationRate?.gamma].join(',')); };
    if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) DeviceMotionEvent.requestPermission().catch(() => {});
    addEventListener('devicemotion', on); log.on = on; btn.textContent = t('logStop');
  } else {
    removeEventListener('devicemotion', log.on);
    const blob = new Blob(['t_ms,gx,gy,gz,ra,rb,rg\n' + log.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `starnav-sensor-${Date.now()}.csv`; a.click();
    log = null; btn.textContent = t('logStart');
  }
}

/* ------------------------------------------------------------ language */
document.addEventListener('langchange', () => {
  renderPips();
  if (app.answer && app.screen === 'answer') renderAnswer(app.answer);
  if (panelKind) openPanel(panelKind);
  if (app.screen === 'tools') renderTools();
  app.places && app.mapView && (app.mapView.lang = getLang());
  status(document.body.dataset.state || 'stReady');
});

/* ------------------------------------------------------------ errors */
function fail(e) {
  status('stError');
  const pre = document.createElement('pre'); pre.textContent = (e && (e.detail || e.stack || e.message)) || String(e);
  dialog({ title: t('errTitle'), text: t('errText'), body: pre });
}
addEventListener('error', e => console.error(e.error));

/* ------------------------------------------------------------ boot */
applyStrings(); fillIcons(); applyRed(); $('redBtn').classList.toggle('on', !!S.red);
renderPips(); renderTape(null); status('stLoading');
const camP = startCamera();
Promise.all([call('init'), loadPlaces('data/places_th.bin').catch(() => null)]).then(async ([r, places]) => {
  app.places = places;
  app.info = { stars: r.stars, iersEnd: new Date((r.eopPredEnd - 40587) * 86400000).toISOString().slice(0, 7) };
  app.starList = (await call('starlist')).list;
  app.ready = true;
  const cam = await camP;
  status(cam ? 'stReady' : 'stNoCam');
  document.body.dataset.ready = '1';
}).catch(fail);
// saved for offline: a service worker controls the page and its cache is there
async function offlineState() {
  try { return !!navigator.serviceWorker?.controller && (await caches.keys()).some(k => k.startsWith('starnav-')); } catch { return false; }
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

window.__starnav = { call, renderAnswer, solved, setFrame, lightUp, openPhoto, openMethod, openMap, app, FEATURES, describe, saveCurrent, openSaved, store,
  showSim: (rgba, w, h) => { const lum = new Float32Array(w * h); for (let i = 0, j = 0; i < lum.length; i++, j += 4) lum[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]; setFrame(lumToCanvas(lum, w, h, [12, 200])); } };
