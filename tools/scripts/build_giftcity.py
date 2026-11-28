#!/usr/bin/env python3
"""Build public/data/giftcity.json — the GIFT City 3D map data.

Sources
  * OpenStreetMap (© OpenStreetMap contributors, ODbL) via the Overpass API:
    building footprints, roads, river, parks, metro.
  * The Siban brochure location map: names and approximate positions of GIFT City
    landmarks that OSM does not have. Those positions are mapped onto real
    coordinates with an affine fit on landmarks that appear in both sources, so
    they are approximate ("dummy" buildings with names).

Siban itself sits on the OSM construction site north of Shram Marg
(way 1482920036), which matches the brochure map (east of Tapas Udhyan and
Sobha Elysia, before the East Gate).

Usage
  python3 tools/scripts/build_giftcity.py [cached_overpass.json]
  python3 tools/scripts/build_giftcity.py --gates-only     # re-place the gates in the existing JSON
Output coordinates are metres, origin at the centre of Siban's plot,
x = east, z = south (same convention as the campus model).
"""
import json, math, sys, urllib.request, urllib.parse, random, os

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# the app whose public/ and src/data/ this tool reads and writes: --app <dir> (default apps/siban)
def _app_dir():
    import sys as _s
    if '--app' in _s.argv:
        i = _s.argv.index('--app'); d = _s.argv[i + 1]; del _s.argv[i:i + 2]
        return os.path.abspath(d)
    return os.path.join(REPO, 'apps', 'siban')
ROOT = _app_dir()
OUT = os.path.join(ROOT, 'public', 'data', 'giftcity.json')
OVERPASS = 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
BBOX = (23.138, 72.655, 23.182, 72.712)
SIBAN_WAY = 1482920036

QUERY = f"""[out:json][timeout:120];
(
 way["building"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 relation["building"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 way["highway"~"motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 way["natural"="water"](23.12,72.63,23.20,72.72);
 relation["natural"="water"](23.12,72.63,23.20,72.72);
 way["waterway"~"river|riverbank|canal"](23.12,72.63,23.20,72.72);
 relation["waterway"](23.12,72.63,23.20,72.72);
 way["leisure"~"park|garden|golf_course|pitch|stadium"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 way["landuse"~"grass|recreation_ground|forest|meadow|construction|commercial|residential|retail"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 way["railway"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 node["name"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
);
out body geom;"""


# Gates: the brochure pixel gives a rough position (the affine fit can be 100 m off),
# then each gate is snapped onto its road and turned to span it:
#   road   — snap to this named road (otherwise the nearest main road, >= 12 m wide)
#   inset  — slide back along that road to this many metres inside its junction with
#            the highway (NH 48), where the entry gate stands
#   osm    — an OSM barrier=gate node (lat, lon) that is the gate itself
GATES = [
    ('East Gate', (1395, 545), {'road': 'Shram Marg', 'inset': 45}),  # Shram Marg entry from NH 48 (bus stop "GIFT East Gate")
    ('West Gate', (418, 388), {'road': 'GIFT City Road'}),
    ('South Gate', (762, 912), {}),
    ('Custom Gate 2', (752, 880), {'osm': (23.1515, 72.68426)}),       # node 11957768443, GIFT City Road
]


def r1(v):
    return round(v, 1)


def _segs(road):
    p = road['p']
    return [(p[i], p[i + 1]) for i in range(len(p) - 1)]


def _nearest_on(roads, x, y):
    """Nearest point on any of `roads`: (distance, road, segment index, t, point)."""
    best = None
    for rd in roads:
        for i, (a, b) in enumerate(_segs(rd)):
            dx, dy = b[0] - a[0], b[1] - a[1]
            L = dx * dx + dy * dy
            if not L: continue
            t = max(0.0, min(1.0, ((x - a[0]) * dx + (y - a[1]) * dy) / L))
            px, py = a[0] + t * dx, a[1] + t * dy
            dd = math.hypot(x - px, y - py)
            if best is None or dd < best[0]: best = (dd, rd, i, t, (px, py))
    return best


def _heading(seg):
    (a, b) = seg
    return math.atan2(b[1] - a[1], b[0] - a[0])


