"""Structures for the painted look: plain solid shapes, each given a material that says how its surface is painted. The
texture is not in the shapes (see textures.py). Pixels: x across, y away from the viewer, z up. The front faces -y.

A material is (kind, four tones from shadow to light, round): `round` is the radius to lay a round surface out by, or 0.
"""

import math


def M(kind, tones, ring=0):
    return (kind, tuple(tones), ring)


# Palettes.
RED_TILE = ("652a2c", "964440", "c4665a", "ea8e7c")
SLATE = ("34343e", "54546a", "7a7a92", "a2a2b8")
PLASTER_T = ("a8927e", "d0bca0", "ecdcc0", "fcf2d8")
TIMBER_T = ("3a2828", "5a4034", "7c5c46", "a07e60")
ROUGH_T = ("4c4258", "756c80", "a09aa8", "c6c0c8")
WARM_STONE = ("5c4a4c", "846e68", "ac9488", "cfbaa8")
GLASS_T = ("c8661c", "e88c2c", "fcb848", "ffe488")
BOARD_T = ("5a3a2c", "80543a", "a67048", "ca925c")
SHAKE_T = ("40302c", "624a40", "86685a", "ac8e7a")
STRAW_T = ("5e4624", "86642c", "b08a3c", "d4b058")
DAUB_T = ("7a5c4c", "a8856a", "cfa986", "ecd2a8")
BRICK_T = ("5a2a24", "7e4234", "a25e48", "c47e62")
SOIL_T = ("34261e", "523a2c", "755440", "987458")
LOG_T = ("3a2830", "5c4034", "80604a", "a8825c")
DARK_T = ("1c1220", "241828", "30243a", "3c3048")
IRON_T = ("2c2a34", "46424e", "6a6676", "8e8a9a")
EMBER_T = ("c8441c", "e8681c", "f89c2c", "fcd860")
LEAF_T = ("24442c", "3a6a3a", "58944a", "86be5c")
BLOOM_T = ("a02a3c", "d04a54", "ec7468", "fcaa90")
GOLD_T = ("b4701c", "dc9a2c", "f6c444", "fee47c")
VIOLET_T = ("4a2468", "7a3ca0", "b064d0", "e8a0f4")
CYAN_T = ("2a6a78", "48a0a8", "86d8d0", "d0fcf0")
CLAY_T = ("6a3c2c", "9a5c40", "c4825a", "e4a67a")
WHITE_T = ("8a8494", "bcb6c4", "e4e0ea", "fcfcff")
AWNING_T = ("7a2630", "b0404a", "d86a68", "f49a8c") + ("a8a4ac", "d4d0d8", "eeeaf0", "ffffff")

TILE = M("tile", RED_TILE)
TILE_SLATE = M("tile", SLATE)
PLASTER = M("plaster", PLASTER_T)
TIMBER = M("timber", TIMBER_T)
ROUGH = M("stone", ROUGH_T)
ROUGH_WARM = M("stone", WARM_STONE)
ASHLAR = M("ashlar", ROUGH_T)
ASHLAR_WHITE = M("ashlar", WHITE_T)
GLASS = M("glass", GLASS_T)
BOARD = M("plank", BOARD_T)
SHAKES = M("shingle", SHAKE_T)
THATCH = M("thatch", STRAW_T)
BRICK = M("brick", BRICK_T)
LOG = M("log", LOG_T)
DARK = M("flat", DARK_T)
IRON = M("metal", IRON_T)
EMBER = M("flat", EMBER_T)
LEAF = M("flat", LEAF_T)
BLOOM = M("flat", BLOOM_T)
GOLD = M("flat", GOLD_T)
VIOLET = M("flat", VIOLET_T)
CYAN = M("flat", CYAN_T)
SOIL = M("flat", SOIL_T)
STRAW = M("flat", STRAW_T)
CLAY = M("flat", CLAY_T)
SACK = M("flat", ("8a7458", "b09876", "d4bc98", "ecdcbc"))
GRAIN = M("flat", ("a8782c", "cca048", "ecc864", "fce890"))
WHITE = M("flat", WHITE_T)
AWNING = M("stripe", AWNING_T)


def roof(b, centre, w, d, rise, overhang, tones=TILE, edge=TIMBER, gable=PLASTER):
    """A roof with its ridge along x: two planes, a ridge, and a gable filling each end."""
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


def roof_y(b, centre, w, d, rise, overhang, tones=TILE, gable=PLASTER):
    """A roof with its ridge along y, the gable end to the viewer."""
    cx, cy, z = centre
    span = w / 2 + overhang
    slope = math.hypot(span, rise)
    tilt = math.degrees(math.atan2(rise, span))
    length = d + 2 * overhang

    for side in (-1, 1):
        b.rbox((cx + side * span / 2, cy, z + rise / 2 + 0.6), (slope, length, 1.8), (0, side * tilt, 0), tones)

    b.box((cx, cy, z + rise + 1.2), (2.8, length + 0.4, 2.2), tones)
    b._triangle(cx, cy - d / 2 + 0.2, z, w - 0.6, rise - 0.4, gable)
    b._triangle(cx, cy + d / 2 - 1.6, z, w - 0.6, rise - 0.4, gable)


