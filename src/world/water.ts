import { clamp01, smoothstep } from "./math";
import type { Fields } from "./worldgen";

/** How strongly neighbouring shores melt into each other, in shore units. */
const MELT = 1.5;

/** Width of the foam line along a river or lake, in tiles. */
const FRESH_FOAM = 0.32;

export interface Water {
    /** Distance inside the shore: 0 at the waterline, 1 where the foam ends. */
    shore: number;
    /** 0 (wading) to 1 (abyss). */
    depth: number;
}

/** A maximum with a rounded crease, so that joining waters get one smooth outline. */
function meet(a: number, b: number): number {
    const overlap = Math.max(0, MELT - Math.abs(a - b)) / MELT;

    return Math.max(a, b) + overlap * overlap * MELT * 0.25;
}

/**
 * Sea, rivers and lakes are treated as one body of water: the union of their
 * shapes. This is what keeps shorelines from being drawn across river mouths.
 * Returns false on dry land.
 */
export function waterAt(fields: Fields, out: Water): boolean {
    const { elevation, flow, still } = fields;
    const sea = Math.max(-10, -elevation / 0.008);
    const fresh = Math.max(-10, flow / FRESH_FOAM);

    out.shore = meet(sea, fresh);

    if (out.shore <= 0) {
        return false;
    }

    const running = Math.min(0.42, flow * 0.36);
    const standing = smoothstep(0.2, 4.5, flow) * 0.55;

    out.depth = Math.max(
        0,
        sea > 0 ? clamp01(-elevation / 0.4) : 0,
        // A river is not a deeper trench once it has joined the sea.
        fresh > 0 ? (running + (standing - running) * still) * smoothstep(-0.015, 0, elevation) : 0,
    );

    return true;
}
