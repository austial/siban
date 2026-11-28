#!/usr/bin/env python3
"""Trace the brochure unit plans (public/img/units/*.webp) into 3D-ready data.

For every unit type it writes public/data/plans/<id>.json holding, per level,
walls, windows, balcony rails, furniture footprints and floor patches, all in
metres, plus the pixel transform so the renderer can lay the plan image on
the floor. Room sizes therefore come straight from the drawings, and the
scale of each drawing is fitted against the room sizes in its legend.

Usage:  python3 tools/scripts/trace_plans.py [--debug DIR] [type-id ...]
Needs Pillow, numpy and scipy.
"""
import json, os, re, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# the app whose public/ and src/data/ this tool reads and writes: --app <dir> (default apps/siban)
def _app_dir():
    import sys as _s
    if '--app' in _s.argv:
        i = _s.argv.index('--app'); d = _s.argv[i + 1]; del _s.argv[i:i + 2]
        return os.path.abspath(d)
    return os.path.join(REPO, 'apps', 'siban')
ROOT = _app_dir()
UNITS = os.path.join(ROOT, 'public/img/units')
OUT = os.path.join(ROOT, 'public/data/plans')

# Fill colours used by the brochure drawings.
PROTO = {
    'wall': (130, 127, 123),
    'sage': (226, 223, 210),   # living / dining / kitchen / foyer / lounge
    'pink': (239, 233, 228),   # bedrooms
    'wet': (200, 197, 190),    # toilets, utility
    'balc': (179, 165, 150),   # balconies, terraces
    'stair': (202, 205, 208),  # penthouse stair
    'stair2': (178, 183, 187),
}
TOL = {'wall': 22, 'sage': 15, 'pink': 9, 'wet': 12, 'balc': 16, 'stair': 7, 'stair2': 9}
ROOMCLS = ['sage', 'pink', 'wet', 'balc', 'stair']


def legend_dims(type_id):
    """Room sizes (m) for a type, read from src/data/unitTypes.ts."""
    src = open(os.path.join(ROOT, 'src/data/unitTypes.ts')).read()
    m = re.search(r"t\('%s',.*?\]\]\)" % re.escape(type_id), src)
    dims = []
    if m:
        for a, b in re.findall(r'(\d+\.\d+)\s*×\s*(\d+\.\d+)', m.group(0)):
            dims.append((float(a), float(b)))
    return dims


def legend_bup(type_id):
    src = open(os.path.join(ROOT, 'src/data/unitTypes.ts')).read()
    m = re.search(r"t\('%s', '[^']+', '[^']+', '[^']+', ([\d.]+)" % re.escape(type_id), src)
    return float(m.group(1))


def classify(im):
    h, w, _ = im.shape
    f = im.astype(np.int32)
    cls = np.full((h, w), '', dtype=object)
    best = np.full((h, w), 1e9)
    lab = np.zeros((h, w), np.int8)  # 0 other, 1 wall, 2.. room classes
    names = list(PROTO)
    for i, k in enumerate(names):
        d = np.sqrt(((f - np.array(PROTO[k])) ** 2).sum(-1))
        ok = (d < TOL[k]) & (d < best)
        best = np.where(ok, d, best)
        lab = np.where(ok, i + 1, lab)
    light = (f.min(-1) >= 243)
    return lab, names, light


def rects(mask):
    """Greedy decomposition of a boolean grid into axis-aligned rectangles."""
    m = mask.copy()
    H, W = m.shape
    out = []
    for y in range(H):
        row = m[y]
        if not row.any():
            continue
        x = 0
        while x < W:
            if m[y, x]:
                x0 = x
                while x < W and m[y, x]:
                    x += 1
                y1 = y + 1
                while y1 < H and m[y1, x0:x].all():
                    y1 += 1
                m[y:y1, x0:x] = False
                out.append((x0, y, x, y1))
            else:
                x += 1
    return out


def crops_for(type_id, shape):
    h, w = shape[:2]
    if type_id.startswith('ph'):
        return [(40, 180, 890, 900), (905, 180, 1630, 900)]  # lower, upper (x0,y0,x1,y1)
    return [(30, 200, 1000, 1160)]


def blank_keyplan(im, type_id):
    im = im.copy()
    h, w = im.shape[:2]
    if type_id.startswith('ph'):
        im[:330, 1600:] = 255
    else:
        im[:380, 880:] = 255
    return im


