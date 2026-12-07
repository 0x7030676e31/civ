/** Profession levels: what is gained by doing the work, and what each level is worth. */
export const TITLES = [
    "Novice",
    "Apprentice",
    "Journeyman",
    "Skilled",
    "Adept",
    "Expert",
    "Master",
    "Grand master",
    "Sage",
    "Legend",
];

export const LEVELS = {
    /** Seconds of work needed to reach each level, from the first: so level two is at 300. */
    reach: [0, 300, 800, 1600, 2700, 4200, 6200, 8800, 12000, 16000],
    /** The highest level that can be reached in an age: two more with each. */
    cap: (era: number) => Math.min(10, 1 + 2 * era),
    /** Each level past the first makes work this much faster... */
    speed: 0.07,
    /** ...and gives this much more chance, per gathering, of an extra load. */
    extra: 0.09,
    /** ...and this much more health and harder blows in a fight. */
    fight: 0.1,
    /** Explorers see one more tile for each this many levels past the first. */
    sight: 2,
    /** What a fight is worth, in seconds of work, to each who was in it, and the more for a win. */
    fought: 70,
    won: 50,
    /** What an expedition's search is worth. */
    searched: 40,
};

/** The level that so much work comes to, held back by what the age allows. */
export function levelOf(experience: number, cap: number): number {
    let level = 1;

    while (level < LEVELS.reach.length && level < cap && experience >= LEVELS.reach[level]!) {
        level++;
    }

    return level;
}

/** How far on towards the next level, 0 to 1; a full bar when held back or at the top. */
export function progressOf(experience: number, cap: number): number {
    const level = levelOf(experience, cap);
    const next = LEVELS.reach[level];

    if (next === undefined || level >= cap) {
        return 1;
    }

    const from = LEVELS.reach[level - 1]!;

    return Math.max(0, Math.min(1, (experience - from) / (next - from)));
}
