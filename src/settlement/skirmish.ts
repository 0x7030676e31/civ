import { SKIRMISH } from "../balance/skirmish";
import { createRng, type Rng } from "../core/rng";
import type { Danger } from "./expedition";

/** One of the things that came for a party. */
export interface Foe {
    species: string;
    /** The one that leads a pack. */
    leader: boolean;
    x: number;
    y: number;
    flip: boolean;
    moving: boolean;
    /** Walk phase, advanced by the ground covered. */
    gait: number;
    /** Whom it is after while the blows fall. */
    target: number | null;
    /** The ring spot it holds while it waits. */
    spot: { x: number; y: number };
    phase: number;
    /** Lying where it fell. */
    fallen: boolean;
    /** 1 whole, towards 0 as it is gone. */
    opacity: number;
}

/** Where someone of the party stands, in world pixels. */
export interface Stand {
    id: number;
    x: number;
    y: number;
    /** Whether they will strike back. */
    fighter: boolean;
}

/** How a party member is drawn while the blows fall: shifted towards a foe, and swinging or not. */
export interface Stance {
    dx: number;
    dy: number;
    strike: boolean;
}

export type Stage = "coming" | "fighting" | "after";

/** What the foes are: by the trouble they are. Exposure has no foes to show. */
export function foesFor(danger: Danger): { species: string; leader: boolean }[] {
    const { threat, level } = danger;

    if (threat === "exposure") {
        return [];
    }

    if (threat === "chaos") {
        return Array.from({ length: Math.min(3, 1 + Math.floor(level / 2)) }, () => ({
            species: "shade",
            leader: false,
        }));
    }

    if (level < 1.5) {
        return [{ species: "boar", leader: false }];
    }

    if (level < 3) {
        const wolves = Math.min(4, 2 + Math.floor((level - 1.5) / 0.5));
        const pack = Array.from({ length: wolves }, () => ({ species: "wolf", leader: false }));

        // A big pack has something bigger at its head.
        if (level >= 2.4) {
            pack[0] = { species: "direwolf", leader: true };
        }

        return pack;
    }

    return [
        { species: "bear", leader: true },
        ...(level >= 3.6 ? [{ species: "direwolf", leader: false }] : []),
    ];
}

/** The picture of a meeting with trouble: the foes come, the blows fall, and what is left goes. */
export class Skirmish {
    stage: Stage = "coming";
    foes: Foe[];
    /** Seconds in the stage. */
    clock = 0;
    /** Set when the fight is over: whether the party held. */
    held: boolean | null = null;
    stances = new Map<number, Stance>();
    /** Where blows are landing this moment. */
    clashes: { x: number; y: number }[] = [];
    private rng: Rng;

    constructor(
        seed: string,
        readonly centre: { x: number; y: number },
        danger: Danger,
        away: number,
    ) {
        this.rng = createRng(hashOf(seed));
        const kinds = foesFor(danger);

        this.foes = kinds.map(({ species, leader }, index) => {
            const angle = away + (index - (kinds.length - 1) / 2) * 0.45 + this.rng.range(-0.15, 0.15);
            const from = SKIRMISH.from + this.rng.range(-20, 20);
            const spotAngle = angle + this.rng.range(-0.2, 0.2);

            return {
                species,
                leader,
                x: centre.x + Math.cos(angle) * from,
                y: centre.y + Math.sin(angle) * from,
                flip: false,
                moving: true,
                gait: this.rng.range(0, 1),
                target: null,
                // They gather in front of the place, where they can be seen.
                spot: {
                    x: centre.x + Math.cos(spotAngle) * SKIRMISH.ring * (leader ? 1.3 : 1),
                    y: centre.y + SKIRMISH.ring * 0.7 + Math.sin(spotAngle) * 8,
                },
                phase: this.rng.range(0, Math.PI * 2),
                fallen: false,
                opacity: species === "shade" ? 0 : 1,
            };
        });
    }

    /** The blows begin. */
    fight(party: Stand[], guardian: number | null) {
        this.stage = "fighting";
        this.clock = 0;

        this.foes.forEach((foe, index) => {
            // The one in front draws the leader and the first of the rest.
            const front = guardian !== null && (foe.leader || index === 0);

            foe.target = front
                ? guardian
                : (party[this.rng.int(0, Math.max(0, party.length - 1))]?.id ?? null);
        });
    }

