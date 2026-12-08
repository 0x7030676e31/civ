// The web game's walk cycles as picture strips for the Rust game, with a shadow under the feet.
// Usage: bun scripts/art/people.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { buildLookup, gridToRgba } from "../../src/render/pixels";
import { getSpriteDef } from "../../src/render/sprites";
import { encodePng } from "../png";

const OUT = join(import.meta.dirname, "../../assets/sprites/people");
const SHADOW = [0x33, 0x19, 0x2f, 70];
/** The row under the soles, and the shadow's half widths on the three rows about it. */
const FOOT = 33;
const SPREAD = [5, 7, 5];

const animations = getSpriteDef("citizen").build("forager");

mkdirSync(OUT, { recursive: true });

for (const way of ["down", "up", "side"]) {
    const frames = animations[`walk-${way}`]!;
    const { width, height } = frames[0]!;
    const strip = new Uint8Array(width * frames.length * height * 4);

    frames.forEach((grid, index) => {
        const rgba = gridToRgba(grid, buildLookup());

        SPREAD.forEach((half, row) => {
            for (let x = width / 2 - half; x < width / 2 + half; x += 1) {
                const at = ((FOOT - 1 + row) * width + x) * 4;

                if (rgba[at + 3] === 0) rgba.set(SHADOW, at);
            }
        });

        for (let y = 0; y < height; y += 1) {
            const row = rgba.subarray(y * width * 4, (y + 1) * width * 4);

            strip.set(row, (y * frames.length + index) * width * 4);
        }
    });

    writeFileSync(join(OUT, `forager_walk_${way}.png`), encodePng(strip, width * frames.length, height));
    console.log(`forager_walk_${way}.png: ${frames.length} frames of ${width}×${height}`);
}
