// The web game's animals for the Rust game: a sheet for each species with one row of frames (walk, idle, sleep,
// the body and the bones), all facing right, standing on the foot of the cell. The same for each species as chaos
// marks it and for each of the great beasts, and the things the great beasts leave behind.
// Usage: bun scripts/art/animals.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { BREEDS, BREED_IDS, type GrowthKind } from "../../src/game/greatBeasts";
import { growthGrid } from "../../src/render/art/greatBeasts";
import { buildLookup, gridToRgba, type KeyGrid } from "../../src/render/pixels";
import { getSpriteDef } from "../../src/render/sprites";
import { encodePng } from "../png";

const OUT = join(import.meta.dirname, "../../assets/sprites/animals");
/** In the order `civ-render` reads them. */
const ANIMATIONS = ["walk", "idle", "sleep", "dead", "bones"];
const SPECIES = [
    "deer",
    "sheep",
    "boar",
    "wolf",
    "hare",
    "mammoth",
    "reindeer",
    "snowfox",
    "polarbear",
    "chicken",
];

function write(file: string, rows: KeyGrid[][]) {
    const { width, height } = rows[0]![0]!;
    const across = width * rows[0]!.length;
    const sheet = new Uint8Array(across * height * rows.length * 4);

    rows.forEach((frames, row) => {
        frames.forEach((grid, column) => {
            const rgba = gridToRgba(grid, buildLookup());

            for (let y = 0; y < height; y++) {
                const line = rgba.subarray(y * width * 4, (y + 1) * width * 4);

                sheet.set(line, ((row * height + y) * across + column * width) * 4);
            }
        });
    });

    writeFileSync(join(OUT, `${file}.png`), encodePng(sheet, across, height * rows.length));
    console.log(`${file}: ${width}x${height}, ${rows[0]!.length} across`);
}

function animal(file: string, species: string, variant?: string) {
    const animations = getSpriteDef(species).build(variant);

    write(file, [ANIMATIONS.flatMap((name) => animations[name]!)]);
}

/** These are painted in the round by `animals3d/paint.py` instead. */
const ROUND = ["deer", "reindeer", "wolf", "boar", "sheep"];

for (const species of SPECIES.filter((species) => !ROUND.includes(species))) {
    animal(species, species);

    // Chaos leaves the camp's chickens be.
    if (species !== "chicken") {
        animal(`marked_${species}`, species, "marked");
    }
}

for (const breed of BREED_IDS) {
    animal(breed, BREEDS[breed].species, breed);
}

/** In the order `civ-render` reads them: a row a kind, six looks of each. */
const GROWTHS: GrowthKind[] = ["moss", "pine", "fruit"];

/** A clear row above, so that the tip of a pine does not run into the picture over it. */
function roomed(grid: KeyGrid): KeyGrid {
    const pixels = new Uint8Array(grid.pixels.length + grid.width);

    pixels.set(grid.pixels, grid.width);

    return { ...grid, height: grid.height + 1, pixels };
}

write(
    "growths",
    GROWTHS.map((kind) => Array.from({ length: 6 }, (_, variant) => roomed(growthGrid(kind, variant)))),
);