def level_masks(im, box):
    x0, y0, x1, y1 = box
    sub = im[y0:y1, x0:x1]
    lab, names, light = classify(sub)
    idx = {k: i + 1 for i, k in enumerate(names)}
    wall = lab == idx['wall']
    wall = ndi.binary_opening(wall, structure=np.ones((5, 5)))
    wall = ndi.binary_closing(wall, structure=np.ones((3, 3)))
    room = {}
    for k in ROOMCLS:
        m = lab == idx[k]
        if k == 'stair':
            m |= lab == idx['stair2']
        room[k] = ndi.binary_opening(m, structure=np.ones((3, 3)))
    # outside: light pixels connected to the crop border
    border = np.zeros_like(light)
    border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
    lbl, n = ndi.label(light & ~wall)
    edge_ids = np.unique(lbl[border & light])
    outside = np.isin(lbl, edge_ids[edge_ids > 0])
    return sub, wall, room, outside, lab, idx


def legend_rooms(type_id):
    """[(class, a, b)] for legend rooms whose fill colour is unambiguous."""
    src = open(os.path.join(ROOT, 'src/data/unitTypes.ts')).read()
    m = re.search(r"t\('%s',.*?\]\]\)" % re.escape(type_id), src)
    out = []
    for name, txt in re.findall(r"\['([^']+)', '([^']+)'\]", m.group(0)):
        n = name.lower()
        c = 'pink' if 'bed' in n else 'wet' if re.search(r'toilet|utility|bath', n) and 'dressing' not in n else 'balc' if re.search(r'balcon|terrace', n) else None
        if not c:
            continue
        for a_, b_ in re.findall(r'(\d+\.\d+)\s*×\s*(\d+\.\d+)', txt):
            out.append((c, float(a_), float(b_)))
    return out


def region_boxes(wall, room, outside):
    """Bounding boxes of each room-colour patch (furniture gaps bridged)."""
    boxes = []
    for k in ROOMCLS:
        m = ndi.binary_closing(room[k], structure=np.ones((9, 9))) & ~wall
        lbl, n = ndi.label(m)
        for sl in ndi.find_objects(lbl):
            if sl is None:
                continue
            hh = sl[0].stop - sl[0].start
            ww = sl[1].stop - sl[1].start
            if hh > 20 and ww > 20:
                boxes.append((k, ww, hh))
    return boxes


def fit_scale(levels, rooms, lo, hi):
    """px-per-metre where bedrooms / toilets / balconies match their legend sizes."""
    boxes = [b for lv in levels for b in region_boxes(lv[1], lv[2], lv[3])]
    best = None
    for s in np.arange(lo, hi, 0.2):
        n, err, ratios = 0, 0.0, []
        for (c, a, b) in rooms:
            cand = []
            for (k, w, h) in boxes:
                if k != c:
                    continue
                for (pa, pb) in ((a, b), (b, a)):
                    e = max(abs(w / s - pa) / pa, abs(h / s - pb) / pb)
                    cand.append((e, w / pa, h / pb))
            if not cand:
                continue
            e, rw, rh = min(cand)
            if e < 0.07:
                n += 1
                err += e
                ratios += [rw, rh]
        key = (n, -err)
        if best is None or key > best[0]:
            best = (key, float(np.median(ratios)) if ratios else None)
    return best[1], best[0][0]


def furniture_kind(cls, a, b, touch_wall, area):
    """Guess a furniture type and height from where it sits and its size (m)."""
    if cls == 'balc':
        return ('plant', 0.55) if area < 0.5 else ('lounger', 0.42)
    if cls == 'stair':
        return None
    if cls == 'wet':
        if a < 0.25:
            return None
        return ('sanitary', 0.8)
    if cls == 'pink':
        if a >= 1.1 and b >= 1.6:
            return ('bed', 0.55)
        if a <= 0.72 and b >= 0.9 and touch_wall:
            return ('wardrobe', 2.15)
        if area < 0.35:
            return ('side', 0.5)
        return ('desk', 0.75)
    # sage: living / kitchen (studios put the bed here too)
    if a >= 1.3 and b >= 1.8:
        return ('bed', 0.55)
    if a < 0.32 and touch_wall:
        return ('console', 0.6)
    if a <= 0.7 and b >= 0.9 and touch_wall:
        return ('counter', 0.9)
    if a <= 1.05 and b >= 1.2 and touch_wall:
        return ('sofa', 0.72)
    if area > 1.4 and touch_wall:
        return ('sofa', 0.72)
    if area < 0.3:
        return ('chair', 0.46)
    return ('table', 0.75)


