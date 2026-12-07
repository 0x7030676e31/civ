/**
 * Stands sprites on real ground from the world generator, with trees about them, to judge them as they
 * would be seen: the painted old places in the upper row and the offered ones below.
 * Usage: bun scripts/art/scene.ts <offered.json> <out.png> [scale]
 * The JSON holds { "extra": { key: "rrggbb" }, "sprites": { kind: rows of palette keys } }.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { PALETTE, SHADOW_KEY, SHADOW_RGBA, hexToRgb, type Season } from "../../src/content/palette";
import { paintedPlace } from "../../src/render/art/places";
import { paintPlant } from "../../src/render/art/vegetation";
import { buildLookup, gridToRgba, type KeyGrid } from "../../src/render/pixels";
import type { SiteKind } from "../../src/settlement/sites";
import { CHUNK_PX, generateChunk } from "../../src/world/chunk";
import { WorldGen } from "../../src/world/worldgen";
import { encodePng } from "../png";

const [offeredPath, outPath, scale = "4"] = process.argv.slice(2);
const offered = JSON.parse(readFileSync(offeredPath!, "utf8")) as {
    extra: Record<string, string>;
    sprites: Record<string, string[]>;
};
const SEASON: Season = "summer";
const kinds = Object.keys(offered.sprites) as SiteKind[];
const CELL = 80;
const width = CELL * kinds.length + 16;
const height = 168;
const canvas = new Uint8ClampedArray(width * height * 4);

const gen = new WorldGen("civ");

const COUNTRY = ["grassland", "forest", "savanna", "steppe"];

/** Where two chunks side by side have the most open land in the strip that is shown. */
function level(): [number, number] {
    let best: [number, number] = [0, 0];
    let most = -1;

    for (let cy = -12; cy <= 12 && most < 1; cy++) {
        for (let cx = -12; cx <= 12 && most < 1; cx++) {
            const spots = Array.from({ length: 72 }, (_, i) => [(i % 18) * 2.1, Math.floor(i / 18) * 3.6]);
            const open =
                spots.filter(([dx, dy]) =>
                    COUNTRY.includes(gen.biomeAt(cx * 32 + Math.floor(dx!), cy * 32 + Math.floor(dy!))),
                ).length / spots.length;

            if (open > most) {
                most = open;
                best = [cx, cy];
            }
        }
    }

    return best;
}

const [column, row] = level();
const chunks = [generateChunk(gen, column, row, SEASON), generateChunk(gen, column + 1, row, SEASON)];

for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
        const chunk = chunks[Math.floor(x / CHUNK_PX) % chunks.length]!;
        const from = (y * CHUNK_PX + (x % CHUNK_PX)) * 4;

        canvas.set(chunk.rgba.subarray(from, from + 4), (y * width + x) * 4);
    }
}

/** Lays an RGBA picture on the canvas, blending what is part transparent. */
function draw(rgba: Uint8ClampedArray, w: number, h: number, left: number, top: number) {
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const alpha = rgba[(y * w + x) * 4 + 3]! / 255;
            const px = left + x;
            const py = top + y;

            if (!alpha || px < 0 || py < 0 || px >= width || py >= height) {
                continue;
            }

            for (let channel = 0; channel < 3; channel++) {
                const at = (py * width + px) * 4 + channel;

                canvas[at] = canvas[at]! * (1 - alpha) + rgba[(y * w + x) * 4 + channel]! * alpha;
            }
        }
    }
}

const lookup = buildLookup();

for (const [key, hex] of Object.entries({ ...PALETTE, ...offered.extra })) {
    lookup.set([...hexToRgb(hex.startsWith("#") ? hex : `#${hex}`), 255], key.charCodeAt(0) * 4);
}

lookup.set(SHADOW_RGBA, SHADOW_KEY.charCodeAt(0) * 4);

function stamp(grid: KeyGrid, centre: number, foot: number) {
    draw(
        gridToRgba(grid, lookup),
        grid.width,
        grid.height,
        centre - Math.floor(grid.width / 2),
        foot - grid.height,
    );
}

/** A drawn sprite, from its rows of palette keys, as a grid. */
function gridOf(rows: string[]): KeyGrid {
    const grid = {
        width: rows[0]!.length,
        height: rows.length,
        pixels: new Uint8Array(rows[0]!.length * rows.length),
    };

    rows.forEach((row, y) => {
        [...row].forEach((key, x) => {
            if (key !== ".") {
                grid.pixels[y * grid.width + x] = key.charCodeAt(0);
            }
        });
    });

    return grid;
}

function tree(x: number, foot: number, variant: number) {
    const { grid, remap } = paintPlant("oak", variant, SEASON);

    draw(
        gridToRgba(grid, buildLookup(remap)),
        grid.width,
        grid.height,
        x - Math.floor(grid.width / 2),
        foot - grid.height,
    );
}

kinds.forEach((kind, index) => {
    const centre = 8 + CELL * index + CELL / 2;

    tree(centre - 38, 46, index);
    stamp(paintedPlace(kind, "temperate"), centre, 78);
    tree(centre - 38, 126, index + 3);
    stamp(gridOf(offered.sprites[kind]!), centre, 158);
});

writeFileSync(outPath!, encodePng(canvas, width, height, Number(scale)));
console.log(`${outPath}: painted above, offered below (${kinds.join(", ")})`);
