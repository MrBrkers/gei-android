#!/usr/bin/env python3
"""Ham açık veri setlerinden uygulamaya gömülen data/*.js dosyalarını üretir.
Kullanım: build_data.py <gem_repo> <tectonicplates_repo> <natural_earth_repo> <cikti_klasoru>"""
import sys, json, base64, re, math, collections
gem, pb, ne, out = sys.argv[1:5]
L = lambda p: json.load(open(p, encoding='utf8'))

def simplify(pts, tol):
    if len(pts) < 3: return pts
    keep = [False]*len(pts); keep[0] = keep[-1] = True; st = [(0, len(pts)-1)]
    while st:
        a, b = st.pop(); ax, ay = pts[a]; bx, by = pts[b]; dx, dy = bx-ax, by-ay; d2 = dx*dx+dy*dy; m = 0; k = -1
        for i in range(a+1, b):
            px, py = pts[i]
            t = 0 if d2 == 0 else max(0, min(1, ((px-ax)*dx+(py-ay)*dy)/d2))
            d = math.hypot(px-ax-t*dx, py-ay-t*dy)
            if d > m: m, k = d, i
        if m > tol: keep[k] = True; st += [(a, k), (k, b)]
    return [p for p, q in zip(pts, keep) if q]

class Enc:
    """polylines -> zigzag varint delta (1e-3 derece) -> base64"""
    def __init__(s): s.b = bytearray(); s.n = 0; s.v = 0
    def vi(s, x):
        x = (x << 1) ^ (x >> 63) if x < 0 else x << 1
        while x > 127: s.b.append(x & 127 | 128); x >>= 7
        s.b.append(x)
    def line(s, pts, scale=1000):
        q = []
        for x, y in pts:
            p = (round(x*scale), round(y*scale))
            if not q or p != q[-1]: q.append(p)
        if len(q) == 1: q.append(q[0])
        s.vi(len(q)); lx = ly = 0
        for x, y in q: s.vi(x-lx); s.vi(y-ly); lx, ly = x, y
        s.n += 1; s.v += len(q)
    def out(s): return {'n': s.n, 'v': s.v, 'b': base64.b64encode(bytes(s.b)).decode()}

def lines(g):
    t, c = g['type'], g['coordinates']
    if t == 'LineString': yield c
    elif t in ('MultiLineString', 'Polygon'): yield from c
    elif t == 'MultiPolygon':
        for p in c: yield from p
xy = lambda c: [(p[0], p[1]) for p in c]

def write(name, var, obj):
    s = json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
    open(f'{out}/{name}.js', 'w', encoding='utf8').write(f'window.GEI_DATA=window.GEI_DATA||{{}};GEI_DATA.{var}={s};\n')
    print(name, len(s)//1024, 'KB')

# --- altlık (Natural Earth, kamu malı)
def layer(fn, tol):
    e = Enc()
    for f in L(f'{ne}/geojson/{fn}.geojson')['features']:
        for c in lines(f['geometry']): e.line(simplify(xy(c), tol), 1000)
    return e.out()
cities = []
for f in L(f'{ne}/geojson/ne_50m_populated_places_simple.geojson')['features']:
    p = f['properties']
    cities.append([p['name'], round(p['longitude'], 3), round(p['latitude'], 3), p['pop_max'], 1 if p['adm0cap'] else 0])
cities.sort(key=lambda c: -c[3]-c[4]*3e6)
countries = []
for f in L(f'{ne}/geojson/ne_110m_admin_0_countries.geojson')['features']:
    p = f['properties']; g = f['geometry']
    polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    countries.append([p['NAME_TR'], p['NAME_EN'], p['ISO_A2_EH'], [[[round(x, 2), round(y, 2)] for x, y in q[0]] for q in polys]])
write('base', 'base', {'land': layer('ne_50m_land', .004), 'coast': layer('ne_50m_coastline', .004), 'lakes': layer('ne_50m_lakes', .01),
      'borders': layer('ne_50m_admin_0_boundary_lines_land', .006), 'cities': cities, 'countries': countries})

# --- GEM aktif faylar
def trip(s):
    if not s or s == 'None': return None
    n = [x.strip() for x in str(s).strip('()').split(',')]
    r = []
    for x in n[:3]:
        try: v = float(x); r.append(None if math.isnan(v) else round(v, 3))
        except ValueError: r.append(None)
    while r and r[-1] is None: r.pop()
    return r or None
e = Enc(); P = []; cats = []; types = []
def idx(l, v):
    if v not in l: l.append(v)
    return l.index(v)
clean = lambda v: None if v in (None, '', 'None') else str(v)
for f in L(f'{gem}/geojson/gem_active_faults_harmonized.geojson')['features']:
    p = f['properties']
    for c in lines(f['geometry']):
        e.line(simplify(xy(c), .003))
        r = trip(p.get('net_slip_rate')); kind = 0
        if r is None:
            for k, q in ((1, 'strike_slip_rate'), (2, 'shortening_rate'), (3, 'vert_sep_rate')):
                r = trip(p.get(q))
                if r and any(r): kind = k; break
        o = [idx(cats, p['catalog_name']), idx(types, clean(p.get('slip_type')) or ''), clean(p.get('name')) or 0, clean(p.get('fs_name')) or 0, r or 0, kind,
             trip(p.get('average_dip')) or 0, trip(p.get('average_rake')) or 0, clean(p.get('dip_dir')) or 0, trip(p.get('upper_seis_depth')) or 0,
             trip(p.get('lower_seis_depth')) or 0, clean(p.get('last_movement')) or 0, clean(p.get('catalog_id')) or 0]
        while o and o[-1] == 0 and len(o) > 2: o.pop()
        P.append(o)
print('fay', e.n, e.v)
write('faults', 'faults', {'geo': e.out(), 'cats': cats, 'types': types, 'p': P})

# --- PB2002 plaka sınırları + bağıl hız modeli
e = Enc(); bp = []
for f in L(f'{pb}/GeoJSON/PB2002_boundaries.json')['features']:
    for c in lines(f['geometry']): e.line(simplify(xy(c), .01)); bp.append([f['properties']['Name'], 1 if f['properties']['Type'] == 'subduction' else 0])
steps = []
for f in L(f'{pb}/GeoJSON/PB2002_steps.json')['features']:
    p = f['properties']; c = list(lines(f['geometry']))[0]; m = c[len(c)//2]
    steps.append([round(m[0], 2), round(m[1], 2), p['PLATEBOUND'], p['STEPCLASS'], p['VELOCITYLE'], p['VELOCITYAZ'], round(p['STEPLENGTH'])])
names = {}
for f in L(f'{pb}/GeoJSON/PB2002_plates.json')['features']: names[f['properties']['Code']] = f['properties']['PlateName']
write('plates', 'plates', {'geo': e.out(), 'p': bp, 'steps': steps, 'names': names})
