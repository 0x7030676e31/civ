/**
 * Writes the painted old places as large pictures on a plain background, for an image model to redraw.
 * Usage: bun scripts/art/sketches.ts <folder>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { paintedPlace } from "../../src/render/art/places";
import { buildLookup, gridToRgba } from "../../src/render/pixels";
import { SITES, type SiteKind } from "../../src/settlement/sites";
import { encodePng } from "../png";

const folder = process.argv[2]!;

/** The picture the model sees: a square of this many sprite pixels, each this large. */
export const SQUARE = 64;
export const SCALE = 12;
const BACKGROUND = [230, 230, 230, 255];

mkdirSync(folder, { recursive: true });

for (const kind of Object.keys(SITES) as SiteKind[]) {
    const grid = paintedPlace(kind, "temperate");
    const art = gridToRgba(grid, buildLookup());
    const square = new Uint8ClampedArray(SQUARE * SQUARE * 4);
    const left = Math.floor((SQUARE - grid.width) / 2);
    const top = SQUARE - grid.height - 4;

    for (let i = 0; i < SQUARE * SQUARE; i++) {
        square.set(BACKGROUND, i * 4);
    }

    for (let y = 0; y < grid.height; y++) {
        for (let x = 0; x < grid.width; x++) {
            const from = (y * grid.width + x) * 4;

            // The soft shadow is left out: the model draws its own ground.
            if (art[from + 3] === 255) {
                square.set(art.subarray(from, from + 4), ((y + top) * SQUARE + x + left) * 4);
            }
        }
    }

    writeFileSync(join(folder, `${kind}.png`), encodePng(square, SQUARE, SQUARE, SCALE));
    console.log(kind, `${grid.width}x${grid.height}`);
}
