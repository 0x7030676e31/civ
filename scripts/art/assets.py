"""Paints the structures with the local image model.

    CIV_ARTGEN=<folder> python3 -I scripts/art/assets.py [id_view ...] [--seed N]

A view is "s" (front), "n" (back) or "w" (side; east is its mirror). With no names, everything not yet
painted is painted. Fronts come first, since backs are made from them. Pictures go to work/assets/drawn and
sprites.py turns them into sprites.

work/massing/structures.json (from massing.ts) says which views each structure has and how it is shaped.

The seed of each painting is recorded in scripts/art/seeds.json. The instructions were refined as the set was
made, so painting a view again gives a near relative rather than the same picture: the committed sprites are
the record. The three approved designs are repainted from the owner's samples in work/batch/drawn-rich.
"""

import argparse
import json
import os
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageOps

sys.path.insert(0, str(Path(__file__).parent))

from catalogue import APPROVED, BUILDINGS, THINGS  # noqa: E402
from generate import run  # noqa: E402

ART = Path(os.environ["CIV_ARTGEN"])
WORK = ART / "work/assets"
SEEDS = Path(__file__).parent / "seeds.json"

LOOK = (
    "Hand painted art for a cozy village building game: thick dark plum outlines, warm muted colours, soft light "
    "from the upper left, weathering. Large chunky details that stay readable when shrunk to sixty pixels. No "
    "writing and no letters anywhere."
)
COPY = (
    "Redraw this exact building, the same in every detail, with thick dark plum outlines, on a perfectly plain flat "
    "light grey backdrop with no ground and no cast shadow."
)
BUILT = " Chunky roof layers with deep eaves and their shadow, individual stones and beams, warm glow in the openings."
ELEVATION = " Flat elevation drawing, seen perfectly straight on, no angle, no perspective, only one wall visible."
FROM_ABOVE = " Seen straight from the front and a little from above, no angle to either side."
ONE_FACE = " Only one flat face of it: no second wall, no corner turned towards us."
NO_WAY_IN = "This has no entrance and no opening to walk through at all."
ALONE = (
    " Only this one thing, centred on a perfectly plain flat light grey backdrop, with no ground, no ground patch "
    "and no cast shadow."
)


def structures():
    return {entry["id"]: entry for entry in json.loads((ART / "work/massing/structures.json").read_text())}


def proportion(kind, view):
    """The shape of the painted sprite in words, which is all the model takes."""
    size = structures()[kind]["views"][view]
    ratio = size["width"] / size["height"]

    for limit, words in (
        (0.6, "much taller than it is wide"),
        (0.85, "taller than it is wide"),
        (1.15, "about as tall as it is wide, compact"),
        (1.5, "only a little wider than it is tall, compact"),
    ):
        if ratio < limit:
            return f" It is {words}."

    return " It is clearly wider than it is tall."


def words(kind, view):
    """The whole instruction for a front or a side."""
    if view == "n":
        return f"{BUILDINGS[kind]['back']}. " + LOOK + BUILT + ELEVATION + ALONE + proportion(kind, view)

    if kind in BUILDINGS:
        one = BUILDINGS[kind]
        spoken = kind.replace("-", " ")

        if view == "s":
            text = (
                f"A game building: {one['what']}. Built of {one['made']}. The way in is {one['entrance']}, clearly "
                "visible, with nothing standing or lying in front of it. "
            )
        else:
            text = (
                f"The side wall of a {spoken}, with no door, no steps and no opening a person could walk through, "
                f"built of {one['made']}, with {one['side']}. "
            ) + ONE_FACE.lstrip() + " "

        built = "" if one.get("open") else BUILT

        return text + LOOK + built + ELEVATION + ALONE + proportion(kind, view)

    one = THINGS[kind]
    text = one["front"] if view == "s" else one["side"]
    seen = FROM_ABOVE if one.get("flat") else ELEVATION

    return f"A game object: {text}. " + LOOK + seen + ALONE + proportion(kind, view)


def paint(name, seed):
    kind, view = name.rsplit("_", 1)
    folder = WORK / "drawn"
    out = folder / f"{name}.png"

    folder.mkdir(parents=True, exist_ok=True)

    if name in APPROVED and seed is None:
        run([ART / "work/batch/drawn-rich" / f"{APPROVED[name]}.png"], COPY, 1, out, model="flux3")

        return "approved"

    seed = 1 if seed is None else seed

    one = BUILDINGS.get(kind) or THINGS[kind]

    if view != "n" or "back" in one:
        size = one.get("side_canvas", (768, 768)) if view == "w" else (768, 768)
        run([], words(kind, view), seed, out, size=size, model="flux3")

        return seed

    mirrored = WORK / f"{kind}-mirrored.png"
    ImageOps.mirror(Image.open(folder / f"{kind}_s.png").convert("RGB")).save(mirrored)
    wall = one["wall"]

    if wall:
        model = one.get("walled_by", "flux3")
        run([mirrored], f"{NO_WAY_IN} {wall} Keep everything else exactly the same.", seed, out, model=model)
    else:
        shutil.copy(mirrored, out)

    return seed


def every_view():
    """All views there are, fronts first."""
    names = [f"{kind}_{view}" for kind, entry in structures().items() for view in entry["views"]]

    return sorted(names, key=lambda name: (not name.endswith("_s"), name))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("names", nargs="*")
    parser.add_argument("--seed", type=int)
    options = parser.parse_args()
    names = options.names or [name for name in every_view() if not (WORK / "drawn" / f"{name}.png").exists()]

    for name in names:
        used = paint(name, options.seed)
        seeds = json.loads(SEEDS.read_text()) if SEEDS.exists() else {}
        seeds[name] = used
        SEEDS.write_text(json.dumps(dict(sorted(seeds.items())), indent=4) + "\n")


if __name__ == "__main__":
    main()
