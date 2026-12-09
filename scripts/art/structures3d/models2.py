"""Structures for the painted look: plain solid shapes, each given a material that says how its surface is painted. The
texture is not in the shapes (see textures.py). Pixels: x across, y away from the viewer, z up. The front faces -y."""

import math

# Four tones each, from shadow to light.
TILE = ("652a2c", "964440", "c4665a", "ea8e7c")
PLASTER = ("a8927e", "d0bca0", "ecdcc0", "fcf2d8")
TIMBER = ("3a2828", "5a4034", "7c5c46", "a07e60")
ROUGH = ("4c4258", "756c80", "a09aa8", "c6c0c8")
GLASS = ("c8661c", "e88c2c", "fcb848", "ffe488")
BOARD = ("5a3a2c", "80543a", "a67048", "ca925c")
DARK = ("1c1220", "241828", "30243a", "3c3048")
IRON = ("2c2a34", "46424e", "6a6676", "8e8a9a")
SOIL = ("3c2c28", "5c443a", "7e6250", "a08468")
LEAF = ("24442c", "3a6a3a", "58944a", "86be5c")
BLOOM = ("a02a3c", "d04a54", "ec7468", "fcaa90")
GOLD = ("b4701c", "dc9a2c", "f6c444", "fee47c")

KIND = {
    TILE: "tile", PLASTER: "plaster", TIMBER: "timber", ROUGH: "stone", GLASS: "glass", BOARD: "plank",
}


def roof(b, centre, w, d, rise, overhang, tones=TILE, edge=TIMBER, gable=PLASTER):
    """A roof with its ridge along x: two planes of tiles, a ridge, and a gable at each end filled in."""
    cx, cy, z = centre
    span = d / 2 + overhang
    slope = math.hypot(span, rise)
    tilt = math.degrees(math.atan2(rise, span))
    length = w + 2 * overhang

    # The plane facing the viewer rises towards the back; the other falls away.
    b.rbox((cx, cy - span / 2, z + rise / 2 + 0.6), (length, slope, 1.8), (tilt, 0, 0), tones)
    b.rbox((cx, cy + span / 2, z + rise / 2 + 0.6), (length, slope, 1.8), (-tilt, 0, 0), tones)
    b.box((cx, cy, z + rise + 1.2), (length + 0.4, 2.8, 2.2), tones)

    for side in (-1, 1):
        b.gable_end(cx + side * (w / 2 - 0.4), cy, z, d + 0.2, rise - 0.2, gable)


def window(b, x, y, z, wide, high, face=-1):
    """A lit window with a frame, a cross of bars and a sill, set in a wall facing `face` along y."""
    b.box((x, y + face * 0.2, z), (wide, 1.4, high), GLASS)
    b.box((x, y + face * 0.9, z + high / 2 + 0.7), (wide + 2.4, 1.6, 1.6), TIMBER)
    b.box((x, y + face * 1.1, z - high / 2 - 0.9), (wide + 3.2, 2.2, 1.8), TIMBER)

    for dx in (-wide / 2 - 0.7, wide / 2 + 0.7):
        b.box((x + dx, y + face * 0.9, z), (1.5, 1.6, high + 1.2), TIMBER)

    b.box((x, y + face * 0.9, z), (1.0, 1.6, high), TIMBER)
    b.box((x, y + face * 0.9, z), (wide, 1.6, 1.0), TIMBER)


def flower_box(b, x, y, z, wide, face=-1):
    b.box((x, y + face * 2.0, z), (wide, 3.0, 2.6), BOARD)

    for i in range(5):
        px = x - wide / 2 + 1.4 + i * (wide - 2.8) / 4
        b.ball((px, y + face * 2.2, z + 1.8 + (i % 2) * 0.6), 1.5, 1.5, BLOOM if i % 2 else GOLD)
        b.ball((px + 0.5, y + face * 2.0, z + 1.0), 1.4, 1.0, LEAF)


