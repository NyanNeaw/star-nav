# Star Nav: results, goal by goal

**How to read this.** Every number is labelled by where it comes from:
- **REAL**: measured on your two photos, or on published data (catalogues, gravity model, Astropy).
- **SIMULATED**: made by code from synthetic skies and modelled sensors. These numbers say what the method can do *if* the
  sensor numbers are right. They are not measurements on an iPhone.
- **NOT MEASURED**: needs a real iPhone or real people. The test to run is in [TESTS.md](TESTS.md).

The app is at the root of this repository (served by GitHub Pages at `/star-nav/`). The evidence is in `star-nav-lab/`.
Proofs and worked examples in Thai are in [MATH_TH.md](MATH_TH.md), and the choices made along the way are in [DECISIONS.md](DECISIONS.md).

## Summary

| # | Goal | Status | Main evidence |
|---|---|---|---|
| 1a | Median < 100 m on a stand | **Thailand: reached in simulation, with a thin margin, if the iPhone's sensor drift is under ~30 µg (unmeasured). Elsewhere on land: not reached, and proven impossible without a gravity model.** | SIMULATED median 96.5 m in Thailand (95% CI 92–99 m) and 85 m at Loei; 221 m on world land. Theorem 2 in MATH_TH. T2, T4 |
| 1b | Median < 5 km handheld | **Reached in simulation** | SIMULATED median 3.54 km at Loei, 3.23 km on world land. T5 |
| 2 | 99.9% correct ID in < 1 s with half the sky covered | **Reached in simulation for the 1× camera; iPhone speed NOT MEASURED.** It counts frames the app answers, and it declines 15% of frames (too few stars) | SIMULATED 8,473 answered, 3 wrong = 99.965% (95% lower bound 99.908%), slowest 0.755 s (Node). T6 |
| 3 | Anywhere on Earth, any night 2000–2050 | **Reached wherever there is a night, with two limits:** no stars in polar summer (proven); stand accuracy needs DUT1 typed in after Dec 2027 | Astropy check 2000–2050; ID and hand checks over the whole globe |
| 4 | First-time user answers in < 60 s | **NOT MEASURED** (needs people) | Estimate 40–45 s from the steps. T7 |
| 5 | Student within 1 km by hand in 10 min | **Arithmetic: reached (max 0.18 km in 2,000 cases). Time: NOT MEASURED** | `hand_check.json`. T8 |

**Your photos (REAL).** Both were opened as files and solved from their pixels:
- Photo 1: 95 stars, 0.84 px fit.
- Photo 2: 7 stars.

Neither carries a tilt, so neither can give a position. MATH_TH section 1 proves that the stars alone don't fix a position. The only effect
that could (refraction) pins "up" to no better than about 9° on a phone, roughly 1,000 km.
Assuming the camera pointed straight up would put you 366 km (photo 1) and 1,647 km (photo 2) off. Every named star's position agrees with Astropy to 0.082″ or better.

---

## Goal 1: accuracy

### What decides it

The position comes from the direction of "up" (gravity) measured against the stars: 1° of error in "up" is 111 km on the ground,
and 1″ is 31 m (MATH_TH 2.2). The phone's accelerometer has a fixed bias of up to about 15 mg (0.9°, about 100 km).
The app removes it by turning the phone between shots and solving for the bias together with the position (MATH_TH 2.5, Theorem 3).
After that, four things are left:

1. **Bias drift between shots ("wander").** Nobody publishes this for an iPhone. The simulation assumes 20 µg and sweeps 5–80 µg.
2. **Clock error.** 1 s is 464·cos φ m (MATH_TH 2.3). The simulation uses 0.1 s, a phone synced to network time.
3. **Gravity versus the map (deflection of the vertical).** This is a hard limit with no sensor fix (Theorem 2). The median over world land is 179 m.
   The app corrects it inside Thailand with a 3′ GGMplus grid, leaving 10 m.
4. **Handheld only: hand sway and pointing jitter.**

### Results (SIMULATED)

Each row comes from `star-nav-lab/sim/error_budget.mjs`; the full trial lists are in `results/budget_*.json`.
Protocols:
- **Stand:** tripod pan head, 8 shots of 60 s, turning 180° each time.
- **Handheld:** 4 shots of 3 s, turning 90°.

