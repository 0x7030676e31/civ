"""Redraws a batch of sprites in the style of the old places, for the owner to look at.

    CIV_ARTGEN=<folder> python3 -I scripts/art/batch.py draw [name ...] [--seed N]
    CIV_ARTGEN=<folder> python3 -I scripts/art/batch.py sheets <ground.png> <out folder>

`draw` reads work/batch/ (made by batch.ts, with style.png) and writes drawn/ and keyed/ there.
`sheets` puts each redrawn sprite beside the painted one on game ground. Nothing is put into the game.
"""

import argparse
import json
import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parent))

from build import gather  # noqa: E402
from generate import run  # noqa: E402
from pixelate import palette, picture, pixelate  # noqa: E402

ART = Path(os.environ["CIV_ARTGEN"])
BATCH = ART / "work/batch"

SUBJECTS = {
    "campfire": "a great cooking fire: a ring of stones with burning logs and flames, and a pot hung over it",
    "hide-tent": "a stone age tent of stitched animal skins stretched over crossed poles, with no windows and no thatch, a dark open flap, a little fire and a hide drying on a frame beside it",
    "round-hut": "a round hut with plastered walls and a deep thatched straw roof, with a wooden door",
    "cottage": "a timber framed cottage with a red tiled roof, a stone chimney, two lit windows, a wooden door and a small garden",
    "storehouse": "a wooden storehouse with a plank roof and double doors, with crates and sacks beside it",
    "granary": "a raised wooden granary on stilts with a thatched roof, for storing grain",
    "smithy": "a bronze age smithy of stone and timber with a glowing forge, a chimney and an anvil",
    "workshop": "a long bronze age timber workshop with a brown wooden shingle roof, two stone chimneys, small wooden shuttered windows glowing warm from firelight (no glass, nothing blue), a plank door and timber stacked beside it",
    "windmill": "a round stone windmill with a cap roof and four cloth sails",
    "shrine": "a small stone shrine with a carved standing stone and a faint pink glowing offering",
    "temple": "a stone temple with columns, wide steps, a pediment and braziers of fire",
    "flux-altar": "a stone altar with a floating glowing pink crystal above it",
    "cairn": "a great stepped mound of dry stones with a passage into it and a beacon fire on top",
    "great-hall": "a long thatched great hall with crossed roof beams, banners, a porch and wide doors",
    "well": "a stone well with a small wooden roof, rope and bucket",
    "woodpile": "a neat stack of cut logs",
    "market-stall": "a market stall with a striped cloth awning and baskets of goods",
    "totem": "a carved wooden totem pole with a face, on a footing of stones",
    "crop-plot": "a small field of ripe golden wheat in furrows",
    "log-seat": "a bench made of a split log",
    "cook-pot": "a black cooking pot over a small fire",
    "lantern": "a wooden post carrying a lit lantern",
    "signpost": "a wooden signpost with two boards",
    "flux-jar": "a clay jar with a lid, holding something faintly glowing pink",
    "flux-vault": "a squat stone vault with a round window of glowing pink",
    "ward-stone": "a slim standing stone with a glowing pale blue rune",
    "cottage-n": "the back of a timber framed cottage with a red tiled roof, a stone chimney and two lit windows, with no door at all",
    "cottage-w": "the gable end of a timber framed cottage with a red tiled roof, a chimney and one window, with no door at all",
    "smithy-n": "the back of a bronze age smithy of stone and timber with a chimney, with no door at all",
    "smithy-w": "the side of a bronze age smithy of stone and timber with a glowing forge and a chimney, with no door",
    "oak": "a lush broadleaf tree with several rounded clumps of leaves and a sturdy trunk with roots",
    "pine": "a tall pine tree with layered drooping boughs",
    "palm": "a palm tree with long arching fronds and a ringed trunk",
    "cactus": "a tall ribbed green cactus with two arms",
    "bush": "a low bush of rounded leaf clumps dotted with red berries",
    "rock": "a weathered boulder with chipped facets and a little moss",
    "villager-walk": "a sprite sheet of one villager in a straw hat and green tunic carrying a basket, walking to the right",
    "deer-walk": "a sprite sheet of one deer with antlers walking to the right",
}

STYLE = (
    "Use image 2 only for its art style, not for what it shows. Soft hand shaded pixel art game sprite: rounded "
    "volume, warm muted natural colours, thin dark outline, large clear shapes that stay readable when shrunk "
    "very small."
)


