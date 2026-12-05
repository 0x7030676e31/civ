import type { TileArea } from "../settlement/tiles";

/** How far, in tiles, from something already standing a new building may go, by era. */
export function buildReach(era: number): number {
    return 8 + era * 2;
}

/** The open distance between two areas, in tiles. */
export function gapBetween(a: TileArea, b: TileArea): number {
    const x = Math.max(0, a.tx - (b.tx + b.width), b.tx - (a.tx + a.width));
    const y = Math.max(0, a.ty - (b.ty + b.height), b.ty - (a.ty + a.height));

    return Math.hypot(x, y);
}
