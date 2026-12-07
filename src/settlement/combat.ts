import { COMBAT } from "../balance/combat";
import { APTITUDE, SCOUT_EASE, SCOUT_LIMIT, type Threat } from "../balance/expedition";
import type { Rng } from "../core/rng";
import type { Job } from "../game/jobs";
import type { Danger } from "./expedition";

/** Somebody of a party, as a fight sees them. */
export interface Fighter {
    id: number;
    job: Job;
    guard: boolean;
    health: number;
    max: number;
    strike: number;
    /** Down: out of the fight. */
    down: boolean;
}

export interface Enemy {
    species: string;
    leader: boolean;
    health: number;
    max: number;
    strike: number;
}

/** Who comes, by the trouble and how bad it is. Exposure is the weather itself. */
export function foesFor(danger: Danger): { species: string; leader: boolean }[] {
    const { threat, level } = danger;

    if (threat === "exposure") {
        return [{ species: "weather", leader: false }];
    }

    if (threat === "chaos") {
        return Array.from({ length: Math.min(3, 1 + Math.floor(level / 2)) }, () => ({
            species: "shade",
            leader: false,
        }));
    }

    if (danger.region === "coast") {
        if (level < 1.5) {
            return [{ species: "crab", leader: false }];
        }

        if (level < 3) {
            return Array.from({ length: level < 2 ? 2 : 3 }, () => ({ species: "crab", leader: false }));
        }

        return [
            { species: "serpent", leader: true },
            ...(level >= 3.6 ? [{ species: "crab", leader: false }] : []),
        ];
    }

    if (level < 1.5) {
        return [{ species: danger.region === "cold" ? "wolf" : "boar", leader: false }];
    }

    if (level < 3) {
        const wolves = level < 2 ? 2 : 3;
        const pack = Array.from({ length: wolves }, () => ({ species: "wolf", leader: false }));

        // A big pack has something bigger at its head.
        if (level >= 2.4) {
            pack[0] = { species: "direwolf", leader: true };
        }

        return pack;
    }

    return [
        { species: danger.region === "cold" ? "polarbear" : "bear", leader: true },
        ...(level >= 3.6 ? [{ species: "direwolf", leader: false }] : []),
    ];
}

/** The person's own strength: what a trade counts for against this trouble, with a guardian's edge. */
export function fighterOf(id: number, job: Job, guard: boolean, threat: Threat, level = 1): Fighter {
    const { health, strike, guardStrike, guardHealth } = COMBAT.person;
    // Experience hardens and sharpens: a point of level is a tenth more of each.
    const gain = 1 + (level - 1) * 0.1;
    const max = (health + (guard ? guardHealth : 0)) * gain;
    const blow =
        (strike.base + strike.perAptitude * APTITUDE[job][threat]) * (guard ? guardStrike : 1) * gain;

    return { id, job, guard, health: max, max, strike: blow, down: false };
}

/** How much of what a party meets is blunted by its scouts seeing it first. */
export function easing(jobs: Job[]): number {
    return 1 - Math.min(SCOUT_LIMIT, jobs.filter((job) => job === "explorer").length * SCOUT_EASE);
}

/** One blow: whether the party struck, which of the party it was, and which of the foes. */
export interface Blow {
    person: number;
    enemy: number;
    byParty: boolean;
}

export interface Result {
    /** Whether every foe is down. */
    held: boolean;
    /** Whether the party must turn back. */
    routed: boolean;
    /** Those brought down, and those left badly hurt. */
    down: number[];
    hurt: number[];
}

/** A fight, a round at a time. Its rounds are the same whether it is watched or only tried out. */
export class Combat {
    readonly fighters: Fighter[];
    readonly enemies: Enemy[];
    elapsed = 0;
    private easing: number;

    constructor(party: Fighter[], danger: Danger, easingOf = 1) {
        this.fighters = party;
        this.easing = easingOf;

        const { growth, foe } = COMBAT;
        const up = Math.max(0, danger.level - 1);

        this.enemies = foesFor(danger).map(({ species, leader }) => {
            const base = foe[species]!;
            const max = base.health * (1 + growth.health * up);

            return { species, leader, health: max, max, strike: base.strike * (1 + growth.strike * up) };
        });
    }

    get standing(): Fighter[] {
        return this.fighters.filter((one) => !one.down);
    }

    get alive(): Enemy[] {
        return this.enemies.filter((one) => one.health > 0);
    }

    get guardian(): Fighter | undefined {
        return this.fighters.find((one) => one.guard);
    }

    /** Whether the party is beaten: its guardian is down, or half of it. */
    get beaten(): boolean {
        const guardian = this.guardian;

        return (
            !this.standing.length ||
            (!!guardian && guardian.down) ||
            this.standing.length * 2 < this.fighters.length
        );
    }

    get over(): boolean {
        return !this.alive.length || this.beaten || this.elapsed >= COMBAT.longest;
    }

    /** One round: each side lands its blows. Returns who struck whom. */
    round(rng: Rng): Blow[] {
        this.elapsed += COMBAT.round;

        const blows: Blow[] = [];

        // The party strikes the foe that has been hurt most, the way a fight naturally goes.
        for (const one of this.standing) {
            const target = [...this.alive].sort((a, b) => a.health - b.health)[0];

            if (!target) {
                break;
            }

            if (rng.chance(COMBAT.miss)) {
                continue;
            }

            target.health = Math.max(0, target.health - one.strike * rng.range(0.6, 1.4));
            blows.push({ person: one.id, enemy: this.enemies.indexOf(target), byParty: true });
        }

        const guardian = this.guardian && !this.guardian.down ? this.guardian : null;

        for (const [index, foe] of this.enemies.entries()) {
            if (foe.health <= 0) {
                continue;
            }

            const front = guardian && (foe.leader || rng.chance(COMBAT.toGuardian));
            const pool = this.standing;
            const target = front ? guardian : pool[Math.floor(rng.range(0, pool.length))];

            if (!target) {
                break;
            }

            const felt = target.guard ? COMBAT.person.guardTakes : 1;

            target.health = Math.max(
                0,
                target.health - foe.strike * this.easing * felt * rng.range(0.8, 1.2),
            );
            target.down = target.health <= 0;
            blows.push({ person: target.id, enemy: index, byParty: false });
        }

        return blows;
    }

    result(): Result {
        const down = this.fighters.filter((one) => one.down).map((one) => one.id);
        const hurt = this.standing.filter((one) => one.health < one.max * COMBAT.badly).map((one) => one.id);
        const held = !this.alive.length;

        return { held, routed: !held, down, hurt };
    }
}

/** Fights it through at once, as a rehearsal. */
export function rehearse(party: Fighter[], danger: Danger, rng: Rng, easingOf = 1): Result {
    const combat = new Combat(
        party.map((one) => ({ ...one })),
        danger,
        easingOf,
    );

    while (!combat.over) {
        combat.round(rng);
    }

    return combat.result();
}
