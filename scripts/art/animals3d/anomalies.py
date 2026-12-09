"""The shapes of what chaos breaks out as: the heart of each kind, which moves, and the little things that sprout about
it in six looks. Drawn with the same solid shapes as the animals. Loaded by render.py."""

import math

# Tones, from shadow to light. What glows is bright in all four.
STONE = ("2f2638", "4a4054", "6b5f74", "8d8196")
ROCK = ("3a2a30", "5c4640", "80645a", "a08478")
DARK = ("17101f", "241a2e", "33283e", "463a52")
GLOW = ("d8409c", "f060b8", "ff90d4", "ffd0f0")
CRYSTAL = ("5a2a7a", "8a44ac", "bc6cd6", "eab0f6")
ROT = ("231d24", "3c343c", "584e55", "776a70")
PUS = ("6c7048", "94985c", "bcc078", "e0e4a0")
MASK = ("8a8494", "c0bac8", "e8e4ee", "ffffff")
LAVA = ("e0561c", "f47c26", "fca834", "ffe070")
ICE = ("5a86b4", "86b4da", "bce0f2", "f2fcff")
CAP = ("6e2434", "a83a42", "d4584e", "f08a6c")
CAP_VIOLET = ("452a6e", "6a429a", "9466c4", "c49ae8")
CAP_GOLD = ("9a5a1c", "cc8628", "eeb43c", "fcdc74")
STEM = ("a8886c", "ccac88", "ecd2a8", "fcecc8")
MOSS = ("1f4232", "2e6044", "468056", "66a46a")
SPIRIT = ("3a8a94", "60b4b8", "9ce0dc", "dcfcf4")
ASH = ("33323e", "4c4a5a", "686678", "8a889a")

# What the ground is made of where it breaks, and the grass that grows over the edge of it.
SOIL = ("2a1e1c", "45332a", "654f3f", "866a50")
SCORCH = ("1c1618", "30282a", "4a4044", "675a5c")
FROST = ("7c9cc0", "a8c8e0", "d0e8f4", "f4fcff")
TURF = ("2a5a2c", "3f7a38", "5a9a48", "86b858")
DEAD_TURF = ("3a3822", "5a5630", "7c7646", "a09a62")
GREY_TURF = ("3c3c44", "585862", "767680", "9a9aa4")
WET_TURF = ("1f5a50", "2e7a68", "4a9a84", "7cc4a8")

KINDS = ("leak", "blight", "whispers", "embers", "timepocket", "bloom", "hollow", "echo", "silence")


def around(x, y, radius, turn, squash=0.45):
    """A place on a ring lying flat on the ground, as the viewer sees it, with its depth."""
    return (x + math.cos(turn) * radius, y + math.sin(turn) * radius * squash * 0.4, -math.sin(turn) * radius)


def chance(i, salt):
    """The same pseudo-random number in every frame, from 0 to 1."""
    return (math.sin(i * 12.9898 + salt * 78.233) * 43758.5453) % 1.0


# The soil heaved up round each one and the grass over its foot are put on by the game in the colour of the ground
# there, so that they match whatever it grows in. The shapes are not drawn here.
BAKED = False


def rubble(a, x, y, spread, count, tones, salt, size=(1.6, 3.2)):
    """Clods and crumbs strewn about a spot, half sunk in the ground, thickest at the middle: no two the same."""
    if not BAKED:
        return

    for i in range(count):
        turn = chance(i, salt) * 2 * math.pi
        away = math.sqrt(chance(i, salt + 1)) * spread
        big = size[0] + chance(i, salt + 2) * (size[1] - size[0])
        a.ball(
            (x + math.cos(turn) * away, y - big * 0.3 + math.sin(turn) * away * 0.18),
            big * (0.9 + chance(i, salt + 3) * 0.5), big * 0.7, big,
            tones, math.sin(turn) * away * 0.6,
        )


