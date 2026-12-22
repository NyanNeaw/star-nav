/* A star's colour from its B−V index, as a warm or cool white (sRGB). The hue is
   the star's own; it is a little stronger than the naked eye sees it, so it reads
   on a phone. B−V comes from the catalogue (data/stars.json). */
const KEYS = [[-0.3, 162, 188, 255], [0, 200, 216, 255], [0.3, 236, 240, 255], [0.6, 255, 243, 226], [0.9, 255, 224, 188], [1.2, 255, 206, 158], [1.7, 255, 178, 124]];
export function starRGB(bv) {
  const x = Math.max(-0.3, Math.min(1.7, bv ?? 0.6));
  let i = 0; while (i < KEYS.length - 2 && x > KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (x - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map(k => Math.round(a[k] + (b[k] - a[k]) * t));
}