def trace(type_id, debug=None):
    path = os.path.join(UNITS, type_id + '.webp')
    img = Image.open(path).convert('RGB')
    im = blank_keyplan(np.array(img), type_id)
    H, W = im.shape[:2]
    dims = legend_dims(type_id)
    boxes = crops_for(type_id, im.shape)
    levels_raw = [level_masks(im, b) for b in boxes]

    # scale: the drawn outline is ~0.86-1.0 of the built-up area, so search that window
    # and let the legend room sizes pick the exact value
    bup = legend_bup(type_id)
    px = sum(int((~lv[3]).sum()) for lv in levels_raw)
    s_bup = float(np.sqrt(px / bup))
    lo, hi = 0.86 * s_bup, 1.02 * s_bup
    rooms = legend_rooms(type_id)
    s, matched = fit_scale(levels_raw, rooms, lo, hi)
    if s is None:
        s, matched = 0.94 * s_bup, 0
    dims = rooms
    print(f"   {type_id}: s/s_bup = {s / s_bup:.3f}")

    cell = max(2, int(round(s / 25)))  # ≈ 4 cm cells
    out_levels = []
    ref_origin = None
    for li, (box, (sub, wall, room, outside, lab, idx)) in enumerate(zip(boxes, levels_raw)):
        x0b, y0b = box[0], box[1]
        interior = ~wall & ~outside
        colored = np.zeros_like(wall)
        for k in ROOMCLS:
            colored |= room[k]
        cls = np.zeros(wall.shape, np.int8)
        for i, k in enumerate(ROOMCLS):
            cls[room[k]] = i + 1
        _, (iy, ix) = ndi.distance_transform_edt(~colored, return_indices=True)
        near = cls[iy, ix]

        # voids: interior components with almost no room colour (shafts, "terrace below")
        comp, n = ndi.label(interior)
        void = np.zeros_like(interior)
        for ci, sl in enumerate(ndi.find_objects(comp), start=1):
            if sl is None:
                continue
            region = comp[sl] == ci
            if (colored[sl] & region).sum() < 0.08 * region.sum():
                # a sealed, colourless pocket: a shaft if crossed by an X or very large,
                # otherwise furniture drawn with heavy outlines (e.g. a dining table)
                if region.sum() > 2.5 * s * s or is_shaft(sub[sl], s):
                    void[sl] |= region
        # boxes crossed by an X (service shafts, lifts, "terrace below") are voids too
        pre = ndi.binary_opening(ndi.binary_closing(interior & ~colored, structure=np.ones((5, 5))) & interior, structure=np.ones((4, 4)))
        lightpx = sub.astype(int).min(-1) >= 240
        dark = sub.astype(int).min(-1) < 236
        lifts = ndi.binary_closing(room['stair'], structure=np.ones((7, 7)))
        lift = np.zeros_like(interior)
        # (penthouse stairs share the lift colour, so lifts are only looked for in apartments)
        passes = ((pre, True),) if type_id.startswith('ph') else ((pre, True), (lifts, False))
        for src_mask, need_light in passes:
            lbl0, _ = ndi.label(src_mask)
            for ci, sl in enumerate(ndi.find_objects(lbl0), start=1):
                if sl is None:
                    continue
                reg = lbl0[sl] == ci
                hh, ww = reg.shape
                if hh * ww < (0.75 * s) ** 2 or min(hh, ww) < 0.55 * s:
                    continue
                if need_light and lightpx[sl][reg].mean() < 0.6:
                    continue
                if need_light:
                    ps = bed_pillows(sub, sl[1].start, sl[0].start, sl[1].stop, sl[0].stop, s)
                    if ps[1] > 0 or ps[2] >= 0.12:  # pillows drawn: a bed, not a shaft
                        continue
                if reg.mean() < 0.6:
                    continue
                vals = near[sl][reg]
                if need_light and len(vals) and ROOMCLS[max(1, np.bincount(vals).argmax()) - 1] == 'pink':
                    continue
                dk = ndi.binary_dilation(dark[sl], iterations=2)
                hits = []
                for diag in (0, 1):
                    n_ = 40; c_ = 0
                    for t in np.linspace(0.12, 0.88, n_):
                        yy = int(t * (hh - 1)); xx = int((t if diag == 0 else 1 - t) * (ww - 1))
                        c_ += dk[yy, xx]
                    hits.append(c_ / n_)
                if min(hits) >= 0.55 and (not need_light or is_shaft(sub[sl], s)):
                    void[sl] |= reg
                    if not need_light:  # a lift: the whole box incl. its walls is not part of the home
                        void[sl] |= ndi.binary_fill_holes(reg)
                        lift[sl] |= ndi.binary_fill_holes(reg)
        interior &= ~void

        # window / rail band: non-coloured interior pixels within ~0.3 m of outside
        dist_out = ndi.distance_transform_edt(~outside)
        band = interior & ~colored & (dist_out <= 0.3 * s)
        band = ndi.binary_opening(band, structure=np.ones((4, 4)))
        # balcony edges facing outside become rails
        balc = room['balc'] | ((near == ROOMCLS.index('balc') + 1) & interior)
        rail_edge = balc & (dist_out <= 0.12 * s) & ~wall

        # entrance marker (brown arrow) → no glass there
        f = sub.astype(int)
        arrow = ((f[..., 0] - f[..., 2] > 40) & (f[..., 0] - f[..., 1] > 18) & (f[..., 0] > 120)
                 & (f[..., 0] < 200) & (f[..., 1] < 140))  # brown, not the olive plant symbols
        arrow = ndi.binary_opening(arrow, structure=np.ones((2, 2)))
        al, an = ndi.label(arrow)
        if an > 1:
            sizes = ndi.sum(arrow, al, range(1, an + 1))
            arrow = al == (int(np.argmax(sizes)) + 1)

        # furniture: non-coloured interior pixels (white fills + outlines), not band, not void
        furn = interior & ~colored & ~band
        furn = ndi.binary_closing(furn, structure=np.ones((5, 5))) & interior & ~band
        furn = ndi.binary_opening(furn, structure=np.ones((4, 4)))

        # split every blob into its largest rectangles (bed, wardrobe, side tables
        # touching in the drawing become separate pieces); X-crossed pieces are shafts
        c4 = max(2, int(round(s / 25)))
        pieces = []
        lblf, _ = ndi.label(furn)
        for ci, sl in enumerate(ndi.find_objects(lblf), start=1):
            if sl is None:
                continue
            reg = lblf[sl] == ci
            if reg.sum() < 0.05 * s * s:
                continue
            hh, ww = reg.shape
            gh, gw = -(-hh // c4), -(-ww // c4)
            pad = np.zeros((gh * c4, gw * c4), bool)
            pad[:hh, :ww] = reg
            gg = pad.reshape(gh, c4, gw, c4).mean(axis=(1, 3)) >= 0.5
            while gg.any():
                r = max_rect(gg)
                if r is None:
                    break
                r0, c0, r1, c1 = r
                if (r1 - r0) * c4 < 0.12 * s or (c1 - c0) * c4 < 0.12 * s:
                    gg[r0:r1, c0:c1] = False
                    if (r1 - r0) * (c1 - c0) * c4 * c4 < 0.02 * s * s:
                        break
                    continue
                gg[r0:r1, c0:c1] = False
                pieces.append((sl[1].start + c0 * c4, sl[0].start + r0 * c4,
                               min(sl[1].stop, sl[1].start + c1 * c4), min(sl[0].stop, sl[0].start + r1 * c4)))
        keep = []
        for (px0, py0, px1, py1) in pieces:
            ww, hh = px1 - px0, py1 - py0
            vals = near[py0:py1, px0:px1].ravel()
            vals = vals[vals > 0]
            c = ROOMCLS[np.bincount(vals).argmax() - 1] if len(vals) else 'sage'
            # a bed-sized box: pillows drawn → a bed; none → a shaft drawn like one
            a0, b0 = sorted((hh / s, ww / s))
            if a0 >= 1.2 and b0 >= 1.6 and c in ('pink', 'sage'):
                _, blobs, dens = pillow_side(sub[py0:py1, px0:px1], s)
                shaft = is_shaft(sub[py0 + 3:py1 - 3, px0 + 3:px1 - 3], s)
                wider = 0 if shaft else bed_pillows(sub, px0, py0, px1, py1, s)[1]
                xs = x_strength(sub[py0 + 3:py1 - 3, px0 + 3:px1 - 3])
                if blobs > 0 or (dens >= 0.15 and xs < 0.85) or (not shaft and (dens >= 0.1 or wider >= 2)):  # pillows drawn
                    keep.append((px0, py0, px1, py1, c))
                else:
                    void[py0:py1, px0:px1] = True
                continue
            # service shafts / voids: a white box crossed by two long straight diagonals
            if (min(ww, hh) >= 0.55 * s and lightpx[py0:py1, px0:px1].mean() > 0.7
                    and is_shaft(sub[py0 + 3:py1 - 3, px0 + 3:px1 - 3], s)):
                void[py0:py1, px0:px1] = True
                continue
            keep.append((px0, py0, px1, py1, c))
        interior &= ~void
        furn &= ~void
        # drop the lift core drawn beside some homes: its walls and windows, but
        # keep any wall the home shares with it
        lift_wall = np.zeros_like(wall)
        if lift.any():
            zone = ndi.binary_dilation(lift, iterations=int(0.4 * s))
            interior &= ~(zone & ~colored)
            band &= ~zone
            furn &= ~zone
            near_home = ndi.binary_dilation(interior, iterations=int(0.3 * s))
            lift_wall = wall & zone & ~near_home
            wall &= ~(zone & ~near_home)
            lw, _ = ndi.label(wall)
            for wi, wsl in enumerate(ndi.find_objects(lw), start=1):
                if wsl is None:
                    continue
                wr = lw[wsl] == wi
                if wr.sum() < 0.15 * s * s and (zone[wsl] & wr).mean() > 0.5:
                    wall[wsl] &= ~wr
            void |= zone & ~wall & ~interior

        # ---- unit extents & origin (wall bbox of this level) ----
        solid = wall | interior
        ys, xs = np.nonzero(wall)
        if li == 0:
            bx0, by0 = xs.min(), ys.min()
            ref_origin = (bx0 + x0b, by0 + y0b)
        # upper level: shift (in image px) that lays its walls over the lower level's
        if li == 0:
            ox_img, oy_img = ref_origin
        else:
            dx, dy = align(levels_raw[0][1], boxes[0], wall, box)
            ox_img, oy_img = ref_origin[0] + dx, ref_origin[1] + dy

        def to_m(px, py):
            return (round(float(px + x0b - ox_img) / s, 3), round(float(py + y0b - oy_img) / s, 3))

        def grid(mask, thr=0.5):
            hh, ww = mask.shape
            gh, gw = hh // cell, ww // cell
            g = mask[:gh * cell, :gw * cell].reshape(gh, cell, gw, cell).mean(axis=(1, 3))
            return g >= thr

        def mrects(mask, thr=0.5, minpx=0):
            g = grid(mask, thr)
            res = []
            for (a0, b0, a1, b1) in rects(g):
                if (a1 - a0) * cell < minpx and (b1 - b0) * cell < minpx:
                    continue
                p0 = to_m(a0 * cell, b0 * cell)
                p1 = to_m(a1 * cell, b1 * cell)
                res.append([p0[0], p0[1], p1[0], p1[1]])
            return res

        walls = mrects(wall, 0.5, minpx=3)
        floor_mask = interior | wall | band
        floors = mrects(ndi.binary_dilation(floor_mask, iterations=1), 0.3)

        # windows vs entrance door (band within ~1 m of the entrance arrow)
        arrow_d = ndi.binary_dilation(arrow, iterations=int(1.0 * s))
        balc_d = ndi.binary_dilation(balc, iterations=int(0.15 * s))
        door_band = band & arrow_d
        win_band = band & ~arrow_d & ~balc_d
        doors = mrects(door_band, 0.4, minpx=int(0.4 * s))
        wins = mrects(win_band, 0.4, minpx=int(0.4 * s))
        rails = mrects(ndi.binary_dilation(rail_edge, iterations=1), 0.35, minpx=int(0.3 * s))

        # lift shafts drawn beside the home (shown apart from it) and their walls
        lifts = []
        ll, _ = ndi.label(lift)
        for lsl in ndi.find_objects(ll):
            if lsl is None:
                continue
            p0 = to_m(lsl[1].start, lsl[0].start); p1 = to_m(lsl[1].stop, lsl[0].stop)
            lifts.append([p0[0], p0[1], p1[0], p1[1]])
        lift_walls = mrects(lift_wall, 0.5, minpx=3)

        # wet rooms (toilets, utilities) for tiles and shower fittings
        wet = []
        wl, _ = ndi.label(ndi.binary_closing((near == ROOMCLS.index('wet') + 1) & interior, structure=np.ones((5, 5))))
        for wsl in ndi.find_objects(wl):
            if wsl is None:
                continue
            hh, ww = wsl[0].stop - wsl[0].start, wsl[1].stop - wsl[1].start
            if min(hh, ww) < 0.7 * s or hh * ww < 0.6 * s * s:
                continue
            p0 = to_m(wsl[1].start, wsl[0].start); p1 = to_m(wsl[1].stop, wsl[0].stop)
            wet.append([p0[0], p0[1], p1[0], p1[1]])

        # entrance (the brown arrow in the drawing)
        entry, entry_side = None, None
        if arrow.any():
            ay, ax = np.nonzero(arrow)
            entry = list(to_m(float(ax.mean()), float(ay.mean())))
            # the arrow sits just outside the door: the home lies on one side of it
            cy_, cx_ = int(ay.mean()), int(ax.mean())
            near_, far_, half = int(0.25 * s), int(0.9 * s), int(0.25 * s)
            H_, W_ = interior.shape
            def fill(y0, y1, x0, x1):
                y0, y1, x0, x1 = max(0, y0), min(H_, y1), max(0, x0), min(W_, x1)
                return interior[y0:y1, x0:x1].mean() if y1 > y0 and x1 > x0 else 0
            inward = {
                'n': fill(cy_ - far_, cy_ - near_, cx_ - half, cx_ + half),
                's': fill(cy_ + near_, cy_ + far_, cx_ - half, cx_ + half),
                'w': fill(cy_ - half, cy_ + half, cx_ - far_, cx_ - near_),
                'e': fill(cy_ - half, cy_ + half, cx_ + near_, cx_ + far_),
            }
            entry_side = {'n': 's', 's': 'n', 'w': 'e', 'e': 'w'}[max(inward, key=inward.get)]

        # furniture pieces
        furniture = []
        wall_near = ndi.binary_dilation(wall, iterations=max(2, int(0.1 * s)))
        for (px0, py0, px1, py1, c) in keep:
            ww, hh = px1 - px0, py1 - py0
            a_, b_ = sorted((hh / s, ww / s))
            area = a_ * b_
            if area < 0.035:
                continue
            e = max(2, int(0.03 * s))
            edges = [wall_near[py0:py0 + e, px0:px1].mean(), wall_near[py1 - e:py1, px0:px1].mean(),
                     wall_near[py0:py1, px0:px0 + e].mean(), wall_near[py0:py1, px1 - e:px1].mean()]
            touch = max(edges) > 0.3
            # bed-sized pieces that survived the pillow check above are beds
            k = ('bed', 0.55) if (a_ >= 1.2 and b_ >= 1.6 and c in ('pink', 'sage')) else furniture_kind(c, a_, b_, touch, area)
            if not k:
                continue
            kind, hgt = k
            side = ['n', 's', 'w', 'e'][int(np.argmax(edges))] if touch else ''
            if kind == 'bed':  # the headboard is where the pillows are drawn
                side = pillow_side(sub[py0:py1, px0:px1], s)[0]
            p0 = to_m(px0, py0)
            p1 = to_m(px1, py1)
            furniture.append([p0[0], p0[1], p1[0], p1[1], hgt, kind, side])

        # room zones for labels (largest coloured regions)
        zones = []
        for i, k in enumerate(ROOMCLS, start=1):
            m = (near == i) & interior
            lbl2, n2 = ndi.label(m)
            for cj, sl in enumerate(ndi.find_objects(lbl2), start=1):
                if sl is None:
                    continue
                reg = lbl2[sl] == cj
                if reg.sum() < (0.9 * s) ** 2:
                    continue
                p0 = to_m(sl[1].start, sl[0].start)
                p1 = to_m(sl[1].stop, sl[0].stop)
                zones.append([p0[0], p0[1], p1[0], p1[1], k])

        ext = to_m(*[0, 0]), to_m(wall.shape[1], wall.shape[0])
        wy, wx = np.nonzero(wall | interior)
        bb0 = to_m(wx.min(), wy.min())
        bb1 = to_m(wx.max() + 1, wy.max() + 1)
        out_levels.append({
            'name': ['Lower level (34th floor)', 'Upper level (35th floor)'][li] if len(boxes) > 1 else 'Apartment',
            'img': {'ox': int(ox_img), 'oy': int(oy_img), 's': round(float(s), 3), 'w': W, 'h': H},
            'bbox': [bb0[0], bb0[1], bb1[0], bb1[1]],
            'walls': walls, 'windows': wins, 'doors': doors, 'rails': rails,
            'lifts': lifts, 'liftWalls': lift_walls, 'wet': wet, 'entry': entry, 'entrySide': entry_side,
            'floors': floors, 'furniture': furniture, 'zones': zones,
        })
        if debug:
            dbg = sub.copy()
            dbg[wall] = (dbg[wall] * 0.3 + np.array([255, 0, 0]) * 0.7).astype(np.uint8)
            dbg[band] = (0, 160, 255)
            dbg[furn] = (dbg[furn] * 0.5 + np.array([0, 200, 0]) * 0.5).astype(np.uint8)
            dbg[void] = (255, 0, 255)
            dbg[rail_edge] = (255, 200, 0)
            Image.fromarray(dbg).save(os.path.join(debug, f'{type_id}-L{li}.png'))

    data = {'id': type_id, 'scale': round(float(s), 3), 'matched': [int(matched), len(dims)], 'levels': out_levels}
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, type_id + '.json'), 'w') as fh:
        json.dump(data, fh, separators=(',', ':'))
    return data


