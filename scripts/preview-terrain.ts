/**
 * Renders a block of chunks at full pixel resolution.
 * Usage: bun scripts/preview-terrain.ts <out.png> [seed] [cx] [cy] [width] [height] [season] [chaos]
 */
import { writeFileSync } from "node:fs";
import type { Season } from "../src/content/palette";
import { paintPlant, PLANT_VARIANTS } from "../src/render/art/vegetation";
import { applyChaos } from "../src/render/colorize";
import { plantOrigin } from "../src/render/compose";
import { buildLookup, gridToRgba } from "../src/render/pixels";
import { CHUNK_PX, generateChunk, type ChunkData } from "../src/world/chunk";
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
const height = rows * CHUNK_PX;
const image = new Uint8ClampedArray(width * height * 4);
const buffer = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);
const chunks: ChunkData[] = [];

let elapsed = 0;

for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
        const started = performance.now();
        const chunk = generateChunk(gen, Number(cx) + column, Number(cy) + row, season as Season);

        elapsed += performance.now() - started;
        chunks.push(chunk);
        applyChaos(chunk, chunk.rgba, Number(chaos), buffer);

        for (let y = 0; y < CHUNK_PX; y++) {
            const line = buffer.subarray(y * CHUNK_PX * 4, (y + 1) * CHUNK_PX * 4);

            image.set(line, ((row * CHUNK_PX + y) * width + column * CHUNK_PX) * 4);
        }
    }
}

// Plants go on top, north to south.
for (const plant of chunks.flatMap((chunk) => chunk.plants).sort((a, b) => a.y - b.y)) {
    const { grid, remap } = paintPlant(plant.kind, plant.variant % PLANT_VARIANTS, season as Season);
    const rgba = gridToRgba(grid, buildLookup(remap));
    const origin = plantOrigin(plant, grid.width, grid.height);
    const left = origin.left - Number(cx) * CHUNK_PX;
    const top = origin.top - Number(cy) * CHUNK_PX;

    for (let y = Math.max(0, -top); y < grid.height && top + y < height; y++) {
        for (let x = Math.max(0, -left); x < grid.width && left + x < width; x++) {
            const from = (y * grid.width + x) * 4;
            const to = ((top + y) * width + left + x) * 4;
            const alpha = rgba[from + 3]! / 255;

            for (let channel = 0; channel < 3; channel++) {
                image[to + channel] =
                    image[to + channel]! + (rgba[from + channel]! - image[to + channel]!) * alpha;
            }
        }
    }
}

writeFileSync(out, encodePng(image, width, height, 1));
console.log(
    `generated ${chunks.length} chunks, average ${(elapsed / chunks.length).toFixed(0)} ms per chunk`,
);
