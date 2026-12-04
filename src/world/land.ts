import { MOUNTAIN_LEVEL, type Fields, type WorldGen } from "./worldgen";

/** Above this elevation the ground is bare rock: nothing grows there. */
export const ROCK_LINE = 0.53;

/** Terrain below this elevation is level: buildings can stand on it. */
export const LEVEL_GROUND = 0.44;

/** Elevation change per tile beyond which a slope cannot be walked. */
const STEEPEST_WALK = 0.07;

const probe = {} as Fields;

/**
 * Whether a spot (in tile units) is too steep to walk on, grow on or pave.
 * High peaks always are; foothills only where the ground drops sharply.
 */
export function isSteep(gen: WorldGen, x: number, y: number, elevation: number): boolean {
    if (elevation > MOUNTAIN_LEVEL) {
        return true;
    }

    if (elevation <= LEVEL_GROUND) {
        return false;
    }

    const east = gen.fields(x + 0.6, y, probe).elevation;
    const west = gen.fields(x - 0.6, y, probe).elevation;
    const south = gen.fields(x, y + 0.6, probe).elevation;
    const north = gen.fields(x, y - 0.6, probe).elevation;

    return Math.hypot(east - west, south - north) / 1.2 > STEEPEST_WALK;
}
