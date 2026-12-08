// The web game's vegetation as one sheet a season for the Rust game: a row for each kind, a cell for each
// variant, every plant standing on the same spot of its cell.
// Usage: bun scripts/art/plants.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { paintPlant, PLANT_VARIANTS, type PlantKind } from "../../src/render/art/vegetation";
import { buildLookup, gridToRgba } from "../../src/render/pixels";
import { isTree } from "../../src/world/vegetation";
import { encodePng } from "../png";

const OUT = join(import.meta.dirname, "../../assets/sprites/plants");
/** In the order of `PlantKind` in the Rust game, which finds a kind's row by it. */
const KINDS: PlantKind[] = [
    "oak",
    "pine",
    "palm",
    "jungle",
    "cactus",
    "bush",
    "rock",
    "reeds",
    "flowers",
    "tuft",
];
const CELL = 42;
/** Where a plant's spot is in its cell: the same numbers are in `civ-render`. */
const FOOT = { x: 21, y: 37 };

mkdirSync(OUT, { recursive: true });

for (const season of ["spring", "summer", "autumn", "winter"] as const) {
    const width = CELL * PLANT_VARIANTS;
    const sheet = new Uint8Array(width * CELL * KINDS.length * 4);

    KINDS.forEach((kind, row) => {
        for (let variant = 0; variant < PLANT_VARIANTS; variant++) {
            const { grid, remap } = paintPlant(kind, variant, season);
            const rgba = gridToRgba(grid, buildLookup(remap));
            // As the web game places them: trees sink 4 pixels below their spot, the rest 2.
            const left = FOOT.x - (grid.width >> 1);
            const top = FOOT.y - grid.height + (isTree(kind) ? 4 : 2);

            if (left < 0 || top < 0 || left + grid.width > CELL || top + grid.height > CELL) {
                throw new Error(`${kind} ${variant} (${grid.width}×${grid.height}) does not fit its cell`);
            }

            for (let y = 0; y < grid.height; y++) {
                const line = rgba.subarray(y * grid.width * 4, (y + 1) * grid.width * 4);

                sheet.set(line, (((row * CELL + top + y) * width) + variant * CELL + left) * 4);
            }
        }
    });

    writeFileSync(join(OUT, `${season}.png`), encodePng(sheet, width, CELL * KINDS.length));
    console.log(`${season}.png`);
}