def window(b, x, y, z, wide, high, face=-1, frame=TIMBER):
    """A lit window with a frame, a cross of bars and a sill, set in a wall facing `face` along y."""
    b.box((x, y + face * 0.2, z), (wide, 1.4, high), GLASS)
    b.box((x, y + face * 0.9, z + high / 2 + 0.7), (wide + 2.4, 1.6, 1.6), frame)
    b.box((x, y + face * 1.1, z - high / 2 - 0.9), (wide + 3.2, 2.2, 1.8), frame)

    for dx in (-wide / 2 - 0.7, wide / 2 + 0.7):
        b.box((x + dx, y + face * 0.9, z), (1.5, 1.6, high + 1.2), frame)

    b.box((x, y + face * 0.9, z), (1.0, 1.6, high), frame)
    b.box((x, y + face * 0.9, z), (wide, 1.6, 1.0), frame)


def flower_box(b, x, y, z, wide, face=-1):
    b.box((x, y + face * 2.0, z), (wide, 3.0, 2.6), BOARD)

    for i in range(5):
        px = x - wide / 2 + 1.4 + i * (wide - 2.8) / 4
        b.ball((px, y + face * 2.2, z + 1.8 + (i % 2) * 0.6), 1.5, 1.5, BLOOM if i % 2 else GOLD)
        b.ball((px + 0.5, y + face * 2.0, z + 1.0), 1.4, 1.0, LEAF)


def frame_posts(b, w, d, base, h, tones=TIMBER, front=True):
    """Timber posts and rails across the front and back and along the ends."""
    top = base + h

    for face in (-1, 1) if front else (1,):
        y = face * (d / 2 + 0.3)

        for x in (-w / 2, -w / 6, w / 6, w / 2):
            b.box((x, y, base + h / 2), (2.2, 2.0, h), tones)

        b.box((0, y, top - 0.8), (w + 1, 2.0, 2.2), tones)
        b.box((0, y, base + 0.9), (w + 1, 2.0, 2.0), tones)

    for side in (-1, 1):
        x = side * (w / 2 + 0.3)

        for y in (-d / 2, 0, d / 2):
            b.box((x, y, base + h / 2), (2.0, 2.2, h), tones)

        b.box((x, 0, top - 0.8), (2.0, d + 1, 2.2), tones)
        b.box((x, 0, base + 0.9), (2.0, d + 1, 2.0), tones)


def barrel(b, x, y, radius=2.8, high=7.2):
    b.cyl((x, y, 0), (x, y, high), radius, BOARD, 10)

    for z in (high * 0.2, high * 0.5, high * 0.78):
        b.cyl((x, y, z), (x, y, z + 0.8), radius + 0.3, IRON, 10)


def chimney(b, x, y, z, size=6.4, courses=5, material=ROUGH):
    for course in range(courses):
        b.box((x, y, z + course * 2.8), (size, size, 3.0), material)

    b.box((x, y, z + courses * 2.8 + 0.4), (size + 1.8, size + 1.8, 2.2), TIMBER)


# ---------------------------------------------------------------------------------------------------------------------


def round_hut(b, width, depth):
    """A round hut of clay on a wattle lattice, on a footing of rubble, under a hat of straw, with a low door."""
    r = 16.0
    b.cyl((0, 0, 0), (0, 0, 3.6), r + 1.2, ROUGH_WARM, 18)
    b.cyl((0, 0, 3), (0, 0, 19), r, M("wattle", DAUB_T, 16), 18)
    b.cone((0, 0, 18), 24, 1.6, r + 6.5, M("thatch", STRAW_T, 20), 18)
    b.cyl((0, 0, 41), (0, 0, 47), 0.9, TIMBER, 6)

    # The doorway, to the left of the middle, with a lintel and posts.
    dx = -3
    b.box((dx, -r + 0.2, 9.4), (9, 3, 14), DARK)
    b.box((dx, -r - 1.0, 17.2), (12.4, 3.6, 2.4), TIMBER)

    for side in (-1, 1):
        b.box((dx + side * 5.6, -r - 0.8, 9.4), (2.4, 3.2, 14), TIMBER)

    # Reeds stacked against the wall to the right of the door: which way it faces.
    for i in range(5):
        b.cyl((dx + 12 + i * 1.5, -r - 1.2, 3.5), (dx + 12.6 + i * 1.5, -r + 0.6, 19 - i), 1.0, STRAW, 5)


