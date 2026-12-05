import { hexToRgb, PALETTE } from "../content/palette";
import type { ChunkData } from "../world/chunk";

const RIFT_CORE = hexToRgb(PALETTE.M);
const RIFT_BODY = hexToRgb(PALETTE.m);
const RIFT_EDGE = hexToRgb(PALETTE.p);

/** Rifts start to show above this chaos level. */
export const RIFT_ONSET = 0.45;
/** How much of the way down from full strength the rifts have opened at the very height of chaos. */
export const RIFT_SPREAD = 0.55;
/** How much farther a full breath opens them, in the same steps of strength, 0 to 255. */
export const RIFT_SWELL = 34;

/** Copies a composed chunk picture and tears chaos rifts into it. Cheap enough for the main thread. */
export function applyChaos(
    chunk: ChunkData,
    picture: Uint8ClampedArray,
    chaos: number,
    out: Uint8ClampedArray,
) {
    out.set(picture);

    const reveal = Math.max(0, Math.min(1, (chaos - RIFT_ONSET) / (1 - RIFT_ONSET)));

    if (reveal === 0) {
        return out;
    }

    const threshold = 255 * (1 - RIFT_SPREAD * reveal);

    for (let index = 0; index < chunk.rift.length; index++) {
        const strength = chunk.rift[index]! - threshold;

        if (strength <= 0) {
            continue;
        }

        const color = strength > 60 ? RIFT_CORE : strength > 18 ? RIFT_BODY : RIFT_EDGE;

        out[index * 4] = color[0];
        out[index * 4 + 1] = color[1];
        out[index * 4 + 2] = color[2];
    }

    return out;
}

/**
 * Writes how near each pixel of a chunk is to tearing open into the red of a
 * picture, for the breathing rifts to work from. Returns false if none ever could.
 */
export function riftStrength(chunk: ChunkData, out: Uint8ClampedArray): boolean {
    // Anything below this stays shut however wild things get and however deep the breath.
    const floor = 255 * (1 - RIFT_SPREAD) - RIFT_SWELL - 4;
    let any = false;

    for (let index = 0; index < chunk.rift.length; index++) {
        const strength = chunk.rift[index]!;

        if (strength > floor) {
            out[index * 4] = strength;
            out[index * 4 + 3] = 255;
            any = true;
        }
    }

    return any;
}
