// The web game's villagers as one sheet for the Rust game, with a shadow under their feet: a row for each job
// in the order of `Job`, and along it the walk, idle and work frames, each seen from the front, the back and
// the side.
// Usage: bun scripts/art/people.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { JOBS } from "../../src/game/jobs";
import { buildLookup, gridToRgba } from "../../src/render/pixels";
import { getSpriteDef } from "../../src/render/sprites";
import { encodePng } from "../png";

const OUT = join(import.meta.dirname, "../../assets/sprites/people/villagers.png");
const SHADOW = [0x33, 0x19, 0x2f, 70];
/** The row under the soles, and the shadow's half widths on the three rows about it. */
const FOOT = 33;
const SPREAD = [5, 7, 5];
const CELL = { width: 36, height: 35 };
/** In the order `civ-render` reads them: how many frames each has. */
const ANIMATIONS = [
    ["walk", 6],
    ["idle", 4],
    ["work", 4],
] as const;
const WAYS = ["down", "up", "side"];

const columns = ANIMATIONS.reduce((sum, [, frames]) => sum + frames * WAYS.length, 0);
const width = columns * CELL.width;
const sheet = new Uint8Array(width * CELL.height * JOBS.length * 4);

JOBS.forEach((job, row) => {
    const animations = getSpriteDef("citizen").build(job);
    let column = 0;

    for (const [name, count] of ANIMATIONS) {
        for (const way of WAYS) {
            const frames = animations[`${name}-${way}`]!;

            if (frames.length !== count) {
                throw new Error(`${job} ${name}-${way} has ${frames.length} frames`);
            }

            for (const grid of frames) {
                const rgba = gridToRgba(grid, buildLookup());

                SPREAD.forEach((half, step) => {
                    for (let x = grid.width / 2 - half; x < grid.width / 2 + half; x += 1) {
                        const at = ((FOOT - 1 + step) * grid.width + x) * 4;

                        if (rgba[at + 3] === 0) rgba.set(SHADOW, at);
                    }
                });

                for (let y = 0; y < grid.height; y++) {
                    const line = rgba.subarray(y * grid.width * 4, (y + 1) * grid.width * 4);

                    sheet.set(line, ((row * CELL.height + y) * width + column * CELL.width) * 4);
                }

                column += 1;
            }
        }
    }
});

writeFileSync(OUT, encodePng(sheet, width, CELL.height * JOBS.length));
console.log(`villagers.png: ${JOBS.length} jobs`);
