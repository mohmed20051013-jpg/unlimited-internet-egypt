import json, math, sys

SRC = '/tmp/egy_adm1.geojson'
OUT = '/downloads/v2work/unlimited-internet-egypt/src/lib/geo/egypt-map.ts'

AR = {
 'North Sinai Governorate': ('north-sinai', 'شمال سيناء'),
 'South Sinai Governorate': ('south-sinai', 'جنوب سيناء'),
 'Aswan Governorate': ('aswan', 'أسوان'),
 'Red Sea Governorate': ('red-sea', 'البحر الأحمر'),
 'Matrouh Governorate': ('matrouh', 'مطروح'),
 'New Valley Governorate': ('new-valley', 'الوادي الجديد'),
 'Alexandria Governorate': ('alexandria', 'الإسكندرية'),
 'Ismailia Governorate': ('ismailia', 'الإسماعيلية'),
 'Suez Governorate': ('suez', 'السويس'),
 'Gharbiyya Governorate': ('gharbia', 'الغربية'),
 'Faiyum Governorate': ('faiyum', 'الفيوم'),
 'Beni Suef Governorate': ('beni-suef', 'بني سويف'),
 'Minya Governate': ('minya', 'المنيا'),
 'Asyut Governorate': ('asyut', 'أسيوط'),
 'Sohag Governorate': ('sohag', 'سوهاج'),
 'Qena Governorate': ('qena', 'قنا'),
 'Luxor Governate': ('luxor', 'الأقصر'),
 'Giza Governorate': ('giza', 'الجيزة'),
 'Monufia Governorate': ('monufia', 'المنوفية'),
 'Beheira Governorate': ('beheira', 'البحيرة'),
 'Cairo Governorate': ('cairo', 'القاهرة'),
 'Qalyubia Governorate': ('qalyubia', 'القليوبية'),
 'Dakahlia Governorate': ('dakahlia', 'الدقهلية'),
 'Damietta Governorate': ('damietta', 'دمياط'),
 'Kafr el-Sheikh Governorate': ('kafr-el-sheikh', 'كفر الشيخ'),
 'Port Said Governorate': ('port-said', 'بورسعيد'),
 'Al Sharqia Governorate': ('sharqia', 'الشرقية'),
}

WIDTH = 1000.0

def merc(lat):
    # Mercator ordinate in degree-equivalents, so it shares the same unit as longitude.
    lat = max(-85.0, min(85.0, lat))
    r = math.radians(lat)
    return math.degrees(math.log(math.tan(math.pi / 4 + r / 2)))

def dp(pts, eps):
    if len(pts) < 3:
        return pts
    # iterative Douglas-Peucker
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        ax, ay = pts[a]; bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy)
        best, idx = -1.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            if norm == 0:
                d = math.hypot(px - ax, py - ay)
            else:
                d = abs(dy * px - dx * py + bx * ay - by * ax) / norm
            if d > best:
                best, idx = d, i
        if best > eps:
            keep[idx] = True
            stack.append((a, idx))
            stack.append((idx, b))
    return [p for p, k in zip(pts, keep) if k]

def ring_area(pts):
    s = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        s += x1 * y2 - x2 * y1
    return abs(s) / 2.0

def point_in_poly(x, y, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside

def seg_dist(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    L = dx * dx + dy * dy
    t = 0.0 if L == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / L))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))

def label_point(poly, n=40):
    xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    best = (-1.0, (x0 + x1) / 2, (y0 + y1) / 2)
    for i in range(n + 1):
        for j in range(n + 1):
            x = x0 + (x1 - x0) * i / n
            y = y0 + (y1 - y0) * j / n
            if not point_in_poly(x, y, poly):
                continue
            d = min(seg_dist(x, y, poly[k][0], poly[k][1], poly[(k + 1) % len(poly)][0], poly[(k + 1) % len(poly)][1]) for k in range(len(poly)))
            if d > best[0]:
                best = (d, x, y)
    return best[1], best[2]

