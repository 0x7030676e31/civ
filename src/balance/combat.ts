/** The numbers of a fight at an old place. Time is in seconds; health is in points. */
export const COMBAT = {
    /** Seconds between one round of blows and the next. */
    round: 0.8,
    /** A fight that has gone on this long is broken off: the party turns back. */
    longest: 24,
    /** The chance that a blow misses. */
    miss: 0.25,
    person: {
        health: 14,
        /** What a person strikes for, before their trade is counted: this plus this much per point of aptitude. */
        strike: { base: 0.8, perAptitude: 2.2 },
        /** What the guardian's blows are worth against others', and how much less of each blow reaches them. */
        guardStrike: 1.25,
        guardTakes: 0.6,
        guardHealth: 4,
    },
    /** Per kind of foe: health and what it strikes for, at danger level one. */
    foe: {
        boar: { health: 12, strike: 3 },
        wolf: { health: 10, strike: 2.3 },
        direwolf: { health: 20, strike: 3.6 },
        bear: { health: 38, strike: 5.5 },
        shade: { health: 15, strike: 3.2 },
        polarbear: { health: 38, strike: 5.5 },
        crab: { health: 12, strike: 2.8 },
        serpent: { health: 42, strike: 5.5 },
        /** The cold, the hunger, the long road: not drawn, only felt. */
        weather: { health: 24, strike: 2.8 },
    } as Record<string, { health: number; strike: number }>,
    /** How much a foe's health and blows grow with each point of danger above one. */
    growth: { health: 0.18, strike: 0.07 },
    /** Of the foes' blows, the share that goes to the guardian while they stand. */
    toGuardian: 0.6,
    /** Who is left standing at the end but badly hurt, as a share of their health, is hurt for good. */
    badly: 0.3,
    /** The chance of not living through being brought down. */
    fall: { base: 0.04, routed: 0.05 },
};
