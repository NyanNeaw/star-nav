"""Offline map of Thailand from OpenStreetMap data -> data/map_th.bin, data/places_th.bin

Sources (all OpenStreetMap, ODbL; credit "© OpenStreetMap contributors"):
  HOT raw-data-api exports for Thailand (roads, railways, water polygons,
  populated places): s3://production-raw-data-api/ISO3/THA/...
  osmdata.openstreetmap.de simplified-land-polygons-complete-3857 (coastline)
  OSM API relation 2067731 (Thailand's border)

usage: python3 build_map.py SRC_DIR
The script reads the unzipped files from SRC_DIR and writes the two binaries.

map_th.bin layout (little endian):
  'SNM1', u32 nLayers, then per layer: u8 kind (0 line, 1 polygon), u8 minZoom class,
  u8 style id, u32 nFeatures, then per feature: varint nRings, per ring varint nPts,
  then zigzag-varint deltas of (lon, lat) in 1e-5 degree units from (92 E, 4 N),
  restarting from the previous point (continuing across rings and features).
places_th.bin: 'SNP1', u32 n, u32 strBytes, utf-8 strings joined by \\n
  (th then en for each place), then per place: i32 lon*1e5, i32 lat*1e5, u8 type,
  u32 population.
"""
import sys, os, struct, sqlite3, math, xml.etree.ElementTree as ET
from shapely import wkb
from shapely.geometry import LineString, Polygon, MultiPolygon, box, shape
from shapely.ops import linemerge, unary_union
from shapely import transform as _tf
def transform(f, g): return _tf(g, lambda a: __import__('numpy').array([f(x, y) for x, y in a]))
import shapefile

SRC = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'data')
LON0, LAT0 = 92.0, 4.0
BBOX = box(80.0, -6.0, 125.0, 32.0)   # land is kept for the neighbours too, so panning shows coastlines
M = 1 / 111320.0   # metres -> degrees (latitude); used as a simplification unit

def gpkg_rows(name, where='1', cols=''):
    c = sqlite3.connect(os.path.join(SRC, name))
    t = [r[0] for r in c.execute('select table_name from gpkg_contents')][0]
    for row in c.execute(f'select geom{cols} from "{t}" where {where}'):
        b = row[0]
        flags = b[3]; env = [0, 32, 48, 48, 64][(flags >> 1) & 7]
        yield wkb.loads(bytes(b[8 + env:])), row[1:]

def varint(n, out):
    while True:
        b = n & 0x7f; n >>= 7
        if n: out.append(b | 0x80)
        else: out.append(b); return
def zz(n): return (n << 1) ^ (n >> 63)

class Enc:
    def __init__(self): self.buf = bytearray(); self.px = 0; self.py = 0
    def ring(self, coords):
        pts = []
        for x, y in coords:
            q = (round((x - LON0) * 1e5), round((y - LAT0) * 1e5))
            if pts and q == pts[-1]: continue
            pts.append(q)
        return pts
    def feature(self, rings):
        rings = [r for r in rings if len(r) >= 2]
        varint(len(rings), self.buf)
        for r in rings:
            varint(len(r), self.buf)
            for x, y in r:
                varint(zz(x - self.px), self.buf); varint(zz(y - self.py), self.buf); self.px, self.py = x, y

layers = []   # (kind, zoomClass, style, [list of rings per feature])
def add_lines(geoms, z, style, tol_m):
    feats = []
    for g in geoms:
        g = g.simplify(tol_m * M, preserve_topology=False)
        parts = list(g.geoms) if hasattr(g, 'geoms') else [g]
        for p in parts:
            if p.is_empty or p.length == 0: continue
            feats.append([list(p.coords)])
    layers.append((0, z, style, feats)); return feats
def add_polys(geoms, z, style, tol_m, min_area_km2=0):
    feats = []
    for g in geoms:
        g = g.simplify(tol_m * M, preserve_topology=True)
        parts = list(g.geoms) if hasattr(g, 'geoms') else [g]
        for p in parts:
            if p.is_empty or not isinstance(p, Polygon): continue
            if min_area_km2 and p.area * 111.32 ** 2 * math.cos(math.radians(p.centroid.y)) < min_area_km2: continue
            feats.append([list(p.exterior.coords)] + [list(i.coords) for i in p.interiors])
    layers.append((1, z, style, feats)); return feats

# ---- land (coastline), clipped to the region
sf = shapefile.Reader(os.path.join(SRC, 'simplified-land-polygons-complete-3857', 'simplified_land_polygons'))
def merc2ll(x, y, z=None):
    return (x / 6378137.0 * 180 / math.pi, (2 * math.atan(math.exp(y / 6378137.0)) - math.pi / 2) * 180 / math.pi)