def _crossing_near(roads, rd, q, ang, radius):
    """True if a road that crosses (rather than continues) `rd` comes within `radius` of q."""
    for other in roads:
        if other is rd or other['w'] < 7: continue
        hit = _nearest_on([other], *q)
        if hit and hit[0] < radius and abs(math.sin(_heading(_segs(other)[hit[2]]) - ang)) > 0.35:
            return True
    return False


def place_gates(roads, gates):
    """Snap each gate onto its road and span it. Returns [{n, x, z, a (road heading, rad), w (gate span, m), ex, ez}]."""
    LL = lambda lat, lon: ((lon - LON0_G) * KX_G, -(lat - LAT0_G) * KY)
    trunks = [r for r in roads if r['c'] in ('trunk', 'motorway')]
    res = []
    for name, (ex, ey), rule in gates:
        if 'osm' in rule:
            ex, ey = LL(*rule['osm'])
        pool = [r for r in roads if r.get('n') == rule['road']] if 'road' in rule else \
               [r for r in roads if r['w'] >= 12 and r['c'] not in ('trunk', 'motorway')]
        cands = []  # (score, point, road, heading)
        for rd in pool:
            for seg in _segs(rd):
                (a, b) = seg
                L = math.hypot(b[0] - a[0], b[1] - a[1])
                if L == 0 or min(math.hypot(a[0] - ex, a[1] - ey), math.hypot(b[0] - ex, b[1] - ey)) > 400: continue
                ang = _heading(seg)
                for k in range(int(L // 2) + 1):
                    f = min(1.0, k * 2 / L)
                    q = (a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]))
                    dd = math.hypot(q[0] - ex, q[1] - ey)
                    if dd > 400: continue
                    if 'inset' in rule:
                        # entry gate: `inset` metres clear of the highway's edge, as near the highway as that allows
                        tr = _nearest_on(trunks, *q)
                        clear = tr[0] - tr[1]['w'] / 2
                        if clear < rule['inset']: continue
                        score = clear
                    else:
                        if 'osm' not in rule and _crossing_near(roads, rd, q, ang, 20): continue  # not inside a junction
                        score = dd
                    cands.append((score, q, rd, ang))
        score, (px, py), rd, ang = min(cands, key=lambda c: c[0])
        # a dual carriageway is two parallel ways side by side: span both, centred between them
        span = rd['w'] + 6
        ux, uy = math.cos(ang), math.sin(ang)
        for other in roads:
            if other is rd or other['w'] < 8 or other['c'] in ('trunk', 'motorway'): continue
            hit = _nearest_on([other], px, py)
            if not hit or hit[0] > 26: continue
            if abs(math.sin(_heading(_segs(other)[hit[2]]) - ang)) > 0.3: continue   # a crossing road
            vx, vy = hit[4][0] - px, hit[4][1] - py
            if abs(vx * ux + vy * uy) > 6 or abs(-vx * uy + vy * ux) < 5: continue  # same road continuing
            px, py = (px + hit[4][0]) / 2, (py + hit[4][1]) / 2
            span = hit[0] + (rd['w'] + other['w']) / 2 + 6
            break
        print(f'gate {name}: estimate ({ex:.0f}, {ey:.0f}) -> on {rd.get("n") or rd["c"]} ({px:.0f}, {py:.0f}), '
              f'moved {math.hypot(px - ex, py - ey):.0f} m, span {span:.0f} m')
        res.append({'n': name, 'x': r1(px), 'z': r1(py), 'a': round(ang, 3), 'w': r1(span), 'ex': r1(ex), 'ez': r1(ey)})
    return res

if '--gates-only' in sys.argv:
    # re-place the gates in the existing map data, without downloading the network again
    data = json.load(open(OUT))
    LAT0_G, LON0_G = data['origin']['lat'], data['origin']['lon']
    KX_G = 111320 * math.cos(math.radians(LAT0_G))
    KY = 110574
    old = {g['n']: g for g in data['gates']}
    est = [(n, (old[n].get('ex', old[n]['x']), old[n].get('ez', old[n]['z'])), rule) for n, _px, rule in GATES]
    data['gates'] = place_gates(data['roads'], est)
    json.dump(data, open(OUT, 'w'), separators=(',', ':'))
    sys.exit(0)