def max_rect(g):
    """Largest all-True rectangle in a boolean grid → (r0, c0, r1, c1)."""
    H, W = g.shape
    h = np.zeros(W, int)
    best_area, best = 0, None
    for r in range(H):
        h = np.where(g[r], h + 1, 0)
        stack = []
        for c in range(W + 1):
            cur = h[c] if c < W else 0
            start = c
            while stack and stack[-1][1] >= cur:
                s0, hh = stack.pop()
                area = hh * (c - s0)
                if area > best_area:
                    best_area, best = area, (r - hh + 1, s0, r + 1, c)
                start = s0
            stack.append((start, cur))
    return best


def diag_lines(line):
    """Best continuous straight run in each diagonal family (8–82°, 98–172°):
    [(run_px, angle_deg, rho), (run_px, angle_deg, rho)] in the crop's pixel frame."""
    ys, xs = np.nonzero(line)
    if len(xs) < 20:
        return [(0.0, 0, 0.0), (0.0, 0, 0.0)]
    out = []
    for fam in (range(8, 83), range(98, 173)):
        best = (0.0, 0, 0.0)
        for a in fam:
            t = np.deg2rad(a)
            rho = xs * np.cos(t) + ys * np.sin(t)
            lo = rho.min()
            h = np.bincount(np.round(rho - lo).astype(int))
            for r0 in np.argsort(h)[-3:]:
                sel = np.abs(rho - lo - r0) <= 1.5
                along = np.sort(-xs[sel] * np.sin(t) + ys[sel] * np.cos(t))
                if len(along) < 2:
                    continue
                run, start = 0.0, along[0]
                for i, g in enumerate(np.diff(along)):
                    if g > 4:
                        start = along[i + 1]
                    run = max(run, along[i + 1] - start)
                if run > best[0]:
                    best = (run, a, lo + r0)
        out.append(best)
    return out


