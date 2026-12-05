import { CROPS, suitability, type CropKind } from "../game/crops";
import { hashSeed, createRng } from "../core/rng";
import { findPath, walkCost } from "./navigation";
import type { Tile } from "./tiles";
import type { World } from "./world";

/** A seeker sent out for the seeds of a crop. */
export interface Errand {
    kind: CropKind;
    /** On the way home with them. */
    back: boolean;
}

/** How long it takes to gather seed once there. */
export const GATHER_SECONDS = 15;

/**
 * Somewhere out in the country where a crop grows wild: a good walk away, on
 * ground that suits it, and somewhere a person can actually get to.
 */
export function findPatch(world: World, kind: CropKind): Tile | null {
    const rng = createRng(hashSeed(`${world.seed}:patch:${kind}`));
    const costOf = walkCost(world.settlement, "small");
    const near = 32 + CROPS[kind].era * 8;
    const candidates: { tile: Tile; fit: number }[] = [];

    for (let attempt = 0; attempt < 160 && candidates.length < 24; attempt++) {
        const angle = rng.range(0, Math.PI * 2);
        // Where nothing suitable lies close, the search widens.
        const distance = rng.range(near, near + 14 + attempt * 0.25);
        const tile = {
            tx: Math.round(world.site.tx + Math.cos(angle) * distance),
            ty: Math.round(world.site.ty + Math.sin(angle) * distance),
        };

        if (costOf(tile.tx, tile.ty) !== Infinity && world.terrain.at(tile.tx, tile.ty).level) {
            const { temperature, moisture } = world.gen.fields(tile.tx, tile.ty);

            candidates.push({ tile, fit: suitability(kind, temperature, moisture) });
        }
    }

    candidates.sort((a, b) => b.fit - a.fit);

    for (const { tile } of candidates.slice(0, 6)) {
        if (findPath(world.site, tile, costOf, 20000)) {
            return tile;
        }
    }

    return null;
}
