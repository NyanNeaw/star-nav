# Decision log

The brief said not to ask questions. These are the choices made without asking.
For each one: what was chosen, why, and what it costs. Later entries refer to earlier ones by number.

## Scope and honesty

**D1. Its own repository, app at the root.** The app's files sit at the root of `NyanNeaw/star-nav`. GitHub Pages serves a
project repository at `/star-nav/`, so the app runs from there with no build step and no dependencies (all its paths are relative).
The evidence (simulations, checks, results, docs) is in `star-nav-lab/`. Pages serves that folder as plain files too, but the app
never loads it. The app first lived in `public/star-nav/` of the `nyanneaw.github.io` site. It moved here so that it has its
own history, and so that the site's build has nothing to do with it.

**D2. "Simulated" is said every time.** Every number made from synthetic skies or simulated sensors carries the word SIMULATED.
This applies in the results JSON (`"simulated": true` or a `note`), in the docs and in the app. The simulator page has a fixed banner,
and the hand-method example is titled "ตัวอย่าง (ข้อมูลจำลอง)". The only real-world inputs are the two photos you sent,
the published catalogues and models, and Astropy.

**D3. Your photos are not committed.** They are your files, and they show a place. The repository instead holds:
- what was measured from them: `results/photos_solved.json`, which has star positions and fits but no pixels;
- screenshots of the app showing photo 1, as evidence that it runs on a real photo.

The photos were read as files (JPEG, 1440×1920 and 1290×1720). Star positions were measured from the pixels, not guessed.

**D4. The photos alone can't give a position, and the app says so.** Neither file has a tilt. As the brief says, "no tilt saved":
their EXIF holds only an Orientation tag, with no capture time and no Apple MakerNote. They look re-saved (37 kB and 15 kB),
so the times used are the ones you gave. Without the direction of "up",
the set of stars fixes only where the camera pointed in the sky, not where on Earth it stood. MATH_TH.md section 1 proves this.
The app identifies the stars and then asks for the tilt. It does not invent a tilt. The report shows what
assuming "pointed straight up" would have cost: 366 km for photo 1 (21:28) and 1,647 km for photo 2 (21:21).

## Astronomy

**D5. Full IAU 2006/2000B, not a textbook shortcut.** A stand needs 0.1″-class star positions: 100 m is 3.2″.
The full model does this in about 1 ms. Each step was checked against Astropy (REPORT.md, "Astropy check").

**D6. Catalogue: HYG v4.1, Hipparcos stars to V = 6.0 (5,041 stars).** It is small enough to ship (378 kB),
and it has proper motions and parallaxes for 2000–2050. Licence CC BY-SA 4.0, credited in the app's settings
under "ที่มาของข้อมูล".

