"""Puts the paintings on the game's pixel grid and makes the sprites.

    CIV_ARTGEN=<folder> python3 -I scripts/art/sprites.py palette
    CIV_ARTGEN=<folder> python3 -I scripts/art/sprites.py make [id_view ...] [--again]
    CIV_ARTGEN=<folder> python3 -I scripts/art/sprites.py review <ground.png> <out.png> [id ...]
    CIV_ARTGEN=<folder> python3 -I scripts/art/sprites.py check

`palette` gathers the colours all structures share (do it once, when the paintings are settled).
`make` redraws each painting at eight times its game size with the pixel add-on, takes one colour from every
8x8 cell, cuts it out, outlines it, lays its shadow and writes assets/sprites/structures/. The redrawn large
picture is kept in work/assets/lattice and reused unless --again is given.
`review` shows the sprites on ground with their footprints and door marks.
`check` fails if a view is missing, a sprite has loose pixels or a door has left its doorstep tile.
"""

import argparse
import json
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).parent))

from catalogue import BUILDINGS, DOORS, THINGS  # noqa: E402
from generate import run  # noqa: E402
from pixelate import EMPTY, ROOT, SHADOW, despeckle, edge, main_body, oklab, palette, picture, pieces, prune  # noqa: E402

ART = Path(os.environ["CIV_ARTGEN"])
WORK = ART / "work/assets"
PALETTE = Path(__file__).parent / "palette.json"
OUT = ROOT / "assets/sprites"
TILE, ZOOM = 16, 8
# A building may reach this far past its footprint on each side: eaves and the mark on a side wall.
OVERHANG = 2
SQUEEZE = 0.72


def structures():
    return {entry["id"]: entry for entry in json.loads((ART / "work/massing/structures.json").read_text())}


def footprint(entry, view):
    return entry["sideFootprint"] if view in "we" else entry["footprint"]


def room(kind, view):
    """The most pixels the sprite may cover. A building fills the width of its footprint, a thing keeps the width
    it had, and a side stands as tall as its own front."""
    entry = structures()[kind]
    painted = entry["views"][view]
    building = kind in BUILDINGS
    widest = footprint(entry, view)[0] * TILE + OVERHANG * 2 if building else painted["width"] + 2
    front = OUT / "structures" / f"{kind}_s.png"

    if view == "w" and not THINGS.get(kind, {}).get("flat") and front.exists():
        return widest, Image.open(front).height - 3

    return widest, painted["height"] + (8 if building else 4)


def scales(width, height, widest, tallest, view):
    """How much a painting is scaled across and down. A side may be squeezed a little to keep its height."""
    squeeze = 1.0

    if view == "w":
        squeeze = min(max((widest / tallest) / (width / height), SQUEEZE), 1 / SQUEEZE)

    down = min(tallest / height, widest / (width * squeeze))

    return down * squeeze, down


def mean_background(image):
    pixels = np.asarray(image)

    return tuple(int(v) for v in np.median(np.concatenate([pixels[:8].reshape(-1, 3), pixels[-8:].reshape(-1, 3)]), axis=0))


