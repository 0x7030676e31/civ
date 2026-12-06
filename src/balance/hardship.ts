/*
 * How hard the world is. A first run should usually be lost, so the numbers that
 * decide it are gathered here to be weighed against one another.
 */

/** Days a hurt person needs to heal. A second hurt before then is fatal. */
export const HEALING_DAYS = 1.5;

/** Share of all food that goes off in a day, however well it is stored. */
export const ROT = 0.025;

/** Wood each standing building takes in repairs of a morning, and how many one missing load idles. */
export const UPKEEP = { wood: 0.8, idles: 6 };

/** Wood burned per person in a day of winter, and days between frostbites once it runs out. */
export const WINTER = { firewood: 1.2, bite: 0.16 };

/**
 * Surges: chaos breaking in waves. The first comes shortly after the grace period,
 * each is told of beforehand, and they swell as the clock fills.
 */
export const SURGE = {
    first: 1.5,
    every: 2.4,
    warning: 0.4,
    size: 1,
    /** One more blow for every this much of the clock. */
    swell: 28,
    /** From this much of the clock the worst troubles may come with it. */
    worst: 55,
};

/** What each rift bought off adds to the price of the next, and how fast that is forgotten in a day. */
export const BUYING_OFF = { dearer: 0.45, forgotten: 0.6, finale: 1.5 };