| Scenario | Trials | Median | 95% CI of median | p90 | Share under goal |
|---|---|---|---|---|---|
| Stand, Loei, gravity grid on | 1000 | **85 m** | 81–89 m | 159 m | 61% < 100 m |
| Stand, random places in Thailand, grid on | 1000 | **96.5 m** | 92–99 m | 186 m | 54% < 100 m |
| Stand, Loei, no gravity correction | 200 | 117 m | 107–129 m | 200 m | 38% < 100 m |
| Stand, random world land (no grid outside Thailand) | 200 | **221 m** | 184–251 m | 412 m | 19% < 100 m |
| Stand, same, sensor error only (gravity limit removed) | 200 | 77 m | — | 134 m | — |
| Stand, one shot only | 200 | 112 km | — | 217 km | 0% |
| Handheld, Loei | 300 | **3.54 km** | 3.35–3.81 km | 6.37 km | 76% < 5 km |
| Handheld, random world land | 300 | **3.23 km** | 2.96–3.48 km | 5.60 km | 84% < 5 km |
| Handheld, after the IERS table ends (DUT1 ±0.5 s) | 300 | 3.57 km | — | 6.38 km | 76% |
| Handheld, one shot only | 300 | 118 km | — | 215 km | 0% |

**What the stand result depends on** (Loei, grid on; 500 trials each, seed 1, so the base row reads 82 m here against 85 m in the 1000-trial run above):

| Changed | Median |
|---|---|
| bias wander 5 / 10 / **20** / 30 / 40 / 80 µg | 67 / 70 / **82** / 101 / 122 / 222 m |
| clock error 0.02 / **0.1** / 0.5 s | 72 / **82** / 182 m |
| noise density 70 / **150** / 300 µg/√Hz | 74 / **82** / 111 m |
| fixed bias **15** / 40 mg | **82** / 84 m (removed by turning, as Theorem 3 says) |

**Handheld depends on** (Loei, 300 trials each, seed 1):

| Changed | Median |
|---|---|
| hand sway 300 / **700** / 1500 µg | 1.73 / **3.54** / 6.77 km |
| 8 shots instead of 4 | 2.11 km |

### Verdict

- **Stand, in Thailand:** reached in simulation, but only just. The median is 96.5 m (CI 92–99 m) over random Thai places, and 85 m at Loei.
  It needs the iPhone's bias wander to be under about 30 µg (30 µg gives 101 m), and the clock within about 0.1 s.
  Whether a real iPhone is that stable is unknown. T2 measures the drift (3 hours on a table) and T4 measures the stand accuracy itself.
- **Stand, elsewhere on land: not reached.** The median is 221 m. Theorem 2 shows why: with a perfect sensor, the gap between gravity and
  the map alone has a median of 179 m over world land (GGMplus), so a 100 m median is impossible without a gravity model.
  What is missing is a world grid. At 5′ spacing it would leave a 12 m median at about 7 MB (`results/dov_residual.json`).
  Building it needs the whole 74 GB GGMplus set, and it was not built here.
- **Handheld: reached in simulation.** The median is 3.2–3.6 km. The largest unknown is how much a hand sways during a 3 s hold.
  At 1,500 µg the median would be 6.8 km. T5 measures it.
- **One shot is never enough.** The fixed bias gives about 110 km, so the app asks for 4 shots (handheld) or 8 (stand) and says why.

### Gravity data (REAL, from GGMplus)

`build/build_dov_grid.py` builds `data/dov_th.bin` from 12 GGMplus tiles, covering 5–21 N and 97–106 E in 3′ cells (230 kB).
`check/dov_residual.py` measures what different grid spacings leave behind:

| | Median | p90 | Under 100 m |
|---|---|---|---|
| World land, no correction | 5.81″ (179 m) | 13.7″ | 21% |
| Thailand, no correction | 7.18″ (222 m) | — | 9% |
| Thailand, with the 3′ grid | 0.33″ (10 m) | 3.3″ | 90% |
| Loei | 2.0″ N, −2.0″ E (89 m) | | after the grid: 0.2″ |

The remaining tail is short-wavelength mountain signal. Even 1.2′ blocks only bring p90 to 1.5″.

---

## Goal 2: star identification

`sim/bench_id.mjs` makes star lists the way a phone photo would show them:
- a random place on the whole globe and a random time 2000–2050;
- the camera pointed anywhere 20–90° up, at any roll;
- field of view 70–86° (the iPhone 1× lens), with lens distortion;
- faintest star 3.0–5.5 mag, 0.4 px position noise, 0.3 mag brightness noise;
- 10% of stars dropped, 0–6 fake specks (hot pixels, planes);
- **half of the frame masked** along a random line (trees, a roof, cloud);
- stars closer than 2 px merged.