def load():
    if len(sys.argv) > 1:
        return json.load(open(sys.argv[1]))
    req = urllib.request.Request(OVERPASS + '?' + urllib.parse.urlencode({'data': QUERY}),
                                 headers={'User-Agent': 'giftcity-map-builder/1.0'})
    return json.load(urllib.request.urlopen(req, timeout=200))


d = load()
els = d['elements']
byid = {(e['type'], e['id']): e for e in els}

# ---- local frame: origin = Siban plot centre --------------------------------
site = byid[('way', SIBAN_WAY)]
sg = site['geometry'][:-1]
LAT0 = sum(p['lat'] for p in sg) / len(sg)
LON0 = sum(p['lon'] for p in sg) / len(sg)
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110574
LAT0_G, LON0_G, KX_G = LAT0, LON0, KX


def xy(p):
    return ((p['lon'] - LON0) * KX, -(p['lat'] - LAT0) * KY)


def centroid(pts):
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


def area(pts):
    a = 0
    for i in range(len(pts)):
        x1, y1 = pts[i]; x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2


EXTENT = 4200  # metres from Siban kept in the map


def inside(pts, lim=EXTENT):
    return any(abs(x) < lim and abs(y) < lim for x, y in pts)


def clip(poly, lim=EXTENT + 1500):
    """Sutherland–Hodgman clip to a square."""
    def clip_edge(pts, inside_fn, inter):
        out = []
        for i in range(len(pts)):
            a, b = pts[i - 1], pts[i]
            ia, ib = inside_fn(a), inside_fn(b)
            if ib:
                if not ia: out.append(inter(a, b))
                out.append(b)
            elif ia:
                out.append(inter(a, b))
        return out
    def ix(a, b, x):
        t = (x - a[0]) / (b[0] - a[0]); return (x, a[1] + t * (b[1] - a[1]))
    def iy(a, b, y):
        t = (y - a[1]) / (b[1] - a[1]); return (a[0] + t * (b[0] - a[0]), y)
    pts = poly
    for fn, it in [(lambda p: p[0] >= -lim, lambda a, b: ix(a, b, -lim)),
                   (lambda p: p[0] <= lim, lambda a, b: ix(a, b, lim)),
                   (lambda p: p[1] >= -lim, lambda a, b: iy(a, b, -lim)),
                   (lambda p: p[1] <= lim, lambda a, b: iy(a, b, lim))]:
        if not pts: break
        pts = clip_edge(pts, fn, it)
    return pts


def stitch(segments):
    """Join open way segments into closed rings."""
    segs = [s[:] for s in segments if len(s) > 1]
    rings = []
    while segs:
        ring = segs.pop(0)
        changed = True
        while changed and ring[0] != ring[-1]:
            changed = False
            for i, s in enumerate(segs):
                if s[0] == ring[-1]: ring += s[1:]
                elif s[-1] == ring[-1]: ring += s[::-1][1:]
                elif s[-1] == ring[0]: ring = s + ring[1:]
                elif s[0] == ring[0]: ring = s[::-1] + ring[1:]
                else: continue
                segs.pop(i); changed = True; break
        if len(ring) > 3:
            rings.append(ring)
    return rings


rnd = random.Random(42)

# ---- Siban plot -------------------------------------------------------------
spts = [xy(p) for p in sg]
# corners in order SW, NW, NE, SE (z = south, so "north" has the smaller z)
sw, nw, ne, se = spts
north = ((nw[0] - sw[0] + ne[0] - se[0]) / 2, (nw[1] - sw[1] + ne[1] - se[1]) / 2)
# rotation that maps plan north (0,-1) onto the plot's north direction
siban_angle = math.atan2(north[0], -north[1])

out = {
    'attribution': 'Map data © OpenStreetMap contributors (ODbL). Landmark positions from the Siban brochure map are approximate.',
    'origin': {'lat': round(LAT0, 7), 'lon': round(LON0, 7)},
    'siban': {'center': [0, 0], 'angle': round(siban_angle, 4), 'plot': [[r1(x), r1(y)] for x, y in spts]},
    'buildings': [], 'roads': [], 'water': [], 'green': [], 'plazas': [], 'rail': [], 'labels': [], 'gates': [],
}

