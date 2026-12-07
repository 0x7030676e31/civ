import type { Job } from "../game/jobs";

/** What an old place's danger is made of, in tiles from camp and ages. */
export const DANGER = {
    /** Danger of a place this many tiles out is one. */
    perTile: 1 / 30,
    least: 0.6,
    most: 4.5,
    /** Added for each age past the first. */
    perAge: 0.25,
    /** Added for the kind of place. */
    kind: { ruin: 0.3, barrow: 0.6, camp: 0, stones: 0.1, grove: -0.2, city: 0.9, vault: 1 },
    /** How much the dice move it, either way, when the party meets it. */
    swing: [0.85, 1.2] as [number, number],
};

/** Seconds between the first sign of trouble and its coming, in which a party may be called back. */
export const WARNING = 14;

/** How much a person holds against each kind of trouble, by what they do. */
export type Threat = "beasts" | "exposure" | "chaos";

export const APTITUDE: Record<Job, Record<Threat, number>> = {
    woodcutter: { beasts: 0.3, exposure: 0.5, chaos: 0.2 },
    stonecutter: { beasts: 0.3, exposure: 0.5, chaos: 0.2 },
    forager: { beasts: 0.25, exposure: 1, chaos: 0.2 },
    farmer: { beasts: 0.2, exposure: 0.6, chaos: 0.2 },
    fisher: { beasts: 0.2, exposure: 0.7, chaos: 0.2 },
    hunter: { beasts: 0.9, exposure: 0.9, chaos: 0.2 },
    builder: { beasts: 0.25, exposure: 0.4, chaos: 0.2 },
    warden: { beasts: 1.2, exposure: 0.4, chaos: 0.4 },
    priest: { beasts: 0.15, exposure: 0.4, chaos: 1 },
    "flux-weaver": { beasts: 0.15, exposure: 0.3, chaos: 1.2 },
    explorer: { beasts: 0.4, exposure: 0.7, chaos: 0.4 },
    idle: { beasts: 0.2, exposure: 0.3, chaos: 0.1 },
};

/** Each scout sees trouble this much sooner, which takes this much off it. */
export const SCOUT_EASE = 0.12;
export const SCOUT_LIMIT = 0.36;
/** A party with no guardian moves this much faster. */
export const HASTE = 1.2;

/** What a place pays, by its danger: the base haul is multiplied by this, and by a bonus for a party that came through unhurt. */
export const REWARD = { base: 0.5, perLevel: 0.7, flawless: 1.25 };
