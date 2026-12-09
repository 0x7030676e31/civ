"""The ground stained where chaos broke out: ragged patches in a few flat shades, three sizes of each kind.

    python3 -I scripts/art/animals3d/stains.py        (needs Pillow)
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[3] / "assets/sprites/rifts/stains.png"
KINDS = ("leak", "blight", "whispers", "embers", "timepocket", "bloom", "hollow", "echo", "silence")
# Half widths in tiles, and the cell the largest fits: as `civ-render` reads them.
SIZES = (3, 5, 7)
CELL = (226, 182)
# The darker heart, the body, and what runs through it.
TONES = {
    "leak": ((78, 36, 100), (120, 56, 140), (236, 108, 200)),
    "blight": ((48, 42, 46), (82, 72, 74), (150, 152, 96)),
    "whispers": ((48, 62, 92), (80, 100, 132), (170, 180, 206)),
    "embers": ((52, 28, 30), (104, 48, 36), (250, 140, 40)),
    "timepocket": ((156, 188, 220), (214, 232, 246), (255, 255, 255)),
    "bloom": ((52, 108, 60), (104, 156, 70), (236, 190, 80)),
    "hollow": ((40, 26, 40), (78, 58, 60), (160, 90, 190)),
    "echo": ((52, 122, 130), (100, 176, 172), (210, 250, 240)),
    "silence": ((74, 72, 86), (112, 110, 124), (150, 148, 162)),
}


def grain(x, y, seed):
    mixed = ((x * 374761393) ^ (y * 668265263) ^ (seed * 1274126177)) * 1103515245

    return ((mixed >> 8) & 0xFFFF) / 65535


def smooth(x, y, size, seed):
    column, row = math.floor(x / size), math.floor(y / size)
    across, down = x / size - column, y / size - row
    across, down = across * across * (3 - 2 * across), down * down * (3 - 2 * down)
    top = grain(column, row, seed) * (1 - across) + grain(column + 1, row, seed) * across
    low = grain(column, row + 1, seed) * (1 - across) + grain(column + 1, row + 1, seed) * across

    return top * (1 - down) + low * down


# An ordered pattern: which pixels of a block of sixteen are taken first.
BAYER = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))
# How strong the stain is at each distance from its middle. It is never strong enough to hide the grass, which
# shows through everywhere, and it thins by degrees into patches and then specks.
FADE = ((0.3, 135), (0.6, 100), (0.85, 60), (1.1, 0))


def strength(away, x, y):
    """The alpha at a distance, dithered between the two steps it lies between."""
    near, high = 0.0, 150

    for far, low in FADE:
        if away < far:
            part = (away - near) / (far - near)
            return low if part > (BAYER[y % 4][x % 4] + 0.5) / 16 else high

        near, high = far, low

    return 0


def patch(kind, tiles, seed):
    dark, body, vein = TONES[kind]
    image = Image.new("RGBA", CELL)
    # Ragged edges reach past the nominal size, and must stay inside the cell.
    half_x, half_y = tiles * 16 * 0.76, tiles * 16 * 0.6
    middle = (CELL[0] / 2, CELL[1] / 2)
    # The pit its heart stands in, a little below the middle.
    pit = (middle[0], middle[1] + 10)
    core = tuple(int(c * 0.7) for c in dark)

    for y in range(CELL[1]):
        for x in range(CELL[0]):
            dx, dy = (x + 0.5 - middle[0]) / half_x, (y + 0.5 - middle[1]) / half_y
            ragged = (smooth(x, y, 17, seed) - 0.5) * 0.5 + (smooth(x, y, 7, seed + 1) - 0.5) * 0.3
            away = math.hypot(dx, dy) + ragged
            alpha = strength(away, x, y)
            # Bare patches: the stain is broken up by noise, the more so farther out.
            holes = smooth(x, y, 9, seed + 3) + away * 0.35

            if holes > 0.72:
                alpha = 0 if holes > 0.85 else alpha // 2

            hollow = math.hypot((x + 0.5 - pit[0]) / 22, (y + 0.5 - pit[1]) / 11) + ragged * 0.6

            if hollow < 0.7 or hollow < 1.0 and (x + y) % 2 == 0:
                image.putpixel((x, y), core + (150,))
            elif alpha:
                heart = smooth(x, y, 23, seed + 2) - math.hypot(dx, dy) * 0.5
                image.putpixel((x, y), (dark if heart > 0.18 else body) + (alpha,))

    draw = ImageDraw.Draw(image)
    count = tiles * tiles

    for i in range(count):
        turn = grain(i, 1, seed) * math.tau
        reach = math.sqrt(grain(i, 2, seed)) * 0.82
        x, y = middle[0] + math.cos(turn) * reach * half_x, middle[1] + math.sin(turn) * reach * half_y
        long = 3 + grain(i, 3, seed) * 6

        if kind in ("leak", "embers", "hollow"):
            # Cracks that wander, bright in their depths.
            if i % 3 == 0:
                points = [(x, y)]

                for step in range(3):
                    x += math.cos(turn) * long * 0.7 + (grain(i, 4 + step, seed) - 0.5) * 6
                    y += math.sin(turn) * long * 0.45 + (grain(i, 8 + step, seed) - 0.5) * 5
                    points.append((x, y))

                draw.line(points, fill=dark + (255,), width=3)
                draw.line(points, fill=vein + (255,), width=1)
        elif kind in ("bloom", "timepocket"):
            # Little stars: blossom, or frost.
            if i % 2 == 0:
                for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
                    draw.point((x + dx, y + dy), fill=(vein if (dx, dy) != (0, 0) else dark) + (230,))
        elif kind in ("echo", "whispers", "silence"):
            # Broken rings, as if something had been dropped into the ground.
            if i % 5 == 0:
                box = (x - long, y - long * 0.5, x + long, y + long * 0.5)
                draw.arc(box, int(turn * 57), int(turn * 57) + 220, fill=vein + (200,))
        elif i % 2 == 0:
            # Spots of rot.
            draw.ellipse((x - 2, y - 1, x + 2, y + 1), fill=dark + (235,))
            draw.point((x, y - 1), fill=vein + (255,))

    return image


def main():
    sheet = Image.new("RGBA", (CELL[0] * len(SIZES), CELL[1] * len(KINDS)))

    for row, kind in enumerate(KINDS):
        for column, tiles in enumerate(SIZES):
            sheet.paste(patch(kind, tiles, 11 + row * 7 + column), (column * CELL[0], row * CELL[1]))

    sheet.save(OUT, optimize=True)
    print(f"stains.png {sheet.width}x{sheet.height}")


main()
