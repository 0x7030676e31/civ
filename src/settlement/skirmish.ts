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
}

/** Where someone of the party stands, in world pixels. */
export interface Stand {
    id: number;
    x: number;
    y: number;
}

/** How a party member is drawn while the blows fall: shifted towards a foe, and swinging or not. */
export interface Stance {
    dx: number;
    dy: number;
    strike: boolean;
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

    /** How a person is doing in the fight, if they are in it. */
    private stanceFor(one: Stand, strike: boolean, toward: number): Stance {
        const fighter = this.combat?.fighters.find((entry) => entry.id === one.id);
        const swing = strike && Math.sin(this.clock * 9 + one.id) > -0.2;

        return {
            dx: swing ? toward * 3 : 0,
            dy: 0,
            strike: strike && !fighter?.down,
            health: fighter?.health ?? 0,
            max: fighter?.max ?? 1,
            down: !!fighter?.down,
        };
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
            const person = stood.get(blow.person);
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

    update(delta: number, party: Stand[]) {
        this.clock += delta;
        this.stances.clear();
        this.clashes = [];
        this.party = party;

        const stood = new Map(party.map((one) => [one.id, one]));

        if (this.stage === "fighting" && this.combat) {
            this.owed += delta;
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
                const mark = foe.target === null ? undefined : stood.get(foe.target);
                const aim = mark ? { x: mark.x + (foe.x < mark.x ? -11 : 11), y: mark.y } : foe.spot;
                const lunging = Math.sin(this.clock * SKIRMISH.lunge.rate + foe.phase) > 0.2;

                if (!this.step(foe, aim, pace * 1.3, delta) && mark) {
                    foe.flip = mark.x < foe.x;
                }

                if (mark && !foe.moving && lunging) {
                    foe.x += (mark.x > foe.x ? 1 : -1) * SKIRMISH.lunge.reach * 0.2;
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

        if (this.stage !== "fighting" || !this.combat) {
            return;
        }

        // Fighters answer their nearest foe; the rest stand back.
        for (const one of party) {
            const fighter = this.combat.fighters.find((entry) => entry.id === one.id);
            const near = this.foes
                .filter((foe) => !foe.fallen && !foe.hidden)
                .sort(
                    (a, b) => Math.hypot(a.x - one.x, a.y - one.y) - Math.hypot(b.x - one.x, b.y - one.y),
                )[0];
            const toward = near && near.x > one.x ? 1 : -1;

            this.stances.set(
                one.id,
                this.stanceFor(one, !!fighter && !fighter.down && fighter.strike > 3, toward),
            );
        }
    }

    /** The party as it stood at the last update. */
    get stood(): Stand[] {
        return this.party;
    }
}
