"""Paints the animals that are made in the round: renders them, puts on faces and markings by hand, and writes their
sheets, plain and marked by chaos.

    python3 -I scripts/art/animals3d/paint.py [species ...]     (needs Blender and Pillow)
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
from species import SPECIES  # noqa: E402

OUT = HERE.parents[2] / "assets/sprites/animals"
PLUM = (0x33, 0x19, 0x2F, 255)
SHADOW = (0x33, 0x19, 0x2F, 70)
EYE = (0x24, 0x14, 0x20, 255)
GLINT = (0xF6, 0xE4, 0xC0, 255)
NOSE = (0x2C, 0x1B, 0x24, 255)
INNER = (0xC8, 0x86, 0x7C, 255)
SPOT = (0xEE, 0xD5, 0xAA, 255)
# What chaos does to an animal: a lit eye and dark veins.
LIT = (0xFF, 0x7A, 0xC8, 255)
VEIN = (0x6B, 0x2F, 0x6E, 255)
HALF = {"deer": 15, "reindeer": 15, "wolf": 14, "boar": 14, "sheep": 11}


def solid(image, x, y):
    return 0 <= x < image.width and 0 <= y < image.height and image.getpixel((x, y))[3] > 127


def dab(image, x, y, colour):
    """A pixel of detail, only ever on the animal."""
    if solid(image, x, y):
        image.putpixel((x, y), colour)


def face(image, marks, species, marked):
    """B's face and markings: an eye with a glint, a dark nose, the pink of an ear and pale spots."""
    azimuth, pose = marks["azimuth"], marks["pose"]
    shut = pose in ("sleep", "dead")

    for x, y in marks.get("spots", []):
        if azimuth == 0:
            dab(image, int(x), int(y), SPOT)

    if pose == "bones":
        x, y = (int(v) for v in marks["socket"])
        dab(image, x, y, NOSE)
        dab(image, x + 1, y, NOSE)
        return

    # From behind nothing of the face shows; coming, both eyes do.
    eyes = {0: marks["eyes"][:1], 90: marks["eyes"], -90: []}[azimuth]

    for x, y in eyes:
        x, y = int(x), int(y)

        if shut:
            dab(image, x, y + 1, EYE)
            dab(image, x - 1, y + 1, EYE)
        else:
            dab(image, x, y, LIT if marked else EYE)
            dab(image, x, y + 1, EYE)

            if not marked:
                dab(image, x, y - 1, GLINT if species != "sheep" else (0xCF, 0xC2, 0xBA, 255))

    if azimuth != -90:
        x, y = (int(v) for v in marks["nose"])

        # The nose tip sticks out past the shape: step back onto it.
        while x > 0 and not solid(image, x, y) and azimuth == 0:
            x -= 1

        dab(image, x, y, NOSE)
        dab(image, x, y + 1, NOSE)

        if azimuth == 90:
            dab(image, x - 1, y, NOSE)

    if azimuth == 0 and not shut and species != "boar":
        dab(image, *(int(v) for v in marks["ear"]), INNER)


def veins(image, seed):
    """Short crooked strokes of violet across the body, the same places on every frame of a pose."""
    box = image.getbbox()

    if not box:
        return

    width, height = box[2] - box[0], box[3] - box[1]

    for i in range(7):
        h = (seed * 2654435761 + i * 40503 + 12345) & 0xFFFFFFFF
        x = box[0] + (h >> 3) % max(width, 1)
        y = box[1] + height // 3 + (h >> 13) % max(height // 2, 1)

        for step in range(3):
            dab(image, x + step, y + ((h >> (17 + step)) & 1), VEIN)


def outlined(image):
    out = image.copy()

    for y in range(image.height):
        for x in range(image.width):
            if not solid(image, x, y) and any(solid(image, x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out.putpixel((x, y), PLUM)

    return out


def frame(folder, species, index, marks, marked):
    image = Image.open(folder / f"{species}-{index}.png").convert("RGBA")
    image.putalpha(image.getchannel("A").point(lambda a: 255 if a > 127 else 0))

    if marked and marks["pose"] != "bones":
        veins(image, sum(species.encode()))

    face(image, marks, species, marked)
    image = outlined(image)
    ground = SPECIES[species]["ground"]
    half = HALF[species] if marks["azimuth"] == 0 else HALF[species] * 0.6
    under = Image.new("RGBA", image.size)
    ImageDraw.Draw(under).ellipse((image.width / 2 - half, ground - 1.5, image.width / 2 + half, ground + 2.5), fill=SHADOW)
    under.alpha_composite(image)

    return under


def main():
    wanted = sys.argv[1:] or list(SPECIES)
    folder = Path(tempfile.mkdtemp(prefix="civ-animals-"))
    blender = shutil.which("blender")

    if not blender:
        raise SystemExit("Blender is needed")

    command = [blender, "-b", "--factory-startup", "-P", str(HERE / "render.py"), "--", str(folder), *wanted]
    done = subprocess.run(command, capture_output=True, text=True)

    if done.returncode or any(not (folder / f"{name}.json").exists() for name in wanted):
        raise SystemExit(done.stdout[-3000:] + done.stderr[-3000:])

    for species in wanted:
        poses = json.loads((folder / f"{species}.json").read_text())
        width, height = SPECIES[species]["size"]

        for marked, file in ((False, f"{species}.png"), (True, f"marked_{species}.png")):
            sheet = Image.new("RGBA", (width * len(poses), height))

            for index, marks in enumerate(poses):
                sheet.paste(frame(folder, species, index, marks, marked), (index * width, 0))

            sheet.save(OUT / file, optimize=True)

        print(f"{species}: {width}x{height}, {len(poses)} frames")

    shutil.rmtree(folder)


main()
