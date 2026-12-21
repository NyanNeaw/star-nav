"""Magnetic declination table for Thailand, from the World Magnetic Model 2025
(pip install pygeomag). Prints a JS line for js/compass.js: a 2-degree grid,
lat 4..22, lon 96..106, for the decimal year given (default 2027.0).
Run: python3 build_decl.py [year]"""
import sys, json
from pygeomag import GeoMag
year = float(sys.argv[1]) if len(sys.argv) > 1 else 2027.0
g = GeoMag(coefficients_file='wmm/WMM_2025.COF')
lats, lons = list(range(4, 23, 2)), list(range(96, 107, 2))
grid = [[round(g.calculate(glat=la, glon=lo, alt=0, time=year).d, 2) for lo in lons] for la in lats]
print(f"export const DECL = {{ year: {year}, lat0: 4, lon0: 96, step: 2, nLat: {len(lats)}, nLon: {len(lons)}, d: {json.dumps(sum(grid, []))} }};")