# ---- roads ------------------------------------------------------------------
ROAD_W = {'motorway': 26, 'trunk': 24, 'primary': 18, 'secondary': 15, 'tertiary': 12, 'unclassified': 8,
          'residential': 7, 'service': 4.5}
road_segs = []
for e in els:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'highway' not in t or 'geometry' not in e: continue
    pts = [xy(p) for p in e['geometry']]
    if not inside(pts): continue
    cls = t['highway'].replace('_link', '')
    w = ROAD_W.get(cls, 6) * (0.7 if t['highway'].endswith('_link') else 1)
    if t.get('ref') == 'NH48' or t.get('name') == 'NH48': w = 28
    item = {'p': [[r1(x), r1(y)] for x, y in pts], 'w': w, 'c': cls}
    if t.get('name') and cls in ('trunk', 'primary', 'secondary', 'tertiary', 'motorway'): item['n'] = t['name']
    out['roads'].append(item)
    for i in range(len(pts) - 1): road_segs.append((pts[i], pts[i + 1], w))

# ---- water ------------------------------------------------------------------
for e in els:
    t = e.get('tags', {})
    if not (t.get('natural') == 'water' or 'waterway' in t): continue
    if e['type'] == 'way' and 'geometry' in e:
        pts = [xy(p) for p in e['geometry']]
        if pts[0] == pts[-1] and len(pts) > 3:
            c = clip(pts[:-1])
            if len(c) > 2 and area(c) > 400: out['water'].append([[r1(x), r1(y)] for x, y in c])
    elif e['type'] == 'relation':
        outers = [[xy(p) for p in m['geometry']] for m in e.get('members', []) if m.get('role') == 'outer' and m.get('geometry')]
        for ring in stitch(outers):
            c = clip(ring[:-1])
            if len(c) > 2 and area(c) > 400: out['water'].append([[r1(x), r1(y)] for x, y in c])

# ---- green & plazas -----------------------------------------------------------
GREEN = {'grass', 'recreation_ground', 'forest', 'meadow', 'park', 'garden', 'golf_course', 'pitch', 'stadium'}
for e in els:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'geometry' not in e or 'building' in t: continue
    kind = t.get('leisure') or t.get('landuse')
    if not kind: continue
    pts = [xy(p) for p in e['geometry']]
    if pts[0] != pts[-1] or len(pts) < 4 or not inside(pts): continue
    if e['id'] == SIBAN_WAY: continue
    poly = [[r1(x), r1(y)] for x, y in pts[:-1]]
    if kind in GREEN: out['green'].append(poly)
    elif kind in ('commercial', 'retail', 'construction'): out['plazas'].append(poly)

# ---- rail / metro -------------------------------------------------------------
for e in els:
    t = e.get('tags', {})
    if e['type'] == 'way' and 'railway' in t and 'geometry' in e:
        pts = [xy(p) for p in e['geometry']]
        if inside(pts): out['rail'].append({'p': [[r1(x), r1(y)] for x, y in pts], 'k': t['railway']})


# ---- buildings from OSM -------------------------------------------------------
def height_for(t, pts, c):
    if t.get('height'):
        try: return float(str(t['height']).split()[0])
        except ValueError: pass
    if t.get('building:levels'):
        try: return float(t['building:levels']) * 3.6 + 2
        except ValueError: pass
    a = area(pts)
    core = abs(c[0] + 1500) < 1500 and abs(c[1] + 250) < 900  # GIFT City core around the CBD & Tapas Udhyan
    b = t.get('building', 'yes')
    if b in ('commercial', 'office') or (core and a > 1500):
        return rnd.uniform(36, 78)
    if b in ('apartments', 'residential'):
        return rnd.uniform(30, 60)
    if b in ('university', 'school', 'college'):
        return rnd.uniform(9, 16)
    if a > 2500: return rnd.uniform(10, 18)
    return rnd.uniform(5, 9)


