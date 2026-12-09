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

SPRITES = HERE.parents[2] / "assets/sprites"
# The specks that drift up from each anomaly.
MOTES = {
    "leak": (0xFF, 0x90, 0xD4), "blight": (0xBC, 0xC0, 0x78), "embers": (0xFC, 0xC8, 0x44), "timepocket": (0xF2, 0xFC, 0xFF),
    "bloom": (0xFC, 0xDC, 0x74), "hollow": (0xBC, 0x6C, 0xD6), "echo": (0x9C, 0xE0, 0xDC),
}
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
HALF = {
    "deer": 15, "reindeer": 15, "wolf": 14, "boar": 14, "sheep": 11, "hare": 8, "snowfox": 11, "polarbear": 18,
    "mammoth": 22, "chicken": 6, "mossback": 22, "pineridge": 22, "oldoak": 22, "burntip": 15, "wisp": 15,
    "lanternfruit": 15, "fish": 0, "shark": 0, "whale": 0, "bird": 0, "swim_fish": 0, "swim_shark": 0,
    "swim_whale": 0,
}
WISP = ((0xBE, 0xF0, 0xFF, 255), (0x6E, 0xB4, 0xE6, 255))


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
    eyes = {0: marks.get("eyes", [])[:1], 90: marks.get("eyes", []), -90: []}[azimuth]

    for x, y in eyes:
        x, y = int(x), int(y)

        if shut:
            dab(image, x, y + 1, EYE)
            dab(image, x - 1, y + 1, EYE)
        else:
            dab(image, x, y, LIT if marked else EYE)
            dab(image, x, y + 1, EYE)

            if not marked and not SPECIES[species].get("water"):
                dab(image, x, y - 1, GLINT if species != "sheep" else (0xCF, 0xC2, 0xBA, 255))

    if azimuth != -90 and "nose" in marks:
        x, y = (int(v) for v in marks["nose"])

        # The nose tip sticks out past the shape: step back onto it.
        while x > 0 and not solid(image, x, min(y, image.height - 1)) and azimuth == 0:
            x -= 1

        dab(image, x, y, NOSE)
        dab(image, x, y + 1, NOSE)

        if azimuth == 90:
            dab(image, x - 1, y, NOSE)

    if azimuth == 0 and not shut and species not in ("boar", "chicken", "mammoth") and "ear" in marks:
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


def wisps(image, marks):
    """Cold loose lights, drawn over the outline: they are no part of the beast."""
    for x, y in marks.get("wisps", []):
        x, y = int(x), int(y)

        for dx, dy, tone in ((0, 0, 0), (1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1)):
            if 0 < x + dx < image.width - 1 and 0 < y + dy < image.height - 1:
                image.putpixel((x + dx, y + dy), WISP[tone])


def sunk(image, marks, ground):
    """What is under the surface is not seen: everything below the waterline goes, before the outline is drawn."""
    if marks["pose"] in ("blow", "fin"):
        for y in range(ground + 1, image.height):
            for x in range(image.width):
                image.putpixel((x, y), (0, 0, 0, 0))


def foam(image, marks):
    """White water along the line, drawn over the outline."""
    for i, (x, y) in enumerate(marks.get("foam", [])):
        x, y = int(x), int(y)

        for dx in (0, 1):
            if 0 < x + dx < image.width - 1 and 0 <= y < image.height:
                image.putpixel((x + dx, y), (0xE8, 0xF6, 0xF8, 230 if i % 2 else 170))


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

    measures = SPECIES[species]
    sunk(image, marks, measures["ground"])
    face(image, marks, species, marked or SPECIES[species].get("great", False))
    image = outlined(image)
    wisps(image, marks)
    foam(image, marks)

    for x, y in marks.get("motes", []):
        x, y = int(x), int(y)

        if 0 < x < image.width - 1 and 0 < y < image.height - 1:
            image.putpixel((x, y), MOTES[measures["heart"]] + (255,))
    ground = SPECIES[species]["ground"]
    wide = HALF.get(species, 20 if measures.get("heart") else 4 if measures.get("sprout") else 0)
    half = wide if marks["azimuth"] == 0 else wide * 0.6
    under = Image.new("RGBA", image.size)

    if half:
        box = (image.width / 2 - half, ground - 1.5, image.width / 2 + half, ground + 2.5)
        ImageDraw.Draw(under).ellipse(box, fill=SHADOW)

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

        files = [(False, f"{species}.png")]

        # Chaos leaves chickens be, and the great beasts are what it has already made of an animal.
        if species != "chicken" and not SPECIES[species].get("great") and not SPECIES[species].get("water"):
            files.append((True, f"marked_{species}.png"))

        for marked, file in files:
            sheet = Image.new("RGBA", (width * len(poses), height))

            for index, marks in enumerate(poses):
                sheet.paste(frame(folder, species, index, marks, marked), (index * width, 0))

            folder_of = SPRITES / SPECIES[species].get("folder", "animals")
            sheet.save(folder_of / file, optimize=True)

        print(f"{species}: {width}x{height}, {len(poses)} frames")

    shutil.rmtree(folder)


main()