def cottage(b, width, depth):
    """A cottage with the long side to the viewer: stone footing, cream plaster in a timber frame, a roof of terracotta
    tiles with a dormer and a chimney, a plank door on a step, two lit windows with flower boxes."""
    w, d = width - 6, depth - 4
    base, h = 3.0, 17.0
    top = base + h
    rise = 12.0

    b.box((0, 0, base / 2), (w + 1.6, d + 1.6, base), ROUGH)
    b.box((0, 0, base + h / 2), (w, d, h), PLASTER)
    frame_posts(b, w, d, base, h)

    b.box((0, -d / 2 - 0.3, base + 7.6), (8.0, 1.6, 15.0), BOARD)
    b.box((0, -d / 2 - 1.0, base + 15.4), (10.8, 2.2, 2.2), TIMBER)
    b.box((0, -d / 2 - 3.0, base + 0.5), (11, 4.2, 2.2), ROUGH)

    for x in (-12.5, 12.5):
        window(b, x, -d / 2, base + 10.4, 8.0, 7.4)
        flower_box(b, x, -d / 2, base + 5.0, 11.0)

    window(b, -8, d / 2, base + 10.4, 8.0, 7.4, face=1)
    window(b, 8, d / 2, base + 10.4, 8.0, 7.4, face=1)

    roof(b, (0, 0, top), w, d, rise, 4.0)

    for side in (-1, 1):
        b.box((side * (w / 2 + 0.6), 0, top + 5.4), (1.2, 5.6, 5.6), GLASS)
        b.box((side * (w / 2 + 1.0), 0, top + 5.4), (1.4, 7.4, 7.4), TIMBER)
        b.box((side * (w / 2 + 1.6), 0, top + 5.4), (1.2, 5.0, 5.0), GLASS)

    # A dormer in the front slope.
    span = d / 2 + 4.0
    dy = -span * 0.5
    zs = top + rise * (1 + dy / span)
    dx = -10
    b.box((dx, dy - 1.0, zs + 3.4), (10, 7, 7.6), PLASTER)
    b.box((dx, dy - 4.6, zs + 3.4), (6.0, 1.2, 5.0), GLASS)
    b.box((dx, dy - 5.2, zs + 6.2), (8.0, 1.4, 1.4), TIMBER)
    b.box((dx, dy - 5.2, zs + 0.8), (8.0, 1.4, 1.4), TIMBER)
    b.dormer_roof((dx, dy - 1.0, zs + 7.2), 11.0, 9.0, 4.6, TILE)

    chimney(b, w / 2 - 7, d / 4, top + 5)
    barrel(b, -w / 2 + 1.0, -d / 2 - 3.8)


def crop_plot(stage):
    """A field at one of its three stages: sown, growing, ripe. Tilled ground in rows, a low frame of boards about it."""
    kind = ("furrow_seed", "furrow_grow", "furrow_ripe")[stage]
    ground = M(kind, SOIL_T + GOLD_T)

    def build(b, width, depth):
        b.box((0, 0, 1.4), (width - 2, depth - 2, 2.8 + stage * 0.8), ground)

        for y in (-depth / 2 + 0.6, depth / 2 - 0.6):
            b.box((0, y, 2.2), (width, 1.8, 3.6), BOARD)

        for x in (-width / 2 + 0.6, width / 2 - 0.6):
            b.box((x, 0, 2.2), (1.8, depth, 3.6), BOARD)

    return build


def granary(b, width, depth):
    """A granary raised on stilts over stone pads: boards on end, a roof of shakes, a door at the top of a ramp."""
    w, d, h = width - 8, depth - 4, 15
    lift = 8

    for x in (-w / 2 + 3, 0, w / 2 - 3):
        for y in (-d / 2 + 3, d / 2 - 3):
            b.cone((x, y, 0), 2.4, 3.4, 4.0, ROUGH, 8)
            b.box((x, y, lift / 2 + 1.2), (2.6, 2.6, lift), TIMBER)

    b.box((0, 0, lift + 0.8), (w + 2, d + 2, 2.0), TIMBER)
    b.box((0, 0, lift + 2 + h / 2), (w, d, h), BOARD)
    frame_posts(b, w, d, lift + 2, h)

    for i in range(3):
        b.box((-10 + i * 10, -d / 2 - 1.4, lift + 2 + h * 0.66), (1.2, 0.8, 5.0), DARK)

    b.box((6, -d / 2 - 1.2, lift + 2 + 5.4), (7.6, 1.6, 10.8), DARK)
    b.box((6, -d / 2 - 2.0, lift + 2 + 11), (9.6, 2.0, 1.8), TIMBER)
    b.rbox((6, -d / 2 - 5.4, lift / 2 + 0.6), (8.0, 9.0, 1.6), (-math.degrees(math.atan2(lift, 8)), 0, 0), BOARD)

    roof(b, (0, 0, lift + 2 + h), w, d, 12, 4.0, tones=SHAKES, gable=BOARD)

    # Sacks of grain at the foot of the ramp.
    for i, (dx, dy, dz) in enumerate(((-w / 2 + 1.0, -d / 2 - 4.6, 2.4), (-w / 2 + 6.0, -d / 2 - 4.6, 2.4), (-w / 2 + 3.4, -d / 2 - 4.2, 5.4))):
        b.ball((dx, dy, dz), 2.8, 2.6, SACK if i != 2 else GRAIN)


