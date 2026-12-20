/* The demo: one tap runs the whole story indoors, for judges. Every picture
   and sensor reading in it is SIMULATED: the worker draws the sky over Loei
   on 15 Jan 2026 at 21:30 and adds a known tilt-sensor error. Each picture
   then goes through the same detector and solver as a real shot, and every
   screen says it is simulated. */
import { t } from './i18n.js';
import { esc, toast, calm, icon } from './ui.js';

const POSES = [{ az: 160, alt: 58 }, { az: 250, alt: 55 }, { az: 340, alt: 52 }, { az: 70, alt: 56 }];   // = worker DEMO.shots
let running = null;

export async function runDemo(api) {
  if (running) return;
  const run = running = { stop: false };
  const live = () => !run.stop;
  const wait = ms => new Promise(r => setTimeout(r, calm() ? ms * 0.6 : ms));
  const bar = document.createElement('div'); bar.className = 'demobar';
  bar.innerHTML = `<span class="tag">${esc(t('simulatedLong'))}</span><button class="rb" data-stop aria-label="${esc(t('demoStop'))}" title="${esc(t('demoStop'))}">${icon('close')}</button>`;
  document.body.append(bar);
  bar.querySelector('[data-stop]').onclick = () => { run.stop = true; api.closeFilm(); toast(t('demoStopped')); };
  try {
    await api.begin();
    let last = null;
    for (let k = 0; k < POSES.length && live(); k++) {
      api.toSky();
      const d = await api.call('demoShot', { k });
      const cv = document.createElement('canvas'); cv.width = d.w; cv.height = d.h;
      cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.rgba), d.w, d.h), 0, 0);
      api.setFrame(api.stretch(new Uint8ClampedArray(d.rgba), d.w, d.h)); api.aim(POSES[k].alt, POSES[k].az);
      await wait(700); if (!live()) break;
      await api.countdown(1.4); if (!live()) break;
      api.status('stSolving', null, '', true);
      const rgba = cv.getContext('2d').getImageData(0, 0, d.w, d.h).data.buffer;
      const res = await api.call('photo', { rgba, w: d.w, h: d.h, utcMs: d.utcMs, upDev: d.upDev, weather: { P: 1010, T: 25 },
        budgetMs: 4000, trace: true, kind: 'demo', simulated: true }, null, [rgba]);
      if (!live()) break;
      await api.solved(res, { source: 'camera', utcMs: d.utcMs, tzH: d.tzH, simulated: true });
      last = res;
      await wait(k < POSES.length - 1 ? 2400 : 3200);
    }
    if (live() && last && last.trace) await api.film(last.trace);
    if (live() && api.hasMap()) {
      await api.openMap(); await wait(1500);
      if (live()) await api.demoPin();
      await wait(4000);
    }
    if (live()) toast(t('demoDone'));
  } catch (e) { console.error(e); toast(t('demoFailed')); }
  bar.remove(); api.end(); running = null;
}
