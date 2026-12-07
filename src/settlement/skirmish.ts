import { COMBAT } from "../balance/combat";
import { SKIRMISH } from "../balance/skirmish";
import { createRng, hashSeed, type Rng } from "../core/rng";
import { Combat, type Fighter, type Result } from "./combat";
import type { Danger } from "./expedition";

/** One of the things that came for a party. */
export interface Foe {
    species: string;
    /** The one that leads a pack. */
    leader: boolean;
    /** Not drawn: the cold and the long road are only felt. */
    hidden: boolean;
    x: number;
    y: number;
    flip: boolean;
    moving: boolean;
    /** Walk phase, advanced by the ground covered. */
    gait: number;
    /** Whom it is after while the blows fall. */
    target: number | null;
    /** The spot it holds while it waits. */
    spot: { x: number; y: number };
    phase: number;
    /** Lying where it fell. */
    fallen: boolean;
    /** 1 whole, towards 0 as it is gone. */
    opacity: number;
    health: number;
    max: number;
    /** How far it is thrust at its target this moment, in pixels along the way it faces. */
    lunge: number;
}

/** Where someone of the party stands, in world pixels. */
export interface Stand {
    id: number;
    x: number;
    y: number;
}

/** How a party member is drawn while the blows fall: shifted towards a foe, and swinging or not. */
export interface Stance {
    /** How far they are drawn from where they stand, as they take their places and close with the foes. */
    dx: number;
    dy: number;
    /** Which way they face, and whether they are on the move. */
    flip: boolean;
    moving: boolean;
    gait: number;
    strike: boolean;
    /** Whether the blows are falling, which is when health is shown. */
    fighting: boolean;
    health: number;
    max: number;
    down: boolean;
}

export type Stage = "coming" | "fighting" | "after";

/** The picture of a meeting with trouble, and the fight itself: the foes come, the blows fall, what is left goes. */
export class Skirmish {
    stage: Stage = "coming";
    foes: Foe[];
    /** Seconds in the stage. */
    clock = 0;
    combat: Combat | null = null;
    /** Set once the fight is over. */
    result: Result | null = null;
    stances = new Map<number, Stance>();
    /** Where blows are landing this moment. */
    clashes: { x: number; y: number }[] = [];
    private rng: Rng;
    private owed = 0;
    private flare = 0;
    private party: Stand[] = [];
    /** Where each of the party is drawn: they spread out, step up to the foes and come back. */
    private members = new Map<
        number,
        { x: number; y: number; flip: boolean; moving: boolean; gait: number }
    >();

    constructor(
        seed: string,
        readonly centre: { x: number; y: number },
        readonly danger: Danger,
        away: number,
        private easing: number,
    ) {
        this.rng = createRng(hashSeed(seed));
        const probe = new Combat([], danger);

        this.foes = probe.enemies.map(({ species, leader, health, max }, index) => {
            const angle =
                away + (index - (probe.enemies.length - 1) / 2) * 0.45 + this.rng.range(-0.15, 0.15);
            const from = SKIRMISH.from + this.rng.range(-20, 20);
            const spotAngle = angle + this.rng.range(-0.2, 0.2);
            const hidden = species === "weather";

            return {
                species,
                leader,
                hidden,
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
                health,
                max,
                lunge: 0,
            };
        });
    }

    /** The blows begin. */
    fight(party: Fighter[]) {
        this.stage = "fighting";
        this.clock = 0;
        this.combat = new Combat(party, this.danger, this.easing);

        const guardian = this.combat.guardian?.id ?? null;

        this.foes.forEach((foe, index) => {
            // The one in front draws the leader and the first of the rest.
            foe.target =
                guardian !== null && (foe.leader || index === 0)
                    ? guardian
                    : (party[this.rng.int(0, Math.max(0, party.length - 1))]?.id ?? null);
        });
    }

    /** The fight is over, or the party was called off. */
    private finish(result: Result) {
        this.stage = "after";
        this.clock = 0;
        this.result = result;
    }

    /** Called off before the blows fell: whatever came loses interest. */
    dismiss() {
        this.finish({ held: false, routed: true, down: [], hurt: [] });
    }