def fmt(v):
    s = f'{v:.1f}'
    if s.endswith('.0'):
        s = s[:-2]
    return s

d = json.load(open(SRC))
feats = d['features']

# global bounds
lons, lats = [], []
for f in feats:
    g = f['geometry']
    polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    for poly in polys:
        for ring in poly:
            for lon, lat in ring:
                lons.append(lon); lats.append(lat)
lon0, lon1 = min(lons), max(lons)
lat0, lat1 = min(lats), max(lats)
# project using top-left origin
mx_top = merc(lat1)
mx_bot = merc(lat0)
scale = WIDTH / (lon1 - lon0)
height = (mx_top - mx_bot) * scale

def proj(lon, lat):
    return ((lon - lon0) * scale, (mx_top - merc(lat)) * scale)

out = []
for f in feats:
    name = f['properties']['shapeName']
    if name not in AR:
        sys.exit('unmapped: ' + name)
    slug, ar = AR[name]
    g = f['geometry']
    polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    rings = []
    for poly in polys:
        for ring in poly:
            pts = [proj(lon, lat) for lon, lat in ring]
            if len(pts) < 4:
                continue
            area = ring_area(pts)
            rings.append((area, pts))
    if not rings:
        sys.exit('no rings: ' + name)
    rings.sort(key=lambda r: -r[0])
    main_area = rings[0][0]
    kept = [(a, p) for a, p in rings if a >= main_area * 0.02 or a >= 6.0]
    parts = []
    for area, pts in kept:
        simp = dp(pts, 0.55)
        if len(simp) < 3:
            continue
        # close ring
        seg = 'M' + ' '.join(f'{fmt(x)},{fmt(y)}' for x, y in simp) + 'Z'
        parts.append(seg)
    dpath = ''.join(parts)
    # Label anchor: pole of inaccessibility of the main ring (grid search for the interior point
    # furthest from any edge). A plain centroid lands in the sea for long coastal governorates.
    main = dp(rings[0][1], 0.4)
    cx, cy = label_point(main)
    out.append({'slug': slug, 'nameAr': ar, 'd': dpath, 'cx': round(cx, 1), 'cy': round(cy, 1), 'area': round(rings[0][0], 1), 'parts': len(parts)})

out.sort(key=lambda r: r['nameAr'])
lines = []
lines.append('/**')
lines.append(' * Real geographic outline of Egypt\'s 27 governorates.')
lines.append(' *')
lines.append(' * Source: geoBoundaries gbOpen EGY ADM1 (OpenStreetMap-derived administrative')
lines.append(' * boundaries, CC BY 4.0), simplified for the web with Douglas-Peucker (0.55 px at')
lines.append(' * 1000 px width). Web-Mercator projection. Generated once by scripts/geo/build-map.py;')
lines.append(' * do not hand-edit the path data.')
lines.append(' */')
lines.append('')
lines.append('export type MapGovernorate = { slug: string; nameAr: string; d: string; cx: number; cy: number; area: number };')
lines.append('')
lines.append(f'export const EGYPT_MAP_WIDTH = {fmt(WIDTH)};')
lines.append(f'export const EGYPT_MAP_HEIGHT = {round(height, 1)};')
lines.append('')
lines.append('export const EGYPT_MAP: MapGovernorate[] = [')
for r in out:
    lines.append(f"  {{ slug: {json.dumps(r['slug'])}, nameAr: {json.dumps(r['nameAr'], ensure_ascii=False)}, cx: {r['cx']}, cy: {r['cy']}, area: {r['area']}, d: {json.dumps(r['d'])} }},")
lines.append('];')
lines.append('')
open(OUT, 'w').write('\n'.join(lines))
print('wrote', OUT, 'height', round(height, 1), 'bytes', len('\n'.join(lines)))
for r in out:
    print(r['slug'], r['parts'], len(r['d']))
