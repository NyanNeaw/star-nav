# Three design directions

Each file is three real iPhone-size screens (390 x 844 pt): camera, answer, map.
Open one through the local server (see `star-nav-lab/README.md`) to see it live.
The sky is SIMULATED (catalogue stars over Loei, 15 Jan 2026, 21:30 UTC+7). The map is the
app's offline OpenStreetMap data. The answer values (17.4931, 101.7262, ±3.4 km) are placeholder demo numbers.

| | Typeface | Accent | Idea |
|---|---|---|---|
| **A Instrument** (chosen) | Anuphan, IBM Plex Mono for numbers | amber `#ffb020` | A sextant on the sky: reticle, altitude tape, one round shutter. The answer is a sheet over the photo. |
| B Title card | Kanit Black | vermilion `#ff4d2e` | Film title cards: huge type, ruled rows, slab buttons, a bar shutter. |
| C Star chart | Bai Jamjuree | pale blue `#9cc8ff` | A printed star chart: alt-az grid over the live sky, a legend plate, a graticule on the map. |

`board.jpg` puts them side by side. Why A won is in `star-nav-lab/DECISIONS.md` (D29).
