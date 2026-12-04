import type { Tile } from "./tiles";

/** Visits tiles in growing squares around a centre and returns the first useful answer. */
export function searchOutward<T>(center: Tile, radius: number, visit: (tile: Tile) => T | null): T | null {
    for (let ring = 0; ring <= radius; ring++) {
        for (let dy = -ring; dy <= ring; dy++) {
            // Only the outline of each square is new.
            const step = Math.abs(dy) === ring ? 1 : Math.max(1, ring * 2);

            for (let dx = -ring; dx <= ring; dx += step) {
                const found = visit({ tx: center.tx + dx, ty: center.ty + dy });

                if (found !== null) {
                    return found;
                }
            }
        }
    }

    return null;
}
