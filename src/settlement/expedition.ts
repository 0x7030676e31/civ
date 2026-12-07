import { createRng, hashSeed } from "../core/rng";
import { APTITUDE, DANGER, type Threat } from "../balance/expedition";
import { easing, fighterOf, rehearse, type Fighter } from "./combat";
import type { Job } from "../game/jobs";
import type { Site, SiteKind } from "./sites";

/** What waits at an old place: the kind of trouble, how much of it, and what to call it. */
export type Region = "plain" | "cold" | "coast";

export interface Danger {
    threat: Threat;
    /** What the country is like, which decides which beasts it is: cold lands have white bears, coasts crabs and serpents. */
    region?: Region;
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
    city: "beasts",
    vault: "chaos",
};

const THREATS: Threat[] = ["beasts", "exposure", "chaos"];

const BEASTS: Record<Region, string[]> = {
    plain: ["a boar", "a pack of wolves", "something large that hunts"],
    cold: ["a lone wolf", "a pack of wolves", "a great white bear"],
    coast: ["a giant crab", "a scuttling pack of crabs", "a sea serpent"],
};

const NAMES: Record<Threat, string[]> = {
    beasts: BEASTS.plain,
    exposure: ["a hard night in the open", "bitter weather", "a long hungry march"],
    chaos: ["restless shapes", "twisted things", "something that should not be"],
};

/** How dangerous a place is. It is always the same for the same place, so that it can be shown first. */
export function dangerOf(
    seed: string,
    site: Site,
    camp: { tx: number; ty: number },
    era: number,
    region: Region = "plain",
): Danger {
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
    const names = threat === "beasts" ? BEASTS[region] : NAMES[threat];

    return { threat, level, region, name: names[Math.min(names.length - 1, Math.floor(level / 1.5))]! };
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
    level?: number;
}

/** The fighters a party makes against one kind of trouble. */
export function fightersOf(party: Member[], threat: Threat): Fighter[] {
    return party.map((one) => fighterOf(one.id, one.job, one.guard, threat, one.level));
}

/** What a party makes of a danger before it comes: well covered, thin, or open to it. Tried out many times over. */
export function cover(party: Member[], danger: Danger): "well" | "thin" | "open" {
    if (!party.length) {
        return "open";
    }

    const rng = createRng(hashSeed(party.map((one) => `${one.id}${one.job}${one.guard}`).join(",")));
    const fighters = fightersOf(party, danger.threat);
    const ease = easing(party.map((one) => one.job));
    const tries = 40;
    let won = 0;
    let down = 0;

    for (let i = 0; i < tries; i++) {
        const result = rehearse(fighters, danger, rng, ease);

        won += result.held ? 1 : 0;
        down += result.down.length;
    }

    const rate = won / tries;

    return rate >= 0.85 && down / tries < 0.7 ? "well" : rate >= 0.5 ? "thin" : "open";
}
