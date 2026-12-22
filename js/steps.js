/* "ดูทีละขั้น": one step at a time. Each step plays its own stretch of the film
   (the same world, camera and look), then holds and loops, beside the formula,
   the user's real numbers and one sentence. Back, next, or jump to any step;
   closing returns to the answer. */
import { t, getLang } from './i18n.js';
import { $, esc, icon, calm } from './ui.js';
import { makeFilm } from './method.js';
import { stepData } from './methoddata.js';

const fmt = (v, unit, dp) => {
  if (v == null || (typeof v === 'number' && !Number.isFinite(v))) return getLang() === 'th' ? 'ไม่มีข้อมูล' : 'not available';
  const s = typeof v === 'number' ? (dp != null ? v.toFixed(dp) : String(v)) : String(v);
  return unit ? (/^[°″′]/.test(unit) ? s + unit : `${s} ${unit}`) : s;
};

export async function openSteps(trace, ctx, close) {
  const root = $('filmRoot');
  root.innerHTML = `<div class="steps-view">
      <div class="sv-top"><div class="sv-chips" role="tablist"></div><button class="rb" data-x aria-label="${esc(t('close'))}" title="${esc(t('close'))}">${icon('close')}</button></div>
      <canvas class="sv-cv"></canvas>
      <div class="sv-panel"><div class="sv-body"></div>
        <div class="sv-nav"><button class="btn quiet" data-prev>${icon('back')}${esc(t('prev'))}</button><button class="btn primary" data-next>${esc(t('next'))}${icon('chev')}</button></div></div>
    </div>`;
  const cv = root.querySelector('.sv-cv');
  const box = cv.getBoundingClientRect();
  const film = await makeFilm(cv, trace, ctx, { w: box.width, h: box.height, top: 0, step: true });
  const steps = stepData(trace), ids = steps.map(s => s.id);
  if (trace.ok && !trace.shot) ids.push('ask');          // no tilt: stop at "which way is down?"
  if (!trace.ok) ids.push('nomatch');
  const span = film.stepSpans(ids);
  window.__steps = { film, ids, steps, span };
  const n = ids.length;
  let i = 0, t0 = performance.now(), raf = 0, dead = false;
  const chips = root.querySelector('.sv-chips');
  chips.innerHTML = ids.map((id, k) => `<button role="tab" data-k="${k}" aria-label="${k + 1}">${String(k + 1).padStart(2, '0')}</button>`).join('');
  const show = k => {
    i = Math.max(0, Math.min(n - 1, k)); t0 = performance.now();
    chips.querySelectorAll('button').forEach((b, j) => { b.setAttribute('aria-selected', String(j === i)); b.classList.toggle('done', j < i); });
    chips.children[i].scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm() ? 'auto' : 'smooth' });
    const st = steps[i], id = ids[i], th = getLang() === 'th';
    let title = st?.title, text = st?.text, formula = st?.formula, rows = st?.rows || [];
    if (id === 'ask') { title = th ? 'ทางไหนคือข้างล่าง?' : 'Which way is down?'; text = th ? 'รูปนี้ไม่ได้บันทึกความเอียงของเครื่อง จึงหาจุดเหนือศีรษะไม่ได้ ชื่อดาวถูกต้อง แต่ยังบอกตำแหน่งไม่ได้ ถ่ายด้วยกล้องในแอป หรือใส่มุมเอียง β, γ ที่หน้าคำตอบ' : 'This picture has no record of the phone’s tilt, so the zenith can’t be found. Shoot with the in-app camera, or enter the tilt β, γ on the answer.'; formula = 'Z_sky = R · Z_cam   (Z_cam ?)'; rows = []; }
    if (id === 'nomatch') { title = th ? 'ยังจับคู่ดาวไม่ได้' : 'No match yet'; text = th ? 'จุดในภาพยังไม่ตรงกับสามเหลี่ยมใดในแคตตาล็อก ลองถ่ายตรงที่ฟ้ามืดและโล่งกว่านี้' : 'The dots matched no catalogue triangle. Try a darker, clearer patch of sky.'; formula = ''; rows = []; }
    root.querySelector('.sv-body').innerHTML = `
      <div class="sv-k mono">${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}${trace.simulated ? ` · <span class="tag">${esc(t('simulated'))}</span>` : ''}</div>
      <h2>${esc(title || '')}</h2>
      <p class="sv-text">${esc(text || '')}</p>
      ${formula ? `<div class="sv-formula mono">${esc(formula)}</div>` : ''}
      ${rows.length ? `<div class="sv-rows">${rows.map(([k, v, u, d]) => `<div class="fact"><span>${esc(k)}</span><b class="mono">${esc(fmt(v, u, d))}</b></div>`).join('')}</div>` : ''}`;
    root.querySelector('.sv-body').scrollTop = 0;
    root.querySelector('[data-prev]').disabled = i === 0;
    const nx = root.querySelector('[data-next]');
    nx.innerHTML = i === n - 1 ? `${esc(t('close'))}` : `${esc(t('next'))}${icon('chev')}`;
  };
  // the step's stretch of the film at its own speed, then a hold, looping. A held moment (a = b)
  // plays its extra over 4 s instead. Reduced motion: the end of the step, still.
  let drawn = -1;
  const tick = now => {
    if (dead) return;
    if (window.__steps.hold) { raf = requestAnimationFrame(tick); return; }   // the screenshot scripts hold a frame
    const [a, b] = span[i], d = b - a, id = ids[i];
    if (calm()) { if (drawn !== i) { film.stepFrame(b, id, 1); drawn = i; } }
    else {
      const play = d > 0 ? d : 4, hold = 1.6, el = ((now - t0) / 1000) % (play + hold), k = Math.min(1, el / play);
      film.stepFrame(d > 0 ? a + d * k : a, id, d > 0 ? 1 : k);
    }
    raf = requestAnimationFrame(tick);
  };
  chips.onclick = e => { const b = e.target.closest('button'); if (b) show(+b.dataset.k); };
  root.querySelector('[data-prev]').onclick = () => show(i - 1);
  root.querySelector('[data-next]').onclick = () => (i === n - 1 ? done() : show(i + 1));
  const done = () => { dead = true; cancelAnimationFrame(raf); close(); };
  root.querySelector('[data-x]').onclick = done;
  // swipe left / right on the picture to step
  let sx = null;
  cv.addEventListener('pointerdown', e => { sx = e.clientX; });
  cv.addEventListener('pointerup', e => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1)); });
  show(0);
  raf = requestAnimationFrame(tick);
  return { show };
}