RENAME = {
    'Block A': 'PDEU Hostel Block A', 'Block B': 'PDEU Hostel Block B', 'Block C': 'PDEU Hostel Block C',
    'Block D': 'PDEU Hostel Block D', 'Block E': 'PDEU Hostel Block E', 'SBI bank': 'SBI Bank (PDEU)',
    'Auditorium Buillding': 'PDEU Auditorium', 'SOT': 'PDEU School of Technology', 'SPT-1': 'PDEU SPT-1',
    'SPT-2': 'PDEU SPT-2', 'Mess Building': 'PDEU Mess', 'Highrise mess': 'PDEU Highrise Mess',
    'Mechanical workshop': 'PDEU Mechanical Workshop', 'Pragya Phase 1': 'Savvy Pragya',
    'Brigade Financial Centre Office Tower': 'Brigade International Financial Centre',
    'Hiranandani Signature': 'Hiranandani Signature Tower',
}


def kind_for(t):
    b = t.get('building', 'yes')
    if b in ('commercial', 'office', 'retail'): return 'office'
    if b in ('apartments', 'residential', 'house', 'hostel') or t.get('tourism') == 'hostel': return 'res'
    if b in ('university', 'school', 'college'): return 'edu'
    return 'other'


for e in els:
    t = e.get('tags', {})
    if 'building' not in t: continue
    rings = []
    if e['type'] == 'way' and 'geometry' in e:
        rings = [[xy(p) for p in e['geometry']]]
    elif e['type'] == 'relation':
        rings = stitch([[xy(p) for p in m['geometry']] for m in e.get('members', []) if m.get('role') == 'outer' and m.get('geometry')])
    for ring in rings:
        if len(ring) < 4: continue
        pts = ring[:-1] if ring[0] == ring[-1] else ring
        if not inside(pts) or area(pts) < 25: continue
        c = centroid(pts)
        if math.hypot(*c) < 90: continue  # keep Siban's plot clear
        b = {'p': [[r1(x), r1(y)] for x, y in pts], 'h': r1(height_for(t, pts, c)), 'k': kind_for(t)}
        if t.get('name'): b['n'] = RENAME.get(t['name'], t['name'])
        if t.get('railway') or t.get('public_transport') or (t.get('name') == 'GIFT City' and area(pts) < 6000):
            b['n'] = 'GIFT City Metro Station'; b['k'] = 'civic'; b['h'] = 14.0
        out['buildings'].append(b)