# What a revamp may change and what it may not. Detail has to be large: the finished sprite is tiny.
BOLD = (
    "Image 1 is only a rough placeholder. Design it again with more charm and character, as a very low "
    "resolution pixel art game sprite in the art style of image 2: a few large chunky shapes, thick materials "
    "true to what the thing really is. Bright daylight, light "
    "warm colours, clear contrast between its parts. No fine texture, no tiny details, no dark muddy shading, "
    "nothing from an age after bronze. Keep from image 1: the overall width and height, where the entrance is, "
    "the things standing beside it, and a view straight from the front with no angle. Add no fire, window, door "
    "or opening that image 1 does not have, and nothing else around it. Image 2 is only for the style: copy none of the things in it. Plain flat light grey background, no "
    "ground, no ground patch, no shadow."
)


def prompt_for(item, bold=False):
    subject = SUBJECTS[item["name"]]

    if bold and item["group"] in ("building", "prop"):
        return f"Image 1 shows {subject}. {BOLD}"

    if "cells" in item:
        return (
            f"Redraw image 1, {subject}, in the art style of image 2. Keep every figure exactly where it is, with "
            f"the same pose, size and spacing, and the same character in each. {STYLE} Plain flat light grey "
            "background, no ground, no shadow."
        )

    if item["name"].endswith("-w"):
        return (
            f"Redraw image 1, {subject}, using only the roof tiles, stone, timber and colours of image 2. It is the "
            "narrow end of the building seen perfectly straight on, flat like an elevation drawing, with the "
            "triangle of the gable on top and no perspective, no angle and no second wall visible. Keep exactly "
            "the narrow shape, size and proportions of image 1: it is much narrower than image 2. Plain flat light "
            "grey background, no ground, no shadow."
        )

    if item["group"] == "facing":
        return (
            f"Image 2 shows the front of a building. Redraw image 1, {subject}, as that same building seen from "
            "another side: the same roof tiles, stone, timber, colours and level of detail as image 2. Keep exactly "
            "the layout, outline shape, size and proportions of image 1. Plain flat light grey background, no "
            "ground, no shadow."
        )

    if item["group"] == "plant":
        return (
            f"Redraw the plant in image 1, {subject}, in the art style of image 2, with much more depth and detail "
            f"than image 1, lit from the upper left. Keep the same height and width. {STYLE} Plain flat light grey "
            "background, no ground, no shadow."
        )

    return (
        f"Redraw the thing in image 1, {subject}, in the art style of image 2. Keep exactly the same layout, "
        f"outline shape, size, proportions and viewing direction as image 1. {STYLE} Nothing else is added. Plain "
        "flat light grey background, no ground, no ground patch, no shadow."
    )


# Things with pink in them: cutting out by a magenta twin would cut the pink away with it.
PINK = {"flux-altar", "flux-jar", "flux-vault", "shrine"}


def items():
    return json.loads((BATCH / "items.json").read_text())


def draw(names, seed, bold=False):
    suffix = "-bold" if bold else ""

    for folder in (f"drawn{suffix}", f"keyed{suffix}"):
        (BATCH / folder).mkdir(exist_ok=True)

    for item in items():
        name = item["name"]

        if names and name not in names:
            continue

        size = tuple(item["picture"])
        out = BATCH / f"drawn{suffix}" / f"{name}.png"

        # Other sides of a building follow its redrawn front, so that it stays one building.
        front = BATCH / f"drawn{suffix}" / f"{name.rsplit('-', 1)[0]}.png"
        sheet_of_style = BATCH / ("style-bold.png" if bold else "style.png")
        style = front if item["group"] == "facing" else sheet_of_style

        run([BATCH / "sketch" / f"{name}.png", style], prompt_for(item, bold), seed, out, size=size)
        run(
            [out],
            "Change only the background of image 1 to a solid, perfectly flat, pure magenta colour, with no "
            "shadow, glow or halo on it. Change nothing else.",
            seed,
            BATCH / f"keyed{suffix}" / f"{name}.png",
            size=size,
        )


def convert(item, colours, suffix=""):
    """The redrawn picture as sprite pictures at the painted sprite's own size, one per frame."""
    drawn = Image.open(BATCH / f"drawn{suffix}" / f"{item['name']}.png").convert("RGB")
    keyed = Image.open(BATCH / f"keyed{suffix}" / f"{item['name']}.png").convert("RGB")
    keyed = None if item["name"] in PINK else keyed
    width, height = item["width"], item["height"]
    left, top, right, bottom = item["box"]
    across, down = item.get("cells", (1, 1))
    scale = item["scale"]
    margin_x = (drawn.width - width * across * scale) // 2
    margin_y = (drawn.height - height * down * scale) // 2
    frames = []

    for row in range(down):
        for column in range(across):
            one, key = drawn, keyed

            if across * down > 1:
                x, y = margin_x + column * width * scale, margin_y + row * height * scale
                area = (x, y, x + width * scale, y + height * scale)
                one, key = drawn.crop(area), keyed.crop(area) if keyed else None

            rows = pixelate(
                one,
                colours,
                canvas=(width, height),
                room=(right - left, bottom - top),
                foot=bottom,
                middle=(left + right) / 2,
                key=key,
            )
            frames.append(picture(rows, colours))

    return frames


