"""Makes the structures: renders them in the round, outlines them and lays their shadows, and writes a sheet each.

    python3 -I scripts/art/structures3d/paint.py [name ...]     (needs Blender and Pillow)

A sheet is the four ways a thing can face side by side: south, north, west, east. The middle of the near edge of
the footprint is at the middle of every picture, four rows from the bottom.
"""

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from models import MODELS  # noqa: E402

OUT = HERE.parents[2] / "assets/sprites/buildings"
PLUM = (0x33, 0x19, 0x2F, 255)
SHADOW = (0x33, 0x19, 0x2F, 70)
FACINGS = "snwe"


def solid(image, x, y):
    return 0 <= x < image.width and 0 <= y < image.height and image.getpixel((x, y))[3] > 127


def outlined(image):
    out = image.copy()

    for y in range(image.height):
        for x in range(image.width):
            if not solid(image, x, y) and any(solid(image, x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out.putpixel((x, y), PLUM)

    return out


def shadowed(image, ground):
    """A soft patch over the ground the footprint covers, a little larger than the thing and shifted away from the light."""
    under = Image.new("RGBA", image.size)
    cx, cy = ground["centre"]
    rx, ry = abs(ground["reach_x"]) * 0.92, abs(ground["reach_y"]) * 0.8
    ImageDraw.Draw(under).ellipse((cx - rx + 2, cy - ry + 1, cx + rx + 2, cy + ry + 1), fill=SHADOW)
    under.alpha_composite(image)

    return under


def main():
    wanted = sys.argv[1:] or list(MODELS)
    folder = Path(tempfile.mkdtemp(prefix="civ-structures-"))
    blender = shutil.which("blender")

    if not blender:
        raise SystemExit("Blender is needed")

    command = [blender, "-b", "--factory-startup", "-P", str(HERE / "render.py"), "--", str(folder), *wanted]
    done = subprocess.run(command, capture_output=True, text=True)

    if done.returncode or not (folder / "grounds.json").exists():
        raise SystemExit(done.stdout[-3000:] + done.stderr[-3000:])

    grounds = json.loads((folder / "grounds.json").read_text())

    for name in wanted:
        width, height = MODELS[name][5]
        sheet = Image.new("RGBA", (width * len(FACINGS), height))

        for column, letter in enumerate(FACINGS):
            image = Image.open(folder / f"{name}-{letter}.png").convert("RGBA")
            image.putalpha(image.getchannel("A").point(lambda a: 255 if a > 127 else 0))
            sheet.paste(shadowed(outlined(image), grounds[f"{name}-{letter}"]), (column * width, 0))

        sheet.save(OUT / f"{name}.png", optimize=True)
        print(f"{name}: {width}x{height} x4")

    shutil.rmtree(folder)


main()