def windmill(b, width, depth):
    """A windmill: a round tower of plaster on a stone footing, a cap of shakes, a door, and four lattice sails with
    cloth on them, turned to face the viewer."""
    b.cyl((0, 0, 0), (0, 0, 5), 15.5, ROUGH_WARM, 18)
    b.cone((0, 0, 4), 30, 10.0, 14.0, M("plaster", PLASTER_T, 16), 18)
    b.cone((0, 0, 33), 11, 1.4, 12.5, M("shingle", SHAKE_T, 14), 18)
    b.cyl((0, 0, 43), (0, 0, 48), 0.9, TIMBER, 6)

    # The door at the foot, and a little window above it.
    b.box((0, -14.6, 9), (7.6, 2.4, 11), BOARD)
    b.box((0, -14.8, 15.4), (10, 2.4, 2.2), TIMBER)
    b.box((0, -11.2, 24), (4.6, 2.0, 5.6), GLASS)

    # The hub and the sails: each an arm with cloth along one side.
    hub = (0, -13.4, 34.5)
    b.cyl((0, -9, 34.5), (0, -16.4, 34.5), 2.6, TIMBER, 8)

    for k, angle in enumerate((18, 108, 198, 288)):
        a = math.radians(angle)
        along = (math.sin(a), math.cos(a))
        centre = (hub[0] + along[0] * 14, -16.4, hub[2] + along[1] * 14)
        b.rbox(centre, (1.6, 1.2, 28.0), (0, angle, 0), TIMBER)
        side = (math.cos(a), -math.sin(a))
        cloth = (hub[0] + along[0] * 16.5 + side[0] * 3.0, -16.8, hub[2] + along[1] * 16.5 + side[1] * 3.0)
        b.rbox(cloth, (5.4, 0.8, 19.0), (0, angle, 0), WHITE)

    # Two stones for grinding, leant at the foot, which say which way it faces.
    b.cyl((-18, -10.4, 0), (-18, -10.4, 3.6), 5.4, ROUGH, 12)


def smithy(b, width, depth):
    """A forge: rubble walls, a stone chimney, an open front with the fire lit inside and an anvil on its block."""
    w, d, h = width - 6, depth - 4, 18
    b.box((0, 0, 1.8), (w + 1.4, d + 1.4, 3.6), ROUGH)
    b.box((0, 0, 3 + h / 2), (w, d, h), ROUGH_WARM)

    b.box((-2, -d / 2 - 0.4, 12), (22, 1.2, 14), DARK)
    b.box((-2, -d / 2 - 0.8, 6.2), (18, 1.0, 3.0), EMBER)
    b.box((-2, -d / 2 - 0.8, 9.4), (12, 1.0, 1.4), EMBER)
    b.box((-12.6, -d / 2 - 0.8, 12), (3.2, 3.0, 15), TIMBER)
    b.box((8.6, -d / 2 - 0.8, 12), (3.2, 3.0, 15), TIMBER)
    b.box((-2, -d / 2 - 0.8, 19.4), (26, 3.2, 3.0), TIMBER)
    b.box((19, -d / 2 - 0.3, 12), (9, 1.4, 13), BOARD)

    chimney(b, -w / 2 + 4, 0, 3 + h - 1, 8.0, 8, ROUGH)
    roof(b, (0, 0, 3 + h), w, d, 10, 3.5, tones=SHAKES, gable=ROUGH_WARM)

    ax = w / 2 - 3.0
    b.cyl((ax, -d / 2 - 5.4, 0), (ax, -d / 2 - 5.4, 6.4), 3.6, LOG, 9)
    b.box((ax, -d / 2 - 5.4, 7.4), (8.6, 3.4, 2.6), IRON)
    b.box((ax, -d / 2 - 5.4, 9.4), (4.6, 3.0, 2.0), IRON)
    b.box((ax - 4.8, -d / 2 - 5.4, 9.6), (3.6, 1.8, 1.4), IRON)


def workshop(b, width, depth):
    """A workshop: two floors of brick with lit windows, a plank door, two chimneys and a slate roof."""
    w, d, h = width - 6, depth - 4, 26
    b.box((0, 0, 2.0), (w + 2, d + 2, 4.0), ROUGH)
    b.box((0, 0, 4 + h / 2), (w, d, h), BRICK)
    b.box((0, -d / 2 - 0.5, 4 + h / 2), (w + 1.2, 1.8, 2.2), TIMBER)

    for x in (-w / 2 + 11, 0, w / 2 - 11):
        window(b, x, -d / 2, 4 + h * 0.76, 8.4, 7.6, frame=ROUGH)

    for x in (-w / 2 + 11, w / 2 - 11):
        window(b, x, -d / 2, 4 + h * 0.3, 7.4, 6.6, frame=ROUGH)

    dx = 2
    b.box((dx, -d / 2 - 0.2, 4 + 7.6), (9.0, 1.8, 15.2), BOARD)
    b.box((dx, -d / 2 - 1.0, 4 + 15.8), (12.4, 2.6, 2.2), ROUGH)
    b.box((dx, -d / 2 - 3.0, 4.8), (12, 4.0, 1.8), ROUGH)

    roof(b, (0, 0, 4 + h), w, d, 14, 3.5, tones=TILE_SLATE, gable=BRICK)

    for x in (-w / 2 + 12, w / 2 - 12):
        chimney(b, x, d / 4, 4 + h + 8, 6.0, 4, BRICK)

    for k in range(4):
        b.box((-w / 2 - 4.4 + (k % 2) * 0.4, -d / 2 - 3.4, 1.2 + k * 1.8), (6.6, 9.0, 1.7), BOARD if k % 2 else TIMBER)


