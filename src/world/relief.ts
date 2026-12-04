import { HILL_LEVEL } from "./worldgen";

/** The furthest, in pixels, that raised terrain is pushed up the screen. */
export const MAX_LIFT = 72;

/** Screen offset of the ground at a given elevation. */
export function mountainLift(elevation: number): number {
    const rise = elevation - HILL_LEVEL - 0.04;

    if (rise <= 0) {
        return 0;
    }

    // Eases in gently at the foothills.
    const eased = rise < 0.1 ? (rise * rise) / 0.2 : rise - 0.05;

    return Math.min(MAX_LIFT, Math.round(eased * 82));
}