The app's solver then runs with a **0.75 s limit** (DECISIONS D11b). All numbers are SIMULATED star lists, not photographs.

**What counts.** A frame is **wrong** if *any* star the app names is not that star. A frame the app declines ("not enough stars") is
**not answered**, not wrong. Both are reported, so declining too often can't hide.

### Main result: 1× camera, half the sky covered (seeds 31–34, 10,000 frames)

| | |
|---|---|
| Frames answered | 8,473 of 10,000 (84.7%) |
| Frames with any wrong name | **3** → **99.965% correct** (95% lower bound 99.908%, Poisson) |
| Stars named | 270,450, of which 3 wrong |
| Time per frame | median 4.2 ms, p99 425 ms, **max 755 ms**, 0 over 1 s (Node 22, one core of a 4-vCPU cloud machine) |

The 3 wrong frames each had the field right (pointing within 0.06°) and one faint star misnamed. In each, a noise speck sat
exactly where a hidden real star should be.

| Visible catalogue stars | Frames | Answered | Correct |
|---|---|---|---|
| 0–5 | 1,091 | 0 | — |
| 6–9 | 1,274 | 853 | 852 |
| 10–14 | 1,370 | 1,361 | 1,359 |
| 15–24 | 1,857 | 1,856 | 1,856 |
| 25 or more | 4,408 | 4,403 | 4,403 |

Almost every frame that goes unanswered has fewer than 10 visible stars. The solver needs at least 7 matched stars and a false-match
chance under 10⁻⁹ before it names anything.
- **Counting unanswered frames as failures**, the rate is 84.7% overall and 99.8% for frames with 10 or more stars (7,618 of 7,635). Read this way, goal 2 is **not reached**.
- **Where the limit really lies:** with one or two stars, identification is impossible for any method, because a single angle between two stars
  matches many catalogue pairs. For example, 66 pairs of stars brighter than mag 4 are 30° ± 0.05° apart, and 18 pairs are 10° apart. For 3–9 stars, **no limit is proven here**. A different solver might answer more of them; this one chooses to decline rather than guess.

### Other conditions (SIMULATED)

| Scenario | Frames | Answered | Wrong | Max time |
|---|---|---|---|---|
| 1×, whole sky open | 2,000 | 1,945 (97.3%) | 0 | 752 ms |
| Live video frames (720×1280, stars only to 2–4 mag) | 2,000 | 436 (21.8%) | 0 | 302 ms |
| Telephoto (25–40° field), half covered | 2,000 | 483 (24.2%) | 1 (field right, one name wrong) → 99.79% | 798 ms |
| No stars, only 10–70 random specks | 500 | 0 (correctly declined) | 0 | 792 ms |

- **Live video:** few stars show in a video frame, so the camera mode stacks 3 s of frames first. Whether that is enough on an iPhone is T1.
- **Telephoto:** this is **not reached**. The solver is built for wide fields and runs out of time on most telephoto frames.
  The app asks for the 1× lens (DECISIONS D11c).

### Speed on a phone (NOT MEASURED)

- **Chromium with an iPhone user agent** (the in-app speed test, gear → ทดสอบความเร็ว): 200 frames, 169 answered, 169 correct,
  median 3.1 ms, p99 204 ms, max 416 ms. This is the development machine, not an iPhone.
- **Star detection:** before identification, finding the stars in photo 1 took 151 ms (Node).
- **On an iPhone:** T6 runs the same speed test in Safari.

### History of the fixes

The first runs had 11 wrong in 8,394 answered (99.87%). DECISIONS D10 describes each fix and the failure it came from.
The earlier runs are kept in `results/bench_history/`.

---

## Goal 3: anywhere, any night, 2000–2050

**Star positions are right for the whole period (REAL, checked against Astropy 8.0.3).** `check/astropy_check.py` compares
the app's engine (`astro.js`) with Astropy on random stars, places and times from 2000 to 2050. Results are in `results/astropy_check.json`:

| Quantity | Median | p99 | Max |
|---|---|---|---|
| Apparent place (3,000 cases) | 0.010″ | 0.042″ | 0.67″ |
| Altitude, no air | 0.006″ | 0.034″ | 0.15″ |
| Altitude with refraction, 15–90° up | 0.006″ | 0.034″ | 0.15″ |
| Altitude with refraction, 10–15° up | 4.5″ | 10″ | 10″ |
| Altitude with refraction, 5–10° up | 12″ | 26″ | 27″ |
| GAST | 0.003″ | 0.012″ | 0.017″ |
| GMST formula the students use | 0.021″ | 0.063″ | 0.070″ |
| DUT1 interpolation | 0.2 ms | 0.7 ms | 1.1 ms |
| Zenith → latitude/longitude | 0.06 m | 0.33 m | 0.41 m |

- Azimuth × cos(altitude) has a median of 0.22″ and a maximum of 31″. The large values are all near the zenith, where Astropy and the app
  put the polar-motion step in different places. Position comes from altitudes, so this does not affect it (last row).
- Below 15° up, the two refraction models differ. Neither is exact there, because real air differs from both. The hand method's star picker
  uses only stars 25–75° up.

**The stars in your photos (REAL).** For the 102 stars the app named (95 in photo 1 at 21:28, 7 in photo 2 at 21:21), the app's altitude
and azimuth from Loei agree with Astropy to a median of 0.039″ and a maximum of 0.082″. The largest altitude difference is 0.016″ (`results/photo_stars_astropy.json`).

**Everywhere on the globe.** Every simulation draws places uniformly over the whole sphere, or over |lat| < 85° for the hand method,
and times uniformly over 2000–2050. Nothing needs Polaris. The southern sky works the same way.

**Limits that no method can beat** (MATH_TH section 7):
- **No night, no stars.** Above 66.56° latitude around the June solstice (or below −66.56° in December), the Sun never sets.
  Above 54.56°, the sky never gets darker than nautical twilight then.
- **Earth's rotation can't be predicted far ahead.** The bundled IERS table is measured to Dec 2026 and predicted to Dec 2027.
  After that, |DUT1| ≤ 0.9 s is all that is known while leap seconds last (to 2035 at the latest). That is up to 420·cos φ m.
  The app says so, and you can type DUT1 in. Handheld results don't change (3.57 km against 3.54 km). On a stand, 100 m after 2027 needs DUT1 typed in.
- **Gravity outside Thailand** limits stand accuracy (goal 1).

---

## Goal 4: a first-time user in under 60 seconds (NOT MEASURED)

This needs people (T7, and T9 for one hand in the dark). What the app does to make it likely:
- It opens straight onto the live sky with one button (ถ่ายฟ้า) within thumb reach. There is no mode to choose.
- The iOS permission prompts appear on the first tap.
- Each shot is a 3-second hold with a ring countdown. After a shot, the app says which way to turn ("อีก 3 ทิศ").
- An answer appears after the first shot: the biggest text on screen is the place, or "ยังบอกชื่อที่ไม่ได้" with the ± when the
  circle is too wide to name one. It gets better with each shot.
- Photo import, typed angles, the hand method and the simulator sit in เครื่องมือ, out of the main flow.