    /** It is over: the party held or it did not. */
    end(held: boolean) {
        this.stage = "after";
        this.clock = 0;
        this.held = held;

        if (held) {
            // Some of what came does not get up.
            this.foes.forEach((foe, index) => {
                foe.fallen = foe.species !== "shade" && index % 3 === 1;
            });
        }
    }

    get done(): boolean {
        return this.stage === "after" && this.clock > SKIRMISH.after;
    }

    private step(foe: Foe, to: { x: number; y: number }, speed: number, delta: number): boolean {
        const dx = to.x - foe.x;
        const dy = to.y - foe.y;
        const distance = Math.hypot(dx, dy);

        if (distance < 2) {
            foe.moving = false;

            return false;
        }

        const stride = Math.min(distance, speed * delta);

        foe.x += (dx / distance) * stride;
        foe.y += (dy / distance) * stride;
        foe.gait += stride / 22;
        foe.moving = true;

        if (Math.abs(dx) > 1) {
            foe.flip = dx < 0;
        }

        return true;
    }

    update(delta: number, party: Stand[]) {
        this.clock += delta;
        this.stances.clear();
        this.clashes = [];

        const stood = new Map(party.map((one) => [one.id, one]));

        for (const foe of this.foes) {
            const pace = SKIRMISH.pace[foe.species] ?? 40;

            if (foe.species === "shade" && this.stage === "coming") {
                foe.opacity = Math.min(1, foe.opacity + delta * 0.4);
            }

            if (foe.fallen) {
                foe.moving = false;
                foe.opacity = Math.max(0, foe.opacity - delta / SKIRMISH.after);

                continue;
            }

            if (this.stage === "coming") {
                if (!this.step(foe, foe.spot, pace, delta)) {
                    foe.flip = foe.spot.x > this.centre.x;
                }
            } else if (this.stage === "fighting") {
                const mark = foe.target === null ? undefined : stood.get(foe.target);
                const aim = mark ? { x: mark.x + (foe.x < mark.x ? -11 : 11), y: mark.y } : foe.spot;
                const lunging = Math.sin(this.clock * SKIRMISH.lunge.rate + foe.phase) > 0.2;

                if (!this.step(foe, aim, pace * 1.3, delta) && mark) {
                    foe.flip = mark.x < foe.x;
                }

                if (mark && !foe.moving && lunging) {
                    foe.x += (mark.x > foe.x ? 1 : -1) * SKIRMISH.lunge.reach * 0.2;
                    this.clashes.push({ x: (foe.x + mark.x) / 2, y: (foe.y + mark.y) / 2 });
                }
            } else if (this.held) {
                // Driven off: away from the place, faster, and gone.
                const away = {
                    x: foe.x + (foe.x - this.centre.x) * 4,
                    y: foe.y + (foe.y - this.centre.y) * 4,
                };

                this.step(foe, away, pace * 1.6, delta);
                foe.opacity = Math.max(0, foe.opacity - delta / SKIRMISH.after);
            } else if (this.clock > 2) {
                // The party has turned back; what came for it loses interest.
                const away = {
                    x: foe.x + (foe.x - this.centre.x) * 4,
                    y: foe.y + (foe.y - this.centre.y) * 4,
                };

                this.step(foe, away, pace * 0.8, delta);
                foe.opacity = Math.max(0, foe.opacity - delta / SKIRMISH.after);
            } else {
                foe.moving = false;
            }
        }

        if (this.stage !== "fighting") {
            return;
        }

        // Fighters answer their nearest foe; the rest stand back.
        for (const one of party) {
            const near = this.foes
                .filter((foe) => !foe.fallen && foe.target !== null)
                .sort(
                    (a, b) => Math.hypot(a.x - one.x, a.y - one.y) - Math.hypot(b.x - one.x, b.y - one.y),
                )[0];

            if (!near) {
                continue;
            }

            const toward = near.x > one.x ? 1 : -1;
            const swing = one.fighter && Math.sin(this.clock * 9 + one.id) > -0.2;

            this.stances.set(one.id, {
                dx: swing ? toward * 3 : 0,
                dy: 0,
                strike: one.fighter,
            });
        }
    }
}

function hashOf(seed: string): number {
    let hash = 2166136261;

    for (let i = 0; i < seed.length; i++) {
        hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
    }

    return hash >>> 0;
}