def cairn(b, width, depth):
    """A cairn: stones heaped in three stages, narrowing to a bowl where a fire burns, a low doorway, standing stones."""
    b.cone((0, 0, 0), 11, 12.0, 20.0, M("stone", ROUGH_T, 18), 16)
    b.cone((0, 0, 10), 10, 8.0, 13.0, M("stone", WARM_STONE, 12), 14)
    b.cone((0, 0, 19), 8, 4.6, 8.6, M("stone", ROUGH_T, 8), 12)
    b.cone((0, 0, 26), 3.6, 5.6, 6.4, ROUGH_WARM, 10)
    b.box((0, -16.4, 6.4), (6.6, 4.0, 8.8), DARK)
    b.box((0, -17.6, 11.4), (9.6, 4.0, 2.6), ROUGH_WARM)

    for dx, dz, big in ((-1.6, 0, 3.0), (1.8, 0.4, 2.6), (0, 3.4, 2.8), (-0.4, 6.4, 1.8)):
        b.ball((dx, 0.0, 30.0 + dz), big * 0.8, big * 1.5, EMBER)

    for i in range(5):
        turn = 0.5 + i * 1.25
        b.box((math.cos(turn) * 23, math.sin(turn) * 23, 5.0), (3.4, 3.0, 10.0 + i % 2 * 3), ROUGH if i % 2 else ROUGH_WARM)


def great_hall(b, width, depth):
    """A great hall: a long log hall on a stone footing, a double door, a steep roof of shakes, crossed beams at the
    gable, and a brazier burning at the door end."""
    w, d, h = width - 10, depth - 6, 21
    b.box((0, 0, 2.0), (w + 3, d + 3, 4.0), ROUGH)
    b.box((0, 0, 4 + h / 2), (w, d, h), LOG)

    for x in (-w / 2, w / 2):
        for y in (-d / 2, d / 2):
            b.box((x, y, 4 + h / 2), (3.2, 3.2, h + 1), TIMBER)

    b.box((0, -d / 2 - 1.2, 4 + 7.8), (11.0, 1.6, 15.0), DARK)

    for k in (-1, 1):
        b.box((k * 2.8, -d / 2 - 2.0, 4 + 7.4), (5.0, 1.2, 14.0), BOARD)
        window(b, k * 18, -d / 2, 4 + 11, 8.0, 6.0)
        b.box((k * 7.6, -d / 2 - 1.8, 4 + 7.8), (2.4, 2.4, 15.6), TIMBER)

    b.box((0, -d / 2 - 2.0, 4 + 16), (17.0, 2.6, 2.4), TIMBER)
    roof(b, (0, 0, 4 + h), w, d, 14, 4.5, tones=SHAKES, gable=BOARD)

    for side in (-1, 1):
        b.rbox((side * (w / 2 + 2.4), 0, 4 + h + 18), (1.8, 1.8, 12.0), (0, side * 32, 0), TIMBER)

    bx, by = -w / 2 - 3.4, -d / 2 - 4.0
    b.cyl((bx, by, 0), (bx, by, 6.0), 2.4, ROUGH, 8)
    b.cone((bx, by, 6.0), 3.0, 4.4, 2.6, IRON, 10)

    for dx, dz, big in ((-0.8, 0.0, 1.9), (1.0, 0.6, 1.6), (0.0, 2.8, 1.5)):
        b.ball((bx + dx, by, 10.0 + dz), big * 0.8, big * 1.4, EMBER)


def flux_jar(b, width, depth):
    """A tall clay jar, banded with a glowing violet inlay, a lid, on a stone."""
    b.cyl((0, 0, 0), (0, 0, 2.2), 6.0, ROUGH, 10)
    b.ball((0, 0, 9.6), 6.6, 8.0, CLAY)
    b.cyl((0, 0, 14.4), (0, 0, 18.4), 3.0, CLAY, 10)
    b.cyl((0, 0, 17.8), (0, 0, 19.6), 3.9, GOLD, 10)

    for z in (6.0, 9.4, 12.6):
        b.cyl((0, 0, z), (0, 0, z + 0.9), 6.5 - abs(z - 9.4) * 0.14, VIOLET, 12)

    b.ball((0, -5.6, 9.6), 1.5, 1.6, M("flat", VIOLET_T))


def flux_vault(b, width, depth):
    """A vault: cut stone walls under a dome ringed with iron, a round iron door with a violet glow."""
    w, d, h = width - 8, depth - 6, 12
    b.box((0, 0, 1.6), (w + 2, d + 2, 3.2), ROUGH)
    b.box((0, 0, 3 + h / 2), (w, d, h), ASHLAR)
    b.ball((0, 0, 3 + h), w / 2 + 1, 14, M("stone", ROUGH_T, 16))

    for k, z in enumerate((0.0, 5.0, 9.4)):
        b.ball((0, 0, 3 + h + z * 0.4), w / 2 + 1.5 - z * 0.7, 1.0, IRON)

    b.cyl((0, -d / 2 - 0.4, 3 + 5.8), (0, -d / 2 + 1.0, 3 + 5.8), 6.6, DARK, 14)
    b.cyl((0, -d / 2 - 1.2, 3 + 5.8), (0, -d / 2 - 0.2, 3 + 5.8), 5.0, IRON, 14)
    b.cyl((0, -d / 2 - 1.8, 3 + 5.8), (0, -d / 2 - 1.0, 3 + 5.8), 2.8, VIOLET, 14)
    b.ball((0, 0, 3 + h + 12), 3.0, 2.6, M("flat", VIOLET_T))


