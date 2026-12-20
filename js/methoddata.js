/* What the method view says at each step: a title, one sentence, the
   formula, and the user's own numbers. Every number comes from the solver's
   trace (js/trace.js); nothing here is made up for style. The steps follow
   the order the code really runs (see DECISIONS.md, D36):
   gravity comes before refraction, and the two are repeated together. */
import { getLang } from './i18n.js';

const L = (th, en) => (getLang() === 'th' ? th : en);
const f = (x, d = 4) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(d));
const deg = (x, d = 4) => `${f(x, d)}°`;
const wrap360 = x => ((x % 360) + 360) % 360;

export const STEP_IDS = ['light', 'detect', 'rays', 'triangles', 'lock', 'odds', 'distort', 'gravity', 'refract', 'earth', 'land', 'shots'];

/* the brightest detected star: what the centroid close-up shows */
export function brightest(T) { return T.detect.stars[0]; }
/* stars of the matched triangle, by name */
const nm = (T, i) => (T.stars[i] ? T.stars[i].name : `#${i}`);

/* rows: [label, value (number or string), unit, digits]: numbers stay
   numbers so the value test can compare them with the solver's own */
export function stepData(T) {
  const S = T.solve || {}, D = T.detect, h = S.hyp || {}, sh = T.shot, z = T.zenith, ti = T.time, ss = T.session;
  const b = brightest(T) || [0, 0, 0, 0, 0];
  const steps = [];
  steps.push({ id: 'light', title: L('แสงดาว', 'Starlight'),
    text: L('แสงจากดาวแต่ละดวงวิ่งผ่านเลนส์มาตกบนเซนเซอร์ กลายเป็นจุดสว่างบนภาพแบน ๆ', 'Light from each star passes through the lens and lands on the sensor as a dot on a flat picture.'),
    formula: 'x = cₓ + f·X/Z    y = c_y + f·Y/Z',
    rows: [[L('ขนาดภาพ', 'Picture size'), `${T.w} × ${T.h}`, 'px'], [L('จุดกลางภาพ cₓ, c_y', 'Centre cₓ, c_y'), `${f(S.cx, 1)}, ${f(S.cy, 1)}`, 'px'], ...(T.ok ? [[L('ระยะโฟกัสที่หาได้ f', 'Focal length found, f'), S.f, 'px', 1]] : [])] });
  steps.push({ id: 'detect', title: L('หาจุดดาว', 'Find the stars'),
    text: L('ลบแสงของฟ้าออก แล้วหาจุดกลางของดาวแต่ละดวงด้วยค่าเฉลี่ยที่ถ่วงด้วยความสว่าง', 'Remove the sky’s glow, then find each star’s centre as a brightness-weighted average.'),
    formula: 'x̄ = Σ Iᵢxᵢ / Σ Iᵢ    (I > 5σ)',
    rows: [[L('แสงฟ้า (ค่ากลาง)', 'Sky level (median)'), D.bgMed, '', 2], [L('สัญญาณรบกวน σ', 'Noise σ'), D.sgMed, '', 2], [L('เกณฑ์', 'Threshold'), `${D.k}σ`, ''],
      [L('ดาวที่พบ', 'Stars found'), D.n, ''], [L('จุดกลางดวงที่สว่างสุด', 'Centre of the brightest'), `${f(b[0], 3)}, ${f(b[1], 3)}`, 'px']] });
  if (!T.ok) return steps;
  steps.push({ id: 'rays', title: L('ยิงกลับขึ้นฟ้า', 'Back to the sky'),
    text: L('แต่ละจุดบนภาพคือทิศหนึ่งบนฟ้า ยิงเส้นกลับออกไปผ่านเลนส์ ด้วยระยะโฟกัสที่เดาไว้ก่อน', 'Each dot is a direction in the sky. A ray goes back out through the lens, using a guessed focal length.'),
    formula: 'v = norm(x − cₓ, y − c_y, f)',
    rows: [[L('ระยะโฟกัสที่เดา', 'Guessed focal length'), h.fGuess, 'px', 1], [L('มุมภาพที่เดา', 'Guessed field of view'), 2 * Math.atan(Math.hypot(T.w, T.h) / 2 / h.fGuess) * 180 / Math.PI, '°', 1],
      [L('ค่าที่เดาได้ทั้งหมด', 'Guesses available'), (S.fGuesses || []).length, ''], [L('ลองค่าที่', 'Guess number'), (S.fGuesses || []).indexOf(h.fGuess) + 1, '']] });
  steps.push({ id: 'triangles', title: L('สามเหลี่ยม', 'Triangles'),
    text: L('จับดาวสามดวงเป็นสามเหลี่ยม แล้วหาสามเหลี่ยมในแคตตาล็อกที่อัตราส่วนด้านเท่ากัน', 'Three stars make a triangle; the catalogue is searched for a triangle with the same side ratios.'),
    formula: 's₁/s₃ , s₂/s₃   (± 0.012)',
    rows: [[L('ดาวสามดวง', 'The three stars'), h.cat ? h.cat.map(i => nm(T, i)).join(' · ') : '–', ''],
      ['s₁/s₃ ' + L('ในภาพ', 'picture'), h.shapeImg?.k1, '', 4], ['s₁/s₃ ' + L('แคตตาล็อก', 'catalogue'), h.shapeCat?.k1, '', 4],
      ['s₂/s₃ ' + L('ในภาพ', 'picture'), h.shapeImg?.k2, '', 4], ['s₂/s₃ ' + L('แคตตาล็อก', 'catalogue'), h.shapeCat?.k2, '', 4],
      [L('สามเหลี่ยมในภาพที่ลอง', 'Picture triangles tried'), h.triTried, ''], [L('รูปที่ผ่านเกณฑ์ (สมมติฐาน)', 'Shapes that passed (hypotheses)'), S.hypotheses, '']] });
  steps.push({ id: 'lock', title: L('ล็อก', 'Lock on'),
    text: L('หมุนแผนที่ดาวทั้งฟ้าจนสามเหลี่ยมทับกันพอดี แล้วดาวดวงอื่นก็ตกลงตรงที่ของมัน', 'The whole star map turns until the triangles overlap, and the other stars fall into place.'),
    formula: 'R = argmin Σ |R·aᵢ − bᵢ|²   (Kabsch)',
    rows: [[L('ดาวแคตตาล็อกรอบภาพ', 'Catalogue stars around'), T.field.length, ''], [L('คู่ที่ตรงกันรอบแรก', 'Pairs, first round'), S.stages?.[0]?.n, ''],
      [L('รัศมีจับคู่รอบแรก', 'First match radius'), S.stages?.[0]?.radius, 'px', 1], [L('กลางภาพ (RA, Dec)', 'Picture centre (RA, Dec)'), `${deg(S.centre?.ra, 3)}, ${deg(S.centre?.dec, 3)}`, '']] });
  const dropped = droppedPairs(T);
  steps.push({ id: 'odds', title: L('บังเอิญไหม', 'Chance?'),
    text: L('ตัดคู่ที่ไม่ตรงออก แล้วคิดโอกาสที่จุดจะตรงกับดาวเองโดยบังเอิญ', 'Wrong pairs drop out; then the chance that the dots matched by luck is worked out.'),
    formula: 'P = Σ_{j ≥ k−2} C(n, j) pʲ (1−p)ⁿ⁻ʲ',
    rows: [['n ' + L('จุดในภาพ', 'dots'), S.n, ''], ['k ' + L('จุดที่ตรง', 'matched'), S.k, ''], ['p ' + L('โอกาสต่อจุด', 'chance per dot'), S.p, '', 6],
      [L('คู่ที่ถูกตัดออก', 'Pairs dropped'), dropped.length, ''], ['log₁₀ P', S.logP, '', 1],
      [`log₁₀ (P × ${L('รูปที่ลอง', 'shapes tried')} ${h.hypothesesAt ?? 1})`, -S.logOdds, '', 1]] });
  const st = S.stages || [];
  steps.push({ id: 'distort', title: L('เลนส์บิด', 'Lens bend'),
    text: L('ปรับระยะโฟกัสและความโค้งของเลนส์ทีละรอบ จนทุกจุดนั่งบนดาวของมัน', 'Focal length and lens curve are refined round by round until every dot sits on its star.'),
    formula: 'r′ = r (1 + k₁ r²)',
    rows: [['k₁', S.k1, '', 5], ['f', S.f, 'px', 2], ...st.map((q, i) => [L(`คลาดเฉลี่ย รอบ ${i + 1}`, `RMS, round ${i + 1}`), q.rmsAfter, 'px', 3]), [L('คลาดสุดท้าย', 'Final RMS'), S.rms, 'px', 3]] });
  if (!sh) return steps;
  steps.push({ id: 'gravity', title: L('ข้างบนอยู่ไหน', 'Which way is up'),
    text: L('แรงโน้มถ่วงบอกว่าข้างล่างอยู่ทางไหน ทิศตรงข้ามบนฟ้าคือจุดเหนือศีรษะ', 'Gravity says where down is; the opposite point in the sky is straight overhead.'),
    formula: 'Z_sky = R · Z_cam',
    rows: [['Z_cam', sh.Zcam.map(x => f(x, 4)).join(', '), ''], [L('กล้องเงย', 'Camera up'), sh.axisAlt, '°', 2], [L('กล้องหันไปทาง', 'Camera faces'), sh.axisAz, '°', 1],
      [L('จุดเหนือศีรษะ RA', 'Zenith RA'), z.ra, '°', 4], [L('จุดเหนือศีรษะ Dec', 'Zenith Dec'), z.dec, '°', 4]] });
  const rf = refractionExample(T);
  steps.push({ id: 'refract', title: L('แสงหักเห', 'Refraction'),
    text: L('อากาศหักเหแสงดาวให้ดูสูงกว่าจริง แก้แล้วคิดจุดเหนือศีรษะใหม่ ทำซ้ำ 6 รอบ', 'Air bends starlight so stars look higher; after the fix the zenith is found again, 6 times over.'),
    formula: 'R = A·tan z + B·tan³ z',
    rows: [...(rf ? [[L('ตัวอย่าง: ', 'Example: ') + nm(T, rf.cat), `${f(rf.refrAs, 1)}″ ${L('ที่มุมเงย', 'at')} ${f(rf.alt, 1)}°`, '']] : []),
      ...sh.iters.map((it, i) => [L(`รอบ ${i + 1}`, `Pass ${i + 1}`), `${f(it.lat, 5)}, ${f(it.lon, 5)}`, ''])] });
  steps.push({ id: 'earth', title: L('โลกหมุน', 'Earth turns'),
    text: L('ตอนที่ถ่าย โลกหมุนไปแล้วเป็นมุมเท่ากับเวลาดาราคติกรีนิช', 'At the moment of the shot, the Earth has turned by Greenwich sidereal time.'),
    formula: 'GAST = GMST + Δψ cos ε',
    rows: [['UTC', new Date(ti.utcMs).toISOString().replace('T', ' ').slice(0, 19), ''], ['DUT1 = UT1 − UTC', ti.dut1, 's', 4], ['GMST', ti.gmstDeg, '°', 4],
      [L('สมการวิษุวัต', 'Equation of equinoxes'), ti.eqeqDeg * 3600, '″', 2], ['GAST', ti.gastDeg, '°', 4]] });
  steps.push({ id: 'land', title: L('ลงจอด', 'Touchdown'),
    text: L('เดคลิเนชันของจุดเหนือศีรษะคือละติจูด ไรต์แอสเซนชันลบเวลาดาราคติคือลองจิจูด', 'The zenith’s declination is your latitude; its right ascension minus sidereal time is your longitude.'),
    formula: 'φ = δ        λ = α − GAST',
    rows: [['δ → φ', z.latI, '°', 4], ['α − GAST', `${f(z.ra, 4)} − ${f(ti.gastDeg, 4)} = ${f(z.lonI, 4)}°`, ''],
      [L('ขั้วโลกเคลื่อน x, y', 'Polar motion x, y'), `${f(ti.xpAs, 3)}″, ${f(ti.ypAs, 3)}″`, ''], [L('หลังแก้ขั้วโลก', 'After polar motion'), `${f(z.lat, 5)}, ${f(z.lon, 5)}`, ''],
      ...(z.dov ? [[L('แรงโน้มถ่วงเอียง ξ, η', 'Gravity tilt ξ, η'), `${f(z.dov.xi, 2)}″, ${f(z.dov.eta, 2)}″`, '']] : []), [L('ภาพนี้: ', 'This shot: ') + 'φ, λ', `${f(z.latG, 5)}, ${f(z.lonG, 5)}`, '']] });
  const pre = ss ? ss.prefix.filter(Boolean) : [];
  steps.push({ id: 'shots', title: L('หลายภาพ', 'More shots'),
    text: pre.length > 1 ? L('หันไปหลายทิศ ความเอียงที่เครื่องวัดคลาดจะหักล้างกัน วงความคลาดจึงเล็กลง', 'Turning round makes the phone’s tilt error cancel, so the circle shrinks.')
      : L('ภาพเดียวแยกความเอียงที่เครื่องวัดคลาดออกไม่ได้ วงความคลาดจึงยังกว้างมาก', 'One shot can’t separate the phone’s tilt error, so the circle is still very wide.'),
    formula: L('ปรับพร้อมกัน: φ, λ และความเอียงคลาดของเครื่อง', 'Fitted together: φ, λ and the phone’s tilt error'),
    rows: [...pre.map(p => [L(`${p.n} ภาพ`, `${p.n} shot${p.n > 1 ? 's' : ''}`), `±${f(p.sigmaKm, p.sigmaKm < 10 ? 2 : 0)} ${L('กม.', 'km')}`, '']),
      ...(ss?.final?.tiltDeg != null ? [[L('ความเอียงคลาดที่หาได้', 'Tilt error found'), ss.final.tiltDeg, '°', 3]] : []),
      ...(ss?.final ? [[L('คำตอบ', 'Answer'), `${f(ss.final.lat, 5)}, ${f(ss.final.lon, 5)}`, '']] : [])] });
  return steps;
}

/* pairs seen in an earlier round of the check that are not in the final match */
export function droppedPairs(T) {
  const fin = new Set(T.solve.pairs.map(p => p.img + ':' + p.cat));
  const seen = new Map();
  for (const st of T.solve.stages || []) for (const [i, c] of st.pairs) if (!fin.has(i + ':' + c)) seen.set(i + ':' + c, [i, c]);
  for (const [i, c] of T.solve.brightDrop || []) seen.set(i + ':' + c, [i, c]);
  return [...seen.values()];
}
/* the refracted star the film shows: the lowest one (the biggest effect) */
export function refractionExample(T) {
  const r = T.shot?.refraction || [];
  return r.length ? r.reduce((a, b) => (b.alt < a.alt ? b : a)) : null;
}
export { wrap360 };
