/** Finds chunk coordinates that contain both mountains and woods. Usage: bun scripts/find-scenery.ts [seed] */
import { WorldGen } from "../src/world/worldgen";

const gen = new WorldGen(process.argv[2] ?? "civ");
const results: { cx: number; cy: number; score: number }[] = [];

for (let cy = -8; cy < 8; cy++) {
    for (let cx = -8; cx < 8; cx++) {
        let mountains = 0;
        let woods = 0;

        for (let y = 0; y < 64; y += 4) {
            for (let x = 0; x < 64; x += 4) {
                const biome = gen.biomeAt(cx * 32 + x, cy * 32 + y);

                mountains += biome === "mountain" ? 1 : 0;
                woods += biome === "forest" || biome === "taiga" ? 1 : 0;
            }
        }

        results.push({ cx, cy, score: Math.min(mountains, woods) });
    }
}

console.log(results.sort((a, b) => b.score - a.score).slice(0, 4));
