// The mark that floats over what wants seeing to, from the web game's art. The rest of what chaos breaks out
// as is drawn by `animals3d/`.
// Usage: bun scripts/art/rifts.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { buildLookup, gridToRgba } from "../../src/render/pixels";
import { getSpriteDef } from "../../src/render/sprites";
import { encodePng } from "../png";

const OUT = join(import.meta.dirname, "../../assets/sprites/rifts");

mkdirSync(OUT, { recursive: true });

function save(name: string, rgba: Uint8Array, width: number, height: number) {
    writeFileSync(join(OUT, `${name}.png`), encodePng(rgba, width, height));
    console.log(`${name}.png ${width}×${height}`);
}

const alert = getSpriteDef("icon-alert").build("default");
const frame = Object.values(alert)[0]![0]!;

// A clear pixel all round, as every sprite has.
const mark = gridToRgba(frame, buildLookup());
const framed = new Uint8Array((frame.width + 2) * (frame.height + 2) * 4);

for (let y = 0; y < frame.height; y++) {
    framed.set(mark.subarray(y * frame.width * 4, (y + 1) * frame.width * 4), ((y + 1) * (frame.width + 2) + 1) * 4);
}

save("alert", framed, frame.width + 2, frame.height + 2);
