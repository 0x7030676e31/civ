// What the great beasts leave behind them, from the web game. The animals themselves are painted by
// `animals3d/paint.py`.
// Usage: bun scripts/art/animals.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import type { GrowthKind } from "../../src/game/greatBeasts";
import { growthGrid } from "../../src/render/art/greatBeasts";
import { buildLookup, gridToRgba, type KeyGrid } from "../../src/render/pixels";
import { encodePng } from "../png";

const OUT = join(import.meta.dirname, "../../assets/sprites/animals");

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