def cottage(b, width, depth):
    """A cottage with the long side to the viewer: stone footing, cream plaster in a timber frame, a roof of terracotta
    tiles with a dormer and a chimney, a plank door on a step, two lit windows with flower boxes."""
    w, d = width - 6, depth - 4
    base, h = 3.0, 16.0
    top = base + h
    rise = 11.0

    b.box((0, 0, base / 2), (w + 1.6, d + 1.6, base), ROUGH)
    b.box((0, 0, base + h / 2), (w, d, h), PLASTER)

    # The frame: posts, rails and braces across the front and the back, and the ends.
    for face in (-1, 1):
        y = face * (d / 2 + 0.3)

        for x in (-w / 2, -w / 6, w / 6, w / 2):
            b.box((x, y, base + h / 2), (2.2, 2.0, h), TIMBER)

        b.box((0, y, top - 0.8), (w + 1, 2.0, 2.2), TIMBER)
        b.box((0, y, base + 0.9), (w + 1, 2.0, 2.0), TIMBER)

    for side in (-1, 1):
        x = side * (w / 2 + 0.3)

        for y in (-d / 2, 0, d / 2):
            b.box((x, y, base + h / 2), (2.0, 2.2, h), TIMBER)

        b.box((x, 0, top - 0.8), (2.0, d + 1, 2.2), TIMBER)
        b.box((x, 0, base + 0.9), (2.0, d + 1, 2.0), TIMBER)

    # The way in, in the middle, on a stone step, and a window each side with its box of flowers.
    b.box((0, -d / 2 - 0.3, base + 7.2), (8.0, 1.6, 14.0), BOARD)
    b.box((0, -d / 2 - 1.0, base + 14.4), (10.8, 2.2, 2.2), TIMBER)
    b.box((0, -d / 2 - 3.0, base + 0.5), (11, 4.2, 2.2), ROUGH)

    for x in (-12.5, 12.5):
        window(b, x, -d / 2, base + 9.4, 7.4, 6.4)
        flower_box(b, x, -d / 2, base + 4.2, 10.4)

    # A window on the back.
    window(b, -8, d / 2, base + 9.4, 7.4, 6.4, face=1)
    window(b, 8, d / 2, base + 9.4, 7.4, 6.4, face=1)

    roof(b, (0, 0, top), w, d, rise, 4.0)

    # A round window up in each gable, with a frame.
    for side in (-1, 1):
        b.rbox((side * (w / 2 + 0.6), 0, top + 5.4), (1.2, 5.6, 5.6), (0, 0, 0), GLASS)
        b.rbox((side * (w / 2 + 1.0), 0, top + 5.4), (1.4, 7.4, 7.4), (0, 0, 0), TIMBER)
        b.rbox((side * (w / 2 + 1.6), 0, top + 5.4), (1.2, 5.0, 5.0), (0, 0, 0), GLASS)

    # A dormer in the front slope, left of the middle, with its own little roof and a window.
    span = d / 2 + 4.0
    dy = -span * 0.5
    zs = top + rise * (1 + dy / span)
    dx = -10
    b.box((dx, dy - 1.0, zs + 3.4), (10, 7, 7.6), PLASTER)
    b.box((dx, dy - 4.6, zs + 3.4), (6.0, 1.2, 5.0), GLASS)
    b.box((dx, dy - 5.2, zs + 6.2), (8.0, 1.4, 1.4), TIMBER)
    b.box((dx, dy - 5.2, zs + 0.8), (8.0, 1.4, 1.4), TIMBER)
    b.dormer_roof((dx, dy - 1.0, zs + 7.2), 11.0, 9.0, 4.6, TILE)

    # The chimney: courses of rough stone, with a capstone, at the back near the end.
    for course in range(5):
        b.box((w / 2 - 7, d / 4, top + 5 + course * 2.8), (6.4, 6.4, 3.0), ROUGH)

    b.box((w / 2 - 7, d / 4, top + 20), (8.2, 8.2, 2.2), TIMBER)

    # A rain barrel at the front corner, which tells west from east.
    bx, by = -w / 2 + 1.0, -d / 2 - 3.8
    b.cyl((bx, by, 0), (bx, by, 7.2), 2.8, BOARD, 10)

    for z in (1.4, 3.6, 5.8):
        b.cyl((bx, by, z), (bx, by, z + 0.8), 3.1, IRON, 10)


MODELS = {
    # model, footprint tiles front, side, size of the thing front, side, picture size.
    "cottage": (cottage, (3, 2), (3, 2), (44, 28), (44, 28), (72, 76)),
}
