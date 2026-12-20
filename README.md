# Star Nav

Find where you are from the night sky, the phone's tilt and the time, with no GPS and no internet.
It is built for iPhone Safari, Thai by default with an English toggle, and made for a Thai high-school math competition:
every step can be repeated on a scientific calculator.

**Open it:** https://nyanneaw.github.io/star-nav/ (open once online; after that it works offline)

- **Camera:** 4 shots of the sky, turning 90° each time.
- **Photo:** a night photo from the iPhone Camera app.
- **Star angles:** typed altitudes of Polaris or any two stars.
- **Also:** distance and direction to a destination, a step-by-step hand method (คิดเอง), and an accuracy simulator (จำลอง).

## Layout

The app is the repository root: plain HTML, CSS and JavaScript modules, with no build step and no dependencies. GitHub Pages serves it as is.

```
index.html, css/, js/, data/, sw.js, manifest.webmanifest, icons
star-nav-lab/    evidence: simulations, Astropy checks, results, proofs, device tests
```

## Results

Start with [star-nav-lab/REPORT.md](star-nav-lab/REPORT.md). It gives each goal's result, and marks every number as
REAL, SIMULATED or NOT MEASURED. The other documents:

| Document | Contents |
|---|---|
| [MATH_TH.md](star-nav-lab/MATH_TH.md) | Proofs and a worked example in Thai |
| [TESTS.md](star-nav-lab/TESTS.md) | Tests that need a real iPhone or people |
| [DECISIONS.md](star-nav-lab/DECISIONS.md) | Decision log |
| [star-nav-lab/README.md](star-nav-lab/README.md) | How to reproduce everything |

## Run locally

From the folder that **contains** this clone:

```sh
python3 -m http.server 8765
# open http://localhost:8765/star-nav/
```

## Data and credits

| What | Source |
|---|---|
| Stars | HYG Database v4.1 (Hipparcos subset), David Nash / astronexus, CC BY-SA 4.0 |
| Earth rotation | IERS finals2000A |
| Nutation | IAU 2000B; terms from ERFA (BSD-3) |
| Gravity | GGMplus, Hirt et al. 2013, GRL 40:4279 |