land = []
for s in sf.iterShapes():
    b = s.bbox; lo0, la0 = merc2ll(b[0], b[1]); lo1, la1 = merc2ll(b[2], b[3])
    if lo1 < 80 or lo0 > 125 or la1 < -6 or la0 > 32: continue
    g = transform(merc2ll, shape(s.__geo_interface__))
    g = g.buffer(0).intersection(BBOX)
    if not g.is_empty: land.append(g)
land = unary_union(land)
add_polys([land], 0, 0, 120, 0.5)

# ---- Thailand's border from the relation
root = ET.parse(os.path.join(SRC, 'thailand_rel.xml')).getroot()
nodes = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in root.iter('node')}
ways = {w.get('id'): [nodes[nd.get('ref')] for nd in w.iter('nd') if nd.get('ref') in nodes] for w in root.iter('way')}
rel = [r for r in root.iter('relation') if r.get('id') == '2067731'][0]
outer = [ways[m.get('ref')] for m in rel.iter('member') if m.get('type') == 'way' and m.get('role') in ('outer', '') and m.get('ref') in ways]
border = linemerge([LineString(w) for w in outer if len(w) >= 2])
add_lines([border], 0, 1, 80)

# ---- water
water = [g for g, (nat, wat) in gpkg_rows('hotosm_tha_waterways_polygons_gpkg.gpkg', "\"natural\"='water'", ',"natural",water')]
add_polys(water, 1, 2, 40, 2.0)     # big lakes, reservoirs, wide rivers: from province zoom
add_polys(water, 2, 2, 15, 0.08)    # smaller ones: city zoom
# drop the duplicates of the first set from the second
big = set(id(f) for f in layers[-2][3])

# ---- roads
def roads(cls, tol, z, style):
    q = ' or '.join(f"highway='{c}'" for c in cls)
    gs = [g for g, _ in gpkg_rows('hotosm_tha_roads_lines_gpkg.gpkg', q)]
    merged = linemerge(unary_union(gs)) if gs else None
    return add_lines([merged], z, style, tol)
roads(['motorway', 'trunk'], 150, 0, 3)
roads(['primary'], 60, 1, 4)
roads(['secondary'], 30, 1, 5)
roads(['tertiary'], 15, 2, 6)
# ---- rail
rail = [g for g, _ in gpkg_rows('hotosm_tha_railways_lines_gpkg.gpkg', "railway='rail'")]
add_lines([linemerge(unary_union(rail))], 1, 7, 40)

# remove from the small-water layer the polygons already in the big-water layer
bigset = set(tuple(map(tuple, f[0][:3])) for f in layers[2][3])
layers[3] = (layers[3][0], layers[3][1], layers[3][2], [f for f in layers[3][3] if tuple(map(tuple, f[0][:3])) not in bigset])

enc = Enc()
out = bytearray(b'SNM1') + struct.pack('<I', len(layers))
for kind, z, style, feats in layers:
    enc.buf = bytearray()
    for f in feats: enc.feature([enc.ring(r) for r in f])
    out += struct.pack('<BBBI', kind, z, style, len(feats)) + struct.pack('<I', len(enc.buf)) + enc.buf
    print('layer', kind, z, style, len(feats), 'features', len(enc.buf), 'bytes')
open(os.path.join(OUT, 'map_th.bin'), 'wb').write(out)
print('map_th.bin', len(out))

# ---- places
TYPES = {'city': 0, 'town': 1, 'village': 2, 'hamlet': 3, 'isolated_dwelling': 4}
pl = []
for g, (name, en, th, place, pop) in gpkg_rows('hotosm_tha_populated_places_points_gpkg.gpkg', 'name is not null', ',name,"name:en","name:th",place,population'):
    if place not in TYPES: continue
    nm = (th or name or '').strip().replace('\n', ' ')
    e = (en or '').strip().replace('\n', ' ')
    if not nm: continue
    try: p = int(str(pop).replace(',', '')) if pop else 0
    except ValueError: p = 0
    pl.append((g.x, g.y, TYPES[place], nm, e, p))
strs = '\n'.join(s for p in pl for s in (p[3], p[4])).encode('utf-8')
outp = bytearray(b'SNP1') + struct.pack('<II', len(pl), len(strs)) + strs
for x, y, ty, nm, e, p in pl: outp += struct.pack('<iiBI', round(x * 1e5), round(y * 1e5), ty, min(p, 2**32 - 1))
open(os.path.join(OUT, 'places_th.bin'), 'wb').write(outp)
print('places_th.bin', len(pl), 'places', len(outp), 'bytes')
