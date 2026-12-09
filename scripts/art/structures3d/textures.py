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


KINDS = {
    "flat": flat, "tile": tile, "plaster": plaster, "brick": brick, "stone": stone, "plank": plank, "timber": timber,
    "glass": glass,
}
