"""What each structure is made of, as solid shapes. Pixels: x across the front, y away from the viewer, z up.

A model is a function of a `Builder` and the size of the footprint it stands in. The front (where the way in is) faces
the viewer, towards -y; the builder turns everything for the other facings. Loaded by render.py.
"""

import math

# Four tones each, from shadow to light.
LOG = ("3a2830", "5a3e36", "7c5a46", "a07c5c")
PLANK = ("4a3430", "6e4e40", "94705a", "b8957a")
DAUB = ("7a5c4c", "a8856a", "cfa986", "ecd2a8")
THATCH = ("5c4426", "80602e", "a8823e", "c9a456")
THATCH_DARK = ("4c361e", "6e5026", "8f6c34", "b08a46")
THATCH_PALE = ("66502a", "8e7034", "b89442", "dcb862")
SHINGLE_PALE = ("42302c", "66504a", "8a6e62", "ae9082")
WATTLE = ("3c2a26", "5a4034", "7a5a46", "9a7a5e")
STONE = ("4a4254", "6e667a", "948aa0", "b8aec0")
STONE_WARM = ("5a4a50", "827068", "aa968a", "ccbcae")
PLASTER = ("a08c80", "cbb9a4", "e8dac4", "fbf2dc")
SHINGLE = ("3e2c2c", "5e4640", "826458", "a88672")
SHINGLE_DARK = ("34242a", "4e3836", "6e544c", "907266")
DARK = ("1c1220", "241828", "30243a", "3c3048")
PANE = ("e07a2c", "f4a038", "fcc858", "fff0a0")
IRON = ("2c2a34", "46424e", "6a6676", "8e8a9a")
ROPE = ("6e5430", "94763e", "bc9c54", "dcc078")
SHUTTER = ("2a4a4a", "3c6a66", "58908a", "88bab0")
BRICK = ("5a3030", "7e4a40", "a26452", "c88470")
PLASTER_AGED = ("8c7a6c", "b0a08c", "cdbda4", "e2d4bc")
BLOOM_RED = ("7a2230", "b03c42", "d85c54", "f08c78")
BLOOM_GOLD = ("a8641c", "d8962c", "f4c444", "fce480")
LEAF = ("2c4a30", "44703e", "649048", "88b45a")
MOSS = ("2c4a30", "44703e", "649048", "88b45a")

# The size of one tile.
T = 16


def hut(b, width, depth):
    """A round hut of wattle and daub under a hat of straw bundles, with a low door and a stack of reeds beside it."""
    radius = min(width, depth * 1.4) / 2 - 3
    b.cyl((0, 0, 0), (0, 0, 17), radius, DAUB, 20)

    # The wattle shows through the daub in places: upright poles, bands of weave, and patches where the clay fell.
    for i in range(18):
        turn = i / 18 * 2 * math.pi + 0.2
        c, s = math.cos(turn), math.sin(turn)
        b.cyl((c * (radius + 0.4), s * (radius + 0.4), 1.5), (c * (radius + 0.4), s * (radius + 0.4), 16.5), 0.9, WATTLE, 5)

    for z in (5.0, 10.0, 15.0):
        b.cyl((0, 0, z), (0, 0, z + 1.2), radius + 0.9, WATTLE, 20)

    for i in range(7):
        turn = 0.4 + i * 0.9
        b.ball((math.cos(turn) * (radius + 0.2), math.sin(turn) * (radius + 0.2), 6 + (i % 3) * 3), 2.6, 2.2, DAUB)

    # A footing of stones.
    for i in range(16):
        turn = i / 16 * 2 * math.pi
        b.ball((math.cos(turn) * (radius + 0.6), math.sin(turn) * (radius + 0.6), 1.4), 2.4 + (i % 3) * 0.5, 1.6, STONE_WARM if i % 2 else STONE)

    # The thatch: a dark cone underneath, and over it bundle after bundle.
    top = 17 + 21
    b.cone((0, 0, 17), 21, 1.5, radius + 3.0, THATCH_DARK, 20)
    b.thatch((0, 0, 0), (radius + 4.4, 19.5), (1.8, top), 6, (THATCH, THATCH_DARK, THATCH_PALE), salt=3)
    b.cone((0, 0, top - 2), 4, 0.4, 3.0, THATCH, 10)
    b.cyl((0, 0, top + 1), (0, 0, top + 7), 0.9, LOG, 6)

    # The doorway, a low arch with a lintel, a little to the left of the middle as the rules have it.
    dx = -3
    b.box((dx, -radius + 0.2, 7), (9, 3, 14), DARK)
    b.box((dx, -radius - 1.2, 14.6), (12, 3.6, 2.4), LOG)

    for side in (-1, 1):
        b.box((dx + side * 5.6, -radius - 1.0, 7), (2.4, 3.2, 14), LOG)

    # Reeds stacked against the wall to the right of the door: what says which way it is turned.
    for i in range(5):
        b.cyl((dx + 12 + i * 1.5, -radius - 1.6, 0.5), (dx + 12.6 + i * 1.5, -radius + 0.6, 15 - i), 1.0, THATCH_PALE, 5)