**D7. Earth orientation: the IERS finals2000A table is shipped (5-day steps, 2000 to Dec 2027).**
It was last measured at MJD 61377 (Dec 2026); after that it is the IERS prediction. Past the table's end the app warns,
and it lets you type DUT1 yourself. DUT1 stays within ±0.9 s while leap seconds exist. That is up to 420 m·cos φ, so it
matters on a stand (`budget_hand_after2027.json` shows it doesn't matter handheld). Leap seconds stop by 2035
(CGPM 2022, Resolution 4), after which |DUT1| may grow past 0.9 s.

**D8. Refraction: ERFA's refco model** with the pressure and temperature you set (default 1010 hPa, 25 °C).
Below 15° up, any refraction model is uncertain (by up to 27″ at 5–10° against Astropy's model, and more because real air
differs from the model). So the hand method's star picker only takes stars 25–75° up, and the camera is aimed 60–70° up.
The hand method uses
Bennett's formula instead, because it fits on a calculator. Its ≈3% difference is the main reason the hand answer is
about 90 m from the app's (D20).

## Finding the stars (goal 2)

**D9. A home-made plate solver instead of astrometry.net.** astrometry.net's index files are hundreds of MB, and it is C code.
The solver here is in plain JavaScript, using the same core idea.
1. Hash triangles of bright image stars.
2. Look up catalogue triangles of the same shape.
3. Fit a rotation (Kabsch).
4. Check every other star.
5. Accept only if the match is too good to be chance: at least 7 matched stars, and the binomial log-odds must be > 9, meaning fewer than one false lock in a billion.

**D10. Benchmark fixes that came from the failures** (REPORT.md, goal 2, shows the history):
- **Rescue a fit with the wrong scale.** If a fit explains less than half the stars, retry with the focal length ×0.94…×1.10 and keep the result that matches more stars.
- **Score k−2, not k.** The 3 stars of the seed triangle can't count as evidence for it. Counting them caused the one real false lock found (seed 22, frame 1842, 7 matches).
- **Don't name a "star" that is too faint for this photo.** A match more than 0.75 mag fainter than the second-faintest matched star is kept for the fit but left unnamed. Every wrong label left in 10,000 frames was this case: a speck of noise exactly where a real faint star is hidden.

**D11. What counts as correct.** In each frame, every star the app *names* must be that star.
Two stars closer than 130″ are one blob on a phone and count as either. A frame where the app says "not enough stars" counts as
not answered, not wrong. Accuracy is wrong answers divided by answered frames. The answer rate is reported next to it, so
refusing too often can't hide. "Half the sky covered" means half the frame is masked, split by a random line through the frame.

**D11b. Time limit: 0.75 s for the solver.** Goal 2 says under 1 s. On photo 1, star detection took 0.15 s (Node).
The solver stops after 0.75 s, which leaves room for detection. A frame it can't solve in time counts as "not answered".
The camera mode and the in-app speed test use the same 0.75 s. An earlier limit of 0.95 s let one frame without stars finish at 1.003 s,
which is why it was lowered. The runs made at 0.95 s are kept in `results/bench_history/`. Photo mode allows 4 s, because a picked photo is
not a live view. Goal 2 is measured at 0.75 s.

**D11c. Only the 1× lens.** The solver is tuned for the main camera's 70–86° field. On telephoto fields (25–40°), most frames
run out of time, and the app tells you to use the 1× lens. REPORT.md, goal 2, shows the telephoto numbers anyway.

## Position (goal 1)

**D12. The session solve estimates the tilt sensor's error rather than trusting it.** The unknowns are latitude,
longitude, the phone-to-camera rotation (3) and an accelerometer bias (3). Turning the phone between shots
makes a fixed bias show up as a circle, so it can be separated from the position (MATH_TH.md section 2.4). An early version
modelled the bias as a rotation, which is wrong when the roll changes between shots. That gave a 2.7 km median on the stand.
Modelling it as an additive vector in the accelerometer's own axes fixed it.

**D13. The stand protocol is 8 shots of 60 s, turning 180° each time.** A real tripod's pan axis keeps the roll. A 60 s
average beats down white noise. The 180° turn makes the bias reverse. Handheld is 4 shots of 3 s, turning 90°.

**D14. Simulated sensor numbers.** They come from consumer MEMS datasheets:
- noise 150 µg/√Hz;
- fixed bias up to 15 mg;
- clock 0.1 s;
- for handheld, about 700 µg of hand sway per shot and 4° pointing jitter.

The one number nobody publishes for an iPhone is how much the bias wanders from one minute to the next. The simulation uses 20 µg and
reports a sweep from 5 to 80 µg, because the stand result depends on it. Test T2 measures it.

**D15. Gravity correction (deflection of the vertical) for Thailand only.** Stars and a level give the direction of local
gravity. Maps use the ellipsoid. The angle between the two is typically 5.8″ (179 m) over land (GGMplus). That alone makes a
100 m median on a stand impossible without a gravity model (MATH_TH.md section 2.3). The app ships a 3′ grid from GGMplus
(Hirt et al. 2013) for 5–21 N, 97–106 E. It is 230 kB and leaves a median residual of 10 m. A world grid at 5′ would be about 7 MB, and building it needs
the full 74 GB GGMplus download, so it was left out. Outside Thailand the app says so: "may be about 200 m further off".

**D16. Polaris is a choice, not a requirement.** The general solver works from any stars. That covers the southern sky and
nights when Polaris is behind something. Polaris is used where it helps the person: the default first row in Star angles mode, and
the second hand method (latitude almost straight from its altitude).

**D17. Planets and the Moon are not in the catalogue.** A planet is just an unmatched bright dot, and the solver ignores it.
The fit is only accepted if the rest is too good to be chance (D9), so a planet can't cause a false match. It only costs a matched star.
The app does not label planets. `astro.js` has a low-precision planet ephemeris (arcminutes, checked against Astropy), which the lab
used to confirm that no planet was in your photos.

## Camera, photo and sensors (iPhone)

**D18. Live camera via `getUserMedia`, stacking frames.** Safari doesn't give a web page long exposures. The app asks for the
largest environment camera stream (ideally 3840×2160) and averages 3 s of frames to lift faint stars. Whether that
shows enough stars on a real iPhone is unknown, as the brief says. Test T1 settles it. If it fails, Photo mode
and Star angles mode don't need the live camera.

**D19. Tilt from a photo's own metadata (Apple MakerNote tag 0x0008) is unverified.** ExifTool documents this tag as
"AccelerationVector". Its sign convention and axes here are a reasoned guess, not a measurement. Test T3 checks them,
and it is a one-line fix if wrong. Neither of your photos has the tag, which is the same finding as D4.

## Hand method (goal 5)

**D20. Two-star closed form as the main method.** It needs only a calculator, no iteration and no tables beyond what the app
prints. The steps are 34 numbers written down. The rounding rules are fixed and stated:
- 4 decimals for degrees;
- 6 for vector components and hours;
- 2 for refraction in arcmin.

They were chosen so rounding costs under 0.2 km. The student uses GMST (one formula), so the app prints α′ = apparent RA − equation
of the equinoxes; this hides nutation from the student without losing accuracy.

**D21. The sign rule for the two mirror answers** ("is star 2 on your left as you face star 1?") replaces asking the
student to choose between two solutions. The app prints the answer to that question with the table.

## Interface

**D22. Thai first, English toggle, light by default.** These follow your UI rules (tetouirules):
- one accent colour, taken from the colour of the brightest star the app named in your sky (B−V → temperature → hue);
- dot titles and line icons;
- no emoji;
- springy motion that switches off with reduced-motion;
- the app's own pop-ups instead of `confirm()`.

**D23. Offline.** A service worker caches every file on the first visit (`sw.js`, cache `starnav-2`; the number goes up whenever a file changes). There are no network calls after that.
Settings and the language choice are kept in `localStorage`.

**D24. The speed test and sensor log live inside the app** (gear menu). Tests T2 and T6 then need nothing but the phone and the
published page.

## Process

**D25. One branch and one PR, not merged**, as asked. The generated data (`stars.json`, `eop.json`, the DOV grid)
is committed, so the site works without running Python. The scripts that make it are in `star-nav-lab/build/`.

**D26. Photo times corrected.** The first version had the two photo times swapped. They are now 1000025151.jpg (photo 1, 95 stars)
at 21:28 and 1000025150.jpg (photo 2, 7 stars) at 21:21, both UTC+7. Every result that depends on the time was rerun:
the photos' solve, the Astropy check of their stars, the refraction bound, and the screenshots.
The star identification does not depend on the time (7 minutes moves no star measurably against the others). What does change is
where the frame centre stood in Loei's sky, and so the error of a "straight up" guess. For photo 1 that is now 366 km (it was 488 km).
The rerun also updated the match odds (10^−223.5 and 10^−9.9). The old values were from before the k−2 scoring (D10); they are
not an effect of the time. Running with the old times gives the same new odds.

**D27. The service worker only clears its own caches.** Under `nyanneaw.github.io/star-nav/` the app shares an origin, and so a
cache store, with the main site. On update it now deletes only caches whose name starts with `starnav-`, never the site's.

**D28. Error-budget sweeps rerun.** While rerunning the tests after the move, the base results (`budget_hand.json`,
`budget_stand*.json`, `budget_stand_loeigrid.json` and the others) came out identical, but the sensitivity sweeps did not:
they had been saved from an earlier version of the simulator. They were all rerun with the current code (stand sweeps 500 trials,
hand sweeps 300 trials, seed 1). The verdicts did not change. The wander limit for a 100 m median is now stated as "under about
30 µg" (30 µg gives 101 m), where the old sweep had suggested about 25 µg. The self-test in `check/allan.py` was also fixed to the
datasheet (one-sided) noise convention, which the simulator already used: 150 µg/√Hz gives 13.7 µg at 60 s, not 19.4.

## Redesign (the instrument)

**D29. Direction A, "the instrument", was chosen.** Three directions were drawn as real iPhone-size screens (camera, answer, map) and
compared side by side (`design/directions/board.jpg`, all three kept in `design/directions/`):
A "instrument" (near-black, amber, Anuphan, a reticle and an altitude tape), B "title card" (huge poster type, a bar shutter) and
C "star chart" (a blue alt-az grid over the sky). A won because:
its shutter is the clearest thumb target and the answer has the clearest order of importance;
Anuphan stays legible at large Thai sizes, including long village names, which broke B's poster type;
amber is gentler on dark-adapted eyes than C's blue, and C's grid clutters the live sky.
Two things were borrowed: B's heavy type (Kanit Black) for the film's big words, and C's alt-az grid for the film's gravity step.
To change your mind, the two other mockups are kept as HTML; their tokens are in the `<style>` at the top of each file.

**D30. Where the brief overrides the user's UI rules (tetouirules).** The rules ask for a light default and coloured-dot panel titles;
the brief asks for a near-black screen, one accent and no coloured dots. The brief wins on those two. Everything else in the rules
still applies: line icons with labels for screen readers, short plain words, the app's own pop-up with the verb on the button,
toasts, spring and soft motion with a cause, reduced motion respected, no emoji, gradients, glow or blur, and empty states and
errors that say what to do.

**D31. One continuous space.** The camera, the shot, the photo and (later) the map all fill the screen behind the controls. The shot
is drawn in place of the video (the stacked frames, stretched so stars show), the matched stars ring in within 0.8 s (brightest
first, named stars in the accent), and the answer sheet rises at the same moment: nothing waits for the animation.
While the sheet is up, the picture slides up by 16% of the screen so its middle stays visible.

**D32. Naming a place, honestly.** The answer names a place only when the error allows it (`js/app.js`, `describe`):
error up to 2 km: the nearest village, hamlet or town within 12 km, "คุณอยู่ใกล้ …";
up to 30 km: the nearest town or city within 60 km, "คุณอยู่แถว …";
above 30 km: "ยังบอกชื่อที่ไม่ได้", with the best-known town within 30 km of the centre as a hint;
no OSM place within 40 km at all: "outside the map of Thailand", with the coordinates.
One shot from the in-app camera always carries the honest ±111 km of an uncalibrated tilt sensor (D-series above), so a single shot
never names a place; the sheet says how many more directions to shoot.

**D33. Time and time zone fill themselves in.** The camera uses the phone's clock; a photo uses its EXIF time and offset (the phone's
zone if the offset is missing). The time is shown only when it is missing (a box to type it, prefilled with the file's date) or looks
wrong: if the Sun was higher than −6° at the answer, the sky was not dark, and the box appears with that reason.

**D34. Red mode.** One rule makes everything red: the page is drawn grey (`filter: grayscale(1)` on the body) and a full-screen red
layer multiplies over it (`html.red::after`). The map, the photo, the film and every control are covered without a red palette for
each. Whether iOS Safari composites `mix-blend-mode` over a live `<video>` is not tested yet (TESTS.md, T11).

**D35. A simulated camera for testing, always labelled.** Headless Chromium has no camera, so `star-nav-lab/shots/fake_sky_y4m.mjs`
draws a simulated sky as a video file and `fakecam.cjs` plays it as the camera, with simulated tilt sensors and the sky's time.
It sets a test flag, and the app then labels the status chip "กล้องจำลอง" and every result "ข้อมูลจำลอง ไม่ใช่ผลจริง".

## The method film

**D36. The film follows the code, which differs from the brief's list in four places.** The brief's 12 steps were checked
against `solve.js`, `locate.js`, `detect.js` and `astro.js`. Where they differ, the film shows what the code does:
1. *Gravity comes before refraction, and they repeat.* The brief has refraction (8) then gravity (9). The code needs the zenith
   first, because refraction bends a star toward the zenith: `solveShot` takes "up" from gravity, finds the zenith (Z_sky = R·Z_cam),
   corrects every star for refraction and diurnal aberration toward that zenith, refits, and repeats 6 times. So step 8 is
   "which way is up" and step 9 is refraction, ending with the 6 passes (their real latitude and longitude, settling).
   Without a tilt, the film stops at step 8 and asks "ทางไหนคือข้างล่าง?".
2. *Wrong matches and the lens are fitted together.* Steps 6 and 7 are interleaved in `verify`: four rounds, each tighter
   (radius 0.012, 0.006, 0.0025, 0.0015 of the diagonal; magnitude 4.5, 5.5, 6, 6), each refitting rotation, focal length and k1
   (k1 only with 12 or more pairs), then a brightness check, then the odds. The film shows the drops and the odds in step 6 and the
   lens refit in step 7, and the numbers in step 7 are the four rounds' RMS.
3. *The search compares shapes, and usually the first hypothesis wins.* "Catalogue triangles fly past" shows the real catalogue
   triangles that the winning picture triangle was compared with in the index (same shape key bucket, up to 24, traced in
   `solve.js` as `hyp.box`): white ones had the same handedness, grey ones did not. Their key values are printed under them.
   The film does not invent other candidates: in the demo only one hypothesis was ever checked.
4. *There are corrections the list leaves out.* The catalogue is brought to the date of the shot (precession, nutation, annual
   aberration: the NPB matrix and `starApparent`), diurnal aberration is applied with refraction, and after the zenith is found
   polar motion (IERS x, y) and the local tilt of gravity (GGMplus ξ, η) are removed. Step 10 shows GMST, the equation of the
   equinoxes and GAST; step 11 shows the polar motion and gravity-tilt shifts in metres. In the demo these are 11 m and 160 m.

**D37. The film is drawn on a 2D canvas with a small 3D camera on the CPU, not WebGL.** Each frame is a few hundred points, lines and
an 8 × 8 grid of textured triangles for the photo. This draws the same in every browser (headless Chromium included, so the
videos are rendered by the same code), and the clock is deterministic (`seek(t)`), so a video is made frame by frame.
"One continuous camera": every step has a camera key, and the move between keys is a whip (exponential in and out) over the first
quarter of the step, then a slow drift while the idea holds. Impacts are a 0.35 s shake that decays, never a flash; reduced motion
turns off the whip, the drift and the shake.

**D38. Two styles for steps 3–5; the dome was chosen.** A "dome": the photo tips in 3D, rays fly out to a sky dome, the catalogue turns
on the dome. B "chart": the same steps face-on, the sky as a flat chart in front of the lens. Both were rendered from the same solve
(`star-nav-lab/videos/film-steps3-5-dome-vs-chart.mp4`, dome left, chart right). The dome won: it shows *why* a pixel is a direction
(the ray leaves the lens at an angle), it keeps one camera through all twelve steps, and the chart's lock step, though tidy,
looks like the picture is just moved around. To switch, set `localStorage['starnav.filmStyle'] = 'chart'`.

**D39. What is enlarged, and by how much, always labelled with the real value.** The lens bend (×20, real k1 shown), the pixel errors
(×40, real RMS counts down), refraction (×120, the real arcseconds and altitude of the lowest star), polar motion and the gravity
tilt (shown as real metres). Every star, triangle, angle and number comes from the trace of that picture.

**D40. The demo is the real pipeline on simulated pictures, and says so on every screen.** "ดูเดโม (จำลอง)" sits on the no-camera
screen (where judges indoors land) and in Tools. One tap: the worker draws four SIMULATED skies over Loei (15 Jan 2026, 21:30,
the phone facing S, W, N, E with a known tilt-sensor error of 0.55° and −0.4°); each goes through the same detector, plate solve
and session solve as a camera shot, with the shutter countdown, the tilt tape and the direction pips. The answer tightens
±111 km → ±7.9 km → ±1.6 km → ±1.3 km (about 170 m from the place the sky was drawn for). Then the film of the last picture
plays once and closes itself, then the map. This is not the method view autoplaying: the judge asked for the whole story.
Labels: the status chip reads "เดโม (จำลอง)", a bar at the top reads "ข้อมูลจำลอง ไม่ใช่ผลจริง" with a stop button, the answer
and the film carry the same tag. The displayed sky uses a fixed stretch (the camera's percentile stretch turns the simulated
horizon glow into grain); the solver gets the raw picture. `star-nav-lab/shots/demo_video.cjs` records it.

**D41. The map.** "ดูแผนที่" is the main button on every answer with a position. The offline OSM map of Thailand
(`data/map_th.bin`) opens on the error circle: amber outline, 10% fill, its true radius (at least 9 px so it never shrinks to a dot).
There is no centre dot: the middle of the circle is not more "you" than the rest. A tap drops a pin and opens a card: the nearest
named place within 3 km (else "x km from the nearest town", else the coordinates), the distance ± the answer's error, the true
bearing and direction, and an arrow. The dashed line starts at the circle's edge. A pin inside the circle says "คุณอาจอยู่ที่นั่นแล้ว"
and shows no line. Another tap moves the pin; a drag or pinch never drops one (MapView waits 260 ms to tell a tap from a double tap).
No directions. The pin is also the destination in the hand method's "how far to" page. The sky becomes the map: the picture scales up
past the viewer and fades while the map scales in (0.6 s; off with reduced motion). Red mode covers it like everything else.
`MapView.resize` now uses the layout size, not `getBoundingClientRect`, which included the entry transform and put taps 18% off.

**D42. The arrow and its ±.** The arrow shows true bearing minus where the phone points. Every real camera shot records the compass
heading over its 3 s (circular mean) beside the camera axis' true azimuth from the stars; their mean difference corrects magnetic
declination and the phone's own compass error together ("เข็มทิศแก้ด้วยดาวแล้ว", ± = the spread of those differences, at least 2°).
Without a star fix the heading is corrected by the World Magnetic Model 2025 declination (a 2° table over Thailand for 2027.0,
`build/build_decl.py`; −1.9° to +0.1°, Loei −0.97°), with ± the phone's accuracy reading or 15° when it gives none. With no compass the
dial is dashed, labelled "น. ขึ้น", and the arrow shows the bearing with north up; on iOS a "เปิดเข็มทิศ" link asks for permission.
Simulated shots never feed the correction. Whether iOS reports the same heading reference with the phone held up at the sky and held
flat, which the star fix assumes, needs a real iPhone (TESTS.md T14).

**D43. Circles of position and hand-step drawings.** The typed-angles answer and all three hand pages end on a globe: each star's
ground point (latitude δ, longitude α′ − GMST) with its circle of radius 90° − h, drawn one after another with the real numbers
in a legend (ground point, 90° − h = r, and r in km), then the answer as a ring (never a dot) and a close-in. The legend's numbers
come from `hand.circlesOf`, the same rounded steps the student writes down. The two-star page says the two circles cross twice and
the sign of c picks you; the typed-angles answer already lists the other crossing. The "how far to" page draws the route instead.
Every hand step has a 92 × 64 drawing beside it, made from that step's value and the ones around it (a dial for times and angles,
the horizon for altitudes, axes for vector parts, two rays for the dot product, the two crossings for c, a great-circle arc for the
distance). Refraction is drawn ×60 and Polaris's polar distance ×10, and the drawing says so; the distance arc says "not to scale".
They draw in as they scroll into view; reduced motion shows them drawn.