def diag_runs(line):
    l1, l2 = diag_lines(line)
    return l1[0], l2[0]


def crossing_x(line):
    """True when the two diagonals cross near the middle at mirrored angles (a drawn X)."""
    (r1, a1, p1), (r2, a2, p2) = diag_lines(line)
    if not r1 or not r2 or abs((180 - a2) - a1) > 15:
        return False
    # the lines must run along the box's own diagonals (normal angles 90 ∓ atan(h/w))
    hh, ww = line.shape
    phi = np.degrees(np.arctan2(hh, ww))
    if abs(a1 - (90 - phi)) > 12 or abs(a2 - (90 + phi)) > 12:
        return False
    t1, t2 = np.deg2rad(a1), np.deg2rad(a2)
    A = np.array([[np.cos(t1), np.sin(t1)], [np.cos(t2), np.sin(t2)]])
    try:
        x, y = np.linalg.solve(A, [p1, p2])
    except np.linalg.LinAlgError:
        return False
    hh, ww = line.shape
    return 0.25 * ww <= x <= 0.75 * ww and 0.25 * hh <= y <= 0.75 * hh


def x_strength(rgb):
    """How completely an X spans a box: the shorter diagonal run / box diagonal."""
    if rgb.shape[0] < 8 or rgb.shape[1] < 8:
        return 0.0
    r1, r2 = diag_runs(rgb.astype(int).min(-1) < 236)
    return min(r1, r2) / float(np.hypot(*rgb.shape[:2]))


