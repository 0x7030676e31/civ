import { hexToRgb, PALETTE, SHADOW_KEY, SHADOW_RGBA, type PaletteKey } from "../content/palette";
import { DRAWN_COLOURS } from "../content/placesDrawn";

/**
 * A KeyGrid is an image whose pixels are palette keys (stored as char codes,
 * 0 = transparent). Sprites stay in this form until the last moment, so
 * recolouring (roles, seasons) never needs new artwork.
 */
export interface KeyGrid {
    width: number;
    height: number;
    pixels: Uint8Array;
}

export type Remap = Partial<Record<PaletteKey, PaletteKey>>;

const TRANSPARENT_CHAR = ".";

export function createGrid(width: number, height: number): KeyGrid {
    return { width, height, pixels: new Uint8Array(width * height) };
}

/** Parses a hand-authored sprite (rows of equal length). Throws on malformed input. */
export function parseGrid(rows: readonly string[], name = "sprite"): KeyGrid {
    const width = rows[0]?.length ?? 0;
    const grid = createGrid(width, rows.length);

    rows.forEach((row, y) => {
        if (row.length !== width) {
            throw new Error(`${name}: row ${y} has length ${row.length}, expected ${width}`);
        }

        for (let x = 0; x < width; x++) {
            const char = row[x]!;

            if (char === TRANSPARENT_CHAR) {
                continue;
            }

            if (!(char in PALETTE) && !(char in DRAWN_COLOURS) && char !== SHADOW_KEY) {
                throw new Error(`${name}: unknown palette key "${char}" at ${x},${y}`);
            }

            grid.pixels[y * width + x] = char.charCodeAt(0);
        }
    });

    return grid;
}

/** Builds a lookup table from char code to RGBA, optionally applying a remap. */
export function buildLookup(remap?: Remap): Uint8Array {
    const lookup = new Uint8Array(256 * 4);

    for (const key of Object.keys(PALETTE) as PaletteKey[]) {
        const target = remap?.[key] ?? key;

        lookup.set([...hexToRgb(PALETTE[target]), 255], key.charCodeAt(0) * 4);
    }

    // The redrawn pictures bring colours of their own, which nothing else is painted with.
    for (const [key, hex] of Object.entries(DRAWN_COLOURS)) {
        lookup.set([...hexToRgb(hex), 255], key.charCodeAt(0) * 4);
    }

    lookup.set(SHADOW_RGBA, SHADOW_KEY.charCodeAt(0) * 4);

    return lookup;
}

/** Colours a grid into RGBA bytes (the layout ImageData expects). */
export function gridToRgba(grid: KeyGrid, lookup: Uint8Array): Uint8ClampedArray<ArrayBuffer> {
    const output = new Uint8ClampedArray(grid.width * grid.height * 4);

    for (let index = 0; index < grid.pixels.length; index++) {
        const code = grid.pixels[index]!;

        if (code) {
            output.set(lookup.subarray(code * 4, code * 4 + 4), index * 4);
        }
    }

    return output;
}

/** Copies the opaque pixels of `source` onto `target` at the given offset. */
export function blit(target: KeyGrid, source: KeyGrid, offsetX: number, offsetY: number) {
    for (let y = 0; y < source.height; y++) {
        for (let x = 0; x < source.width; x++) {
            const code = source.pixels[y * source.width + x]!;
            const targetX = x + offsetX;
            const targetY = y + offsetY;
            const inside = targetX >= 0 && targetY >= 0 && targetX < target.width && targetY < target.height;

            if (code && inside) {
                target.pixels[targetY * target.width + targetX] = code;
            }
        }
    }
}

/** Lays grids out in one bottom-aligned row (used for exported sprite sheets). */
export function packRow(grids: KeyGrid[], gap = 1): KeyGrid {
    const width = grids.reduce((total, grid) => total + grid.width + gap, -gap);
    const height = Math.max(...grids.map((grid) => grid.height));
    const sheet = createGrid(Math.max(width, 1), height);

    let x = 0;

    for (const grid of grids) {
        blit(sheet, grid, x, height - grid.height);
        x += grid.width + gap;
    }

    return sheet;
}
