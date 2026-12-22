# Star Nav lab

Everything behind the Star Nav app (the repository root, served at `/star-nav/`): the data build, the simulations,
the checks against Astropy, the results and the docs. The app never loads anything from this folder.

| Read | For |
|---|---|
| [REPORT.md](REPORT.md) | Each goal's result with its evidence |
| [MATH_TH.md](MATH_TH.md) | Math, proofs and a worked example in Thai |
| [TESTS.md](TESTS.md) | Tests that need a real iPhone or real people |
| [DECISIONS.md](DECISIONS.md) | The decision log |

## Layout

```
build/    build_data.py      stars.json (HYG v4.1) and eop.json (IERS) for the app
          build_dov_grid.py  the Thailand gravity grid dov_th.bin from GGMplus tiles
          build_decl.py      the magnetic declination table in js/compass.js (WMM 2025, pygeomag)
sim/      bench_id.mjs       goal 2: star identification benchmark
          error_budget.mjs   goal 1: position accuracy simulation (uses js/budget.js)
          hand_check.mjs     goal 5: hand method vs app, 2,000 cases
          hand_example.mjs   the worked example in MATH_TH.md
          hand_cases.mjs     practice cases with answer key (test T8)
          solve_photos.mjs   your two photos
          e2e.mjs            noise-free end-to-end check (must return within 1 m)
          inspect_wrong.mjs  prints the wrongly named stars of a benchmark run
check/    astropy_check.py   the engine against Astropy (with dump_engine.mjs, invert_zenith.mjs)
          photo_stars_*.py/.mjs  the stars in photo 1 against Astropy
          dov_sample.py, dov_residual.py  deflection of the vertical over land and per grid size
          zenith_from_refraction.mjs  can a photo find "up" by itself? (MATH_TH section 1)
          allan.py           test T2: accelerometer drift from the in-app sensor log
shots/    shoot.cjs          every screen at iPhone size into screenshots/ (simulated data, labelled)
          smoke.cjs          loads with no errors
          offline.cjs        offline reload and cache check
          saved_offline.cjs  a saved result reopens offline with its method view
          method_values.cjs  every number in the method view against the solver (+ method_values.page.js)
          frame_cost.cjs     time per frame of the map and the film
          film_values.page.js  the film against the solver, run by method_values.cjs
          film_play.cjs      the film played live: frames per second and late frames
          ways_out.cjs       an opened photo always has a way back to the camera
          glare.cjs          the Moon or a lamp in the picture: one blob, and the answer says why
          label_moves.cjs    the film's labels, frame by frame: none may hop or pop
          film_stills.cjs    stills of the film: start, middle and end of each part
          film_lib.cjs       opens the film on simulated shots, for the film scripts
          bench_browser.cjs  the in-app speed test
          film_video.cjs     the film as an MP4, frame by frame (60 fps)
          steps_video.cjs    the step view as an MP4, real time
          demo_video.cjs     the one-tap demo as an MP4, real time
          fake_sky_y4m.mjs, fakecam.cjs  a simulated camera feed for Chromium
design/   directions/        the three design directions (A was built)
videos/   the film, step view and demo videos (simulated data)
results/  every output, as JSON (each simulated result is marked "simulated")
screenshots/
```

## Reproduce

You need Node 18+, and Python 3 with `numpy`, `astropy` and `pyerfa` for the checks. Run all commands from `star-nav-lab/sim` unless noted.

```sh
# goal 2 (about 2 minutes per 2,500 frames on one core)
for s in 31 32 33 34; do node bench_id.mjs main_half 2500 $s; done
node bench_id.mjs main_full 2000 43; node bench_id.mjs video_half 2000 41
node bench_id.mjs tele_half 2000 42; node bench_id.mjs no_stars 500 44

# goal 1 (each row of REPORT.md; extra key=value pairs override parameters)
node error_budget.mjs stand_loeigrid 1000 8
node error_budget.mjs stand_thaigrid 1000 7
node error_budget.mjs stand_land 200 1
node error_budget.mjs hand 300 1
node error_budget.mjs stand_loeigrid 150 1 biasWander=40

# goal 5
node hand_check.mjs 2000 1
node hand_example.mjs > ../results/hand_example.json
node hand_cases.mjs 10 5

# your photos (paths to the two JPEGs)
node solve_photos.mjs PHOTO1 PHOTO2   # 1000025151.jpg (21:28) then 1000025150.jpg (21:21)

# Astropy (from star-nav-lab/check)
node dump_engine.mjs > ../results/engine_cases.json && python3 astropy_check.py
node photo_stars_dump.mjs > /tmp/ps.json && python3 photo_stars_astropy.py /tmp/ps.json
node zenith_from_refraction.mjs
python3 allan.py --selftest
```

The gravity grid needs the GGMplus xi/eta tiles for 5–21 N, 97–106 E (12 tiles each), from
`ddfe.curtin.edu.au/gravitymodels/GGMplus`. Then run `python3 build/build_dov_grid.py TILE_DIR`.

## Run the app locally

Serve the folder that *contains* the clone (named `star-nav`), so the app sits at `/star-nav/` as on GitHub Pages:

```sh
cd .. && python3 -m http.server 8765
# open http://localhost:8765/star-nav/
# from the repository root, in another shell:
node star-nav-lab/shots/shoot.cjs                    # every screen into star-nav-lab/screenshots
node star-nav-lab/shots/smoke.cjs /tmp/smoke.png     # loads, no errors
node star-nav-lab/shots/offline.cjs                  # works offline; keeps other caches
node star-nav-lab/shots/saved_offline.cjs            # saved result + method view offline
node star-nav-lab/shots/method_values.cjs            # method view numbers = solver numbers
node star-nav-lab/shots/frame_cost.cjs               # ms per frame, map and film
node star-nav-lab/shots/film_play.cjs                # the film live: fps and late frames
node star-nav-lab/shots/bench_browser.cjs            # in-app speed test
cd star-nav-lab/shots
node film_video.cjs ../videos/film-th-simulated-4shots.mp4 --shots 4
node film_video.cjs ../videos/film-th-simulated-1shot.mp4 --shots 1
node film_video.cjs ../videos/film-th-simulated-notilt.mp4 --notilt
node steps_video.cjs ../videos/steps-th-simulated.mp4
node demo_video.cjs ../videos/demo-th-simulated.mp4
```

If the clone has another name or port, set `STARNAV_URL` (for example `STARNAV_URL=http://localhost:9000/my-clone/`).

The camera needs HTTPS or localhost. On an iPhone, open the GitHub Pages address.
