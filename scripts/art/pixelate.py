"""Turns a large picture of one thing on a plain background into a game sprite.

The background is cut away, the thing is fitted into the room its painted sprite takes, and every
pixel is snapped to a palette. Used by generate.py; run on its own as:

    python3 -I scripts/art/pixelate.py picture.png sprite.png
"""

import re
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SHADOW = "_"
EMPTY = (".", SHADOW)


def palette(extra=()):
    """The game's colours, read from the source so that they cannot drift apart."""
    source = (ROOT / "src/content/palette.ts").read_text()
    block = source[source.index("export const PALETTE = {") : source.index("} as const;")]
    colours = {key: value for key, value in re.findall(r'^\s+"?(\w)"?: "#([0-9a-f]{6})"', block, re.M)}

    colours.update(dict(extra))

    return {key: tuple(int(value[i : i + 2], 16) for i in (0, 2, 4)) for key, value in colours.items()}


def oklab(rgb):
    """Colours as the eye spaces them, so that "nearest" means looking nearest."""
    linear = np.asarray(rgb, dtype=float) / 255
    linear = np.where(linear > 0.04045, ((linear + 0.055) / 1.055) ** 2.4, linear / 12.92)
    cone = linear @ np.array(
        [[0.4122214708, 0.2119034982, 0.0883024619], [0.5363325363, 0.6806995451, 0.2817188376], [0.0514459929, 0.1073969566, 0.6299787005]]
    )

    return np.cbrt(cone) @ np.array(
        [[0.2104542553, 1.9779984951, 0.0259040371], [0.7936177850, -2.4285922050, 0.7827717662], [-0.0040720468, 0.4505937099, -0.8086757660]]
    )


def foreground(image, tolerance=14):
    """What is not background: everything the plain colour at the edges cannot flow into."""
    pixels = np.asarray(image.convert("RGB"), dtype=float)
    height, width, _ = pixels.shape
    edges = np.concatenate([pixels[0], pixels[-1], pixels[:, 0], pixels[:, -1]])
    background = np.median(edges, axis=0)
    close = np.sqrt(((pixels - background) ** 2).sum(axis=2)) < tolerance
    outside = np.zeros((height, width), dtype=bool)
    queue = deque()

    for x in range(width):
        queue.extend([(0, x), (height - 1, x)])

    for y in range(height):
        queue.extend([(y, 0), (y, width - 1)])

    while queue:
        y, x = queue.popleft()

        if 0 <= y < height and 0 <= x < width and close[y, x] and not outside[y, x]:
            outside[y, x] = True
            queue.extend([(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)])

    return pixels, ~outside


def flows_into(open_, seeds):
    """The part of `open_` that can be reached from `seeds`, a step at a time."""
    reached = seeds.copy()

    while True:
        spread = reached.copy()
        spread[1:] |= reached[:-1]
        spread[:-1] |= reached[1:]
        spread[:, 1:] |= reached[:, :-1]
        spread[:, :-1] |= reached[:, 1:]
        spread &= open_ | seeds

        if (spread == reached).all():
            return reached & ~seeds

        reached = spread


def ground_patch(pixels, mask):
    """The pale moss, sand or snow the thing is drawn standing on. In the game the real ground shows there instead."""
    lab = oklab(pixels)
    lightness, green, chroma = lab[..., 0], -lab[..., 1], np.hypot(lab[..., 1], lab[..., 2])
    _, top, _, bottom = main_body(mask)
    low = np.zeros(mask.shape, dtype=bool)
    low[int(top + (bottom - top) * 0.66) :] = True
    moss = (green > 0.008) & (chroma < 0.075) & (lightness > 0.55) & (lightness < 0.87)
    sand = (lab[..., 2] > 0.035) & (lightness > 0.84)
    # Cold country is green for much of the year, where a disc of snow would sit like a plate.
    snow = (lab[..., 2] < 0.004) & (chroma < 0.09) & (lightness > 0.8)
    pale = mask & low & (moss | sand | snow)

    return flows_into(pale, ~mask)