def is_shaft(rgb, s):
    """A box crossed corner to corner by an X (service shaft, duct, void)."""
    if rgb.shape[0] < 8 or rgb.shape[1] < 8:
        return False
    line = rgb.astype(int).min(-1) < 236
    if not crossing_x(line):
        return False
    r1, r2 = diag_runs(line)
    d = float(np.hypot(*line.shape))
    mn, mx = min(r1, r2) / d, max(r1, r2) / d
    if mx >= 0.9 and min(r1, r2) >= 0.6 * s:  # one full diagonal + a real second line
        return True
    if mn >= 0.25 and min(r1, r2) >= 1.0 * s:  # long, steep X in a narrow shaft
        return True
    if min(r1, r2) < 0.75 * s:  # both lines must be long, not fixture outlines
        return False
    return mn >= 0.6 or (mx >= 0.82 and mn >= 0.38)


def bed_pillows(img, x0, y0, x1, y1, s):
    """pillow_side for a box in img; if nothing is found, look 0.2 m past its edges
    (pillows against a window can fall outside the traced piece)."""
    r = pillow_side(img[y0:y1, x0:x1], s)
    if r[1] == 0:
        p = int(0.2 * s)
        r2 = pillow_side(img[max(0, y0 - p):y1 + p, max(0, x0 - p):x1 + p], s)
        if r2[1] > 0:  # only real pillow outlines count out there
            r = r2
    return r


