#!/usr/bin/env python3
"""Cut an AI-made grid of posters into single poster backgrounds for the game.

    python3 scripts/slice_posters.py GRID.png GENRE [--cols 3] [--rows 3] [--name style]
    python3 scripts/slice_posters.py GRID.png columns --cols 8 --rows 6 --tier low   (one genre per column,
        in the order action drama romance comedy thriller horror scifi fantasy)

Writes src/assets/posters/GENRE/<name>-NN.webp at 400x600 (2:3). Each cell is trimmed a little
to drop the gutters, then centre-cropped to 2:3. Needs Pillow (pip install pillow).
"""
import argparse, os, sys
from PIL import Image

ORDER = ['action', 'drama', 'romance', 'comedy', 'thriller', 'horror', 'scifi', 'fantasy']
GENRES = set(ORDER)
# Masterpiece grids, one genre per column: the classic ids row by row (same order as classics.ts).
CLASSIC_BATCHES = {
    '2': {
        'action': ['germinator', 'jonLick', 'topBun', 'grillBill'],
        'drama': ['citizenCane', 'rockyRoad', 'cuckooClock', 'thereWillBeMud'],
        'romance': ['casablanket', 'prettyWombat', 'nothingHill', 'dirtyPrancing'],
        'comedy': ['toastbusters', 'groundhogDelay', 'someLikeItCold', 'bigLebowlski'],
        'thriller': ['vertigoat', 'rearWidow', 'usualSuspenders', 'goneGull'],
        'horror': ['hollowween', 'nosferatoo', 'elmSheet', 'curry'],
        'scifi': ['eTea', 'backToFurniture', 'theMattress', 'jurassicParking'],
        'fantasy': ['wizardOunce', 'carryOnPirates', 'princessBribe', 'neverendingSnorey'],
    },
}

def runs(img, axis, count):
    """Find the panels between white gutters: runs of non-white columns (or rows)."""
    g = img.convert('L')
    W, H = g.size
    px = g.load()
    size, other = (W, H) if axis == 'x' else (H, W)
    step = max(1, other // 200)
    def white(i):
        vals = [px[i, j] if axis == 'x' else px[j, i] for j in range(0, other, step)]
        return sum(v > 240 for v in vals) / len(vals) > 0.9
    out, start = [], None
    for i in range(size):
        w = white(i)
        if not w and start is None: start = i
        if w and start is not None:
            if i - start > size / count / 3: out.append((start, i))
            start = None
    if start is not None and size - start > size / count / 3: out.append((start, size))
    return out if len(out) == count else None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('grid'); ap.add_argument('genre')
    ap.add_argument('--cols', type=int, default=3); ap.add_argument('--rows', type=int, default=3)
    ap.add_argument('--name', default=None, help='file prefix (default: the grid file name)')
    ap.add_argument('--masterpiece', action='store_true', help='write into GENRE/masterpiece/')
    ap.add_argument('--batch', help='masterpiece column grid: name files by this classics batch (e.g. 2)')
    ap.add_argument('--tier', choices=['low', 'mid'], help='write into GENRE/<tier>/ (budget tier art)')
    ap.add_argument('--trim', type=float, default=0.025, help='share of each cell cut off every side')
    a = ap.parse_args()
    by_col = a.genre == 'columns'
    if not by_col and a.genre not in GENRES: sys.exit(f'genre must be one of {sorted(GENRES)} or "columns"')
    img = Image.open(a.grid).convert('RGB')
    W, H = img.size
    def out_dir(genre):
        d = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'posters', genre, *(['masterpiece'] if a.masterpiece else []), *([a.tier] if a.tier else []))
        os.makedirs(d, exist_ok=True)
        return d
    name = a.name or os.path.splitext(os.path.basename(a.grid))[0]
    xs = runs(img, 'x', a.cols) or [(W * c / a.cols + W / a.cols * a.trim, W * (c + 1) / a.cols - W / a.cols * a.trim) for c in range(a.cols)]
    ys = runs(img, 'y', a.rows) or [(H * r / a.rows + H / a.rows * a.trim, H * (r + 1) / a.rows - H / a.rows * a.trim) for r in range(a.rows)]
    n = 0
    counts = {}
    for (y0, y1) in ys:
        for c, (x0, x1) in enumerate(xs):
            # Shave a few pixels so no gutter edge survives.
            cell = img.crop((round(x0) + 4, round(y0) + 4, round(x1) - 4, round(y1) - 4))
            w, h = cell.size
            if w / h > 2 / 3:  # too wide: crop sides
                nw = round(h * 2 / 3); cell = cell.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
            else:              # too tall: crop top and bottom
                nh = round(w * 3 / 2); cell = cell.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
            n += 1
            genre = ORDER[c] if by_col else a.genre
            counts[genre] = counts.get(genre, 0) + 1
            fname = CLASSIC_BATCHES[a.batch][genre][counts[genre] - 1] if a.batch else f'{name}-{counts[genre]:02d}'
            cell.resize((400, 600), Image.LANCZOS).save(os.path.join(out_dir(genre), f'{fname}.webp'), quality=82)
    print(f'{n} posters -> {counts}')

if __name__ == '__main__':
    main()