def ward_stone(b, width, depth):
    """A standing stone on a mound of rubble, cut with runes that glow cyan."""
    b.cone((0, 0, 0), 3, 7.0, 9.0, ROUGH_WARM, 10)
    b.rbox((0, 0, 14), (8.0, 5.0, 24.0), (0, 0, 4), M("stone", ROUGH_T))
    b.rbox((0.4, 0.0, 26.4), (6.0, 4.4, 4.0), (0, 0, 4), M("stone", ROUGH_T))

    for i, (dx, dz) in enumerate(((0, 10), (-1.6, 14.4), (1.4, 18.0), (-0.4, 21.6))):
        b.box((dx, -2.8, dz), (1.2, 0.8, 2.6 if i % 2 else 1.4), CYAN)

    b.box((0, -2.8, 16), (0.8, 0.8, 11), CYAN)


def log_seat(b, width, depth):
    """A felled log to sit on, bark and rings at its ends, held by two stakes."""
    b.cyl((-width / 2 + 3, 0, 4.4), (width / 2 - 3, 0, 4.4), 4.2, M("log", LOG_T, 0), 12)
    b.cyl((-width / 2 + 2.6, 0, 4.4), (-width / 2 + 3.4, 0, 4.4), 3.6, M("flat", ("8a6a44", "a88458", "c8a470", "e4c890")), 12)
    b.cyl((width / 2 - 3.4, 0, 4.4), (width / 2 - 2.6, 0, 4.4), 3.6, M("flat", ("8a6a44", "a88458", "c8a470", "e4c890")), 12)

    for x in (-width / 2 + 7, width / 2 - 7):
        b.box((x, 3.6, 2.4), (1.8, 1.8, 5.0), TIMBER)
        b.box((x, -3.6, 2.4), (1.8, 1.8, 5.0), TIMBER)


def cooking_pot(b, width, depth):
    """A pot of something warm on a tripod over embers in a ring of stones."""
    for i in range(7):
        turn = i * 0.9
        b.ball((math.cos(turn) * 6.6, math.sin(turn) * 6.6, 1.4), 2.4, 1.6, ROUGH if i % 2 else ROUGH_WARM)

    b.cone((0, 0, 0.4), 1.6, 5.0, 5.6, EMBER, 10)

    for turn in (0.3, 2.4, 4.5):
        b.cyl((math.cos(turn) * 6.0, math.sin(turn) * 6.0, 0.5), (math.cos(turn + 0.04) * 1.0, math.sin(turn) * 1.0, 18), 0.8, TIMBER, 5)

    b.ball((0, 0, 9.6), 5.0, 4.6, IRON)
    b.cyl((0, 0, 12.6), (0, 0, 13.4), 4.4, M("flat", ("c8661c", "e88c2c", "fcb848", "ffe488")), 10)


def totem(b, width, depth):
    """A carved pole: stacked faces in red, ochre and teal, outspread wings, a stone footing."""
    b.cone((0, 0, 0), 3, 7.0, 9.0, ROUGH, 10)
    faces = (BLOOM, GOLD, CYAN, BLOOM)

    for k, material in enumerate(faces):
        z = 3 + k * 7.0
        b.box((0, 0, z + 3.4), (7.0 - k * 0.4, 6.4, 7.0), material)
        b.box((-1.7, -3.4, z + 4.6), (1.4, 0.8, 1.3), DARK)
        b.box((1.7, -3.4, z + 4.6), (1.4, 0.8, 1.3), DARK)
        b.box((0, -3.6, z + 2.0), (3.0, 0.8, 1.2), DARK)

    b.box((0, 0, 33.4), (5.4, 5.6, 4.0), GOLD)
    b.rbox((0, 0, 32.4), (3.0, 1.4, 4.4), (0, 0, 0), BLOOM)

    for side in (-1, 1):
        b.rbox((side * 8.4, 0, 22), (13.0, 1.8, 3.4), (0, side * -18, 0), BLOOM)
        b.rbox((side * 7.0, 0, 18.6), (10.0, 1.8, 2.6), (0, side * -26, 0), GOLD)


def lantern(b, width, depth):
    """A tall post on a stone, with a lit lantern on an arm."""
    b.cyl((0, 0, 0), (0, 0, 3), 4.2, ROUGH, 10)
    b.cyl((0, 0, 2), (0, 0, 33), 1.5, TIMBER, 8)
    b.box((3.2, 0, 32), (8, 1.6, 1.6), TIMBER)
    b.box((6.2, 0, 24.4), (6, 6, 7), GLASS)

    for dx, dy in ((-3, -3), (3, -3), (-3, 3), (3, 3)):
        b.box((6.2 + dx, dy, 24.4), (1.0, 1.0, 7.6), IRON)

    b.box((6.2, 0, 28.4), (7.6, 7.6, 1.4), IRON)
    b.cone((6.2, 0, 28.6), 3.4, 0.8, 4.4, IRON, 8)
    b.box((6.2, 0, 20.6), (7.0, 7.0, 1.0), IRON)


