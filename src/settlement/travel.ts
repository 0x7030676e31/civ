import type { CropKind } from "../game/crops";
import type { Haul } from "./sites";
import { walkCost } from "./navigation";
import { searchOutward } from "./search";
import type { Tile } from "./tiles";
import type { Walker } from "./walker";
import type { World } from "./world";

/** A journey out into the country and home again. */
export interface Errand {
    /** Where it leads: to a wild crop, or to a place worth searching. */
    crop?: CropKind;
    site?: string;
    back: boolean;
    /** What is being carried home. */
    haul?: Haul;
    /** The one in front: the party's guardian. A party without one travels faster and is less covered. */
    guard?: boolean;
    /** Whether the party has already met what waits at the place. */
    faced?: boolean;
    /** Came through the meeting unhurt, and so finds more. */
    flawless?: boolean;
}

/** The longest leg planned in one go, in tiles. */
const LEG = 22;

export type Progress = "going" | "arrived" | "lost";

/**
 * Walks somebody a long way, a leg at a time: planning a whole journey at once
 * would be slow, and the country has to be seen to be known. `failures` counts
 * legs in a row that could not be planned.
 */
export function journey(world: World, walker: Walker, goal: Tile, failures: number): Progress {
    const here = walker.tile;
    const distance = Math.hypot(goal.tx - here.tx, goal.ty - here.ty);

    if (distance <= 2 && !walker.moving) {
        return "arrived";
    }

    if (walker.moving) {
        return "going";
    }

    if (distance <= LEG && walker.goTo(world.settlement, goal, 4500)) {
        return "going";
    }

    const costOf = walkCost(world.settlement, "small");
    const bearing = Math.atan2(goal.ty - here.ty, goal.tx - here.tx);

    // Straight on for choice; failing that, ever wider of the mark.
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9].slice(Math.min(failures, 4))) {
        const aim = {
            tx: Math.round(here.tx + Math.cos(bearing + turn) * Math.min(LEG, distance)),
            ty: Math.round(here.ty + Math.sin(bearing + turn) * Math.min(LEG, distance)),
        };
        const open = searchOutward(aim, 4, (tile) => (costOf(tile.tx, tile.ty) === Infinity ? null : tile));

        if (open && walker.goTo(world.settlement, open, 4500)) {
            return "going";
        }
    }

    return "lost";
}
