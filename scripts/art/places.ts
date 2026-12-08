// The old places for the Rust game: the pictures an image model redrew, a row for each kind in the order of
// `PlaceKind` and a column for each kind of country. Each stands on the middle of the foot of its cell.
// Also the picture of each for its card.
// Usage: bun scripts/art/places.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { LOOKS, placeGrid } from "../../src/render/art/places";
import { buildLookup, gridToRgba } from "../../src/render/pixels";
import type { SiteKind } from "../../src/settlement/sites";
import { encodePng } from "../png";

const OUT = join(import.meta.dirname, "../../assets/sprites/places/places.png");
const KINDS: SiteKind[] = ["ruin", "barrow", "camp", "stones", "grove", "city", "vault"];

const grids = KINDS.map((kind) => LOOKS.map((look) => placeGrid(kind, look)));
const width = Math.max(...grids.flat().map((grid) => grid.width));
/** A clear row above each, so that nothing runs into the picture over it. */
const height = Math.max(...grids.flat().map((grid) => grid.height)) + 1;
const across = width * LOOKS.length;
const sheet = new Uint8Array(across * height * KINDS.length * 4);

grids.forEach((row, kind) => {
    row.forEach((grid, look) => {
        const rgba = gridToRgba(grid, buildLookup());
        const left = look * width + Math.floor((width - grid.width) / 2);
        const top = kind * height + height - grid.height;

        for (let y = 0; y < grid.height; y++) {
            const line = rgba.subarray(y * grid.width * 4, (y + 1) * grid.width * 4);

            sheet.set(line, ((top + y) * across + left) * 4);
        }
    });
});

writeFileSync(OUT, encodePng(sheet, across, height * KINDS.length));
console.log(`places.png: ${width}x${height} cells`);