def well(b, width, depth):
    """A ring of cut stones, four posts and a round roof of shakes, with a bucket on its rope."""
    b.cyl((0, 0, 0), (0, 0, 9), 8.6, M("ashlar", ROUGH_T, 8), 14)
    b.cyl((0, 0, 8), (0, 0, 10), 9.4, ROUGH_WARM, 14)
    b.cyl((0, 0, 9.4), (0, 0, 10.0), 6.4, M("flat", ("24506a", "2e6a8a", "4a94b0", "8cc8d8")), 14)

    for x in (-8, 8):
        for y in (-8, 8):
            b.box((x, y, 17), (2.4, 2.4, 16), TIMBER)

    b.cyl((-8, 0, 24), (8, 0, 24), 1.3, TIMBER, 8)
    b.cyl((0, -8, 24), (0, 8, 24), 1.3, TIMBER, 8)
    b.cone((0, 0, 24.5), 3.0, 11.5, 12.5, M("tile", RED_TILE, 14), 14)
    b.cone((0, 0, 27.0), 4.0, 1.0, 11.0, M("tile", RED_TILE, 12), 14)
    b.cyl((0, 0, 24), (0, 0, 17), 0.5, TIMBER, 6)
    b.cyl((0, 0, 17), (0, 0, 13), 2.0, TIMBER, 8)


def shrine(b, width, depth):
    """A small stone shrine: a plinth, two pillars, a red tiled roof, and a violet crystal glowing in its niche."""
    w, d = width - 4, depth - 2
    b.box((0, 0, 2.0), (w, d, 4.0), ASHLAR)
    b.box((0, 0, 4 + 6.5), (w - 4, d - 2, 13), ASHLAR)
    b.box((0, -d / 2 + 0.6, 4 + 7.0), (9.0, 1.8, 10), DARK)
    b.ball((0, -d / 2 + 1.4, 4 + 5.8), 2.4, 3.2, VIOLET)
    b.box((0, -d / 2 + 0.2, 4 + 3.0), (11.0, 3.2, 2.4), ROUGH_WARM)

    for side in (-1, 1):
        b.cyl((side * 7.6, -d / 2 - 0.4, 4), (side * 7.6, -d / 2 - 0.4, 17), 1.8, ASHLAR_WHITE, 8)

    roof(b, (0, 0, 4 + 13), w - 2, d - 2, 8, 3.0, tones=TILE, gable=ASHLAR)

    b.cyl((-w / 2 - 1.4, -d / 2, 0), (-w / 2 - 1.4, -d / 2, 5.4), 1.4, ROUGH_WARM, 8)
    b.ball((-w / 2 - 1.4, -d / 2, 6.6), 1.6, 1.6, GOLD)


def temple(b, width, depth):
    """A temple: a stepped base, a row of cream columns, a lit doorway, and a pediment under a red tiled roof, gable to
    the viewer."""
    w, d = width - 6, depth - 2
    b.box((0, 0, 1.6), (w + 4, d + 4, 3.2), ASHLAR)
    b.box((0, 0, 3.2 + 9.2), (w - 2, d - 2, 18.4), ASHLAR)
    b.box((0, -d / 2 + 0.2, 3.2 + 7.6), (9.0, 1.8, 15.2), DARK)
    b.box((0, -d / 2 + 0.1, 3.2 + 1.6), (11, 3.6, 2.0), ASHLAR)
    b.ball((0, -d / 2 + 1.2, 3.2 + 6), 1.6, 1.8, EMBER)

    # Columns along the front, each on a base and under a capital.
    for x in (-w / 2 + 3, -w / 4, w / 4, w / 2 - 3):
        b.cyl((x, -d / 2 - 2.4, 3.2), (x, -d / 2 - 2.4, 19), 2.2, M("flat", WHITE_T), 10)
        b.box((x, -d / 2 - 2.4, 3.8), (5.4, 5.4, 1.4), ASHLAR)
        b.box((x, -d / 2 - 2.4, 19.6), (5.8, 5.8, 1.8), ASHLAR)

    b.box((0, -d / 2 - 2.4, 21.4), (w + 2, 6.2, 2.4), ASHLAR)
    roof_y(b, (0, -2, 22.6), w - 2, d, 9.0, 3.0, tones=TILE, gable=ASHLAR_WHITE)
    b.ball((0, -d / 2 - 1.2, 22.6 + 5.4), 2.0, 2.0, GOLD)

    for side in (-1, 1):
        b.cyl((side * (w / 2 + 3.6), -d / 2 + 1, 0), (side * (w / 2 + 3.6), -d / 2 + 1, 5.4), 1.4, ROUGH_WARM, 8)
        b.ball((side * (w / 2 + 3.6), -d / 2 + 1, 6.8), 1.6, 2.0, EMBER)


def flux_altar(b, width, depth):
    """An altar: two round steps of cut stone, four pillars about it, a violet crystal hung above its dish."""
    b.cyl((0, 0, 0), (0, 0, 3.4), 21.0, M("ashlar", ROUGH_T, 18), 20)
    b.cyl((0, 0, 3), (0, 0, 6.4), 15.0, M("ashlar", WARM_STONE, 14), 18)
    b.cyl((0, 0, 6), (0, 0, 9.4), 6.6, M("ashlar", ROUGH_T, 8), 14)
    b.cone((0, 0, 9), 2.4, 7.6, 5.6, ROUGH_WARM, 14)

    for i in range(4):
        turn = math.pi / 4 + i * math.pi / 2
        px, py = math.cos(turn) * 15.5, math.sin(turn) * 11.0
        b.box((px, py, 11), (4.0, 4.0, 15.0), ROUGH)
        b.box((px, py, 19.2), (5.0, 5.0, 2.0), ROUGH_WARM)
        b.ball((px, py - 2.0, 5.6), 1.6, 1.6, M("flat", VIOLET_T))

    b.cone((0, 0, 22), 7.0, 0.4, 4.4, M("flat", VIOLET_T), 4)
    b.cone((0, 0, 15.0), 7.0, 4.4, 0.4, M("flat", VIOLET_T), 4)
    b.cone((0, 0, 20.4), 3.4, 0.3, 2.0, M("flat", ("d0a0f0", "e4c0f8", "f4e0fc", "ffffff")), 4)