def cottage(b, width, depth):
    """A cottage: a footing of rubble, plaster walls with patches of brick showing through and timber framing, a
    shuttered window with a flower box, a plank door on a stone step, and a steep roof of single shingles."""
    w, d, h = width - 8, depth - 4, 17
    base = 6

    # Rubble footing: courses of single stones of every size, all the way round.
    for side, length, along in (("front", w, 0), ("back", w, 0), ("left", d, 1), ("right", d, 1)):
        count = int(length / 4.4) + 1

        for course in range(2):
            for i in range(count):
                luck = ((math.sin((i * 7 + course * 31 + length) * 12.9898) * 43758.5453) % 1.0)
                t = (i + 0.5 * course) / count * length - length / 2 + 1.5
                z = 1.8 + course * 2.8
                stone = STONE_WARM if luck > 0.5 else STONE

                if side == "front":
                    b.ball((t, -d / 2 - 0.6, z), 2.7, 1.6, stone)
                elif side == "back":
                    b.ball((t, d / 2 + 0.6, z), 2.7, 1.6, stone)
                elif side == "left":
                    b.ball((-w / 2 - 0.6, t, z), 2.7, 1.6, stone)
                else:
                    b.ball((w / 2 + 0.6, t, z), 2.7, 1.6, stone)

    b.box((0, 0, base / 2 + 0.2), (w, d, base), STONE_WARM)
    b.box((0, 0, base + h / 2), (w, d, h), PLASTER)

    # The plaster has fallen away in places, showing brick and the wattle under it.
    patches = (
        (-w / 2 + 6, -1, 9, 5, 5.0), (w / 2 - 8, -1, 13, 6, 4.0), (-2, -1, 6.5, 4.4, 3.4),
    )

    for x, _, z, wide, high in patches:
        b.box((x, -d / 2 - 0.25, base + z), (wide, 0.8, high), BRICK)

        for k in range(2):
            b.box((x + (k - 0.5) * wide * 0.5, -d / 2 - 0.75, base + z + (k - 0.5) * 1.4), (wide * 0.4, 0.4, 1.0), PLASTER_AGED)

    for side in (-1, 1):
        for z, wide, high in ((6.0, 7, 5), (13.0, 5, 4.4)):
            b.box((side * (w / 2 + 0.25), -d / 6 + side * 3, base + z), (0.8, wide, high), BRICK)

    # Timber framing on every wall: posts, rails and braces, standing proud of the plaster.
    for x in (-w / 2, -w / 6, w / 6, w / 2):
        b.box((x, -d / 2 - 0.4, base + h / 2), (2.2, 2.4, h), LOG)

    b.box((0, -d / 2 - 0.4, base + h - 0.6), (w + 1, 2.4, 2.4), LOG)
    b.box((0, -d / 2 - 0.4, base + 0.8), (w + 1, 2.4, 2.0), LOG)

    # Braces, each a post laid slantwise.
    run = math.hypot(w / 3 - 2, h - 5)
    lean = math.degrees(math.atan2(h - 5, w / 3 - 2))

    b.rbox((w / 3 + 1, -d / 2 - 0.5, base + h / 2), (run, 1.8, 2.0), (0, lean, 0), LOG)

    # The back has posts and a window of its own, so that it is not bare.
    for x in (-w / 2, -w / 6, w / 6, w / 2):
        b.box((x, d / 2 + 0.4, base + h / 2), (2.2, 2.4, h), LOG)

    b.box((0, d / 2 + 0.4, base + h - 0.6), (w + 1, 2.4, 2.4), LOG)
    b.box((0, d / 2 + 0.4, base + 0.8), (w + 1, 2.4, 2.0), LOG)
    b.box((-6, d / 2 + 0.3, base + 9.5), (7.4, 2.0, 6.4), PANE)
    b.box((-6, d / 2 + 1.0, base + 12.9), (10.0, 1.8, 1.6), LOG)
    b.box((-6, d / 2 + 1.0, base + 6.1), (10.0, 1.8, 1.6), LOG)

    for dx in (-5.6, 5.6):
        b.box((-6 + dx, d / 2 + 1.0, base + 9.5), (2.8, 1.8, 8.2), SHUTTER)

    b.box((9, d / 2 + 0.25, base + 8), (7, 0.8, 5), BRICK)

    for side in (-1, 1):
        for y in (-d / 2, -d / 6, d / 6, d / 2):
            b.box((side * (w / 2 + 0.4), y, base + h / 2), (2.4, 2.2, h), LOG)

        b.box((side * (w / 2 + 0.4), 0, base + h - 0.6), (2.4, d + 1, 2.4), LOG)
        b.box((side * (w / 2 + 0.4), 0, base + 0.8), (2.4, d + 1, 2.0), LOG)

        # A shuttered window on each side too, with its box of flowers.
        wy = d / 6 * 0 + 0.0
        b.box((side * (w / 2 + 0.3), wy, base + 9.5), (0.8, 7.4, 6.4), PANE)
        b.box((side * (w / 2 + 0.9), wy, base + 12.8), (1.6, 9.8, 1.6), LOG)
        b.box((side * (w / 2 + 0.9), wy, base + 6.2), (1.6, 9.8, 1.6), LOG)

        for dy in (-5.2, 5.2):
            b.box((side * (w / 2 + 0.9), wy + dy, base + 9.5), (1.6, 2.6, 7.4), SHUTTER)

    # The way in: planks in a frame, on a stone step, under a lintel.
    b.box((-5, -d / 2 - 0.3, base + 7), (8.4, 2.0, 14), DARK)

    for x in (-7.6, -5.0, -2.4):
        b.box((x, -d / 2 - 1.2, base + 6.4), (2.3, 1.2, 12.8), PLANK)

    b.box((-5, -d / 2 - 1.0, base + 14.8), (11.4, 2.6, 2.2), LOG)
    b.box((-5, -d / 2 - 3.2, base + 0.8), (11, 4.4, 2.0), STONE)
    b.box((-5, -d / 2 - 2.8, base + 1.7), (9, 3.0, 0.8), STONE_WARM)

    # A window with shutters, and under it a box of flowers.
    b.box((9, -d / 2 - 0.3, base + 9.5), (7.4, 2.0, 6.4), PANE)
    b.box((9, -d / 2 - 1.0, base + 12.9), (10.0, 1.8, 1.6), LOG)
    b.box((9, -d / 2 - 1.0, base + 6.1), (10.0, 1.8, 1.6), LOG)
    b.box((9, -d / 2 - 1.0, base + 9.5), (1.0, 1.8, 6.4), LOG)

    for dx in (-5.6, 5.6):
        b.box((9 + dx, -d / 2 - 1.0, base + 9.5), (2.8, 1.8, 8.2), SHUTTER)

    b.box((9, -d / 2 - 2.4, base + 4.4), (10.4, 3.0, 2.6), PLANK)

    for i in range(6):
        x = 9 - 4.2 + i * 1.7
        b.ball((x, -d / 2 - 2.6, base + 6.4 + (i % 2) * 0.8), 1.3, 1.3, BLOOM_RED if i % 2 else BLOOM_GOLD)
        b.ball((x + 0.4, -d / 2 - 2.4, base + 5.6), 1.4, 1.0, LEAF)

    b.shingles((0, 0, base + h), w + 10, d + 8, 17, (SHINGLE, SHINGLE_DARK, SHINGLE_PALE, SHINGLE), gable=PLASTER)
    # A little window in the gable.
    b.box((0, -d / 2 - 4.4, base + h + 6.0), (6.4, 1.0, 6.4), LOG)
    b.box((0, -d / 2 - 5.0, base + h + 6.0), (4.2, 1.0, 4.2), PANE)

    # The chimney, in courses of stone.
    for course in range(5):
        b.box((w / 4, d / 4, base + h + 9 + course * 2.6), (6.4 - (course % 2) * 0.6, 6.4, 2.8), STONE if course % 2 else STONE_WARM)

    b.box((w / 4, d / 4, base + h + 22.6), (8.0, 8.0, 2.4), STONE_WARM)

    # A rain barrel at the corner by the door, close to the wall, which tells west from east.
    bx, by = -w / 2 + 1.0, -d / 2 - 3.6
    b.cyl((bx, by, 0), (bx, by, 7.4), 2.9, PLANK, 10)

    for z in (1.4, 3.6, 5.8):
        b.cyl((bx, by, z), (bx, by, z + 0.8), 3.2, IRON, 10)


