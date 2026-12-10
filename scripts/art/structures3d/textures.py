"""The look of each surface, painted a pixel at a time from where on its surface the pixel lies.

A picture from `render2.py` holds, for every pixel, which material it is, how lit it is and two numbers that say where
it lies on its surface (`u` along it, `v` up or down it, in pixels). Wherever a surface goes, its tiles, bricks and
stones follow it. Colours come from the four tones of a material, from shadow to light.
"""

BAYER = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))
# Where the light value turns one tone into the next.
STEPS = (0.30, 0.45, 0.93)


def hash2(a, b, salt=0):
    n = (a * 374761393 + b * 668265263 + salt * 2147483647) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF

    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def level_of(light, x, y):
    """The tone a light value gives, the edge between two tones dithered so that it is not a hard line."""
    value = light + (BAYER[y % 4][x % 4] / 16.0 - 0.47) * 0.08

    return sum(value >= step for step in STEPS)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def tone(palette, level):
    return palette[max(0, min(3, level))]


def flat(palette, level, u, v, x, y):
    return tone(palette, level)


def tile(palette, level, u, v, x, y):
    """Rounded roof tiles in staggered rows: light along the top of each, a dark scallop under it, and a few a shade
    lighter or darker than the rest."""
    wide, high = 7, 5
    row = v // high
    shift = u + (wide // 2) * (row % 2)
    col, lx, ly = shift // wide, shift % wide, v % high
    luck = hash2(col, row, 3)
    here = level + (-1 if luck < 0.1 else 1 if luck > 0.92 else 0)

    if ly == high - 1 and 1 <= lx <= wide - 2 or ly == high - 2 and lx in (0, wide - 1):
        return tone(palette, here - 2)

    if ly == 0 and 1 <= lx <= wide - 3:
        return tone(palette, here + 1)

    return tone(palette, here - (1 if lx == wide - 1 and ly > 0 else 0))


def plaster(palette, level, u, v, x, y):
    """Plaster, with the odd darker fleck and a hairline crack now and then."""
    luck = hash2(u, v, 5)

    if luck < 0.025:
        return tone(palette, level - 1)

    if luck > 0.992:
        return tone(palette, level + 1)

    return tone(palette, level)


def brick(palette, level, u, v, x, y):
    row = v // 3
    shift = u + 3 * (row % 2)
    col, lx = shift // 7, shift % 7

    if v % 3 == 2 or lx == 6:
        return tone(palette, level + 1 if level < 2 else level) if False else lerp(tone(palette, level), (230, 200, 180), 0.35)

    luck = hash2(col, row, 7)

    return tone(palette, level + (-1 if luck < 0.2 else 1 if luck > 0.85 else 0))


def stone(palette, level, u, v, x, y):
    """Rubble: stones of every size with dark joints, each lit a little differently."""
    row = v // 5
    shift = u + int(hash2(row, 1, 11) * 7)
    wide = 6 + int(hash2(row, 2, 11) * 3)
    col, lx, ly = shift // wide, shift % wide, v % 5
    luck = hash2(col, row, 13)

    if lx == wide - 1 or ly == 4:
        return tone(palette, level - 2)

    if ly == 0 and lx < wide - 2:
        return tone(palette, level + 1)

    return tone(palette, level + (-1 if luck < 0.25 else 1 if luck > 0.8 else 0))


def plank(palette, level, u, v, x, y):
    """Boards on end: a dark seam between them and grain running down."""
    col, lx = u // 4, u % 4

    if lx == 3:
        return tone(palette, level - 2)

    luck = hash2(col, v // 3, 17)

    return tone(palette, level + (-1 if luck < 0.15 else 0))


def timber(palette, level, u, v, x, y):
    luck = hash2(u, v // 4, 19)

    return tone(palette, level + (-1 if luck < 0.2 else 0))


def glass(palette, level, u, v, x, y):
    """A warm lit window: brightest in the middle, deeper at the edges."""
    return tone(palette, 2 + (1 if hash2(u, v, 23) > 0.5 else 0) - (1 if (u + v) % 7 == 0 else 0))


def shingle(palette, level, u, v, x, y):
    """Wooden shakes: boards in staggered rows with a dark seam under each, lit along the top edge."""
    wide, high = 5, 4
    row = v // high
    shift = u + 2 * (row % 2)
    col, lx, ly = shift // wide, shift % wide, v % high
    luck = hash2(col, row, 29)
    here = level + (-1 if luck < 0.2 else 1 if luck > 0.88 else 0)

    if ly == high - 1 or lx == wide - 1 and ly > 0:
        return tone(palette, here - 2)

    if ly == 0:
        return tone(palette, here + 1)

    return tone(palette, here)


def thatch(palette, level, u, v, x, y):
    """Straw: strands running down the slope, bands where a row of bundles ends in a ragged edge."""
    row = v // 9
    ragged = int(hash2(u // 2, row, 31) * 3)
    along = (v + ragged) % 9
    strand = hash2(u // 2, row, 37)

    if along >= 7:
        return tone(palette, level - 2)

    if along == 0:
        return tone(palette, level + 1)

    return tone(palette, level + (-1 if strand < 0.3 else 1 if strand > 0.85 else 0))


def ashlar(palette, level, u, v, x, y):
    """Cut stone blocks laid in even courses, with fine joints."""
    row = v // 6
    shift = u + 6 * (row % 2) + int(hash2(row, 3, 41) * 5)
    col, lx, ly = shift // 11, shift % 11, v % 6

    if ly == 5 or lx == 10:
        return tone(palette, level - 2)

    luck = hash2(col, row, 43)

    return tone(palette, level + (1 if ly == 0 else 0) + (-1 if luck < 0.2 else 1 if luck > 0.9 else 0))


def log(palette, level, u, v, x, y):
    """Logs laid in courses: round, so lit on top and dark below, with a seam between and the odd knot."""
    row = v // 5
    ly = v % 5

    if ly == 4:
        return tone(palette, level - 2)

    if ly == 0:
        return tone(palette, level + 1)

    knot = hash2(u // 7, row, 47)

    if knot > 0.93 and ly == 2 and u % 7 in (2, 3):
        return tone(palette, level - 2)

    return tone(palette, level - (1 if ly == 3 else 0) + (1 if hash2(u, row, 49) > 0.93 else 0))


def wattle(palette, level, u, v, x, y):
    """Clay daubed on a lattice: the lattice shows in thin lines, the clay in patches."""
    if u % 6 == 0 or v % 6 == 0:
        return tone(palette, level - 1)

    luck = hash2(u // 3, v // 3, 53)

    return tone(palette, level + (-1 if luck < 0.12 else 1 if luck > 0.9 else 0))


def furrow_seed(palette, level, u, v, x, y):
    """Sown ground: ridges and furrows, with seed lying along the ridges."""
    soil = palette[:4]
    row = v % 8

    if row >= 5:
        return tone(soil, level - 1)

    if row == 3 and u % 5 == 0 and hash2(u // 5, v // 8, 67) > 0.3:
        return tone(soil, level + 2)

    return tone(soil, level + (1 if row < 2 else 0))


def furrow_grow(palette, level, u, v, x, y):
    """Tilled ground with young plants along every ridge, the furrows dark between."""
    soil = palette[:4]
    row = v % 8

    if row >= 5:
        return tone(soil, level - 1)

    if row == 3 and u % 4 < 2 and hash2(u // 4, v // 8, 59) > 0.12:
        return (0x7a, 0xb4, 0x50) if u % 4 == 0 else (0x4c, 0x8c, 0x3c)

    if row == 2 and u % 4 < 2:
        return (0x3c, 0x78, 0x34)

    return tone(soil, level + (1 if row < 2 else 0))


def furrow_ripe(palette, level, u, v, x, y):
    """Wheat standing ripe: gold stalks side by side, their heads lighter, the furrows just showing between."""
    soil, gold = palette[:4], palette[4:]
    row = v % 8

    if row >= 6:
        return tone(soil, level - 1)

    luck = hash2(u, v // 8, 71)

    if row <= 1:
        return tone(gold, 3 if luck > 0.4 else 2)

    return tone(gold, level + (-1 if u % 3 == 0 else 0) + (1 if luck > 0.85 else 0))


def metal(palette, level, u, v, x, y):
    return tone(palette, level + (1 if hash2(u, v // 3, 61) > 0.9 else 0))


def stripe(palette, level, u, v, x, y):
    """Bands of red and white, for an awning. The palette is two sets of tones, one after the other."""
    band = (u // 5) % 2

    return tone(palette[band * 4 : band * 4 + 4], level)


KINDS = {
    "flat": flat, "tile": tile, "plaster": plaster, "brick": brick, "stone": stone, "plank": plank, "timber": timber,
    "glass": glass, "shingle": shingle, "thatch": thatch, "ashlar": ashlar, "log": log, "wattle": wattle,
    "furrow_seed": furrow_seed, "furrow_grow": furrow_grow, "furrow_ripe": furrow_ripe, "metal": metal, "stripe": stripe,
}