Estimate from the steps: 1 tap, 2 permission prompts, then 4 × (3 s hold + about 1 s solve + about 5 s turning), about 40–45 s.
This is an estimate, not a measurement. Test T1 (does Safari's camera see stars at all) comes first. If it fails, this goal fails with
the live camera and depends on a photo instead.

---

## Goal 5: a student, by hand, within 1 km in 10 minutes

**Arithmetic (SIMULATED cases, checked by code).** `sim/hand_check.mjs` runs the method in `hand.js`, a step-by-step replica of the
calculator work, rounding every written number as the student is told to. It covers 2,000 random places (|lat| < 85°) and times (2000–2050).
Results are in `results/hand_check.json`:

| Method | Cases | Hand vs app: median | p99 | max | Over 1 km |
|---|---|---|---|---|---|
| Two stars (34 numbers written) | 2000 | 87 m | 153 m | 182 m | 0 |
| Two stars, no rounding | 2000 | 85 m | 147 m | 180 m | 0 |
| Polaris + one star, 2 passes (23 numbers) | 871 | 115 m | 334 m | 402 m | 0 |
| Distance to a destination (haversine vs ellipsoid) | 2000 | 0.05 km | 0.16 km | 0.21 km | 0 |

The app itself lands within 9 m of the true point from the same rounded inputs. The hand-vs-app gap comes from Bennett's refraction formula
(MATH_TH 3.2), not from rounding.

**Time (NOT MEASURED).** T8 gives 10 students the method sheet (MATH_TH section 3) and a case each, and times them.
`sim/hand_cases.mjs` prints ten cases with an answer key (`results/hand_cases.md`). The full worked example in MATH_TH section 6 can be checked line by line.

---

## Your two photos

`sim/solve_photos.mjs` processes both from their pixels (`results/photos_solved.json`). Neither photo is in the repository (DECISIONS D3).

| | Photo 1 (1000025151.jpg) | Photo 2 (1000025150.jpg) |
|---|---|---|
| Size | 1440 × 1920 | 1290 × 1720 |
| Points detected | 200 | 49 |
| Stars matched | 95 | 7 |
| Fit | 0.84 px rms | 0.82 px rms |
| Chance of a false match | 10^−223.5 | 10^−9.9 (just past the 10^−9 bar) |
| Field of view (diagonal) | 83.0° | 83.4° |
| Centre of the frame | RA 316.34°, Dec +20.28° | RA 315.34°, Dec +32.11° |
| Taken at (UTC+7, as you gave) | 21:28 | 21:21 |
| Centre as seen from Loei at that time | 86.7° up, azimuth 31° | 75.2° up, azimuth 9° |
| Planets in frame | none | none |
| Tilt in the file | none | none |
| Error if "straight up" were assumed | 3.29° ≈ 366 km | 14.81° ≈ 1,647 km |

What the files contain (REAL): an EXIF Orientation tag and nothing else, with no capture time and no Apple MakerNote. They look re-saved
(37 kB and 15 kB). The times used are the ones you gave.

---

## The redesign

The interface was rebuilt around one flow: **shoot → answer → map**. The live sky, the shot and the map fill the screen; each
screen has one main action within thumb reach. The math and the accuracy results above did not change (e2e still returns
0.000 m; hand_check, hand_example, hand_cases and the Astropy cases are byte-identical; DECISIONS D46).

**How it was decided.** Three directions were drawn as real iPhone-size screens and compared
([`design/directions/board.jpg`](design/directions/board.jpg); all three kept as HTML): A "instrument" (near-black, one amber accent,
Anuphan), B "title card", C "star chart". A was built (D29). For the film's steps 3–5, a 3D "dome" and a flat "chart" were
compared on video ([`videos/film-steps3-5-dome-vs-chart.mp4`](videos/film-steps3-5-dome-vs-chart.mp4)); the dome was built (D38).

**What a person sees.**
- **Answer** (D32): the place in plain words is the biggest thing on screen, then the coordinates, then "อาจคลาดได้ราว ±n".
  When the circle is too wide to name a place it says so ("ยังบอกชื่อที่ไม่ได้ ±111 กม."). Details are in a pull-up sheet.
  Time and time zone appear only when missing or wrong (D33).
- **Map** (D41, D42): the offline OSM map of Thailand, the position as an error circle, never a dot. A tap drops a pin with the
  nearest place, km ± σ, bearing and an arrow that turns with the phone, corrected by the star fix (or the WMM declination);
  inside the circle it says "คุณอาจอยู่ที่นั่นแล้ว". Dragging and pinching never drop a pin.
- **Method view** (D36–D39, D49–D61): never autoplays. ดูวิธีคิด → ดูแบบหนัง or ดูทีละขั้น.
  - **The film** is one unbroken camera move through one 3D world, 63 s for four shots (D50–D59). It pushes into one of the photo's
    stars until its pixels are squares and raises them as a height map with the real background and 5σ threshold rising like
    water. Then it pulls back and tilts until the whole photo is terrain: every detected star a peak of its own pixels, the
    noise as bumps under one threshold plane across the photo, and only the peaks above it lit. Each peak shrinks into a point at
    the detector's centroid as the terrain settles flat, and these are the photo's dots. Then rays run from the photo behind the
    lens out to the sky dome, the solver's real decoy triangles fail for its real reasons, and the right triangle turns by the
    solver's rotation and scale and locks on. The dome then surrounds the Earth: gravity and the point overhead, the Earth turned
    to the time of the shot, and that one shot landing (labelled as one shot, with its ±111 km). The camera dives into the map,
    the other shots land around it, the points close in as the shared tilt error is taken out, and the circle shrinks to ±1.35 km.
  - **ดูทีละขั้น** has 12 steps, each beside the formula, that photo's numbers and one sentence; back, next, jump; closing returns
    to the answer as it was. Each step plays its own stretch of the film, in the same world and look, then holds and loops (D61).
    For the three steps the film doesn't spell out, it holds one moment and draws an extra from the solver's numbers: the pairs
    the check dropped and the real P (odds), the lens's bend ×20 and each round's miss (lens bend), and every star's refraction
    ×120 with the six passes (refraction).

  Every value in the film is checked against the solver. Exaggerations are labelled. Without a tilt it stops at "which way is
  down?". Saved results reopen it offline.
- **Typed angles and hand methods** (D43) end on a globe with each star's circle of position, and every hand step has a small drawing
  with its real numbers.
- **Demo** (D40): one tap ("ดูเดโม (จำลอง)") runs four simulated shots through the real pipeline, the film, the map and a pin,
  about 94 s, labelled simulated on every screen.
- **Red mode** (D34) turns everything red, the map and film included. Thai by default, English in settings or tools.

**Checks** (all in headless Chromium at iPhone 15 size on a 4-core Linux machine; none is an iPhone):

| Check | Script | Result |
|---|---|---|
| Every method-view number equals the solver's | `shots/method_values.cjs` | 209 solver values, 101 rows on screen, 169 film checks (pixels, the whole-photo terrain, centroids, rotation, scale, lock, decoys, Earth, each shot's landing, the corrected points, the shrinking circle, the map fade, the step view's extras, every label, camera smoothness): 0 mismatches; no-tilt ends on the question (D44, D55) |
| Saved result reopens offline with its method view | `shots/saved_offline.cjs` | pass: same coordinates, simulated tag kept, 63.2 s film with map |
| Works offline, keeps the site's other caches | `shots/offline.cjs` | pass |
| Loads with no errors | `shots/smoke.cjs` | pass |
| An opened photo always has a way out (D62) | `shots/ways_out.cjs` | 17 checks, with the simulated camera and with none: shoot again, back to camera, see the result, start over, an unreadable file |
| The Moon or a lamp is one blob, and a failed photo says why (D63) | `shots/glare.cjs` | 10 checks on SIMULATED pictures: a crescent is one blob with no stars left in it, the answer names the glare and the 2 other points, 2 points alone say "only 2", the demo sky with a crescent still solves (22 stars named). The 4 demo shots' star lists and the two real photos' results are unchanged |
| Film labels never hop or pop (D64) | `shots/label_moves.cjs` | every frame at 60 fps, with and without a tilt: 0 hops, 0 pops |
| Frame cost (proxy for 60 fps, D45, D60) | `shots/frame_cost.cjs` | at 2×: map p50 9.5–11.6 ms, p95 16–19 ms; film p50 10.4–13.4 ms, p95 25–33 ms (budget 16.7 ms; runs on this VM vary by about 30%), about 1,000–1,200 of 3,792 frames over. Played live with the resolution drop (`film_play.cjs`): 57.9–58.1 fps, 105–124 late frames of about 3,700; no-tilt 57.6–58.0 fps. Headless CPU drawing, not a phone. Real iPhone: T13 |
| First download | the service worker's file list | 48 files, 5.19 MB (limit 15 MB) |
| In-app speed test | `shots/bench_browser.cjs` | 169/200 answered, all correct, p50 2.9 ms, p99 186 ms |

**Videos** (in [`videos/`](videos/), all **simulated** data, labelled on screen):

| File | What | Made by |
|---|---|---|
| `film-th-simulated-4shots.mp4` | The one-shot film for four shots, 63.2 s, frame by frame at 60 fps | `shots/film_video.cjs` |
| `film-th-simulated-1shot.mp4` | The film for one shot: it stops at that shot's landing and its ±111 km | `shots/film_video.cjs --shots 1` |
| `film-th-simulated-notilt.mp4` | The film for a shot without tilt: it ends asking which way is down | `shots/film_video.cjs --notilt` |
| `steps-th-simulated.mp4` | Step by step: answer → ดูวิธีคิด → 12 steps → a jump back → close to the answer | `shots/steps_video.cjs` |
| `demo-th-simulated.mp4` | The one-tap demo, real time | `shots/demo_video.cjs` |
| `film-steps3-5-dome-vs-chart.mp4` | The two styles compared for steps 3–5 of the first film (the old scenes, since replaced by the film in the step view, D61) | an earlier `film_video.cjs --style` |

The step and demo videos are recorded in real time in headless Chromium, so a stutter in them says nothing about an iPhone.

Stills of the film, the start, middle and end of each part with a contact sheet, are in [`screenshots/film/`](screenshots/film/)
(four shots), [`screenshots/film-1shot/`](screenshots/film-1shot/) and [`screenshots/film-notilt/`](screenshots/film-notilt/), made by
`shots/film_stills.cjs`.

**Not tested yet** (needs a real iPhone or real people): T9–T17 in [TESTS.md](TESTS.md), listed in "What is still missing" below.

---

## Screenshots

Taken with Playwright's Chromium at iPhone 15 size (393 × 659 viewport, ×2) by `shots/shoot.cjs`. This is not Safari on a real
iPhone (T13, T16). Every answer in them comes from the **simulated** demo shots or a simulated camera feed, and says so on screen.
Your two photos are not in the repository, so the redesign has no screenshots of them; the old interface's screenshots of them are
in the history of PR #1 (commit 9fe3917). They are in [`screenshots/`](screenshots/):

| File | What it shows | Data |
|---|---|---|
| ![](screenshots/01-no-camera.png) `01-no-camera` | First screen with no camera: what happened, what to do, ดูเดโม (จำลอง) | — |
| ![](screenshots/02-demo-countdown.png) `02-demo-countdown` | The one-tap demo, shot 1 counting down; the bar says simulated | SIMULATED |
| ![](screenshots/03-sky-simulated-camera.png) `03-sky-simulated-camera` | The live sky through a simulated camera feed, stars named | SIMULATED camera |
| ![](screenshots/04-shooting.png) `04-shooting` | Holding still: the shutter ring fills over 3 s | SIMULATED camera |
| ![](screenshots/05-answer-camera-one-shot.png) `05-answer-camera-one-shot` | One shot from the camera: "too wide to name a place, ±111 km" | SIMULATED |
| ![](screenshots/06-answer-one-shot.png) `06-answer-one-shot` | Same, from the demo shots | SIMULATED |
| ![](screenshots/07-answer-four-shots.png) `07-answer-four-shots` | Four shots: เลย, 610 m south of the town, ±1.3 km | SIMULATED |
| ![](screenshots/08-answer-details.png) `08-answer-details` | The sheet pulled up: shots, stars, time | SIMULATED |
| ![](screenshots/09-method-choose.png) `09-method-choose` | ดูวิธีคิด: the film or step by step | SIMULATED |
| ![](screenshots/10-film-pixels.png) `10-film-pixels` | Film (one shot): pushed into one detected star until its pixels are squares | SIMULATED |
| ![](screenshots/11-film-terrain.png) `11-film-terrain` | Film: the whole photo as terrain, every detected star a peak, the 5σ threshold plane across it | SIMULATED |
| ![](screenshots/12-film-rays.png) `12-film-rays` | Film: the photo behind the lens, rays out to the sky dome | SIMULATED |
| ![](screenshots/13-film-lock.png) `13-film-lock` | Film: the catalogue triangle locked onto the photo's three stars | SIMULATED |
| ![](screenshots/14-film-earth.png) `14-film-earth` | Film: gravity, the point overhead, the Earth turned to the time of the shot | SIMULATED |
| ![](screenshots/15-film-map.png) `15-film-map` | Film: down into the map and the error circle | SIMULATED |
| ![](screenshots/16-steps-01.png) `16-steps-01` | Step view, step 1: drawing, formula, real numbers, one sentence | SIMULATED |
| ![](screenshots/17-steps-04-triangles.png) `17-steps-04-triangles` | Step 4: the triangle and its side ratios | SIMULATED |
| ![](screenshots/18-steps-06-odds.png) `18-steps-06-odds` | Step 6: the odds | SIMULATED |
| ![](screenshots/19-steps-08-gravity.png) `19-steps-08-gravity` | Step 8: which way is down | SIMULATED |
| ![](screenshots/20-steps-12-shots.png) `20-steps-12-shots` | Step 12: ±111 → ±7.88 → … km as shots are added | SIMULATED |
| ![](screenshots/21-map.png) `21-map` | The map: an error circle, never a dot | SIMULATED |
| ![](screenshots/22-map-pin.png) `22-map-pin` | A tapped pin: place, km ± , bearing, arrow (north up: no compass here) | SIMULATED |
| ![](screenshots/23-map-pin-inside.png) `23-map-pin-inside` | A pin inside the circle: "you may already be there" | SIMULATED |
| ![](screenshots/24-tools.png) `24-tools` | เครื่องมือ: photo, typed angles, by hand, simulator, saved, demo | — |
| ![](screenshots/25-angles.png) `25-angles` | Typed star angles | — |
| ![](screenshots/26-angles-globe.png) `26-angles-globe` | Typed angles answer with its circles of position on a globe | SIMULATED altitudes |
| ![](screenshots/27-hand-two-stars.png) `27-hand-two-stars` | By hand, two stars: what is given | SIMULATED example |
| ![](screenshots/28-hand-steps.png) `28-hand-steps` | By hand: each step with a small drawing and its number | SIMULATED example |
| ![](screenshots/29-hand-globe.png) `29-hand-globe` | By hand, two stars: the two circles cross | SIMULATED example |
| ![](screenshots/30-hand-polaris-globe.png) `30-hand-polaris-globe` | By hand, Polaris: the circle is a latitude line | SIMULATED example |
| ![](screenshots/31-hand-distance.png) `31-hand-distance` | By hand, distance and direction | SIMULATED example |
| ![](screenshots/32-simulator.png) `32-simulator` | Accuracy simulator | SIMULATED |
| ![](screenshots/33-saved-empty.png) `33-saved-empty` | Saved results, none yet: what to do | — |
| ![](screenshots/34-settings.png) `34-settings` | Settings: language, red mode, weather, technical values, offline | — |
| ![](screenshots/35-answer-no-tilt.png) `35-answer-no-tilt` | Stars named, no tilt: stops at "which way is down?" | SIMULATED |
| ![](screenshots/36-answer-no-stars.png) `36-answer-no-stars` | No stars found: what to do | SIMULATED |
| ![](screenshots/37-answer-too-few.png) `37-answer-too-few` | Too few stars: what to do | SIMULATED |
| ![](screenshots/38-answer-no-time.png) `38-answer-no-time` | A photo with no time: type it in | SIMULATED |
| ![](screenshots/39-answer-time-wrong.png) `39-answer-time-wrong` | A time when the Sun was up: say so, fix it | SIMULATED |
| ![](screenshots/40-red-answer.png) `40-red-answer` | Red mode: the answer | SIMULATED |
| ![](screenshots/41-red-map.png) `41-red-map` | Red mode: the map too | SIMULATED |
| ![](screenshots/42-en-no-camera.png) `42-en-no-camera` | English: no camera | — |
| ![](screenshots/43-en-answer.png) `43-en-answer` | English: the answer | SIMULATED |
| ![](screenshots/44-en-map.png) `44-en-map` | English: the map with a pin | SIMULATED |
| ![](screenshots/45-en-steps-earth.png) `45-en-steps-earth` | English: step 10, Earth turns | SIMULATED |

The images are narrow previews. Open a file for full size. The date fields show Chromium's own format. Safari on an iPhone draws its own.

---

## What is still missing

| Missing | Why it matters | How to get it |
|---|---|---|
| iPhone accelerometer drift (Allan deviation at 60 s) | Decides goal 1 on a stand | T2: 3 h on a table with the in-app sensor log, then `check/allan.py` |
| Whether Safari's live camera sees stars | Camera mode, goal 4 | T1 |
| Apple MakerNote tilt sign and axes | Photo mode with a tilt | T3 |
| Real stand and handheld accuracy | Goal 1 | T4, T5 |
| Solver speed on an iPhone | Goal 2, under 1 s | T6, in-app speed test |
| First-time user time | Goal 4 | T7 |
| Student time by hand | Goal 5 | T8 |
| A first-time user, Thai, one hand, in the dark | The redesign's first "done means" | T9 |
| A stranger explains the method after one viewing | The film and step view | T10 |
| Red mode over the live camera and the map on iOS | Night vision | T11 |
| iOS permission prompts and refusals | Every screen says what to do | T12 |
| 60 fps on an iPhone | Film, map, step view | T13 (Chromium proxy: see "The redesign") |
| The compass held up vs flat; the star-fix correction | The map's arrow | T14 |
| Home Screen install and offline on iOS | Works offline | T15 (Chromium: passes) |
| Safe areas on real devices | Thumb reach, nothing hidden | T16 |
| The demo on a real phone | Judges, indoors | T17 |
| World gravity grid | Stand accuracy outside Thailand | Build a 5′ grid from all GGMplus tiles (about 74 GB to download, about 7 MB to ship) |

## Reproduce

See [README.md](README.md).