# ---- unnamed buildings inside a named estate take the estate's name -------------
def point_in(poly, x, y):
    inside_ = False
    for i in range(len(poly)):
        x1, y1 = poly[i]; x2, y2 = poly[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside_ = not inside_
    return inside_


estates = []
for e in els:
    t = e.get('tags', {})
    if e['type'] == 'way' and t.get('name') and t.get('landuse') in ('residential', 'commercial', 'retail') and 'geometry' in e:
        estates.append((t['name'], [xy(p) for p in e['geometry']]))
for b in out['buildings']:
    if b.get('n'): continue
    c = centroid(b['p'])
    for name, poly in estates:
        if point_in(poly, *c):
            b['n'] = name; b['estate'] = 1; break

# ---- brochure landmarks → real coordinates (affine fit) -----------------------
# brochure map pixel (x, y)  →  OSM-derived metres in the Siban frame
def osm_named(name):
    for e in els:
        if e.get('tags', {}).get('name') == name and 'geometry' in e:
            return centroid([xy(p) for p in e['geometry']])
    raise KeyError(name)

CONTROL = [
    ((585, 380), osm_named('GIFT One')),
    ((541, 445), osm_named('Hiranandani Signature')),
    ((626, 460), osm_named('Brigade Financial Centre Office Tower')),
    ((730, 485), osm_named('Pragya Phase 1')),
    ((884, 421), osm_named('World Trade Centre-GIFT City')),
    ((762, 329), osm_named('GIFT Fire Station')),
    ((1153, 515), osm_named('Sobha Dream Heritage')),
    ((1262, 468), (0.0, -20.0)),  # Siban pin tip ≈ south edge of the plot
]


def fit_affine(pairs):
    # solve [x y 1] · M = [X Y] by least squares (normal equations, 3x3)
    import itertools
    A = [[sx, sy, 1.0] for (sx, sy), _ in pairs]
    out_m = []
    for k in range(2):
        b = [dst[k] for _, dst in pairs]
        ata = [[sum(A[r][i] * A[r][j] for r in range(len(A))) for j in range(3)] for i in range(3)]
        atb = [sum(A[r][i] * b[r] for r in range(len(A))) for i in range(3)]
        # gaussian elimination
        m = [row[:] + [atb[i]] for i, row in enumerate(ata)]
        for i in range(3):
            piv = max(range(i, 3), key=lambda r: abs(m[r][i])); m[i], m[piv] = m[piv], m[i]
            for r in range(3):
                if r != i:
                    f = m[r][i] / m[i][i]
                    m[r] = [m[r][c] - f * m[i][c] for c in range(4)]
        out_m.append([m[i][3] / m[i][i] for i in range(3)])
    return lambda x, y: (out_m[0][0] * x + out_m[0][1] * y + out_m[0][2], out_m[1][0] * x + out_m[1][1] * y + out_m[1][2])


AFF = fit_affine(CONTROL)
resid = [math.hypot(AFF(*s)[0] - d_[0], AFF(*s)[1] - d_[1]) for s, d_ in CONTROL]
print('affine residuals (m):', [round(r) for r in resid])

# name, brochure px, kind, (w, d) footprint, height range
LANDMARKS = [
    ('Regalia by Nakshatra', (636, 353), 'res', (34, 30), (70, 95)),
    ('Tata Consultancy Services', (612, 392), 'office', (46, 34), (40, 60)),
    ('GIFT House', (495, 457), 'office', (40, 30), (35, 50)),
    ('SBI', (481, 498), 'office', (36, 28), (25, 40)),
    ('IFSCA', (686, 478), 'office', (44, 34), (40, 60)),
    ('Bank of America', (690, 505), 'office', (40, 32), (40, 55)),
    ('Infosys', (768, 512), 'office', (52, 36), (35, 50)),
    ('Shilp Twin Tower', (745, 548), 'office', (44, 30), (60, 80)),
    ('Shilp North Sky', (804, 560), 'res', (36, 30), (80, 100)),
    ('Savvy Marina', (652, 597), 'res', (38, 30), (75, 95)),
    ('Bakeri Stella', (690, 658), 'res', (36, 28), (60, 80)),
    ('Google Fintech One', (767, 377), 'office', (48, 34), (45, 65)),
    ('IBM India', (780, 409), 'office', (42, 32), (40, 55)),
    ('Grand Mercure Hotel', (766, 439), 'hotel', (44, 30), (35, 50)),
    ('District Cooling Plant', (856, 350), 'utility', (60, 40), (14, 20)),
    ('Lilavati Hospital', (982, 400), 'hospital', (56, 40), (40, 55)),
    ('D-Mart', (940, 298), 'retail', (70, 50), (12, 16)),
    ('Jamnabai Narsee School', (1053, 496), 'edu', (70, 44), (14, 20)),
    ('Shivalik Curv', (933, 597), 'office', (40, 32), (55, 75)),
    ('Shilp Centrica', (922, 648), 'office', (44, 32), (55, 75)),
    ('Reva by Kavyaratna', (1082, 440), 'res', (36, 30), (70, 95)),
    ('Sobha Elysia', (1205, 456), 'res', (40, 32), (80, 105)),
    ('Community Centre, GIFT City', (1380, 483), 'civic', (50, 36), (10, 15)),
    ('Gujarat Biotechnology University', (390, 289), 'edu', (80, 50), (16, 24)),
    ('School of Ultimate Leadership', (383, 238), 'edu', (60, 40), (12, 18)),
]
AREA_LABELS = [
    ('Tapas Udhyan', (950, 490), 'park'),
    ('The GIFT City Club', (958, 552), 'park'),
    ('GIFT SEZ', (760, 625), 'district'),
    ('Sabarmati River', (440, 720), 'water'),
    ('Shram Marg', (1210, 505), 'road'),
    ('Gyan Marg', (972, 260), 'road'),
    ('Samruddhi Marg', (850, 740), 'road'),
    ('Road No. TC', (712, 470), 'road'),
    ('National Highway 48', (1330, 720), 'road'),
    ('Gandhinagar Bypass Road', (900, 40), 'road'),
]


def dist_to_roads(x, y):
    best = (1e9, 0, None)
    for a, b, w in road_segs:
        ax, ay = a; bx, by = b
        dx, dy = bx - ax, by - ay
        L = dx * dx + dy * dy
        if L == 0: continue
        tt = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / L))
        px, py = ax + tt * dx, ay + tt * dy
        dd = math.hypot(x - px, y - py) - w / 2
        if dd < best[0]: best = (dd, math.atan2(dy, dx), (px, py))
    return best


