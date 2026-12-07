/**
 * Every old place as the game now shows it, a row for each country, each on ground of that country.
 * Usage: bun scripts/art/looks.ts <out.png> [scale]
 */
import { writeFileSync } from "node:fs";
import type { BiomeId } from "../../src/content/biomes";
import type { Season } from "../../src/content/palette";
import { LOOKS, placeGrid, type Look } from "../../src/render/art/places";
import { buildLookup, gridToRgba } from "../../src/render/pixels";
import { SITES, type SiteKind } from "../../src/settlement/sites";
import { CHUNK_PX, generateChunk } from "../../src/world/chunk";
import { WorldGen } from "../../src/world/worldgen";
import { encodePng } from "../png";

const [outPath, scale = "3"] = process.argv.slice(2);
const kinds = Object.keys(SITES) as SiteKind[];
const CELL = 72;
const ROW = 66;
const width = CELL * kinds.length;
const height = ROW * LOOKS.length;
const canvas = new Uint8ClampedArray(width * height * 4);
const gen = new WorldGen("civ");

const COUNTRY: Record<Look, BiomeId[]> = {
    temperate: ["grassland", "forest"],
    arid: ["desert", "savanna", "steppe"],
    cold: ["tundra", "taiga", "glacier"],
    wet: ["jungle", "swamp"],
};

/** The chunk with the largest share of one kind of country. */
function chunkOf(look: Look): [number, number] {
    let best: [number, number] = [0, 0];
    let most = -1;

    for (let cy = -40; cy <= 40 && most < 1; cy++) {
        for (let cx = -40; cx <= 40 && most < 1; cx++) {
            let found = 0;

            for (let i = 0; i < 16; i++) {
                const biome = gen.biomeAt(cx * 32 + 4 + (i % 4) * 8, cy * 32 + 4 + Math.floor(i / 4) * 8);

                found += COUNTRY[look].includes(biome) ? 1 : 0;
            }

            if (found / 16 > most) {
                most = found / 16;
                best = [cx, cy];
            }
        }
    }

    return best;
}

LOOKS.forEach((look, row) => {
    const [cx, cy] = chunkOf(look);
    const season: Season = look === "cold" ? "winter" : "summer";
    const chunk = generateChunk(gen, cx, cy, season);

    for (let y = 0; y < ROW; y++) {
        for (let x = 0; x < width; x++) {
            const from = ((y + 200) * CHUNK_PX + (x % CHUNK_PX)) * 4;

            canvas.set(chunk.rgba.subarray(from, from + 4), ((row * ROW + y) * width + x) * 4);
        }
    }

    kinds.forEach((kind, column) => {
        const grid = placeGrid(kind, look);
        const rgba = gridToRgba(grid, buildLookup());
        const left = column * CELL + Math.floor((CELL - grid.width) / 2);
        const top = row * ROW + ROW - grid.height - 4;

        for (let y = 0; y < grid.height; y++) {
            for (let x = 0; x < grid.width; x++) {
                const alpha = rgba[(y * grid.width + x) * 4 + 3]! / 255;

                if (!alpha) {
                    continue;
                }

                for (let channel = 0; channel < 3; channel++) {
                    const at = ((top + y) * width + left + x) * 4 + channel;

                    canvas[at] =
                        canvas[at]! * (1 - alpha) + rgba[(y * grid.width + x) * 4 + channel]! * alpha;
                }
            }
        }
    });
});

writeFileSync(outPath!, encodePng(canvas, width, height, Number(scale)));
console.log(`${outPath}: ${LOOKS.join(", ")} by ${kinds.join(", ")}`);
