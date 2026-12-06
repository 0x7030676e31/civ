import { createRng, hashSeed, type Rng } from "../core/rng";
import {
    APTITUDE,
    DANGER,
    FALL,
    GUARD_STANDS,
    SCOUT_EASE,
    SCOUT_LIMIT,
    SHORT,
    type Threat,
} from "../balance/expedition";
import type { Job } from "../game/jobs";
import type { Site, SiteKind } from "./sites";

/** What waits at an old place: the kind of trouble, how much of it, and what to call it. */
export interface Danger {
    threat: Threat;
    level: number;
    /** What the people expect to meet. */
    name: string;
}

const USUAL: Record<SiteKind, Threat> = {
    ruin: "beasts",
    barrow: "chaos",
    camp: "beasts",
    stones: "exposure",
    grove: "chaos",
};

const THREATS: Threat[] = ["beasts", "exposure", "chaos"];

const NAMES: Record<Threat, string[]> = {
    beasts: ["a boar", "a pack of wolves", "something large that hunts"],
    exposure: ["a hard night in the open", "bitter weather", "a long hungry march"],
    chaos: ["restless shapes", "twisted things", "something that should not be"],
};

/** How dangerous a place is. It is always the same for the same place, so that it can be shown first. */
export function dangerOf(seed: string, site: Site, camp: { tx: number; ty: number }, era: number): Danger {
    const own = createRng(hashSeed(`${seed}:danger:${site.id}`));
    const away = Math.hypot(site.tx - camp.tx, site.ty - camp.ty);
    const level = Math.min(
        DANGER.most,
        Math.max(
            DANGER.least,
            away * DANGER.perTile +
                DANGER.kind[site.kind] +
                (era - 1) * DANGER.perAge +
                own.range(-0.15, 0.15),
        ),
    );
    // Now and then a place is not troubled in the usual way.
    const threat = own.chance(0.3) ? own.pick(THREATS) : USUAL[site.kind];
    const names = NAMES[threat];

    return { threat, level, name: names[Math.min(names.length - 1, Math.floor(level / 1.5))]! };
}

/** The word for a level of danger. */
export function dangerWord(level: number): string {
    return level < 1.2 ? "Low" : level < 2 ? "Moderate" : level < 3 ? "High" : "Deadly";
}

/** What each of a party is, in a word, for those who read the roster. */
export function roleOf(job: Job): string {
    const best = (Object.entries(APTITUDE[job]) as [Threat, number][]).sort((a, b) => b[1] - a[1])[0]!;

    if (job === "explorer") {
        return "Scout";
    }

    if (best[1] < 0.7) {
        return "Hand";
    }

    return { beasts: "Fighter", exposure: "Provider", chaos: "Warder" }[best[0]];
}

export interface Member {
    id: number;
    job: Job;
    guard: boolean;
}

/** How much a party can hold against a kind of trouble. */
export function holdAgainst(party: Member[], threat: Threat): number {
    return party.reduce(
        (sum, member) => sum + APTITUDE[member.job][threat] * (member.guard ? GUARD_STANDS : 1),
        0,
    );
}

/** What a party makes of a danger before it comes: well covered, thin, or open to it. */
export function cover(party: Member[], danger: Danger): "well" | "thin" | "open" {
    if (!party.length) {
        return "open";
    }

    const ratio = holdAgainst(party, danger.threat) / (danger.level * easing(party));

    return ratio >= 1.15 ? "well" : ratio >= 0.8 ? "thin" : "open";
}

/** Scouts take the edge off trouble by seeing it first. */
function easing(party: Member[]): number {
    return 1 - Math.min(SCOUT_LIMIT, party.filter((member) => member.job === "explorer").length * SCOUT_EASE);
}

export interface Meeting {
    /** How far the party fell short; below nothing means it held. */
    short: number;
    /** Those who were struck, the one in front first, and which of them did not live. */
    struck: { id: number; dies: boolean }[];
    /** Whether the party must turn back with nothing. */
    routed: boolean;
}

/** What comes of a meeting: who is hurt, who does not live, and whether the party goes on. */
export function meet(party: Member[], danger: Danger, rng: Rng): Meeting {
    const power = danger.level * easing(party) * rng.range(...DANGER.swing);
    const short = power - holdAgainst(party, danger.threat);

    if (short <= 0 || !party.length) {
        return { short: Math.min(short, 0), struck: [], routed: false };
    }

    // The guardian stands in front; with none, it falls on whoever it falls on.
    const front = party.find((member) => member.guard) ?? rng.pick(party);
    const rest = party.filter((member) => member !== front);
    const hits = [front];

    if (short >= SHORT.badly && rest.length) {
        hits.push(rng.pick(rest));
    }

    const dies = Math.min(FALL.most, FALL.base + FALL.perShort * Math.max(0, short - SHORT.hurt));

    return {
        short,
        struck: hits.map((member) => ({ id: member.id, dies: rng.chance(dies) })),
        routed: short >= SHORT.hurt,
    };
}
