/*
 * The tuning of the Grand Chaos, in one place: how long each trial lasts, what feeds the hearth and
 * what harms it, and what the deeds cost.
 */

import type { OutbreakKind } from "../chaos/outbreaks";
import type { Stage } from "../chaos/finale";

export const STAGES: Stage[] = [
    { id: "omens", days: 1 },
    { id: "turning", days: 0.9 },
    { id: "lull", days: 0.3 },
    { id: "fracture", days: 0.9 },
    { id: "lull", days: 0.3 },
    { id: "unmaking", days: 0.9 },
];

/** The clock must be at least this full before the end can be called down early. */
export const CALL_FROM = 50;
/** A settlement of fewer than this is no longer one. */
export const FEWEST = 3;

/** Wood the hearth eats in a day of the Turning, and for each mouth on top. */
export const FUEL = { base: 90, each: 10 };
/** Health the hearth loses in a day without fuel. */
export const STARVED = 70;
/** Days between the harm each Turning does: cold bites people, drought sets fires, damp rots the stores. */
export const BITES = 0.08;
/** Share of the food the damp takes each time. */
export const DAMP = 0.1;
/** Seconds between the driving rains of a deluge. */
export const SQUALL = { every: 80, lasting: 22 };

/** How fast unrest rises in a day, and what each thing adds or takes away. */
export const UNREST = { start: 30, base: 118, chaos: 0.8, crowded: 8, hungry: 60, warden: 14, priest: 12 };
export const SOOTHING: Record<string, number> = {
    totem: 5,
    shrine: 15,
    temple: 30,
    cairn: 12,
    "great-hall": 25,
};
/** Days between the things angry people do, and what a blow at the hearth takes. */
export const TEMPER = 0.09;
export const BLOW = 10;
/** Share of the people who walk out when unrest boils over. */
export const SCHISM = 0.13;

/** Days between rifts in the Unmaking, how near they open and how they sap the hearth. */
/** They come faster as it goes on, and in a large village sometimes two at a time. */
export const TEARS = { first: 0.075, last: 0.045, crowd: 18, twice: 0.4 };
export const TEAR_FROM = 5;
export const TEAR_TO = 11;
export const DRAIN = { reach: 18, idle: 0.3, daily: 46, erupted: 12 };
export const UNMAKERS: OutbreakKind[] = [
    "leak",
    "embers",
    "hollow",
    "silence",
    "echo",
    "timepocket",
    "whispers",
];

/** Mending: what one spell of work gives the hearth, and the wood it takes. */
export const MEND = { wood: 2, health: 1 };

/** The calm a village can bring to its end, and the most a wild one adds: shares of every blow. */
export const MENACE = { least: 0.8, calm: 40, most: 0.6 };

/** The shield: how long it lasts, how much harm still lands, the Flux each raising costs. */
export const SHIELD = { seconds: 100, harm: 0.4, costs: [8, 14] };

/** What the deeds cost: food a head, and Flux. */
export const PRICE = { shareFood: 4, oathFlux: 25, kindleFlux: 15 };