def well(b, width, depth):
    """A ring of stones, two posts and a little roof, with a bucket on its rope."""
    b.cyl((0, 0, 0), (0, 0, 9), 8.6, STONE, 14)
    b.cyl((0, 0, 8), (0, 0, 10), 9.4, STONE_WARM, 14)
    b.cyl((0, 0, 9.6), (0, 0, 10.2), 6.6, DARK, 14)

    for x in (-8, 8):
        for y in (-8, 8):
            b.box((x, y, 17), (2.4, 2.4, 16), LOG)

    b.cyl((-8, 0, 24), (8, 0, 24), 1.3, LOG, 8)
    b.cyl((0, -8, 24), (0, 8, 24), 1.3, LOG, 8)
    b.cone((0, 0, 24.5), 3.0, 11.5, 12.5, SHINGLE_DARK, 12)
    b.cone((0, 0, 27.0), 4.0, 1.0, 11.0, SHINGLE, 12)
    b.cone((0, 0, 30.5), 3.0, 0.5, 5.5, SHINGLE_DARK, 10)
    b.cyl((0, 0, 24), (0, 0, 17), 0.5, ROPE, 6)
    b.cyl((0, 0, 17), (0, 0, 13), 2.0, LOG, 8)

    # Stones set a little unevenly round the foot.
    for i in range(7):
        turn = i * 0.9 + 0.3
        b.ball((math.cos(turn) * 10.5, math.sin(turn) * 10.5, 1.3), 2.6, 2.0, STONE if i % 2 else STONE_WARM)