**D44. The method view's numbers are tested against the solver** (`shots/method_values.cjs`, results in
`results/method_values.json`). Four SIMULATED demo shots and one picture without tilt: 209 checks of the trace against the solver's own
output or an independent recomputation (the detector run again on the same pixels, both triangle shapes from the pixels and from the
catalogue, the binomial tail from n, k, p, sidereal time and polar motion from `makeContext`, refraction from the engine's formula,
the gravity-tilt grid looked up again, every "± after n shots" against the answer the solver gave after n shots), then 101 rows read
back off the steps view, then the film's 12 big numbers at the end of each step. All pass. The test found three things, fixed:
the picture centre was computed from an earlier rotation than the solver's final one (2·10⁻⁸°, now the same rotation); the odds step
showed only the chance for one triangle guess, while the solver decides on that times the number of shapes tried (a row now shows
log₁₀(P × shapes tried), equal to minus the solver's odds); "this shot φ, λ" is geodetic (after the gravity tilt) while the solver's
per-shot answer is astronomic: both are now compared with their own counterparts. The maths is unchanged.

**D45. Frame cost, measured, then cut.** `shots/frame_cost.cjs` times one frame at iPhone 15 size in headless Chromium, whose canvas
draws in software on this 4-core machine (a proxy; T13 is the real iPhone). At first the map took 15 ms per frame at the median
and up to 73 ms zoomed in, and the film's last step 27 ms. Measured per layer, the cause was the national border: one dashed line of
8,864 points, dashed along its whole length at street zoom. Changes, none to the data or the maths: long lines are cut into pieces of
64 points so off-screen parts are skipped; filled layers, and lines from zoom 9, are drawn from native Path2D chunks built once when
the map loads; minor roads appear from zoom 8.5 (was 7.5); the map and the film draw at 2× on a 3× screen; while a finger is
down a slow map moves a snapshot and draws sharp when the finger lifts; the film's backdrop map leaves out minor roads and rail.
Now: map 7.0 ms median, 12.2 ms 95th percentile, 15 ms worst; film 2.1 ms median, 15.2 ms 95th percentile, 23 ms worst (its last
step, the map dive). `results/frame_cost.json`. The film also draws each shot's own answer as a small ring and no longer puts a dot
in the middle of the shared circle.

**D46. Tests rerun on this branch.** e2e (60 noise-free frames back to 0.000 m), hand_check, hand_example, hand_cases, dump_engine +
astropy_check (results files unchanged), smoke, offline, saved_offline, method_values, and all eight ID benchmarks. The no-stars,
telephoto and video benchmarks gave identical accuracy fields. The five main ones, run all at once on 4 cores, answered about 1%
fewer frames with the same wrong count (seed 33: 3 wrong, as before): the solver has a time budget per frame. Seed 31 run alone
answered 2,124 of 2,500 against the stored 2,123, 0 wrong. The stored results (run alone) are kept. First download: 48 files,
5.18 MB (the limit is 15 MB). Fonts the app does not load moved next to the design mockups that use them; three unused ones deleted.

**D47. The final review.** Every screen was shot at iPhone size (`shots/shoot.cjs`, 45 screens) and looked at in sheets of six.
Changed: the no-stars and too-few answers lost an accent side bar (a template look) and now use the same big title as every
other answer; the saved-results empty state got a line icon; formulas in the step view wrap instead of clipping; the film's map
names towns only, because village names ran into its big words, and its OpenStreetMap credit moved off the play button; the typed
angles' star picker shows the whole name. The redesign had dropped the "works offline" line that TESTS.md relies on, so Settings
now has an ออฟไลน์ row ("ใช้ได้แบบออฟไลน์" once a service worker controls the page and its cache exists, else what to do).
Left as is: the one-shot answer shows both ดูแผนที่ and the "shoot again" advice, because a wide circle on a map is still useful.

**D48. How the videos are made.** The film is rendered frame by frame from its own clock (exact 30 fps). The step view and the
demo are recorded in real time. Playwright's `recordVideo`, and Chrome's screencast of an emulated 2× phone, both give CSS-size
frames (393 × 659), so `shots/screencast.cjs` makes the browser window itself the phone (`--force-device-scale-factor=2`, a
393 × 659 window) and records the screencast at 786 × 1318, then ffmpeg holds each frame until the next to make 30 fps.
Headless Chromium on a shared 4-core machine: a stutter in these says nothing about an iPhone (T13).

## The one-shot film

**D49. The film is one unbroken shot.** The 40 s cut (scenes, titles, big numbers) read as a slideshow. ดูแบบหนัง is now one
continuous camera move through one 3D world, 48.6 s with a tilt and 40.5 s without (`js/film.js`). Its eight parts run back to
back: push into one star (0–4.5 s), its pixels as a height map with the background and the 5σ threshold rising like water
(4.5–11), the dot sliding to the brightness-weighted centre (11–14), pull out as every detection lights up (14–18), orbit to the
side as rays run from the photo through the lens to the sky dome (18–22.5), the triangles (22.5–34.4), out until the dome
surrounds the Earth with gravity and the point overhead (34.4–38.2), the Earth turning to the time of the shot and down into the
map and the error circle (38.2–48.6). No cuts, title cards, flashes or formulas; the formulas stay in ดูทีละขั้น. The old scenes
are kept unchanged for the step view (`js/scenes.js`, renamed from `js/film.js`); the coastline loader moved to `js/world.js`.

**D50. One world, and what is not to scale.** The lens is at the origin and the photo sits behind it, as a camera's sensor does
(0.08 units behind; one pixel is 0.08 / f_guess). Seen from behind, the photo is upright and not mirrored, as when looking through
the camera, and a dot, the lens and the dot's sky point lie on one line (tested). The dome has radius 1. With a tilt, the world is
the answer's own horizon frame: up is the zenith the solver found, north is the celestial pole's direction on the horizon. So the
dome is the real sky over the place. The Earth (radius 0.3) sits under the observer so that the dome surrounds it; it is not to
scale, and its label says so ("โลก · ไม่ตามสัดส่วน"). The Earth is drawn in the same equatorial frame turned by an angle θ. At
θ = GAST the zenith point lands exactly on the phone (tested: 4 m on the film's Earth, from the trace's six-decimal zenith vector).
Brightness is drawn as height, with the brightest pixel 7 pixel-widths tall: an exaggeration, but the labels give the real
values. Without a tilt there is no horizon, so the dome is drawn around the lens's axis only. Faint possible plumb lines point
every way, and the film ends asking "ทางไหนคือข้างล่าง?".

**D51. The star's own pixels travel with the answer.** The detector now also returns, for each star, its peak pixel, the centre of
its last centroid window, and the background and noise there. Its output is otherwise unchanged. The trace keeps a 15 × 15 patch of
luminance (0.3R + 0.59G + 0.11B, to 0.01) around one star: one the matched triangle used, else the brightest unsaturated one. That
adds about 1.5 KB to a saved result. Results saved before this have no patch. Their film skips the height map and shows the centre
dot and its x, y (tested). The raw photo is still never saved.

**D52. The triangle search, shown as the solver did it.** The triangles the film shows failing come from the index bucket the
solver really looked up (`hyp.box`). Each fails for the reason the solver gave, checked in the solver's order: mirror image,
shape outside the key tolerance, size outside the focal tolerance, or two more stars that did not land. A first version scaled
and turned each one onto the photo's triangle, and they all fitted, because they have the same shape. That is not why the solver
turned them down, so it was dropped. Each is now shown at its own size and turned by its best rotation through the guessed lens.
A mirror image or a wrong size then visibly cannot fit. The demo shows two mirror images and one at ×2.16. `solve.js` now also
copies `keyTol` and `fTol` into the trace; the search is unchanged. The right triangle comes in along the solver's own rotation
I → R0 (126.0° in the demo), of which the last 40° are on screen. Then its scale (×1.034, which is the focal-length correction) is
shown by changing the lens from the guess to the corrected one. The lock is calm: the corners settle within 1.3 screen px of the
three stars (the fit's own 2.3 px residual), rings close in, the edges brighten, and "ล็อกแล้ว" fades in. There is no flash or
shake. Then the whole catalogue turns along the same rotation and on to the final fit R, and the matched stars ring.

**D53. Labels, and the glow.** Labels are small, sit beside what they name with a short leader line, and fade in and out. They are
placed in order; a later one tries another side rather than cover an earlier one, and one whose anchor has left the screen is not
drawn. Every number in them comes from `film.facts`, and every label drawn in a sweep of the whole film is checked against the
solver (D55). Stars have a soft glow and a gentle depth of field (wider and dimmer away from the focus) because the request asked
for it. This is the one exception to the no-glow rule (D30), and it applies only to the stars in the film. The interface chrome
stays flat: one accent (amber), no gradients or blur.

**D54. The camera.** Orientation keys (quaternions, sign-fixed) and position keys (target, log distance, field of view) each run
through a monotone cubic (Fritsch–Carlson). So there is no overshoot, the speed is continuous, and the camera is at rest at the
start and the end. Zooms pivot about the star, so it drifts smoothly across the frame and never leaves it. The first version
panned off the star at 14 s, which the stills caught. Tested at 60 frames a second: from one frame to the next, the speed of the
eye, of its turning and of the zoom changes by at most 2.9%, 1.5% and 2.9% of the film's top speed. The earth view is from the
north and rises as the Earth turns, so the observer comes round to face the camera. Reduced motion shows one still per part
(its last moment), crossfading, with no camera move.

**D55. The film checked against the solver.** `shots/film_values.page.js` (run by `method_values.cjs`) makes 98 checks:
- **The terrain:** the 225 patch heights against the luminance of the same pixels (worst 5·10⁻⁶), and the background, σ,
  threshold and peak against the detector run again.
- **The centre:** recomputed as Σ(I−b)·x / Σ(I−b) over its 7 × 7 window.
- **The detections:** every dot against the detector.
- **The rays:** the guessed f is one the search tried, and the photo is behind the lens.
- **The triangle:** its scale from the longest sides of both triangles, and its turn as the angle of R0.
- **The lock:** each catalogue corner within 2.3 px of its star, and on screen within 1.3 px.
- **The decoys:** each one's size ratio and reason recomputed, and a mirror image's handedness.
- **The matches:** every matched pair as drawn against the solver's residual (10⁻⁶ px).
- **The Earth:** GAST against `makeContext`, the shot time, the zenith RA/Dec, world up against the solver's zenith, and the
  zenith point landing on the phone at GAST but not before.
- **The answer:** latitude, longitude, ± and the map centre against the solver, and the map's scale against the film's.
- **The labels:** every number in every label drawn in a sweep of the whole film, at its shown precision, and every star name from
  the catalogue.
- **The film as a whole:** the eight parts back to back, its length, the camera's speed (D54), reduced motion, no-tilt ending on
  the question with no Earth or map, and a saved result without pixels playing through.

All pass, with the step view's 209 solver values and 101 rows on screen still at 0 mismatches.

**D56. Frame cost, and keeping 60 frames a second.** In headless Chromium (canvas drawn on the CPU, 4 cores; a proxy, T13 is the
iPhone), the first version took 14.8 ms per frame at the median and 29 ms at the 95th percentile, at 2× resolution.

None of the cuts changes what is shown:
- each photo triangle draws only its own patch of the picture;
- the photo is split into fewer pieces when it faces the camera;
- a halved copy (mip chain) is used when the photo is small, and nearest-neighbour when it is magnified, which shows the pixels as
  the squares the film wants;
- fading is a dark fill over the photo's outline, not transparency;
- the photo is skipped when the sharp crop covers the screen;
- the coastline is projected once per frame, and points under a pixel apart are skipped;
- the terrain's colours are computed once, and sides too short to see are skipped.

After the cuts: median 8.3 ms and 95th percentile 21.5 ms at 2× (the terrain and the centroid are the heaviest, p95 21–24 ms), but 3 ms and 11 ms at 1×. So the cost is the number of
pixels filled. The player therefore lowers the film's resolution when frames come late (5 of the last 30 over 25 ms): 2× to 1.5×
to 1×, with the map following. Played live this way (`shots/film_play.cjs`), the film ran at 59.3 frames a second with 34 of
2898 frames late (1.2%, most of them in the first 16 s before the drop to 1.5× takes hold), and the no-tilt film at 58.9, with
one 283 ms stall. A phone that draws canvas on its GPU should stay at 2×. T13 now also records which
resolution the film ended at.

**D57. The whole photo as terrain.** After the close-up of one star, the height map no longer flattens. The camera pulls back and
tilts to 24° above the photo, and the whole picture becomes terrain:
- **Every detected star rises as its own peak**, from its own pixels. The trace now keeps a window of r = 3–6 px around each
  detection (`T.peaks`), so each peak has its real shape. The checks compare all 200 windows (27,504 pixels) with the luminance
  the detector used: worst difference 0.
- **The floor between the peaks is every 8th pixel** of the same luminance. That is enough to show the noise as small bumps, and
  it is labelled "สัญญาณรบกวน · แสดงทุก 8 px". Floor samples inside a star's window take the local background, so a peak is drawn
  once.
- **The threshold plane spans the whole photo**: background + 5σ from the detector's own 32-px grid, interpolated as the detector
  does it. The faint bumps stay under it and only the peaks above it are lit. The water touches each peak within 0.04 of the
  detector's threshold. Its label is "เกณฑ์ 5σ ทั่วทั้งภาพ".
- **Heights are stretched ×59 while the whole photo is shown**, or the faint peaks would be invisible at that distance. The factor
  comes from the threshold (it makes the median threshold 2.2% of the photo's height), grows smoothly from ×1 of the close-up,
  and is labelled "ความสูงขยาย ×59".
- **Then each peak shrinks into one bright point at the detector's centroid** (checked to 10⁻⁴ px), while the terrain settles flat
  around it. The points become the photo's dots, in the same shot.

Drawing it at 60 frames a second: the hero star keeps its pixel columns while it is big on screen, then crossfades to rows. Every
peak is drawn as stepped ridgeline rows of its own window, and a star smaller than a pixel on screen as one silhouette. Floor rows
are thinned so they stay at least 4 px apart on screen (this is the "lower resolution far away"). All rows are batched into a
few paths per frame, with lines one device pixel wide. The photo itself is not drawn while it is under the terrain.

**D58. One shot, then the others.** The line now lands with the label "16.9973° N 101.2858° E · ภาพเดียว". As the camera dives,
that shot's own error circle appears, ±111 km (the solver's σ for that shot alone). Still in the same shot:
1. The other three shots land around it, each at its own zenith (from its own trace, at its own time). The label is
   "อีก 3 ภาพ · หันเครื่องไปทางอื่น".
2. The points slide to where they land once the tilt error that all the shots share is taken out (0.31°, the session's fit).
   These points come from the solver: `solveSession` now also returns each shot's corrected position, which the solve itself
   does not use. The checks recompute each one from the fit and find it within 0.005 km. Each of them was about 70 km from the
   answer alone and is 0.06–0.12 km from it once corrected. The label is "หักความเอียงคลาด 0.31° ที่ทุกภาพมีร่วมกัน".
3. The circle shrinks, in log radius, from 111 km to the final ±1.35 km while its centre moves to the answer. The label
   "±1.35 กม. · 4 ภาพ" fades in.

With one shot only, the film stops at that shot's landing and its real ±111 km circle, labelled "1 ภาพ", with
"หมุนเครื่องแล้วถ่ายเพิ่ม วงจะเล็กลง" (turn the phone and take more and the circle shrinks).

**D59. From globe to map as a dive.** The map used to replace the globe in about half a second. Now:
- The camera turns to look straight down, with north up, and descends on a steady logarithmic path: 9,000 km across, then
  2,800 km, then 700 km, then the region.
- The map fades in as the view narrows from 2,400 km to 700 km across. It is drawn at the camera's own scale and centre, so the
  globe's coastlines run into the map's.
- That takes about 0.9 s (54 frames), with no frame changing the map's opacity by more than 2.6%. The checks hold this at
  ≤ 4% per frame and 60 ± 30 frames.

The film is now 63.2 s with tilt and more than one shot, 55.4 s with one shot, and 47 s with no tilt.

**D60. Frame cost of the longer film.** Measured as in D56 (headless Chromium, CPU drawing, 4 cores; a proxy, T13 is the
iPhone). Repeated runs on this machine vary by about 30% with no code change, so these are ranges:
- At 2×, the film takes 10.4–13.4 ms per frame at the median and 25–33 ms at the 95th percentile.
- The heaviest parts are the close-up terrain and its centroid (p50 20–34 ms) and the moment the photo comes back under the
  flattening terrain at 21–22 s. There the tilted photo is drawn as up to 128 perspective pieces.
- Drawing the copy of the photo nearest in size without smoothing, when it is within 0.85–1.4× of 1:1, cut that from about 26 to
  20 ms. It looks the same.
- The map during the dive costs 20–26 ms while it fades in.

Played live with the resolution drop of D56, the 63 s film ran at 57.9–58.1 frames a second, with 105–124 of about 3,700 frames
late (3%), mostly at 5–22 s and 51–53 s, and the no-tilt film at 57.6–58.0. Most of this cost is filling pixels on the CPU, which an
iPhone does on its GPU. Whether it holds 60 there is still T13.

**D61. The step view draws with the film.** ดูทีละขั้น still used the first film's scenes (`js/scenes.js`), with their own look,
camera and drawings. It now uses the film itself, so both views look like one world. Each step is a stretch of the film,
played at its own speed, held 1.6 s and looped: for example detect is 4.5–24.5 s (the terrain and the dots) and lock is 34.6–38.6 s.
With reduced motion the step shows the end of its stretch, still.

The film does not spell out three steps, so for those the view holds one moment and draws an extra in the same world, from the
solver's own numbers:
- **Odds**, on the locked catalogue: the pairs the check dropped are crossed out and fall away, then the real P appears, with how
  many of the picture's dots match. The value is not counted up, so that no frame shows a made-up P.
- **Lens bend**, on the picture face-on: a grid bent by the solver's real k₁ (×20), and each pair's miss (×40). The label steps
  through the misses the solver measured, before the first round and after each round, rather than easing between them.
- **Refraction**, on the dome round the Earth: every star used, moved from where the air shows it (×120) down to where it is,
  the real value for the lowest star, and the six passes ending on this shot's position.

`film_values.page.js` checks that every step is a stretch of the film and that the extras show the solver's numbers: P, k and n,
the dropped pairs, each round's miss, the refraction example and the last pass. That brings the film checks to 163, all passing.
The regional map view now fits the height labels can use, so in the step view's shorter canvas the ±111 km circle and its label
stay on screen. On a phone held upright the film is unchanged. `js/scenes.js` is removed and the cache is now `starnav-13`.
The chooser now says the film lasts about a minute, not 40 s.

**D62. An opened photo always has a way out.** Opening a photo turns the camera off. The sky screen hid the shutter and the
open-photo button whenever the camera was off. It also kept the "no camera" panel hidden because a frame was showing. So after
"ถ่ายอีกครั้ง" (shoot again) on a photo with no stars or no match, or after the answer's back arrow, only ⋮, settings and red
mode were left, and the photo stayed on screen for good (reported from an iPhone).

There is now a fourth camera state, `photo` (a photo is open, no live camera):
- **กลับไปกล้อง** (back to camera, with a camera icon) takes the shutter's place. It closes the photo and turns the camera on. If
  the camera can't start, it goes to the no-camera screen, which offers open photo, try again and the demo.
- The open-photo button stays, to try another picture.
- **ดูผล** (see the result) brings the photo's answer back.
- **ถ่ายอีกครั้ง** on a photo's answer now goes back to the live camera, not to the photo.
- A file the browser can't decode now says "อ่านรูปนี้ไม่ได้" with what to try. Before, it showed the generic error box with a
  stack trace.

`shots/ways_out.cjs` checks these paths with the simulated camera and with no camera at all: 17 checks, all passing. Cache
`starnav-14`.

**D63. The Moon is one blob, and a failed photo says why.** A photo from the user (a crescent Moon and two bright points, no
EXIF time) came back as "ยังจับคู่ดาวไม่ได้" with 23 "stars". 13 of them were pieces of the Moon. The detector's rule "huge blobs
are dropped" (`npix >= 400`) could never fire: each peak's flood fill is boxed to 13 × 13 = 169 px, so the Moon passed as many
169 px pieces. Each bright point also came with faint JPEG ripples 3–14 px away, counted as stars of their own.

What the detector does now (`js/detect.js`, rule 5):
- **Big bright blobs.** For a peak at least 100 levels (of 255) over the sky, the pixels over half its peak are counted with no
  box. At 200 or more, it is a blob: every peak inside the blob's extent (its 2.5σ area, at most 6 times the half-peak radius) is
  dropped, and the blob is reported in `bright`. Blobs that overlap (two bright parts of one crescent) are one. Measured first:
  the largest real star in the user's two earlier photos has 49 px over half its peak (the brightest JPEG-saturated ones
  included); the Moon in this photo has 427. Blobs found in the two earlier photos and the 4 demo shots: none.
- **Ripples.** A peak under a tenth of a brighter one's, inside that one's halo (the first 1 px ring whose mean is under 2.5σ)
  and joined to it at 2.5σ, is marked `ripple`. A first version dropped ripples from the list, but in photo 2 that moved the
  reported result (8 matches instead of 7, centre 3′ away), because one ripple's centroid stood in for its star. So ripples stay
  in the list the solver gets, exactly as before. They only leave the count shown to a person.
- `points` is that count: not ripples, at least 8 levels over the sky. Faint specks 3 levels over a black sky (5σ on the 0.5
  noise floor) are still detected and passed to the solver, but a person can't see them, so they are not counted.

Checked unchanged: the star lists for the 4 demo shots are identical item by item; the two earlier photos give the same
`photos_solved.json` apart from timings (95 and 7 matches, same lens and centre); `method_values`, `e2e`, `smoke`, `offline`,
`saved_offline`, `ways_out` pass with the same results. The identification and position benchmarks don't use the detector.
Detection time on photo 1 (1440 × 1920) stays at about 60 ms warm; the ripple pass looks only at neighbouring 40 px cells.

When nothing matches, the answer now says why, in the order a person can fix it:
1. a blob: **มีดวงจันทร์หรือแสงไฟในภาพ** (the Moon or a light is in the picture), "the glare hides the stars near it, only N
   other spots seen, about 8 needed, turn away and shoot again". It can't tell the Moon from a lamp, so it names both;
2. 1–7 clear points: **เห็นจุดสว่างแค่ N จุด** (only N bright spots), with "about 8 are needed" (the solver needs 7 confirmed
   matches, `minMatches`);
3. none: the old "ไม่เจอดาวในภาพนี้";
4. 8 or more and no match: the old "เจอจุดสว่าง N จุด แต่ยังจับคู่กับแผนที่ดาวไม่ได้", now with N the clear points.

The user's photo now gets message 1 with "only 2 other spots". The two points are probably planets (they are bright and the
catalogue has no planets), not checked: the photo has no time. `shots/glare.cjs` checks this with SIMULATED pictures drawn in
the page (a crescent with glow and two bright points saved as JPEG, the points alone, and the demo sky with the crescent, which
still solves and names 22 stars): 10 checks, all passing. The user's photo is not in the repository (D3). Not tried on an iPhone.
Cache `starnav-15`.

**D64. A second look at everything on screen.** All 45 screens and 36 film stills were looked at again, and what was weak was
fixed where it is drawn. The film is still the same single shot, with the same parts, times and camera. The solver's numbers are
unchanged.

The film:
- **The Earth is a lit ball** (`js/globe.js`), not an outline. Land and sea come from `world.bin`; the light comes from where the
  Sun really was at the moment of the shot (`time.sun` in the trace, the solver's own apparent Sun). Results saved before this
  have no Sun direction, so their Earth is evenly lit. The night side is lifted enough to read the coast: that is a drawing choice.
- **Stars have their own colour and brightness** (`js/starcolor.js`): B−V and magnitude from the catalogue. The hue is a little
  stronger than the eye sees it, so it reads on a phone. Brighter stars throw stronger rays.
- **Words sit on small dark plates**, and the map's place names keep clear of them. A label keeps its side while there is room.
  When it has to move it fades over (0.22 s): before, labels hopped in one frame about 15 times. Place names fade the same way.
- **The last frame shows the town**: small roads and villages come in as the map gets close, and the answer's coordinates are named.

The app:
- Star names on the photo take a free side of their star, and stay off the back button, the sheet and each other. One with no room
  is left out (the full list is in the sheet). Unnamed matches are smaller and quieter.
- The choice between film and steps has a moment of this photo's own film above it. The film's progress line is split by part, and
  can be tapped, dragged or moved with the arrow keys.
- The no-camera screen has the catalogue's stars around the north celestial pole, drawn as one hour of turning (`js/pole.js`). It
  is a chart, not a photo.
- The map has stronger roads and rivers, and names keep clear of the buttons, the card and the pin. The simulated tag no longer
  touches the line under it, and the step view shows it once. The simulator's sliders are the app's own.

Checked: `method_values` (209 solver values, 101 rows, 169 film checks). The 6 new ones cover the Sun's height at the answer
against a formula that shares no code with the app (within 0.05°), night there, and land and sea at ten places. New
`shots/label_moves.cjs`: no label hops or pops at 60 fps, with and without a tilt. `e2e`, `smoke`, `offline`, `saved_offline`,
`ways_out` and `glare` pass. Frame cost and live play are the same as before within this machine's variation (film p50 11.4 ms,
p95 25.8 ms; 58.6 fps live). Not tried on an iPhone. Cache `starnav-16`.
