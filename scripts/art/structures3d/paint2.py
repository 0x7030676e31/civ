"""Makes the painted structures: renders them (render2.py), paints every surface a pixel at a time (textures.py), puts
soft shadow under eaves, bushes about the foot, an outline and the shadow on the ground, and writes a sheet each.

    python3 -I scripts/art/structures3d/paint2.py <out folder> [name ...]     (needs Blender and Pillow)
"""

import json
import math
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from models2 import MODELS  # noqa: E402
from textures import KINDS, hash2, level_of  # noqa: E402

PLUM = (0x33, 0x19, 0x2F, 255)
SHADOW = (0x33, 0x19, 0x2F, 70)
FACINGS = "snwe"
WALLS = {"plaster", "plank", "stone", "timber", "glass", "brick"}
GREENS = ((0x1e, 0x3c, 0x2a), (0x2e, 0x5e, 0x36), (0x48, 0x84, 0x42), (0x72, 0xae, 0x52), (0xa0, 0xd0, 0x70))
FLOWERS = ((0xf2, 0x9a, 0xa6), (0xfc, 0xe8, 0xd8), (0xfc, 0xd0, 0x58))


def painted(folder, name, letter, materials, size):
    first = Image.open(folder / f"{name}-{letter}-0.png").convert("RGBA")
    second = Image.open(folder / f"{name}-{letter}-1.png").convert("RGBA")
    width, height = size
    out = Image.new("RGBA", size)
    ids = [[0] * width for _ in range(height)]

    for y in range(height):
        for x in range(width):
            red, green, blue, alpha = first.getpixel((x, y))

            if alpha < 128:
                continue

            ids[y][x] = red
            material = materials.get(red)

            if not material:
                continue

            level = level_of(green / 255.0, x, y)
            kind = KINDS[material["kind"]]
            colour = kind(material["tones"], level, blue, second.getpixel((x, y))[0], x, y)
            out.putpixel((x, y), tuple(colour[:3]) + (255,))

    # Under the eaves: wall below roof is in shade for a few rows, the nearest the darkest.
    kinds = {i: m["kind"] for i, m in materials.items()}

    for y in range(height):
        for x in range(width):
            if out.getpixel((x, y))[3] == 0 or kinds.get(ids[y][x]) not in WALLS:
                continue

            for rise in (1, 2, 3):
                if y - rise >= 0 and kinds.get(ids[y - rise][x]) == "tile":
                    r, g, b, _ = out.getpixel((x, y))
                    dark = 0.62 + 0.1 * rise
                    out.putpixel((x, y), (int(r * dark), int(g * dark), int(b * dark), 255))
                    break

    if __import__("os").environ.get("LIGHTS"):
        from collections import Counter

        seen = {}
        for y in range(height):
            for x in range(width):
                if ids[y][x]:
                    seen.setdefault(materials[ids[y][x]]["kind"], Counter())[round(first.getpixel((x, y))[1] / 255, 2)] += 1
        for kind, counts in seen.items():
            print(letter, kind, counts.most_common(4))

    return out


def bush(image, cx, cy, rx, ry, seed):
    """A rounded bush: three greens lit from the upper left, flecks of blossom, and a dark rim all round."""
    draw = image.load()

    for y in range(int(cy - ry - 2), int(cy + ry + 3)):
        for x in range(int(cx - rx - 2), int(cx + rx + 3)):
            if not (0 <= x < image.width and 0 <= y < image.height):
                continue

            dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
            away = math.hypot(dx, dy)
            ragged = away + (hash2(x // 2, y // 2, seed) - 0.5) * 0.25

            if ragged > 1.0:
                if ragged <= 1.2:
                    draw[x, y] = (0x1c, 0x2c, 0x24, 255)
                continue

            lit = 0.5 - (dx * 0.5 + dy * 0.7) * 0.5 + (hash2(x, y, seed + 1) - 0.5) * 0.35
            colour = GREENS[max(0, min(4, int(lit * 4.2)))]

            if hash2(x, y, seed + 2) > 0.955:
                colour = FLOWERS[int(hash2(x, y, seed + 3) * 3) % 3]

            draw[x, y] = colour + (255,)


def outlined(image):
    out = image.copy()

    def solid(x, y):
        return 0 <= x < image.width and 0 <= y < image.height and image.getpixel((x, y))[3] > 127

    for y in range(image.height):
        for x in range(image.width):
            if not solid(x, y) and any(solid(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out.putpixel((x, y), PLUM)

    return out


def main():
    destination = Path(sys.argv[1])
    wanted = sys.argv[2:] or list(MODELS)
    folder = Path(tempfile.mkdtemp(prefix="civ-structures-"))
    blender = shutil.which("blender")
    command = [blender, "-b", "--factory-startup", "-P", str(HERE / "render2.py"), "--", str(folder), *wanted]
    done = subprocess.run(command, capture_output=True, text=True)

    if done.returncode or not (folder / "grounds.json").exists():
        raise SystemExit(done.stdout[-3000:] + done.stderr[-3000:])

    grounds = json.loads((folder / "grounds.json").read_text())
    materials = {m["id"]: m for m in json.loads((folder / "materials.json").read_text())}

    for m in materials.values():
        m["tones"] = [tuple(int(code[i : i + 2], 16) for i in (0, 2, 4)) for code in m["tones"]]

    for name in wanted:
        size = MODELS[name][5]
        sheet = Image.new("RGBA", (size[0] * 4, size[1]))

        for column, letter in enumerate(FACINGS):
            image = painted(folder, name, letter, materials, size)
            ground = grounds[f"{name}-{letter}"]
            cx, cy = ground["centre"]
            rx, ry = abs(ground["reach_x"]), abs(ground["reach_y"])

            # Bushes about the foot, in front of its near corners, and a smaller one at the far side.
            near = cy + ry
            for side, scale, seed in ((-1, 1.0, 1), (1, 0.9, 2)):
                bush(image, cx + side * (rx * 0.95), near - 1, 5.6 * scale + 1, 4.2 * scale, seed + hash(letter) % 5)

            shadow = Image.new("RGBA", size)
            ImageDraw.Draw(shadow).ellipse((cx - rx + 2, cy - ry + 1, cx + rx + 2, cy + ry + 3), fill=SHADOW)
            shadow.alpha_composite(outlined(image))
            sheet.paste(shadow, (column * size[0], 0))

        sheet.save(destination / f"{name}.png", optimize=True)
        print(f"{name}: {size[0]}x{size[1]} x4")

    shutil.rmtree(folder)


main()
