/** Overview map, one pixel per tile. Usage: bun scripts/preview-world.ts <out.png> [seed] [size] */
import { writeFileSync } from "node:fs";
import { BIOMES } from "../src/content/biomes";
import { hexToRgb } from "../src/content/palette";
import { WorldGen } from "../src/world/worldgen";
import { encodePng } from "./png";

const [out = "world.png", seed = "civ", sizeArgument = "512"] = process.argv.slice(2);
const size = Number(sizeArgument);
const gen = new WorldGen(seed);
const image = new Uint8ClampedArray(size * size * 4);
const counts: Record<string, number> = {};

for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
        const biome = gen.biomeAt(x - size / 2, y - size / 2);

        counts[biome] = (counts[biome] ?? 0) + 1;
        image.set([...hexToRgb(BIOMES[biome].mapColor), 255], (y * size + x) * 4);
    }
}

writeFileSync(out, encodePng(image, size, size, 2));
console.log(
    Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .map(([biome, count]) => `${biome} ${((100 * count) / (size * size)).toFixed(1)}%`)
        .join(", "),
);