def tufts(a, x, y, spread, count, tones, salt, tall=(2.5, 5.5)):
    """Blades of grass fanned from points along the foot, in front of it, to hide where it meets the ground."""
    if not BAKED:
        return

    for i in range(count):
        sx = x + (chance(i, salt) * 2 - 1) * spread
        depth = -(2.0 + chance(i, salt + 1) * spread * 0.45)
        sy = y + chance(i, salt + 2) * 1.5

        for blade in range(3):
            high = tall[0] + chance(i * 3 + blade, salt + 3) * (tall[1] - tall[0])
            lean = (blade - 1) * 1.7 + (chance(i, salt + 4) - 0.5) * 1.6
            a.capsule((sx + (blade - 1) * 0.6, sy), (sx + lean, sy - high), 0.75, 0.3, tones, depth)


def heart(a, kind, t):
    """The heart of a kind at time t of its round, with its foot at the middle of the picture's ground."""
    x, y = a.m["size"][0] / 2, a.m["ground"]
    wave = math.sin(t * 2 * math.pi)
    motes = []

    if kind == "leak":
        # A fissure in a ring of broken ground, with shards of what leaks out circling over it.
        for i in range(8):
            # Broken stones round the edge of the split, of every size and not quite in a line.
            turn = i * 0.78 + chance(i, 5) * 0.4
            far = 15 + chance(i, 6) * 6
            sx, sy, depth = around(x, y - 2, far, turn)
            size = 2.6 + chance(i, 7) * 2.6
            a.ball((sx, sy + chance(i, 8)), size * 1.1, size * 0.6, size * 0.9, STONE, depth)

        rubble(a, x, y, 22, 12, SOIL, 11)
        a.ball((x, y - 1.6), 11, 1.4, 6, DARK)

        for i, (dx, dz) in enumerate(((-10, 1), (-4, -3), (2, 1), (8, -2))):
            a.capsule((x + dx, y - 3.5), (x + dx + 7, y - 3.5), 1.8 + (i % 2) * 0.5, 0.8, GLOW, dz, -dz)

        for i in range(4):
            turn = t * 2 * math.pi + i * math.pi / 2
            sx, sy, depth = around(x, y, 13, turn)
            high = 20 + i % 2 * 9 + math.sin(t * 4 * math.pi + i) * 2
            a.capsule((sx, y - high), (sx + 1.5, y - high - 7), 2.6, 0.5, CRYSTAL, depth)
            a.capsule((sx, y - high), (sx - 0.8, y - high + 4), 2.6, 0.5, CRYSTAL, depth)

        tufts(a, x, y + 1, 22, 7, TURF, 21)
        motes = [(x - 9 + i * 5, y - 6 - (t * 34 + i * 9) % 34) for i in range(5)]
    elif kind == "blight":
        # Swollen heads on drooping stalks over a mat of rot.
        rubble(a, x, y, 20, 14, ROT, 31, (1.4, 3.0))
        rubble(a, x, y, 22, 7, SOIL, 41)

        for i, (dx, tall, dz) in enumerate(((-11, 17, 2), (-3, 28, -4), (6, 22, 3), (13, 13, -2), (1, 11, -8))):
            sway = math.sin(t * 2 * math.pi + i * 1.7) * 2.0
            swell = 1 + math.sin(t * 4 * math.pi + i * 2.1) * 0.12
            knee = (x + dx * 0.7, y - tall * 0.6)
            top = (x + dx + sway, y - tall)
            a.capsule((x + dx * 0.4, y - 1), knee, 2.4, 1.6, ROT, dz)
            a.capsule(knee, top, 1.6, 1.2, ROT, dz)
            a.ball(top, 3.8 * swell, 4.2 * swell, 3.8 * swell, ROT if i % 2 else STONE, dz)
            a.ball((top[0] - 1, top[1] - 1), 1.7 * swell, 1.7 * swell, 1.7, PUS, dz - 3.4)

        tufts(a, x, y + 1, 20, 6, DEAD_TURF, 51)
        motes = [(x - 12 + i * 8, y - 3 - ((1 - t) * 10 + i * 4) % 10) for i in range(4)]
    elif kind == "whispers":
        # Leaning slabs, and pale masks that drift about them.
        rubble(a, x, y, 19, 13, STONE, 61, (1.6, 3.6))
        rubble(a, x, y, 22, 6, SOIL, 71)

        for dx, tall, lean, dz in ((-10, 22, -3, 2), (1, 30, 1, 5), (11, 18, 3, -1)):
            a.capsule((x + dx, y - 2), (x + dx + lean, y - tall), 4.6, 2.6, STONE, dz)

        for i in range(3):
            turn = t * 2 * math.pi + i * 2.1
            sx, sy, depth = around(x, y, 15, turn)
            high = 24 + i * 6 + math.sin(t * 4 * math.pi + i * 2) * 2.5
            a.ball((sx, y - high), 3.6, 4.6, 2.6, MASK, depth - 3)

            for side in (-1, 1):
                a.ball((sx + side * 1.4, y - high - 0.8), 0.9, 1.1, 0.9, DARK, depth - 5.6)

            a.ball((sx, y - high + 2.2), 0.9, 1.3 + math.sin(t * 6 * math.pi + i) * 0.6, 0.9, DARK, depth - 5.4)

        tufts(a, x, y + 1, 19, 6, GREY_TURF, 81)
    elif kind == "embers":
        # A mound of black rock split open, spitting flame.
        a.ball((x, y - 3.5), 12, 4.6, 8, DARK)
        rubble(a, x, y, 20, 14, SCORCH, 91, (1.6, 4.4))

        for i in range(6):
            sx, sy, depth = around(x, y - 3, 12 + chance(i, 9) * 4, i * 1.05 + 0.3)
            size = 3 + chance(i, 10) * 2.4
            a.ball((sx, sy - 1), size, size * 0.8, size * 0.9, ROCK, depth)

        a.ball((x, y - 9), 8, 2.2, 6, LAVA)

        for dx, dz in ((-9, -7), (7, -8), (12, 1)):
            a.capsule((x + dx * 0.4, y - 8), (x + dx, y - 2), 1.0, 0.7, LAVA, -2, dz)

        for i, (dx, tall) in enumerate(((-5, 12), (0, 22), (5, 15), (-1, 9))):
            lick = math.sin(t * 6 * math.pi + i * 2.3)
            height = tall * (0.8 + 0.2 * math.sin(t * 4 * math.pi + i * 1.9))
            a.capsule((x + dx, y - 9), (x + dx + lick * 2.2, y - 9 - height), 3.2 - i * 0.2, 0.5, LAVA, -1 - i * 0.5)

        tufts(a, x, y + 1, 21, 5, DEAD_TURF, 101, (2, 4))
        motes = [(x - 8 + (i * 7) % 17 + math.sin(i + t * 6) * 2, y - 18 - (t * 30 + i * 7) % 30) for i in range(5)]
    elif kind == "timepocket":
        # Ice grown out of a frosted patch, with a ring of it hung in the air that does not fall.
        rubble(a, x, y, 20, 12, FROST, 111, (1.2, 2.8))
        rubble(a, x, y, 22, 6, SOIL, 121)

        for dx, tall, lean, thick, dz in ((-10, 16, -5, 3.4, 1), (-3, 30, -1, 4.2, 3), (6, 22, 4, 3.8, -1), (12, 11, 5, 2.8, -3), (0, 10, 2, 3.0, -7)):
            a.capsule((x + dx, y - 2), (x + dx + lean, y - tall), thick, 0.5, ICE, dz)

        for i in range(8):
            turn = t * math.pi / 2 + i * math.pi / 4
            sx, sy, depth = around(x, y, 16, turn)
            a.capsule((sx, y - 34 + math.sin(turn) * 4), (sx, y - 37 + math.sin(turn) * 4), 1.5, 0.5, ICE, depth)

        tufts(a, x, y + 1, 20, 6, TURF, 131, (2, 4))
        motes = [(x - 18 + (i * 11) % 36, y - 40 + (t * 8 + i * 6) % 34) for i in range(6)]
    elif kind == "bloom":
        # Caps taller than a child, nodding.
        rubble(a, x, y, 20, 9, SOIL, 141, (1.4, 2.6))

        for i, (dx, tall, cap, wide, dz) in enumerate(((-2, 28, CAP, 12, 3), (-13, 14, CAP_VIOLET, 7, -2), (11, 17, CAP_GOLD, 7.5, -4), (14, 8, CAP, 4, -7))):
            sway = math.sin(t * 2 * math.pi + i * 1.9) * 1.4
            top = (x + dx + sway, y - tall)
            a.capsule((x + dx, y - 1), top, wide * 0.28, wide * 0.2, STEM, dz)
            a.ball(top, wide, wide * 0.55, wide * 0.85, cap, dz)

            for spot in range(4):
                turn = spot * 1.7 + i
                a.ball((top[0] + math.cos(turn) * wide * 0.55, top[1] - wide * 0.28 + math.sin(turn) * 1.4), 1.2, 0.9, 1.2, STEM, dz - wide * 0.72)

        tufts(a, x, y + 1, 22, 11, TURF, 151, (3, 6.5))
        motes = [(x - 16 + (i * 9) % 33 + math.sin(t * 6 + i) * 2, y - 12 - (t * 24 + i * 8) % 24) for i in range(5)]
    elif kind == "hollow":
        # A pit with a broken lip, and stones that hang above it.
        a.ball((x, y - 2), 11, 1.3, 6.5, DARK)
        rubble(a, x, y, 22, 13, SOIL, 161, (1.8, 3.6))

        for i in range(8):
            turn = i * 0.8 + chance(i, 12) * 0.5
            sx, sy, depth = around(x, y - 2, 13 + chance(i, 13) * 5, turn)
            size = 2.4 + chance(i, 14) * 2.4
            a.ball((sx, sy), size * 1.1, size * 0.7, size, ROCK, depth)

        a.ball((x, y - 3), 6, 0.8, 4, CRYSTAL)

        for i, (dx, high, size) in enumerate(((-8, 18, 4.6), (7, 28, 5.6), (-1, 40, 3.2), (12, 14, 2.6))):
            lift = math.sin(t * 2 * math.pi + i * 1.6) * 2.6
            at = (x + dx, y - high - lift)
            a.ball(at, size, size * 0.8, size * 0.9, STONE)
            a.ball((at[0] - size * 0.3, at[1] + size * 0.5), size * 0.6, size * 0.6, size * 0.6, ROCK, -1)

        tufts(a, x, y + 1, 21, 6, DEAD_TURF, 171, (2, 4))
        motes = [(x - 7 + i * 5, y - 5 - (t * 20 + i * 6) % 20) for i in range(4)]
    elif kind == "echo":
        # A pool, and thin copies of somebody rising out of it one after another.
        # A pool with a ragged edge, in puddles that run into each other.
        for i in range(7):
            turn = i * 0.9 + chance(i, 15)
            away = 4 + chance(i, 16) * 9
            a.ball((x + math.cos(turn) * away, y - 0.8 + math.sin(turn) * away * 0.15), 4 + chance(i, 17) * 4, 0.9, 2.4 + chance(i, 18) * 2, SPIRIT, math.sin(turn) * away * 0.5)

        rubble(a, x, y, 21, 6, SOIL, 181, (1.2, 2.2))

        for i in range(3):
            part = (t + i / 3) % 1.0
            turn = i * 2.1 + t * 2 * math.pi * 0.5
            sx, sy, depth = around(x, y, 9, turn)
            high = 2 + part * 20
            thin = 1.0 - abs(part - 0.5) * 0.7
            hip = y - high - 5
            # Legs trailing off, a body, arms held a little out, and a head.
            for side in (-1, 1):
                a.capsule((sx + side * 2.6 + math.sin(part * 6 + i), y - high), (sx + side * 1.2, hip), 0.6, 1.5 * thin, SPIRIT, depth)
                a.capsule((sx + side * 2.4, hip - 7), (sx + side * 5.0, hip - 2), 1.2 * thin, 0.7, SPIRIT, depth)

            a.capsule((sx, hip), (sx, hip - 6), 2.2 * thin, 3.0 * thin, SPIRIT, depth)
            a.ball((sx, hip - 11.5), 3.4 * thin, 3.4 * thin, 3.2 * thin, SPIRIT, depth)

            for side in (-1, 1):
                a.ball((sx + side * 1.2, hip - 12), 0.8, 0.9, 0.8, DARK, depth - 3.2 * thin)

        tufts(a, x, y + 1, 20, 8, WET_TURF, 191, (3, 6))
        motes = [(x - 14 + (i * 7) % 29, y - 6 - (t * 28 + i * 9) % 28) for i in range(4)]
    else:
        # A block of nothing hung over a patch drained of colour.
        rubble(a, x, y, 19, 12, ASH, 201, (1.4, 3.0))
        high = 22 + wave * 1.8
        spin = t * math.pi / 2
        a.capsule((x, y - high - 14), (x, y - high), 0.6, 7.5, DARK)
        a.capsule((x, y - high), (x, y - high + 11), 7.5, 0.6, DARK)

        for i in range(4):
            sx, sy, depth = around(x, y, 13, spin + i * math.pi / 2)
            a.capsule((sx, y - high - 1), (sx, y - high + 2), 1.8, 1.0, ASH, depth)

        for i in range(6):
            sx, sy, depth = around(x, y - 2, 13, i * 1.05)
            a.capsule((sx, sy), (sx, sy - 3 - i % 3 * 2), 1.4, 0.6, ASH, depth)

        tufts(a, x, y + 1, 19, 7, GREY_TURF, 211, (2, 4.5))

    a.marks["motes"] = [(mx, my, 0.0) for mx, my in motes]