def accents(pixels):
    """Small bright things, runes and glows, which an average would wash out."""
    lab = oklab(pixels)

    return (lab[:, 2] < -0.028) | (np.hypot(lab[:, 1], lab[:, 2]) > 0.13)


def main_body(mask):
    """The box around the thing itself, leaving stray specks out of the reckoning."""
    columns = np.where(mask.sum(axis=0) > mask.shape[0] * 0.008)[0]
    rows = np.where(mask.sum(axis=1) > mask.shape[1] * 0.008)[0]

    return columns[0], rows[0], columns[-1] + 1, rows[-1] + 1


def pixelate(image, colours, canvas=(64, 54), room=(60, 50), foot=53, outline="k"):
    """The sprite as rows of palette keys. `room` is the most it may cover, standing on row `foot`."""
    pixels, mask = foreground(image)
    left, top, right, bottom = main_body(mask)
    patch = ground_patch(pixels, mask)
    scale = min(room[0] / (right - left), room[1] / (bottom - top))
    width, height = max(1, round((right - left) * scale)), max(1, round((bottom - top) * scale))
    keys = list(colours)
    table = oklab([colours[key] for key in keys])
    grid = [["."] * canvas[0] for _ in range(canvas[1])]
    start_x, start_y = (canvas[0] - width) // 2, foot - height

    for y in range(height):
        y0, y1 = top + int(y / scale), top + max(int(y / scale) + 1, int((y + 1) / scale))

        for x in range(width):
            x0, x1 = left + int(x / scale), left + max(int(x / scale) + 1, int((x + 1) / scale))
            inside = mask[y0:y1, x0:x1]

            if inside.size == 0 or inside.mean() < 0.5:
                continue

            if patch[y0:y1, x0:x1][inside].mean() >= 0.5:
                grid[start_y + y][start_x + x] = SHADOW
                continue

            block = pixels[y0:y1, x0:x1][inside]
            bright = accents(block)
            colour = np.median(block[bright] if bright.mean() > 0.16 else block, axis=0)
            grid[start_y + y][start_x + x] = keys[int(((table - oklab(colour)) ** 2).sum(axis=1).argmin())]

    despeckle(grid, colours)

    if outline:
        edge(grid, colours, outline)

    return ["".join(row) for row in grid]


def around(grid, x, y):
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        inside = 0 <= y + dy < len(grid) and 0 <= x + dx < len(grid[0])

        yield grid[y + dy][x + dx] if inside else "."


def despeckle(grid, colours):
    """Lone pixels that match none of their neighbours, and differ sharply, are noise."""
    for y, row in enumerate(grid):
        for x, key in enumerate(row):
            if key in EMPTY:
                continue

            near = [other for other in around(grid, x, y) if other not in EMPTY]

            if len(near) == 4 and key not in near:
                common = max(set(near), key=near.count)

                if near.count(common) >= 2 and ((oklab(colours[common]) - oklab(colours[key])) ** 2).sum() < 0.02:
                    row[x] = common


def edge(grid, colours, outline):
    """Darkens the rim wherever it is not dark already, so that the silhouette holds on any ground."""
    rim = [
        (x, y)
        for y, row in enumerate(grid)
        for x, key in enumerate(row)
        if key not in EMPTY and "." in around(grid, x, y) and oklab(colours[key])[0] > 0.45
    ]

    for x, y in rim:
        grid[y][x] = outline


def picture(rows, colours):
    image = Image.new("RGBA", (len(rows[0]), len(rows)))

    for y, row in enumerate(rows):
        for x, key in enumerate(row):
            if key == SHADOW:
                image.putpixel((x, y), (38, 24, 48, 72))
            elif key != ".":
                image.putpixel((x, y), (*colours[key], 255))

    return image


if __name__ == "__main__":
    colours = palette()

    picture(pixelate(Image.open(sys.argv[1]), colours), colours).save(sys.argv[2])
