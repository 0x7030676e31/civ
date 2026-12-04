/**
 * Renders a block of chunks at full pixel resolution.
 * Usage: bun scripts/preview-terrain.ts <out.png> [seed] [cx] [cy] [width] [height] [season] [chaos]
 */
import { writeFileSync } from "node:fs";
import type { Season } from "../src/content/palette";
import { applyChaos } from "../src/render/colorize";
import { composeChunk } from "../src/render/compose";
import { CHUNK_PX, generateChunk } from "../src/world/chunk";
import { WorldGen } from "../src/world/worldgen";
import { encodePng } from "./png";

const [
    out = "terrain.png",
    seed = "civ",
    cx = "0",
    cy = "0",
    across = "2",
    down = "2",
    season = "summer",
    chaos = "0",
] = process.argv.slice(2);

const gen = new WorldGen(seed);
const columns = Number(across);
const rows = Number(down);
const width = columns * CHUNK_PX;
const image = new Uint8ClampedArray(width * rows * CHUNK_PX * 4);
const picture = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);
const buffer = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);

let elapsed = 0;

for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
        const started = performance.now();
        const chunk = generateChunk(gen, Number(cx) + column, Number(cy) + row, season as Season);

        elapsed += performance.now() - started;
        composeChunk(chunk, null, picture);
        applyChaos(chunk, picture, Number(chaos), buffer);

        for (let y = 0; y < CHUNK_PX; y++) {
            const line = buffer.subarray(y * CHUNK_PX * 4, (y + 1) * CHUNK_PX * 4);

            image.set(line, ((row * CHUNK_PX + y) * width + column * CHUNK_PX) * 4);
        }
    }
}

writeFileSync(out, encodePng(image, width, rows * CHUNK_PX, 1));
console.log(
    `generated ${columns * rows} chunks, average ${(elapsed / (columns * rows)).toFixed(0)} ms per chunk`,
);