def rect(cx, cy, w, dpt, ang):
    ca, sa = math.cos(ang), math.sin(ang)
    out_p = []
    for ux, uy in ((-w / 2, -dpt / 2), (w / 2, -dpt / 2), (w / 2, dpt / 2), (-w / 2, dpt / 2)):
        out_p.append((cx + ux * ca - uy * sa, cy + ux * sa + uy * ca))
    return out_p


def bbox(p, m=0):
    xs = [q[0] for q in p]; ys = [q[1] for q in p]
    return min(xs) - m, min(ys) - m, max(xs) + m, max(ys) + m


def overlaps(a, b, m):
    ax0, ay0, ax1, ay1 = bbox(a, m); bx0, by0, bx1, by1 = bbox(b)
    return ax0 < bx1 and bx0 < ax1 and ay0 < by1 and by0 < ay1


# shown as a landmark pin + label only, not as a 3D building
LANDMARK_ONLY = {'Sobha Elysia'}

placed = []
for name, px, kind, (w, dpt), (h0, h1) in LANDMARKS:
    x, y = AFF(*px)
    if name in LANDMARK_ONLY:
        out['labels'].append({'n': name, 'x': r1(x), 'z': r1(y), 'k': 'landmark'})
        placed.append(name + ' (pin)'); continue
    # snap to a nearby unnamed OSM footprint if there is one
    snap = None
    for b in out['buildings']:
        if b.get('n'): continue
        c = centroid(b['p'])
        dd = math.hypot(c[0] - x, c[1] - y)
        if dd < 85 and area(b['p']) > 400 and (snap is None or dd < snap[0]): snap = (dd, b)
    if snap:
        b = snap[1]; b['n'] = name; b['h'] = r1(max(b['h'], rnd.uniform(h0, h1))); b['k'] = kind; b['src'] = 'osm+brochure'
        placed.append(name); continue
    # otherwise a named dummy footprint, aligned with the nearest road, kept off roads
    # and clear of existing buildings (searching outward in a spiral if needed)
    need = max(w, dpt) / 2 + 8
    spot = None
    for radius in [0] + list(range(15, 181, 15)):
        for k in range(1 if radius == 0 else 16):
            a = k * math.pi / 8
            cx, cy = x + radius * math.cos(a), y + radius * math.sin(a)
            dd, ang, _ = dist_to_roads(cx, cy)
            if dd < need or math.hypot(cx, cy) < 110: continue
            poly = rect(cx, cy, w, dpt, ang)
            if any(overlaps(poly, b['p'], 6) for b in out['buildings']): continue
            spot = (cx, cy, ang); break
        if spot: break
    if not spot: continue
    x, y, ang = spot
    out['buildings'].append({'p': [[r1(a_), r1(b_)] for a_, b_ in rect(x, y, w, dpt, ang)], 'h': r1(rnd.uniform(h0, h1)),
                             'k': kind, 'n': name, 'dummy': 1})
    placed.append(name + '*')
print('landmarks:', placed)

for name, px, kind in AREA_LABELS:
    x, y = AFF(*px)
    out['labels'].append({'n': name, 'x': r1(x), 'z': r1(y), 'k': kind})
out['gates'] = place_gates(out['roads'], [(name, AFF(*px), rule) for name, px, rule in GATES])

os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print('buildings', len(out['buildings']), 'named', sum(1 for b in out['buildings'] if b.get('n')),
      'roads', len(out['roads']), 'water', len(out['water']), 'green', len(out['green']),
      'rail', len(out['rail']), 'size', os.path.getsize(OUT) // 1024, 'KB')
print('siban angle (deg)', round(math.degrees(siban_angle), 1))
