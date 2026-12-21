#!/usr/bin/env python3
"""Cut an AI-made grid of posters into single poster backgrounds for the game.

    python3 scripts/slice_posters.py GRID.png GENRE [--cols 3] [--rows 3] [--name style]

Writes src/assets/posters/GENRE/<name>-NN.webp at 400x600 (2:3). Each cell is trimmed a little
to drop the gutters, then centre-cropped to 2:3. Needs Pillow (pip install pillow).
"""
import argparse, os, sys
from PIL import Image

GENRES = {'action', 'drama', 'romance', 'comedy', 'thriller', 'horror', 'scifi', 'fantasy'}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('grid'); ap.add_argument('genre')
    ap.add_argument('--cols', type=int, default=3); ap.add_argument('--rows', type=int, default=3)
    ap.add_argument('--name', default=None, help='file prefix (default: the grid file name)')
    ap.add_argument('--trim', type=float, default=0.025, help='share of each cell cut off every side')
    a = ap.parse_args()
    if a.genre not in GENRES: sys.exit(f'genre must be one of {sorted(GENRES)}')
    img = Image.open(a.grid).convert('RGB')
    W, H = img.size
    out = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'posters', a.genre)
    os.makedirs(out, exist_ok=True)
    name = a.name or os.path.splitext(os.path.basename(a.grid))[0]
    n = 0
    for r in range(a.rows):
        for c in range(a.cols):
            x0, y0 = W * c / a.cols, H * r / a.rows
            cw, ch = W / a.cols, H / a.rows
            box = [x0 + cw * a.trim, y0 + ch * a.trim, x0 + cw * (1 - a.trim), y0 + ch * (1 - a.trim)]
            cell = img.crop(tuple(round(v) for v in box))
            w, h = cell.size
            if w / h > 2 / 3:  # too wide: crop sides
                nw = round(h * 2 / 3); cell = cell.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
            else:              # too tall: crop top and bottom
                nh = round(w * 3 / 2); cell = cell.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
            n += 1
            cell.resize((400, 600), Image.LANCZOS).save(os.path.join(out, f'{name}-{n:02d}.webp'), quality=82)
    print(f'{n} posters -> {os.path.normpath(out)}')

if __name__ == '__main__':
    main()
