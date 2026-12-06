/*
 * How fast chaos moves: how it drifts and fades, how quickly the clock to the Grand Chaos runs, how fire
 * spreads and how long rifts take to ripen and to be contained.
 */

import { DAY_SECONDS } from "../atmosphere/sky";
import type { OutbreakKind } from "../chaos/outbreaks";

/** Level moves towards its target at this rate per second: about half the way in half a day. */
export const DRIFT = 0.69 / (DAY_SECONDS * 0.5);
/** Stirred-up or soothed chaos wears off over about a day. */
export const FADE = 0.69 / DAY_SECONDS;
export const HEAT_SECONDS = 2;

/** How much of the Grand Chaos clock passes in a day, calm and wild. */
export const CLOCK_PER_DAY = { base: 3.5, wild: 5 };
/** Days between strangers turning up. */
export const VISIT_EVERY = 3.5;

/** Fire: how fast it grows, damages, and is beaten back, per second. */
export const FIRE = { start: 0.35, grow: 0.012, damage: 1 / 45, fought: 0.075, rained: 0.025, spread: 0.02 };

export const START = 0.25;
/** How often a hollow takes from the stores, and an anchored rift gives something up. */
export const TAKES = DAY_SECONDS / 6;
export const GIVES: Partial<Record<OutbreakKind, number>> = {
    hollow: DAY_SECONDS / 8,
    echo: DAY_SECONDS / 4,
    silence: DAY_SECONDS / 8,
};
/** Seconds for an untended outbreak to ripen fully. */
export const RIPEN = DAY_SECONDS * 1.2;
/** Seconds it takes one skilled person to contain a young outbreak. */
export const CONTAIN = 55;
/** How long a ripened outbreak lingers before burning itself out. */
export const LINGER = DAY_SECONDS * 1.3;
export const VISIT = DAY_SECONDS * 0.8;
export const STAIN = DAY_SECONDS * 1.5;

/** How much faster the Grand Chaos comes for each era reached. */
export const CLOCK_PER_ERA = 0.15;
