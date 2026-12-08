// The web game's animals for the Rust game: a sheet for each species with one row of frames (walk, idle, sleep,
// the body and the bones), all facing right, standing on the foot of the cell.
// Usage: bun scripts/art/animals.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { buildLookup, gridToRgba } from "../../src/render/pixels";
import { getSpriteDef } from "../../src/render/sprites";
import { encodePng } from "../png";

const OUT = join(import.meta.dirname, "../../assets/sprites/animals");
/** In the order `civ-render` reads them. */
const ANIMATIONS = ["walk", "idle", "sleep", "dead", "bones"];
const SPECIES = [
    "deer",
    "sheep",
    "boar",
    "wolf",
    "hare",
    "mammoth",
    "reindeer",
    "snowfox",
    "polarbear",
    "chicken",
];

for (const species of SPECIES) {
    const animations = getSpriteDef(species).build();
    const frames = ANIMATIONS.flatMap((name) => animations[name]!);
    const { width, height } = frames[0]!;
    const sheet = new Uint8Array(width * frames.length * height * 4);

    frames.forEach((grid, column) => {
        const rgba = gridToRgba(grid, buildLookup());

        for (let y = 0; y < height; y++) {
            const line = rgba.subarray(y * width * 4, (y + 1) * width * 4);

            sheet.set(line, (y * width * frames.length + column * width) * 4);
        }
    });

    writeFileSync(join(OUT, `${species}.png`), encodePng(sheet, width * frames.length, height));

    const counts = ANIMATIONS.map((name) => animations[name]!.length);

    console.log(`${species}: ${width}x${height}, ${counts.join(" ")}`);
}
