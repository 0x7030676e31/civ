"""Makes game sprites out of the pictures chosen for each old place.

    CIV_ARTGEN=<folder> python3 -I scripts/art/build.py choices.json [--install]

choices.json holds { "kind:look": "work/folder/picture.png" }. A few colours the game's palette lacks
are gathered from the pictures themselves. Without --install only work/offered.json is written, for
scene.ts to show; with it the sprites become src/content/placesDrawn.ts.
"""

import argparse
import json
import os
from pathlib import Path

import numpy as np
from PIL import Image

from pixelate import ROOT, cut_out, oklab, palette, pixelate

ART = Path(os.environ["CIV_ARTGEN"])
# Palette keys that are free for the colours of old places.
SPARE = "aAdCDIJLQSTxXZ90!#$%&*+=?@^~|:;<"


def open_pair(picture):
    """A chosen picture, and its twin on magenta where there is one."""
    key = ART / "work/keyed" / picture.name

    return Image.open(picture), Image.open(key) if key.exists() else None


def gather(pictures, known, count=len(SPARE), seed=1, keys=SPARE):
    """The colours most missed by the palette, found by clustering what the pictures are made of."""
    rng = np.random.default_rng(seed)
    samples = []

    for picture in pictures:
        pixels, mask = cut_out(*open_pair(picture))
        samples.append(pixels[::4, ::4][mask[::4, ::4]])

    samples = np.concatenate(samples)
    samples = samples[rng.choice(len(samples), min(len(samples), 20000), replace=False)]
    points = oklab(samples)
    fixed = oklab(list(known.values()))
    centres = points[rng.choice(len(points), count, replace=False)]

    # The game's own colours take part but never move, so new ones settle only where they are needed.
    for _ in range(30):
        every = np.concatenate([fixed, centres])
        nearest = ((points[:, None] - every[None]) ** 2).sum(axis=2).argmin(axis=1) - len(fixed)

        for index in range(count):
            mine = points[nearest == index]
            centres[index] = mine.mean(axis=0) if len(mine) else points[rng.integers(len(points))]

    chosen = [samples[((points - centre) ** 2).sum(axis=1).argmin()] for centre in centres]
    chosen.sort(key=lambda colour: oklab(colour)[0])

    return {key: "".join(f"{int(v):02x}" for v in colour) for key, colour in zip(keys, chosen)}


def install(extra, sprites):
    lines = [
        "/*",
        " * Old places redrawn by an image model from the painted ones, and fitted to the palette.",
        " * Made by scripts/art/build.py: do not edit by hand.",
        " */",
        "",
        "/** Colours only these sprites use, by palette key. */",
        "export const DRAWN_COLOURS = {",
        *[f'    {json.dumps(key)}: "#{value}",' for key, value in extra.items()],
        "} as const;",
        "",
        "/** Rows of palette keys, by kind of place and country. */",
        "export const DRAWN: Record<string, readonly string[]> = {",
    ]

    for name, rows in sprites.items():
        lines += [f'    "{name}": [', *[f'        "{row}",' for row in rows], "    ],"]

    lines += ["};", ""]
    (ROOT / "src/content/placesDrawn.ts").write_text("\n".join(lines))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("choices")
    parser.add_argument("--install", action="store_true")
    parser.add_argument("--plain", action="store_true", help="use only the game's own colours")
    options = parser.parse_args()
    choices = {name: ART / path for name, path in json.loads(Path(options.choices).read_text()).items()}
    # Colours already added for these sprites are not counted as the game's own.
    known = {key: colour for key, colour in palette().items() if key not in SPARE}
    extra = {} if options.plain else gather(list(choices.values()), known)
    colours = {**known, **{k: tuple(int(v[i : i + 2], 16) for i in (0, 2, 4)) for k, v in extra.items()}}
    sprites = {}

    for name, path in choices.items():
        image, key = open_pair(path)
        sprites[name] = pixelate(image, colours, key=key)
    offered = {name.split(":")[0]: rows for name, rows in sprites.items() if name.endswith(":temperate")}

    (ART / "work/offered.json").write_text(json.dumps({"extra": extra, "sprites": offered}))

    if options.install:
        install(extra, sprites)

    print(f"{len(sprites)} sprites, {len(extra)} added colours")


if __name__ == "__main__":
    main()
