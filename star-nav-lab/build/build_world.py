"""World coastline for the film's globe -> data/world.bin (OSM, ODbL).
Source: osmdata.openstreetmap.de simplified-land-polygons-complete-3857.
  python3 build_world.py SRC_DIR   (the folder holding simplified-land-polygons-complete-3857/)
Format 'SNW1', u32 nRings, then per ring: u32 n, n x (i16 lon*150, i16 lat*150)."""
import sys, os, struct, math
import shapefile
from shapely.geometry import shape, Polygon, MultiPolygon
from shapely.ops import unary_union
SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'world.bin')
R = 6378137.0
def ll(x, y): return (math.degrees(x / R), math.degrees(2 * math.atan(math.exp(y / R)) - math.pi / 2))
sf = shapefile.Reader(os.path.join(SRC, 'simplified-land-polygons-complete-3857', 'simplified_land_polygons'))
rings = []
for sr in sf.iterShapes():
    g = shape(sr.__geo_interface__)
    polys = g.geoms if isinstance(g, MultiPolygon) else [g]
    for p in polys:
        pts = [ll(x, y) for x, y in p.exterior.coords]
        q = Polygon(pts)
        if not q.is_valid: q = q.buffer(0)
        if q.is_empty: continue
        area_km2 = q.area * 111.0 * 111.0 * max(0.05, math.cos(math.radians(q.centroid.y)))
        if area_km2 < 400: continue
        q = q.simplify(0.25, preserve_topology=False)
        for qq in (q.geoms if hasattr(q, 'geoms') else [q]):
            if qq.is_empty or not hasattr(qq, 'exterior'): continue
            c = list(qq.exterior.coords)
            if len(c) >= 4: rings.append(c)
out = bytearray(b'SNW1') + struct.pack('<I', len(rings))
for c in rings:
    out += struct.pack('<I', len(c))
    for x, y in c: out += struct.pack('<hh', round(max(-180, min(180, x)) * 150), round(max(-85, min(85, y)) * 150))
open(OUT, 'wb').write(out)
print('rings', len(rings), 'bytes', len(out))