    get done(): boolean {
        return this.stage === "after" && this.clock > SKIRMISH.after + 2;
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

    /** Lands a round of blows and shows where they fell. */
    private strikeRound(stood: Map<number, Stand>) {
        const combat = this.combat!;

        for (const blow of combat.round(this.rng)) {
            const person = this.members.get(blow.person) ?? stood.get(blow.person);
            const foe = this.foes[blow.enemy]!;

            if (person && !foe.hidden) {
                this.clashes.push({ x: (person.x + foe.x) / 2, y: (person.y + foe.y) / 2 });
            }
        }

        combat.enemies.forEach((enemy, index) => {
            const foe = this.foes[index]!;

            foe.health = enemy.health;
            foe.fallen = enemy.health <= 0 && !foe.hidden;
        });

        if (combat.over) {
            this.finish(combat.result());
        }
    }

    /** The party member a foe is after: its mark if it still stands, otherwise the nearest who does. */
    private markOf(foe: Foe): { x: number; y: number } | undefined {
        const standing = (this.combat?.standing ?? []).filter((one) => this.members.has(one.id));
        const held = standing.find((one) => one.id === foe.target);
        const mark =
            held ??
            standing.sort(
                (a, b) =>
                    Math.hypot(this.members.get(a.id)!.x - foe.x, this.members.get(a.id)!.y - foe.y) -
                    Math.hypot(this.members.get(b.id)!.x - foe.x, this.members.get(b.id)!.y - foe.y),
            )[0];

        foe.target = mark?.id ?? null;

        return mark ? this.members.get(mark.id) : undefined;
    }

    /** Where each member of the party takes their place: a line across the front of the place, the guardian a step forward. */
    private formation(party: Stand[]): Map<number, { x: number; y: number }> {
        const ahead = this.foes.reduce(
            (sum, foe) => ({ x: sum.x + foe.spot.x - this.centre.x, y: sum.y + foe.spot.y - this.centre.y }),
            { x: 0, y: 0 },
        );
        const length = Math.hypot(ahead.x, ahead.y) || 1;
        const front = { x: ahead.x / length, y: ahead.y / length };
        const along = { x: -front.y, y: front.x };
        const guardian = this.combat?.guardian?.id;
        const places = new Map<number, { x: number; y: number }>();

        party.forEach((one, index) => {
            const slot = (index - (party.length - 1) / 2) * 20;
            const forward = one.id === guardian ? 9 : -3;

            places.set(one.id, {
                x: this.centre.x + along.x * slot + front.x * forward,
                y: this.centre.y + along.y * slot + front.y * forward + 4,
            });
        });

        return places;
    }

    /** Moves the party about as the fight goes: into line, up to the nearest foe if they fight, back when it is over. */
    private moveMembers(party: Stand[], delta: number) {
        const places = this.formation(party);
        const alive = this.foes.filter((foe) => !foe.fallen && !foe.hidden);

        for (const one of party) {
            const member = this.members.get(one.id) ?? {
                x: one.x,
                y: one.y,
                flip: false,
                moving: false,
                gait: 0,
            };
            let aim = places.get(one.id) ?? { x: one.x, y: one.y };
            const fighter = this.combat?.fighters.find((entry) => entry.id === one.id);

            if (this.stage === "after") {
                aim = { x: one.x, y: one.y };
            } else if (this.stage === "fighting" && fighter && !fighter.down) {
                const near = alive.sort(
                    (a, b) =>
                        Math.hypot(a.x - member.x, a.y - member.y) -
                        Math.hypot(b.x - member.x, b.y - member.y),
                )[0];

                if (near) {
                    aim = { x: near.x + (near.x < member.x ? 12 : -12), y: near.y + 1 };
                }
            }

            const dx = aim.x - member.x;
            const dy = aim.y - member.y;
            const distance = Math.hypot(dx, dy);
            const stride = Math.min(distance, SKIRMISH.walk * delta);

            member.moving = distance > 1.5;

            if (member.moving) {
                member.x += (dx / distance) * stride;
                member.y += (dy / distance) * stride;
                member.gait += stride / 16;
                member.flip = Math.abs(dx) > 0.5 ? dx < 0 : member.flip;
            } else if (alive.length && this.stage !== "after") {
                const target = alive.sort(
                    (a, b) =>
                        Math.hypot(a.x - member.x, a.y - member.y) -
                        Math.hypot(b.x - member.x, b.y - member.y),
                )[0]!;

                member.flip = target.x < member.x;
            }

            this.members.set(one.id, member);

            const offX = member.x - one.x;
            const offY = member.y - one.y;
            const engaged = this.stage !== "after" || Math.hypot(offX, offY) > 1.5;

            if (engaged) {
                this.stances.set(one.id, {
                    dx: offX,
                    dy: offY,
                    flip: member.flip,
                    moving: member.moving,
                    gait: member.gait,
                    // Everyone still on their feet strikes once they are up against a foe.
                    strike: this.stage === "fighting" && !member.moving && !!fighter && !fighter.down,
                    fighting: this.stage === "fighting",
                    health: fighter?.health ?? 0,
                    max: fighter?.max ?? 1,
                    down: !!fighter?.down,
                });
            }
        }

        for (const id of [...this.members.keys()]) {
            if (!party.some((one) => one.id === id)) {
                this.members.delete(id);
            }
        }
    }

    update(delta: number, party: Stand[]) {
        this.clock += delta;
        this.stances.clear();
        this.clashes = [];
        this.party = party;

        const stood = new Map(party.map((one) => [one.id, one]));

        this.moveMembers(party, delta);

        if (this.stage === "fighting" && this.combat) {
            // The blows do not begin until somebody is up against a foe (or a while has gone by).
            const contact = [...this.members.values()].some((member) =>
                this.foes.some(
                    (foe) =>
                        !foe.fallen && !foe.hidden && Math.hypot(foe.x - member.x, foe.y - member.y) < 22,
                ),
            );

            if (contact || this.clock > 5 || this.foes.every((foe) => foe.hidden)) {
                this.owed += delta;
            }

            this.flare = Math.max(0, this.flare - delta);

            while (this.owed >= COMBAT.round && this.stage === "fighting") {
                this.owed -= COMBAT.round;
                this.strikeRound(stood);
            }
        }

        const held = this.result?.held ?? false;

        for (const foe of this.foes) {
            const pace = SKIRMISH.pace[foe.species] ?? 40;

            if (foe.species === "shade" && this.stage === "coming") {
                foe.opacity = Math.min(1, foe.opacity + delta * 0.4);
            }

            if (foe.fallen) {
                foe.moving = false;
                foe.opacity = this.stage === "after" ? Math.max(0, foe.opacity - delta / SKIRMISH.after) : 1;

                continue;
            }

            if (this.stage === "coming") {
                if (!this.step(foe, foe.spot, pace, delta)) {
                    foe.flip = foe.spot.x > this.centre.x;
                }
            } else if (this.stage === "fighting") {
                // Each goes to its mark and stays there, thrusting; when the mark is down it picks another.
                const mark = this.markOf(foe);
                const aim = mark ? { x: mark.x + (foe.x < mark.x ? -13 : 13), y: mark.y + 1 } : foe.spot;

                foe.lunge = 0;

                // Once it is up against its mark it holds its ground; the mark comes the rest of the way.
                const close = !!mark && Math.hypot(mark.x - foe.x, mark.y - foe.y) <= 16;
                const arrived = close || !this.step(foe, aim, pace * 1.3, delta);

                if (close) {
                    foe.moving = false;
                }

                if (arrived && mark) {
                    foe.flip = mark.x < foe.x;
                    foe.lunge =
                        Math.max(0, Math.sin(this.clock * SKIRMISH.lunge.rate + foe.phase)) *
                        SKIRMISH.lunge.reach;
                }
            } else if (held || this.clock > 2) {
                // Driven off, or having lost interest: away from the place, and gone.
                const away = {
                    x: foe.x + (foe.x - this.centre.x) * 4,
                    y: foe.y + (foe.y - this.centre.y) * 4,
                };

                this.step(foe, away, pace * (held ? 1.6 : 0.8), delta);
                foe.opacity = Math.max(0, foe.opacity - delta / SKIRMISH.after);
            } else {
                foe.moving = false;
            }
        }
    }

    /** The party as it stood at the last update. */
    get stood(): Stand[] {
        return this.party;
    }
}