def enlarge(image, factor):
    return image.resize((image.width * factor, image.height * factor), Image.NEAREST)


def sheet(entries, ground, out, columns=4, zoom=4):
    """Each entry's pictures side by side on a patch of ground, under its name. An entry is (name, [pictures])."""
    most = max(len(pictures) for _, pictures in entries)
    slot = max(picture.width for _, pictures in entries for picture in pictures) + 4
    cell_w = slot * most + 6
    cell_h = max(picture.height for _, pictures in entries for picture in pictures) + 8
    rows = (len(entries) + columns - 1) // columns
    canvas = Image.new("RGBA", (cell_w * columns, cell_h * rows))

    for x in range(0, canvas.width, ground.width):
        for y in range(0, canvas.height, ground.height):
            canvas.paste(ground, (x, y))

    for index, (_, pictures) in enumerate(entries):
        x, y = (index % columns) * cell_w, (index // columns) * cell_h
        floor = y + cell_h - 3

        for place, one in enumerate(pictures):
            canvas.alpha_composite(one, (x + 3 + place * slot + (slot - one.width) // 2, floor - one.height))

    large = enlarge(canvas, zoom)
    pen = ImageDraw.Draw(large)

    for index, (name, _) in enumerate(entries):
        x, y = (index % columns) * cell_w * zoom, (index // columns) * cell_h * zoom

        pen.rectangle((x, y, x + cell_w * zoom - 1, y + cell_h * zoom - 1), outline=(60, 40, 60, 255), width=2)
        pen.text((x + 8, y + 6), name, fill=(25, 15, 25, 255), font_size=22)

    large.convert("RGB").save(out)
    print(out)


def has(item, suffix):
    return (BATCH / f"keyed{suffix}" / f"{item['name']}.png").exists()


def sheets(ground_path, out_folder):
    ground = Image.open(ground_path).convert("RGBA")
    out = Path(out_folder)
    done = items()
    game = palette()
    # One shared set of extra colours for the whole batch and the places, so that everything matches.
    sources = [
        BATCH / f"drawn{suffix}" / f"{item['name']}.png" for item in done for suffix in ("", "-bold") if has(item, suffix)
    ]
    sources += sorted((ART / "work/bare").glob("*.png"))
    extra = gather(sources, game, count=48, keys=[chr(0x100 + i) for i in range(48)])
    colours = {**game, **{k: tuple(int(v[i : i + 2], 16) for i in (0, 2, 4)) for k, v in extra.items()}}
    results = {}

    for item in done:
        painted = Image.open(BATCH / "painted" / f"{item['name']}.png").convert("RGBA")
        versions = {suffix: convert(item, colours, suffix) for suffix in ("", "-bold") if has(item, suffix)}
        results[item["name"]] = (item, painted, versions)

        for suffix, frames in versions.items():
            (BATCH / f"sprites{suffix}").mkdir(exist_ok=True)

            for index, frame in enumerate(frames):
                frame.save(BATCH / f"sprites{suffix}" / f"{item['name']}-{index}.png")

    def pictures(item, painted, versions):
        # Side and back views are only worth comparing with the revamp, which is the version made to match.
        shown = ["-bold"] if item["group"] == "facing" else list(versions)

        return [painted] + [versions[suffix][0] for suffix in shown if suffix in versions]

    for group, columns in (("building", 2), ("prop", 3), ("plant", 3), ("facing", 2)):
        entries = [(n, pictures(i, p, v)) for n, (i, p, v) in results.items() if i["group"] == group]

        if entries:
            sheet(entries, ground, out / f"batch-{group}.png", columns)

    for name, (item, painted, versions) in results.items():
        if item["group"] == "strip":
            across = item["cells"][0]
            redrawn = Image.new("RGBA", painted.size)

            for index, frame in enumerate(versions[""]):
                redrawn.alpha_composite(frame, ((index % across) * item["width"], (index // across) * item["height"]))

            both = Image.new("RGBA", (painted.width, painted.height * 2 + 4))
            both.alpha_composite(painted, (0, 0))
            both.alpha_composite(redrawn, (0, painted.height + 4))
            sheet([(name, [both])], ground, out / f"batch-{name}.png", columns=1, zoom=4)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["draw", "sheets"])
    parser.add_argument("rest", nargs="*")
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--bold", action="store_true", help="redesign freely, not only retexture")
    options = parser.parse_args()

    if options.command == "draw":
        draw(options.rest, options.seed, options.bold)
    else:
        sheets(*options.rest)


if __name__ == "__main__":
    main()