def signpost(b, width, depth):
    """A post with two boards pointing different ways."""
    b.cyl((0, 0, 0), (0, 0, 3.2), 3.6, ROUGH, 9)
    b.cyl((0, 0, 2), (0, 0, 31), 1.5, TIMBER, 8)

    for z, turn, length in ((26, 0.18, 14), (18, math.pi - 0.2, 12)):
        b.board(z, turn, length, BOARD)

    b.cone((0, 0, 30.6), 2.4, 0.5, 2.2, TIMBER, 8)


def market_stall(b, width, depth):
    """A stall: a plank counter with goods on it, four posts, and a striped awning sloping out over the front."""
    w, d = width - 4, depth + 4
    b.box((0, 0, 5.4), (w, 7.4, 10.8), BOARD)
    b.box((0, -0.4, 11.4), (w + 1.2, 8.4, 1.4), TIMBER)

    for x in (-w / 2 + 1, w / 2 - 1):
        b.box((x, 3.4, 15), (2.0, 2.0, 30), TIMBER)
        b.box((x, -3.4, 12), (2.0, 2.0, 24), TIMBER)

    b.rbox((0, 0.4, 28.4), (w + 3.6, 12.0, 1.4), (-24, 0, 0), AWNING)
    b.box((0, 4.4, 25.4), (w - 1, 1.0, 9.0), AWNING)

    # Goods in baskets.
    for i, (colour, kind) in enumerate(((BLOOM, 0), (GOLD, 1), (LEAF, 0), (SACK, 1))):
        x = -w / 2 + 3 + i * (w - 6) / 3

        if kind == 0:
            b.ball((x, -1.4, 13.6), 2.2, 2.0, colour)
        else:
            b.box((x, -1.4, 13.2), (3.4, 3.0, 2.6), colour)


MODELS = {
    # model, footprint tiles front, side, size of the thing front, side, picture size.
    "round_hut": (round_hut, (3, 2), (3, 2), (40, 40), (40, 40), (64, 68)),
    "cottage": (cottage, (3, 2), (3, 2), (46, 28), (46, 28), (76, 80)),
    "field_0": (crop_plot(0), (4, 2), (2, 4), (62, 30), (62, 30), (72, 48)),
    "field_1": (crop_plot(1), (4, 2), (2, 4), (62, 30), (62, 30), (72, 48)),
    "field_2": (crop_plot(2), (4, 2), (2, 4), (62, 30), (62, 30), (72, 48)),
    "granary": (granary, (3, 2), (3, 2), (44, 28), (44, 28), (72, 76)),
    "windmill": (windmill, (4, 2), (3, 3), (56, 32), (56, 32), (80, 96)),
    "smithy": (smithy, (4, 2), (3, 3), (58, 30), (58, 30), (96, 80)),
    "workshop": (workshop, (5, 2), (3, 3), (74, 30), (74, 30), (116, 96)),
    "cairn": (cairn, (3, 2), (2, 3), (44, 44), (44, 44), (72, 84)),
    "great_hall": (great_hall, (4, 3), (3, 4), (62, 44), (62, 44), (104, 112)),
    "flux_jar": (flux_jar, (1, 1), (1, 1), (14, 14), (14, 14), (32, 40)),
    "flux_vault": (flux_vault, (3, 2), (3, 2), (46, 30), (46, 30), (72, 72)),
    "ward_stone": (ward_stone, (1, 1), (1, 1), (16, 16), (16, 16), (32, 52)),
    "log_seat": (log_seat, (2, 1), (1, 2), (30, 14), (30, 14), (44, 28)),
    "cooking_pot": (cooking_pot, (1, 1), (1, 1), (16, 16), (16, 16), (32, 40)),
    "totem": (totem, (2, 1), (1, 2), (22, 14), (22, 14), (44, 64)),
    "lantern": (lantern, (1, 1), (1, 1), (12, 12), (12, 12), (30, 60)),
    "well": (well, (2, 1), (1, 2), (24, 24), (24, 24), (48, 58)),
    "shrine": (shrine, (2, 1), (1, 2), (30, 16), (30, 16), (48, 56)),
    "temple": (temple, (4, 2), (3, 3), (58, 30), (58, 30), (92, 80)),
    "flux_altar": (flux_altar, (3, 2), (3, 2), (44, 30), (44, 30), (72, 72)),
    "signpost": (signpost, (1, 1), (1, 1), (12, 12), (12, 12), (40, 52)),
    "market_stall": (market_stall, (2, 1), (1, 2), (30, 10), (30, 10), (52, 60)),
}
