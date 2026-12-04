import { clamp01, smoothstep } from "./math";
import { LAKE_LEVEL, type Fields, type WorldGen } from "./worldgen";

/** Lakes only form below this elevation. */
const LAKE_CEILING = 0.34;

/** How strongly neighbouring shores melt into each other, in shore units. */
const MELT = 1.5;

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
export function waterAt(gen: WorldGen, fields: Fields, out: Water): boolean {
    const { elevation, moisture } = fields;
    const sea = -elevation / 0.008;
    const width = gen.riverWidth(elevation, moisture);
    const across = width > 0 ? Math.abs(fields.river) / width : 2;
    const river = width > 0 ? (1 - across) / 0.14 : -10;
    const basin = fields.lake - LAKE_LEVEL;
    const lake = Math.max(-10, Math.min(basin / 0.012, (LAKE_CEILING - elevation) / 0.008));

    out.shore = meet(meet(Math.max(-10, sea), Math.max(-10, river)), lake);

    if (out.shore <= 0) {
        return false;
    }

    out.depth = Math.max(
        0,
        sea > 0 ? clamp01(-elevation / 0.4) : 0,
        // A river channel is not a deeper trench once it has joined the sea.
        river > 0 ? (1 - across) * 0.42 * smoothstep(-0.015, 0, elevation) : 0,
        lake > 0 ? smoothstep(0, 0.2, basin) * 0.55 * smoothstep(0, 6, lake) : 0,
    );

    return true;
}