def sprout(a, kind, look):
    """One of the small things about a heart, in one of six looks."""
    x, y = a.m["size"][0] / 2, a.m["ground"]
    tall = 6 + (look % 3) * 3
    lean = (look % 2) * 3 - 1.5
    # They grow from broken ground, with grass over its edge.
    ground = {"blight": DEAD_TURF, "embers": DEAD_TURF, "hollow": DEAD_TURF, "silence": GREY_TURF, "echo": WET_TURF}.get(kind, TURF)
    rubble(a, x, y, 5, 3, SOIL if kind not in ("embers", "silence") else SCORCH, 300 + look, (0.9, 1.7))
    tufts(a, x, y + 0.5, 4, 2, ground, 310 + look, (1.5, 3))

    if kind == "leak":
        a.capsule((x, y), (x + lean, y - tall), 2.2, 0.4, CRYSTAL)
        a.capsule((x - 2, y), (x - 4, y - tall * 0.5), 1.4, 0.4, CRYSTAL)
        a.ball((x, y - 0.5), 3.5, 1.0, 2.5, GLOW)
    elif kind == "blight":
        a.capsule((x, y), (x + lean, y - tall), 1.2, 0.9, ROT)
        a.ball((x + lean, y - tall), 2.4, 2.6, 2.4, ROT)
        a.ball((x + lean - 0.6, y - tall - 0.6), 1.0, 1.0, 1.0, PUS, -2.2)
    elif kind == "whispers":
        a.capsule((x, y), (x + lean * 0.5, y - tall * 0.8), 1.8, 1.2, STONE)
        a.ball((x + lean, y - tall - 2), 2.0, 2.6, 1.6, MASK)

        for side in (-1, 1):
            a.ball((x + lean + side * 0.8, y - tall - 2.4), 0.6, 0.7, 0.6, DARK, -1.6)
    elif kind == "embers":
        a.ball((x, y - 1), 4.0, 1.8, 3.0, DARK)
        a.capsule((x, y - 1.5), (x + lean, y - 1.5 - tall * 0.7), 1.8, 0.4, LAVA, -0.5)
    elif kind == "timepocket":
        a.capsule((x, y), (x + lean, y - tall), 2.2, 0.4, ICE)
        a.capsule((x + 2, y), (x + 4 + lean, y - tall * 0.6), 1.6, 0.4, ICE)
    elif kind == "bloom":
        cap = (CAP, CAP_VIOLET, CAP_GOLD)[look % 3]
        wide = 3.0 + look % 2
        a.capsule((x, y), (x + lean * 0.4, y - tall * 0.8), 1.2, 0.9, STEM)
        a.ball((x + lean * 0.4, y - tall * 0.8), wide, wide * 0.6, wide * 0.85, cap)
    elif kind == "hollow":
        high = 3 + (look % 3) * 4
        a.ball((x + lean, y - high - 3), 2.6 + look % 2, 2.2, 2.4, STONE)
    elif kind == "echo":
        a.capsule((x, y - 2), (x + lean, y - tall - 2), 0.7, 1.8, SPIRIT)
        a.ball((x + lean, y - tall - 5), 1.6, 1.6, 1.6, SPIRIT)
    else:
        a.capsule((x, y), (x + lean * 0.4, y - tall), 2.0, 0.8, ASH)