def placed(name):
    """The painting alone on a canvas of the grid's size times eight, standing near its foot, and its shape."""
    kind, view = name.rsplit("_", 1)
    painting = Image.open(WORK / "drawn" / f"{name}.png").convert("RGB")
    pixels, mask = silhouette(painting)
    left, top, right, bottom = main_body(mask)
    widest, tallest = room(kind, view)
    across, down = scales(right - left, bottom - top, widest, tallest, view)
    size = (round((right - left) * across * ZOOM), round((bottom - top) * down * ZOOM))
    grid = max(64, (max(size) // ZOOM + 12 + 15) // 16 * 16)
    background = mean_background(painting)
    flat = np.where(mask[..., None], pixels, np.array(background)).astype(np.uint8)
    thing = Image.fromarray(flat).crop((left, top, right, bottom)).resize(size, Image.LANCZOS)
    shape = Image.fromarray(mask.astype(np.uint8) * 255).crop((left, top, right, bottom)).resize(size, Image.NEAREST)
    at = ((grid * ZOOM - size[0]) // 2 // ZOOM * ZOOM, (grid * ZOOM - size[1] - 6 * ZOOM) // ZOOM * ZOOM)
    canvas = Image.new("RGB", (grid * ZOOM,) * 2, background)
    covered = Image.new("L", canvas.size)
    canvas.paste(thing, at)
    covered.paste(shape, at)

    return canvas, covered, grid


def regions(mask):
    """The connected patches of `mask`: flat pixel indices of each, and whether it reaches the border."""
    height, width = mask.shape
    left = bytearray(mask.astype(np.uint8).tobytes())

    for start in np.flatnonzero(mask).tolist():
        if not left[start]:
            continue

        left[start] = 0
        patch, border = [start], False

        for at in patch:  # grows while it is walked
            y, x = divmod(at, width)
            border = border or x == 0 or y == 0 or x == width - 1 or y == height - 1

            for near, inside in ((at - 1, x > 0), (at + 1, x < width - 1), (at - width, y > 0), (at + width, y < height - 1)):
                if inside and left[near]:
                    left[near] = 0
                    patch.append(near)

        yield patch, border


def silhouette(painting):
    """The painting's pixels and where the thing is. The backdrop is light and colourless but often fades towards
    its edges, so it is not one colour: it is all such pixels that the border flows into, which the dark outline
    stops, and any large flat patch of it shut inside, as between the posts of a shrine."""
    pixels = np.asarray(painting.convert("RGB"), dtype=float)
    lab = oklab(pixels)
    light, chroma = lab[..., 0], np.hypot(lab[..., 1], lab[..., 2])
    # The last term is the soft grey shadow the model sometimes lays under a thing despite being told not to.
    plain = ((light > 0.70) & (chroma < 0.035)) | ((light > 0.86) & (chroma < 0.06)) | ((light > 0.55) & (chroma < 0.014))
    outside = np.zeros(plain.shape, dtype=bool)
    shut_in = []

    for patch, touches_border in regions(plain):
        if touches_border:
            outside.flat[patch] = True
        elif len(patch) > plain.size * 0.001:
            shut_in.append(patch)

    flat_pixels = pixels.reshape(-1, 3)
    backdrop = np.median(pixels[outside], axis=0)

    for patch in shut_in:
        colour = flat_pixels[patch]

        # A pale wall can be as flat and as light, but it has colour in it and the backdrop has hardly any.
        grey = chroma.flat[patch].mean() < 0.02

        if grey and colour.std(axis=0).mean() < 14 and np.abs(colour.mean(axis=0) - backdrop).mean() < 12:
            outside.flat[patch] = True

    return pixels, ~outside


def medoid(large, grid):
    """One pixel for each cell: the most typical colour in it, never a blend of two."""
    pixels = np.asarray(large.convert("RGB"), dtype=np.float32)
    cells = pixels.reshape(grid, ZOOM, grid, ZOOM, 3).swapaxes(1, 2).reshape(grid * grid, ZOOM * ZOOM, 3)
    chosen = np.empty((len(cells), 3), np.float32)

    for start in range(0, len(cells), 512):
        some = cells[start : start + 512]
        distance = np.sqrt(((some[:, :, None] - some[:, None]) ** 2).sum(-1)).sum(-1)
        chosen[start : start + 512] = some[np.arange(len(some)), distance.argmin(1)]

    return Image.fromarray(chosen.reshape(grid, grid, 3).astype(np.uint8))


def shadow(grid):
    """The same soft contact shadow under everything: a rounded strip as wide as what touches the ground."""
    solid = [(x, y) for y, row in enumerate(grid) for x, key in enumerate(row) if key not in EMPTY]
    floor = max(y for _, y in solid)
    foot = [x for x, y in solid if y >= floor - 4]
    left, right = min(foot), max(foot)

    for dy, wider in ((-2, 1), (-1, 2), (0, 2), (1, 1), (2, -2)):
        for x in range(left - wider, right + wider + 1):
            if 0 <= x < len(grid[0]) and grid[floor + dy][x] == ".":
                grid[floor + dy][x] = SHADOW

    return floor, (left + right + 1) // 2


def colours():
    game = palette()
    extra = json.loads(PALETTE.read_text())

    return {**game, **{key: tuple(int(value[i : i + 2], 16) for i in (0, 2, 4)) for key, value in extra.items()}}


def finish(small, covered, grid, shared):
    """Cuts the redrawn picture out and gives it the finish every sprite has. The shape is the painting's own,
    which is exact; only where the redrawing drew a rim pixel as backdrop is that pixel left out."""
    pixels = np.asarray(small.convert("RGB"), dtype=float)
    painted = np.asarray(covered.resize((grid, grid), Image.BOX)) >= 128
    inner = np.asarray(Image.fromarray(painted).convert("L").filter(ImageFilter.MinFilter(3))) > 0
    backdrop = np.median(np.concatenate([pixels[0], pixels[-1], pixels[:, 0], pixels[:, -1]]), axis=0)
    mask = painted & ~(~inner & (np.abs(pixels - backdrop).mean(axis=-1) < 14))
    keys = list(shared)
    table = oklab([shared[key] for key in keys])
    nearest = ((oklab(pixels)[:, :, None] - table[None, None]) ** 2).sum(-1).argmin(-1)
    rows = [[keys[nearest[y, x]] if mask[y, x] else "." for x in range(grid)] for y in range(grid)]

    despeckle(rows, shared)
    prune(rows)
    edge(rows, shared, "k")
    floor, middle = shadow(rows)

    return rows, floor, middle


def make(name, shared, again):
    canvas, covered, grid = placed(name)
    folder = WORK / "lattice"
    large = folder / f"{name}.png"
    source = folder / f"{name}-in.png"

    folder.mkdir(parents=True, exist_ok=True)

    if again or not large.exists():
        canvas.save(source)
        run([source], f"Convert this exact image into authentic hand-drawn {grid}px pixel art.", 1, large,
            size=canvas.size, lora="xpixel-bfl")

    rows, floor, middle = finish(medoid(Image.open(large), grid), covered, grid, shared)
    sprite = picture(["".join(row) for row in rows], shared)
    left, top, right, bottom = sprite.getbbox()
    (OUT / "structures").mkdir(parents=True, exist_ok=True)
    sprite.crop((left, top, right, bottom)).save(OUT / "structures" / f"{name}.png", optimize=True)

    # The anchor is the sprite pixel that stands on the middle of the footprint's near edge.
    entry = {"width": right - left, "height": bottom - top, "anchor": [middle - left, floor + 4 - top]}
    kind, view = name.rsplit("_", 1)

    if view == "s" and kind in DOORS:
        entry["door"] = DOORS[kind]

    loose = sum(1 for _ in pieces(rows)) - 1

    if loose:
        print(f"{name}: {loose} loose piece(s)")

    return entry


def gather_palette():
    from build import gather

    sources = sorted((WORK / "drawn").glob("*.png"))
    extra = gather(sources, palette(), count=64, keys=[chr(0x100 + i) for i in range(64)])

    PALETTE.write_text(json.dumps(extra, indent=4) + "\n")


def review(ground_path, out, kinds):
    manifest = json.loads((OUT / "structures.json").read_text())
    entries = structures()
    ground = Image.open(ground_path).convert("RGBA")
    cell_w, cell_h, zoom = 104, 104, 4
    kinds = [kind for kind in kinds or entries if f"{kind}_s" in manifest]
    sheet = Image.new("RGBA", (cell_w * 3, cell_h * len(kinds)))

    for x in range(0, sheet.width, ground.width):
        for y in range(0, sheet.height, ground.height):
            sheet.paste(ground, (x, y))

    outlines, ticks = Image.new("RGBA", sheet.size), Image.new("RGBA", sheet.size)
    pen, tick = ImageDraw.Draw(outlines), ImageDraw.Draw(ticks)
    sprites = Image.new("RGBA", sheet.size)

    for row, kind in enumerate(kinds):
        for column, view in enumerate("snw"):
            name = f"{kind}_{view}"

            if name not in manifest:
                continue

            across, deep = footprint(entries[kind], view)
            base_x, base_y = column * cell_w + cell_w // 2, row * cell_h + cell_h - 8
            left = base_x - across * TILE // 2
            pen.rectangle((left, base_y - deep * TILE, left + across * TILE - 1, base_y - 1), outline=(255, 255, 255, 90))
            sprite = Image.open(OUT / "structures" / f"{name}.png").convert("RGBA")
            anchor = manifest[name]["anchor"]
            sprites.alpha_composite(sprite, (base_x - anchor[0], base_y - anchor[1]))
            door = DOORS.get(kind)

            if door is not None and view == "s":
                tick.rectangle((base_x + door - 1, base_y + 1, base_x + door + 1, base_y + 4), fill=(255, 230, 60, 255))

            if door is not None and view == "w":
                middle = base_y - deep * TILE // 2
                tick.rectangle((left - 5, middle - 1, left - 2, middle + 1), fill=(255, 230, 60, 255))

    # Footprints lie under the sprites, door marks over them.
    for layer in (outlines, sprites, ticks):
        sheet.alpha_composite(layer)

    large = sheet.resize((sheet.width * zoom, sheet.height * zoom), Image.NEAREST)
    labels = ImageDraw.Draw(large)

    for row, kind in enumerate(kinds):
        labels.text((8, row * cell_h * zoom + 6), kind, fill=(20, 12, 24, 255), font_size=26)

    large.convert("RGB").save(out)


def doorstep(across, door):
    """Which tile of the near edge a door `door` pixels right of the middle opens onto."""
    return (across * TILE // 2 + door) // TILE


def check():
    manifest = json.loads((OUT / "structures.json").read_text())
    faults = []

    for kind, entry in structures().items():
        for view in entry["views"]:
            name = f"{kind}_{view}"
            file = OUT / "structures" / f"{name}.png"

            if name not in manifest or not file.exists():
                faults.append(f"{name}: missing")
                continue

            sprite = Image.open(file).convert("RGBA")

            if list(sprite.size) != [manifest[name]["width"], manifest[name]["height"]]:
                faults.append(f"{name}: size differs from the list")

            solid = np.asarray(sprite)[..., 3] == 255

            if sum(len(patch) > 0 for patch, _ in regions(np.pad(spread(solid), 1))) != 1:
                faults.append(f"{name}: loose pixels")

        ruled = entry["door"]

        if ruled is not None and doorstep(entry["footprint"][0], ruled) != doorstep(entry["footprint"][0], DOORS[kind]):
            faults.append(f"{kind}: the door has left its doorstep tile")

    for fault in faults:
        print(fault)

    if faults:
        raise SystemExit(1)

    print(f"{len(manifest)} sprites checked")


def spread(solid):
    """Doubles the picture and grows it a pixel, so that pixels touching only at a corner count as joined."""
    large = np.repeat(np.repeat(solid, 2, axis=0), 2, axis=1)
    grown = large.copy()
    grown[1:] |= large[:-1]
    grown[:, 1:] |= large[:, :-1]

    return grown


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["palette", "make", "review", "check"])
    parser.add_argument("rest", nargs="*")
    parser.add_argument("--again", action="store_true")
    options = parser.parse_args()

    if options.command == "check":
        check()
    elif options.command == "palette":
        gather_palette()
    elif options.command == "review":
        review(options.rest[0], options.rest[1], options.rest[2:])
    else:
        path = OUT / "structures.json"
        manifest = json.loads(path.read_text()) if path.exists() else {}
        shared = colours()

        # Fronts first: the sides take their height from them.
        every = sorted((p.stem for p in (WORK / "drawn").glob("*.png")), key=lambda name: (not name.endswith("_s"), name))

        for name in options.rest or every:
            manifest[name] = make(name, shared, options.again)
            OUT.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(dict(sorted(manifest.items())), indent=4) + "\n")


if __name__ == "__main__":
    main()
