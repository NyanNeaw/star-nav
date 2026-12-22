// The film is one smooth shot, so its words must not hop: every label's plate, frame by frame at 60 fps.
// A label that changes sides must do it unseen (fading in from nothing), never at full strength.
//   node label_moves.cjs [--notilt] [--lang en]
const { openFilm } = require('./film_lib.cjs'), a = process.argv, lang = a.includes('--lang') ? a[a.indexOf('--lang') + 1] : 'th';
(async () => {
  const { b, p } = await openFilm({ scale: 1, lang, notilt: a.includes('--notilt') });
  const out = await p.evaluate(() => {
    const F = window.__film, bad = []; let prev = null, sides = 0;
    for (let i = 0; i < F.duration * 60; i++) {
      F.seek(i / 60); const m = F._lab.m, cur = new Map([...m].map(([n, o], k) => [n, { a: o.a * o.al, k: o.k, s: o.L.s }]));
      if (prev) {
        for (const [n, o] of cur) { const q = prev.get(n); if (q && q.k !== o.k) { sides++; if (o.a > 0.1) bad.push([+(i / 60).toFixed(2), n, 'hop']); } else if (!q && o.a > 0.25) bad.push([+(i / 60).toFixed(2), n, 'pops in']); }
        for (const [n, o] of cur) { const q = prev.get(n), d = q ? Math.hypot(o.s[0] - q.s[0], o.s[1] - q.s[1]) : 0; if (d > 40 && o.a > 0.1) bad.push([+(i / 60).toFixed(2), n, `its point jumps ${Math.round(d)} px`]); }
        for (const [n, q] of prev) if (!cur.has(n) && q.a > 0.25 && !F._lab.ghosts.some(g => g.L.text === n)) bad.push([+(i / 60).toFixed(2), n, 'pops out']);
      }
      prev = cur;
    }
    return { frames: Math.round(F.duration * 60), sideChanges: sides, bad };
  });
  console.log(JSON.stringify(out)); await b.close(); process.exit(out.bad.length ? 1 : 0);
})();
