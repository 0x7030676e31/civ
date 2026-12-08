// The web game's art for chaos broken out, for the Rust game, one row for each kind in the order of
// `RiftKind` (strangers have none): the moving heart, the little things that sprout about it and the stained
// ground at three sizes. Also the mark that floats over what wants seeing to.
// Usage: bun scripts/art/rifts.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { hash01 } from "../../src/core/rng";
import { heartFrames, sproutGrid } from "../../src/render/art/chaosArt";
import { buildLookup, gridToRgba, type KeyGrid } from "../../src/render/pixels";
import { getSpriteDef } from "../../src/render/sprites";
import { encodePng } from "../png";

const OUT = join(import.meta.dirname, "../../assets/sprites/rifts");
const KINDS = [
    "leak",
    "blight",
    "whispers",
    "embers",
    "timepocket",
    "bloom",
    "hollow",
    "echo",
    "silence",
] as const;
const STAIN_COLOURS: Record<(typeof KINDS)[number], [number, number, number]> = {
    leak: [123, 52, 148],
    blight: [74, 66, 70],
    whispers: [70, 96, 130],
    embers: [150, 62, 36],
    timepocket: [214, 230, 244],
    bloom: [128, 168, 74],
    hollow: [58, 36, 52],
    echo: [96, 170, 168],
    silence: [104, 102, 116],
};
/** Half widths of the stains, in tiles, and the cell the largest fits: as `civ-render` reads them. */
const STAINS = [3, 5, 7];
const STAIN_CELL = { width: 226, height: 182 };
const SPROUTS = 6;

mkdirSync(OUT, { recursive: true });

function save(name: string, rgba: Uint8Array, width: number, height: number) {
    writeFileSync(join(OUT, `${name}.png`), encodePng(rgba, width, height));
    console.log(`${name}.png ${width}×${height}`);
}

/** Lays grids of one size out in rows. */
function sheet(name: string, rows: KeyGrid[][]) {
    const { width: cell, height: tall } = rows[0]![0]!;
    const width = cell * rows[0]!.length;
    const out = new Uint8Array(width * tall * rows.length * 4);

    rows.forEach((row, r) => {
        row.forEach((grid, column) => {
            const rgba = gridToRgba(grid, buildLookup());

            for (let y = 0; y < tall; y++) {
                out.set(rgba.subarray(y * cell * 4, (y + 1) * cell * 4), ((r * tall + y) * width + column * cell) * 4);
            }
        });
    });
    save(name, out, width, tall * rows.length);
}

sheet(
    "hearts",
    KINDS.map((kind) => heartFrames(kind)),
);
sheet(
    "sprouts",
    KINDS.map((kind) => Array.from({ length: SPROUTS }, (_, variant) => sproutGrid(kind, variant))),
);

const width = STAIN_CELL.width * STAINS.length;
const stains = new Uint8Array(width * STAIN_CELL.height * KINDS.length * 4);

KINDS.forEach((kind, row) => {
    STAINS.forEach((radius, column) => {
        const size = radius * 2;
        const across = size * 16;
        const down = Math.round(across * 0.8);
        const left = column * STAIN_CELL.width + (STAIN_CELL.width - across) / 2;
        const top = row * STAIN_CELL.height + Math.floor((STAIN_CELL.height - down) / 2);
        const [r, g, b] = STAIN_COLOURS[kind];

        for (let y = 0; y < down; y += 2) {
            for (let x = 0; x < across; x += 2) {
                const away = Math.hypot((x - across / 2) / (across / 2), (y - down / 2) / (down / 2));
                const ragged = away + (hash01(x >> 3, y >> 3, size) - 0.5) * 0.45;

                if (ragged < 1 && hash01(x, y, 5) > ragged * 0.75) {
                    const alpha = Math.min(255, Math.round((1 - ragged) * 0.75 * 255));

                    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
                        stains.set([r, g, b, alpha], ((top + y + dy) * width + left + x + dx) * 4);
                    }
                }
            }
        }
    });
});
save("stains", stains, width, STAIN_CELL.height * KINDS.length);

const alert = getSpriteDef("icon-alert").build("default");
const frame = Object.values(alert)[0]![0]!;

// A clear pixel all round, as every sprite has.
const mark = gridToRgba(frame, buildLookup());
const framed = new Uint8Array((frame.width + 2) * (frame.height + 2) * 4);

for (let y = 0; y < frame.height; y++) {
    framed.set(mark.subarray(y * frame.width * 4, (y + 1) * frame.width * 4), ((y + 1) * (frame.width + 2) + 1) * 4);
}

save("alert", framed, frame.width + 2, frame.height + 2);
