import type { Fog } from "../settlement/fog";
import type { Tile } from "../settlement/tiles";
import type { World } from "../settlement/world";
import { mountainLift } from "../world/relief";
import { TILE, type Fields, type WorldGen } from "../world/worldgen";

/** Corner heights already worked out, kept for each world's ground. */
const known = new WeakMap<WorldGen, Map<number, number>>();
const KEPT = 60000;
const fields = {} as Fields;

/** Whether any of the four tiles meeting at a corner has been seen. */
function seen(fog: Fog, tx: number, ty: number): boolean {
    return fog.knows(tx, ty) || fog.knows(tx - 1, ty) || fog.knows(tx, ty - 1) || fog.knows(tx - 1, ty - 1);
}

/**
 * How far, in pixels, a corner of the grid is raised on screen. Ground still under
 * cloud counts as flat: a shape nobody can see would only break up what is drawn.
 */
export function cornerLift(world: World, tx: number, ty: number): number {
    if (!seen(world.fog, tx, ty)) {
        return 0;
    }

    let lifts = known.get(world.gen);

    if (!lifts) {
        lifts = new Map();
        known.set(world.gen, lifts);
    }

    const key = ty * 1_000_003 + tx;
    let lift = lifts.get(key);

    if (lift === undefined) {
        lift = mountainLift(world.gen.fields(tx, ty, fields).elevation);

        if (lifts.size >= KEPT) {
            lifts.clear();
        }

        lifts.set(key, lift);
    }

    return lift;
}

/** Where the corners of a block of tiles show on screen, over raised ground. */
export interface GroundMesh {
    /** How high up the screen, in world pixels, the corner of a column and row of the block shows. */
    y(column: number, row: number): number;
    /** Whether ground further forward stands in front of that corner. */
    hidden(column: number, row: number): boolean;
}

/**
 * Lays out the corners of a block of tiles. Neighbouring tiles share their corners,
 * so shading drawn between them neither gaps nor doubles on a slope. Working from
 * the front row back, a corner never shows below one in front of it, so ground
 * behind a rise folds away to nothing.
 */
export function groundMesh(
    first: Tile,
    columns: number,
    rows: number,
    liftAt: (tx: number, ty: number) => number,
): GroundMesh {
    const across = columns + 1;
    const shown = new Float32Array(across * (rows + 1));
    const covered = new Uint8Array(shown.length);

    for (let column = 0; column <= columns; column++) {
        let front = Infinity;

        for (let row = rows; row >= 0; row--) {
            const index = row * across + column;
            const own = (first.ty + row) * TILE - liftAt(first.tx + column, first.ty + row);

            covered[index] = own > front ? 1 : 0;
            front = Math.min(front, own);
            shown[index] = front;
        }
    }

    return {
        y: (column, row) => shown[row * across + column]!,
        hidden: (column, row) => covered[row * across + column] === 1,
    };
}
