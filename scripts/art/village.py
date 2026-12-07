"""A village made of the redrawn sprites, beside the same village painted, to judge them together.

    CIV_ARTGEN=<folder> python3 -I scripts/art/village.py <ground.png> <out.png>
"""

import json
import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ART = Path(os.environ["CIV_ARTGEN"])
BATCH = ART / "work/batch"

# What stands where: name, middle and foot, in art pixels. Drawn from the back of the picture to the front.
PLAN = [
    ("pine", 18, 62), ("oak", 44, 56), ("pine", 70, 66), ("oak", 270, 52), ("pine", 296, 62), ("palm", 322, 58),
    ("temple", 112, 82), ("windmill", 200, 90), ("great-hall", 380, 96),
    ("oak", 16, 118), ("storehouse", 62, 142), ("cottage", 138, 150), ("smithy", 262, 150), ("granary", 338, 156),
    ("pine", 404, 150), ("lantern", 190, 170), ("shrine", 222, 172),
    ("round-hut", 40, 214), ("hide-tent", 102, 222), ("campfire", 188, 226), ("log-seat", 188, 248),
    ("well", 254, 214), ("workshop", 330, 224), ("totem", 402, 226),
    ("woodpile", 30, 256), ("market-stall", 112, 268), ("crop-plot", 268, 272), ("crop-plot", 340, 272),
    ("bush", 404, 266), ("rock", 22, 300), ("bush", 64, 306), ("signpost", 150, 298), ("cook-pot", 222, 296),
    ("oak", 298, 322), ("cairn", 384, 326), ("rock", 436, 300),
]


def village(ground, sprite_of):
    canvas = ground.copy()

    for name, middle, foot in PLAN:
        sprite = sprite_of(name)

        if sprite is not None:
            canvas.alpha_composite(sprite, (max(0, middle - sprite.width // 2), max(0, foot - sprite.height + 3)))

    return canvas


def load(*folders_and_suffixes):
    """The first of the folders that has a picture of the thing."""

    def sprite(name):
        for folder, suffix in folders_and_suffixes:
            path = BATCH / folder / f"{name}{suffix}.png"

            if path.exists():
                return Image.open(path).convert("RGBA")

        return None

    return sprite


def main():
    ground = Image.open(sys.argv[1]).convert("RGBA")
    # Plants were only redrawn one way, so the revamped village borrows them.
    redrawn = village(ground, load(("sprites-bold", "-0"), ("sprites", "-0")))
    painted = village(ground, load(("painted", "")))
    zoom = 3
    gap = 10
    both = Image.new("RGB", (ground.width * zoom, ground.height * zoom * 2 + gap), (40, 25, 40))

    for index, (title, picture) in enumerate((("painted (now)", painted), ("revamped", redrawn))):
        large = picture.resize((ground.width * zoom, ground.height * zoom), Image.NEAREST).convert("RGB")
        pen = ImageDraw.Draw(large)

        pen.text((10, 8), title, fill=(25, 15, 25), font_size=26)
        both.paste(large, (0, index * (ground.height * zoom + gap)))

    both.save(sys.argv[2])
    print(sys.argv[2], len(json.loads((BATCH / "items.json").read_text())), "items")


if __name__ == "__main__":
    main()