def pillow_side(rgb, s):
    """Which edge of a bed has the pillows: (side, pillow outlines found, line density)."""
    e, dpt = int(0.06 * s), int(0.55 * s)
    best = ('n', -1, -1.0)
    for side in 'nswe':
        strip = {'n': rgb[e:dpt, e:-e], 's': rgb[-dpt:-e, e:-e], 'w': rgb[e:-e, e:dpt], 'e': rgb[e:-e, -dpt:-e]}[side]
        if strip.size == 0:
            continue
        line = strip.astype(int).min(-1) < 235
        holes = ndi.binary_fill_holes(line) & ~line
        lab, n = ndi.label(holes)
        sizes = ndi.sum(holes, lab, range(1, n + 1)) if n else []
        blobs = sum(1 for z in sizes if z > (0.12 * s) ** 2)
        if (blobs, line.mean()) > (best[1], best[2]):
            best = (side, blobs, float(line.mean()))
    return best


def align(wall_a, box_a, wall_b, box_b):
    """Image-space shift (dx, dy) such that wall_b moved by (-dx, -dy) overlays wall_a."""
    ya, xa = np.nonzero(wall_a); yb, xb = np.nonzero(wall_b)
    xa = xa + box_a[0]; ya = ya + box_a[1]; xb = xb + box_b[0]; yb = yb + box_b[1]
    dx0 = int(xb.max() - xa.max()); dy0 = int(yb.min() - ya.min())
    A = np.zeros((1400, 1900), bool); A[ya, xa] = True
    best = (-1, dx0, dy0)
    for dy in range(dy0 - 10, dy0 + 11):
        for dx in range(dx0 - 24, dx0 + 25):
            yy, xx = yb - dy, xb - dx
            ok = (yy >= 0) & (yy < 1400) & (xx >= 0) & (xx < 1900)
            sc = A[yy[ok], xx[ok]].sum()
            if sc > best[0]:
                best = (sc, dx, dy)
    return best[1], best[2]


if __name__ == '__main__':
    args = sys.argv[1:]
    debug = None
    if args[:1] == ['--debug']:
        debug = args[1]
        os.makedirs(debug, exist_ok=True)
        args = args[2:]
    ids = args or sorted(f[:-5] for f in os.listdir(UNITS) if f.endswith('.webp'))
    for t in ids:
        d = trace(t, debug)
        L = d['levels']
        print(f"{t:14s} s={d['scale']:6.2f} legend-match {d['matched'][0]}/{d['matched'][1]}  " +
              ' | '.join(f"w{len(l['walls'])} win{len(l['windows'])} rail{len(l['rails'])} f{len(l['furniture'])} bb{l['bbox'][2]-l['bbox'][0]:.1f}x{l['bbox'][3]-l['bbox'][1]:.1f}" for l in L))