def lantern(b, width, depth):
    """A tall post on a stone, with a lantern hung from an arm."""
    b.cyl((0, 0, 0), (0, 0, 3), 4.2, STONE, 10)
    b.cyl((0, 0, 2), (0, 0, 33), 1.5, LOG, 8)
    b.box((3.2, 0, 32), (8, 1.6, 1.6), LOG)
    b.cyl((6.2, 0, 31), (6.2, 0, 28.6), 0.4, IRON, 6)
    b.box((6.2, 0, 24.4), (6, 6, 7), PANE)

    for dx, dy in ((-3, -3), (3, -3), (-3, 3), (3, 3)):
        b.box((6.2 + dx, dy, 24.4), (1.0, 1.0, 7.6), IRON)

    b.box((6.2, 0, 28.4), (7.6, 7.6, 1.4), IRON)
    b.cone((6.2, 0, 28.6), 3.4, 0.8, 4.4, IRON, 8)
    b.box((6.2, 0, 20.6), (7.0, 7.0, 1.0), IRON)


def signpost(b, width, depth):
    """A post with two boards pointing different ways."""
    b.cyl((0, 0, 0), (0, 0, 3.2), 3.6, STONE, 9)
    b.cyl((0, 0, 2), (0, 0, 31), 1.5, LOG, 8)

    for z, turn, length in ((26, 0.18, 14), (18, math.pi - 0.2, 12)):
        b.board(z, turn, length, PLANK)

    b.cone((0, 0, 30.6), 2.4, 0.5, 2.2, LOG, 8)


# For each: the model, the footprint in tiles seen from the front and from the side, the size of the thing itself
# from the front and from the side (across, then deep), and the size of a picture of it.
MODELS = {
    "round_hut": (hut, (3, 2), (3, 2), (40, 40), (40, 40), (64, 62)),
    "cottage": (cottage, (3, 2), (3, 2), (46, 30), (30, 46), (72, 74)),
    "well": (well, (2, 1), (1, 2), (24, 24), (24, 24), (48, 58)),
    "lantern": (lantern, (1, 1), (1, 1), (12, 12), (12, 12), (30, 60)),
    "signpost": (signpost, (1, 1), (1, 1), (12, 12), (12, 12), (40, 52)),
}
