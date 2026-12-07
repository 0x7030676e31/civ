/** How a meeting with trouble is shown at an old place, in seconds, pixels and pixels per second. */
export const SKIRMISH = {
    /** What follows the fight before the last of it is gone. */
    after: 4,
    /** How far off the foes first show themselves. */
    from: 230,
    /** How far from the middle of the place they gather while the party waits. */
    ring: 30,
    pace: {
        wolf: 48,
        direwolf: 52,
        boar: 40,
        bear: 34,
        shade: 22,
        polarbear: 34,
        crab: 36,
    } as Record<string, number>,
    /** How far a foe lunges, and how fast. */
    /** How fast the party moves into line and up to the foes, in pixels a second. */
    walk: 44,
    lunge: { reach: 7, rate: 8 },
};
