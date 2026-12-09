"""Makes the villagers' layers: renders them and puts eyes on, a pixel at a time.

    python3 -I scripts/art/people3d/paint.py [layer ...]     (needs Blender and Pillow)

A sheet is a layer: along a row its animations, down it the three views, and for body and clothes those again for
each way of holding something. See render.py for what a pixel holds.
"""

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from layout import ANIMATIONS, CELL, GRIPPED, GRIPS, HELD, LAYERS, VIEWS  # noqa: E402

OUT = HERE.parents[2] / "assets/sprites/people"
# Materials past the ones that are rendered: what only a brush puts on.
EYE, CHEEK = 11 * 4 + 1, 12 * 4 + 1
SKIN_SHADES = range(1, 5)


def dab(image, x, y, code):
    """A pixel of the face, only ever on skin, as near as the skin it is on."""
    if 0 <= x < image.width and 0 <= y < image.height:
        red, near, _, alpha = image.getpixel((x, y))

        if alpha and red in SKIN_SHADES:
            image.putpixel((x, y), (code, near, 0, 255))


def face(image, marks, view):
    for i, (x, y) in enumerate(marks["eyes"]):
        x, y = int(x), int(y)

        if marks["blink"]:
            dab(image, x, y + 1, EYE)
        else:
            dab(image, x, y, EYE)
            dab(image, x, y + 1, EYE)

        # A touch of colour on the cheek, outward of the eye.
        outward = -1 if view == "down" and i == 0 else 1 if view == "down" else -1
        dab(image, x + outward, y + 2, CHEEK)


def main():
    wanted = sys.argv[1:] or list(LAYERS)
    blender = shutil.which("blender")

    if not blender:
        raise SystemExit("Blender is needed")

    folder = Path(tempfile.mkdtemp(prefix="civ-people-"))
    command = [blender, "-b", "--factory-startup", "-P", str(HERE / "render.py"), "--", str(folder), *wanted]
    done = subprocess.run(command, capture_output=True, text=True)

    if done.returncode or not (folder / "eyes.json").exists():
        raise SystemExit(done.stdout[-3000:] + done.stderr[-3000:])

    eyes = json.loads((folder / "eyes.json").read_text())
    columns = sum(count for _, count in ANIMATIONS)
    OUT.mkdir(parents=True, exist_ok=True)

    for layer in wanted:
        grips = GRIPS if layer in GRIPPED else (HELD[layer][0] if layer in HELD else "empty",)
        sheet = Image.new("RGBA", (columns * CELL[0], len(grips) * len(VIEWS) * CELL[1]))

        for g, grip in enumerate(grips):
            for v, view in enumerate(VIEWS):
                for column in range(columns):
                    file = folder / f"{layer}-{grip}-{view}-{column}.png"

                    # Work is rendered once, and every way of holding shares it.
                    if not file.exists():
                        file = folder / f"{layer}-{grips[0]}-{view}-{column}.png"

                    if not file.exists():
                        continue

                    image = Image.open(file).convert("RGBA")
                    pixels = [
                        (red, near, 0, 255) if alpha > 127 else (0, 0, 0, 0) for red, near, _, alpha in image.getdata()
                    ]
                    image.putdata(pixels)

                    if layer == "body":
                        face(image, eyes[f"{grip}-{view}-{column}"], view)

                    sheet.paste(image, (column * CELL[0], (g * len(VIEWS) + v) * CELL[1]))

        sheet.save(OUT / f"{layer}.png", optimize=True)
        print(f"{layer}: {sheet.width}x{sheet.height}")

    shutil.rmtree(folder)


main()
