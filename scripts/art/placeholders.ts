// The web game's pictures of everything that can be built, every facing, standing in until each is redrawn.
// One sheet: a row for each kind in the order of `BuildingKind`, a column each for south, north, west, east.
// Usage: bun scripts/art/placeholders.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { BUILDING_RULES } from "../../src/game/resources";
import { buildLookup, gridToRgba } from "../../src/render/pixels";
import { getSpriteDef } from "../../src/render/sprites";
import { encodePng } from "../png";

const CELL = 120;
const ids = Object.keys(BUILDING_RULES);
const width = CELL * 4;
const sheet = new Uint8Array(width * CELL * ids.length * 4);

ids.forEach((id, row) => {
    ["s", "n", "w", "e"].forEach((facing, column) => {
        const animations = getSpriteDef(id).build(facing === "s" ? undefined : facing);
        // A field is shown half grown, as the founders leave it.
        const frames = (id === "crop-plot" ? animations.growing : undefined) ?? animations.idle;
        const grid = frames![0]!;
        const rgba = gridToRgba(grid, buildLookup());
        // Bottom middle of the cell, as the web game stands a picture on its plot.
        const left = CELL / 2 - (grid.width >> 1);
        const top = CELL - grid.height;

        if (left < 0 || top < 0 || left + grid.width > CELL) {
            throw new Error(`${id} ${facing} (${grid.width}×${grid.height}) does not fit its cell`);
        }

        for (let y = 0; y < grid.height; y++) {
            const line = rgba.subarray(y * grid.width * 4, (y + 1) * grid.width * 4);

            sheet.set(line, ((row * CELL + top + y) * width + column * CELL + left) * 4);
        }
    });
});

const out = join(import.meta.dirname, "../../assets/sprites/buildings/placeholders.png");

writeFileSync(out, encodePng(sheet, width, CELL * ids.length));
console.log(`placeholders.png: ${ids.length} kinds`);

// The field as it comes on: sown, growing and ripe, side by side.
const stages = new Uint8Array(CELL * 3 * CELL * 4);
const field = getSpriteDef("crop-plot").build();

[field.sown, field.growing, field.idle].forEach((frames, column) => {
    const grid = frames![0]!;
    const rgba = gridToRgba(grid, buildLookup());

    for (let y = 0; y < grid.height; y++) {
        const line = rgba.subarray(y * grid.width * 4, (y + 1) * grid.width * 4);

        stages.set(line, ((CELL - grid.height + y) * CELL * 3 + column * CELL + CELL / 2 - (grid.width >> 1)) * 4);
    }
});

writeFileSync(join(out, "../field.png"), encodePng(stages, CELL * 3, CELL));
console.log("field.png: 3 stages");
