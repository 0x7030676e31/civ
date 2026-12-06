import { DAY_SECONDS } from "../atmosphere/sky";
import { inGrace } from "../game/calendar";
import { CLOCK_PER_ERA } from "../game/eras";
import { SURGE } from "../game/hardship";
import { FLOOR_FIREPROOF } from "../game/resources";
import { smooth } from "../world/math";
import { boostOf, type Building } from "../settlement/settlement";
import type { World } from "../settlement/world";
import { bandAt, BANDS, type Band, type BandId } from "./bands";
import { buildingName, flammable, TROUBLES } from "./events";
import { districtOf, HeatMap } from "./heat";
import { Outbreaks, type OutbreakKind } from "./outbreaks";
import { pressureOn, type Pressure } from "./pressure";

/** Level moves towards its target at this rate per second: about half the way in half a day. */
const DRIFT = 0.69 / (DAY_SECONDS * 0.5);
/** Stirred-up or soothed chaos wears off over about a day. */
const FADE = 0.69 / DAY_SECONDS;
const HEAT_SECONDS = 2;
/** How much of the Grand Chaos clock passes in a day, calm and wild. */
const CLOCK_PER_DAY = { base: 3.5, wild: 5 };
/** Days between strangers turning up. */
const VISIT_EVERY = 3.5;
const BREAKS: OutbreakKind[] = [
    "leak",
    "blight",
    "whispers",
    "embers",
    "timepocket",
    "bloom",
    "hollow",
    "echo",
    "silence",
];

/** Fire: how fast it grows, damages, and is beaten back, per second. */
const FIRE = { start: 0.35, grow: 0.012, damage: 1 / 45, fought: 0.075, rained: 0.025, spread: 0.02 };

export interface ChaosAction {
    id: "gathering" | "misrule";
    name: string;
    detail: string;
    food: number;
    effect: number;
    flux: number;
}

export const ACTIONS: ChaosAction[] = [
    {
        id: "gathering",
        name: "Hold a gathering",
        detail: "Songs by the fire settle people",
        food: 15,
        effect: -12,
        flux: 0,
    },
    {
        id: "misrule",
        name: "Night of misrule",
        detail: "Stir things up on purpose, and catch the Flux",
        food: 15,
        effect: 16,
        flux: 3,
    },
];

export interface ChaosData {
    level: number;
    push: number;
    clock: number;
    nextTrouble: number;
    cooldowns: Record<string, number>;
    residue: [string, number][];
    nextOutbreak?: number;
    nextVisit?: number;
    surgeAt?: number | null;
    surgeTold?: boolean;
    outbreaks?: ReturnType<Outbreaks["toData"]>;
}

/**
 * The heart of the game: a meter that growth pushes up and calm pulls down, a map
 * of where it gathers, the troubles it brings and the clock running towards the
 * Grand Chaos.
 */
export class Chaos {
    /** 0 to 100. */
    level = 0;
    /** The part stirred up or soothed by events, which wears off. */
    push = 0;
    /** 0 to 100: how near the Grand Chaos is. */
    clock = 0;
    readonly heat = new HeatMap();
    pressure: Pressure = { sources: [], sinks: [], target: 0 };
    /** Chaos broken out in particular places, and the marks it leaves. */
    readonly outbreaks = new Outbreaks();
    burning: Building[] = [];

    private nextTrouble = 1;
    private nextOutbreak = 0.4;
    private nextVisit = 1;
    /** When the next surge breaks, in seconds since the founding, and whether it has been told of. */
    surgeAt: number | null = null;
    private surgeTold = false;
    private cooldowns: Record<string, number> = {};
    /** Heat left behind by troubles, by district. */
    private residue = new Map<string, number>();
    private sinceHeat = HEAT_SECONDS;

    get band(): Band {
        return bandAt(this.level);
    }

    /** Pushes chaos up or down for a while. */
    stir(amount: number) {
        this.push += amount;
        this.level = Math.max(0, Math.min(100, this.level + amount * 0.6));
    }

    /** Leaves heat behind where something went wrong. */
    scar(tx: number, ty: number, amount: number) {
        const { column, row } = districtOf(tx, ty);
        const id = `${column},${row}`;

        this.residue.set(id, (this.residue.get(id) ?? 0) + amount);
    }

    /** Sets the starting level to where things stand, without any drift. */
    settle(world: World) {
        this.heat.rebuild(world, this.residue);
        this.pressure = pressureOn(world);
        this.level = this.pressure.target;
    }

    ignite(world: World, building: Building) {
        building.fire = { strength: FIRE.start, damage: 0 };
        // One that went out a moment ago may still be listed, and must not burn twice over.
        this.burning = [...this.burning.filter((other) => other !== building), building];
        this.scar(building.tx, building.ty, 0.4);
        world.log(
            `Fire! The ${buildingName(building)} is burning. Wardens and idle hands will fight it.`,
            "bad",
        );
    }

    update(world: World, delta: number) {
        const days = delta / DAY_SECONDS;

        this.sinceHeat += delta;

        if (this.sinceHeat >= HEAT_SECONDS) {
            this.sinceHeat = 0;
            this.heat.rebuild(world, this.residue);
            this.pressure = pressureOn(world);

            for (const [id, amount] of this.residue) {
                const left = amount * Math.exp(-FADE * HEAT_SECONDS);

                if (left < 0.02) {
                    this.residue.delete(id);
                } else {
                    this.residue.set(id, left);
                }
            }
        }

        this.push = smooth(this.push, 0, FADE, delta);
        this.level = smooth(
            this.level,
            Math.max(0, Math.min(100, this.pressure.target + this.push)),
            DRIFT,
            delta,
        );
        world.stock.knowledge += world.insight * days;
        // A greater age hurries the end along.
        const haste = 1 + CLOCK_PER_ERA * (world.era - 1);

        if (!world.finale.begun) {
            this.clock = Math.min(
                100,
                this.clock + (CLOCK_PER_DAY.base + (this.level / 100) * CLOCK_PER_DAY.wild) * haste * days,
            );
        }

        this.burn(world, delta);
        this.outbreaks.update(world, delta);
        this.brew(world, days);
    }

    private burn(world: World, delta: number) {
        this.burning = this.burning.filter(
            (building) => building.fire && world.settlement.buildings.has(building.id),
        );

        for (const building of this.burning) {
            const { fire } = building;

            if (!fire) {
                continue;
            }

            const fighters = world.villagers.filter((villager) => villager.fighting === building.id).length;
            const watered = world.settlement
                .finished("well")
                .some((well) => Math.hypot(well.tx - building.tx, well.ty - building.ty) < 9 * boostOf(well));
            const beaten = fighters * FIRE.fought * (watered ? 1.7 : 1) + world.sky.now.rain * FIRE.rained;

            fire.strength = Math.min(1, fire.strength + (FIRE.grow - beaten) * delta);
            const proof = FLOOR_FIREPROOF[world.settlement.floorUnder(building)]!;

            fire.damage += Math.max(0, fire.strength) * FIRE.damage * (1 - proof) * delta;

            if (fire.strength <= 0) {
                building.fire = undefined;
                world.log(`The fire at the ${buildingName(building)} is out.`, "good");
            } else if (fire.damage >= 1) {
                building.fire = undefined;
                world.ruin(building);
            } else if (fire.strength > 0.8 && world.rng.chance(FIRE.spread * delta)) {
                const near = [...world.settlement.buildings.values()].find(
                    (other) =>
                        other !== building &&
                        flammable(other) &&
                        Math.hypot(other.tx - building.tx, other.ty - building.ty) < 5,
                );

                if (near) {
                    this.ignite(world, near);

                    return;
                }
            }
        }
    }

    /** Lets trouble ripen. Nothing happens during the grace period. */
    private brew(world: World, days: number) {
        // The end brings its own troubles, and crowds out all others.
        if (inGrace(world.elapsed) || !world.villagers.length || world.finale.begun) {
            return;
        }

        this.breakOut(world, days);
        this.visit(world, days);
        this.surge(world);

        const { troubleEvery } = this.band;

        if (!troubleEvery) {
            return;
        }

        // Trouble comes thicker as the end draws near.
        this.nextTrouble -= (days * (1 + this.clock / 100)) / troubleEvery;

        if (this.nextTrouble > 0) {
            return;
        }

        this.nextTrouble = world.rng.range(0.7, 1.35);

        this.trouble(world, this.band.id);
    }

    /** Lets one trouble strike, of those that come at a band or below it. */
    private trouble(world: World, worst: BandId) {
        const rank = (id: string) => BANDS.findIndex((band) => band.id === id);
        const troubles = TROUBLES.filter((entry) => rank(entry.from) <= rank(worst));

        // A trouble with nothing to strike passes the turn to another.
        for (let attempt = 0; attempt < 4; attempt++) {
            if (pickWeighted(world, troubles)?.strike(world)) {
                return;
            }
        }
    }

    /** Seconds until the next surge, once it has been told of. */
    get surgeIn(): number | null {
        return this.surgeTold ? this.surgeAt : null;
    }

    private surge(world: World) {
        this.surgeAt ??= world.elapsed + SURGE.first * DAY_SECONDS;

        if (!this.surgeTold && world.elapsed >= this.surgeAt - SURGE.warning * DAY_SECONDS) {
            this.surgeTold = true;
            world.log("The air thickens. A surge of chaos is coming: make ready.", "bad");
        }

        if (world.elapsed < this.surgeAt) {
            return;
        }

        this.surgeAt = world.elapsed + SURGE.every * DAY_SECONDS;
        this.surgeTold = false;
        world.log("The surge breaks!", "bad");

        const blows = SURGE.size + Math.floor(this.clock / SURGE.swell);

        for (let blow = 0; blow < blows; blow++) {
            if (blow % 2 === 0) {
                this.outbreaks.start(world, world.rng.pick(BREAKS));
            } else {
                this.trouble(world, this.clock >= SURGE.worst ? "collapse" : "turmoil");
            }
        }
    }

    private breakOut(world: World, days: number) {
        const { outbreakEvery, outbreaks } = this.band;

        if (!outbreakEvery) {
            return;
        }

        // A violet storm shakes things loose.
        const stormy = world.sky.now.violet > 0.5 ? 2 : 1;

        this.nextOutbreak -= (days * stormy) / outbreakEvery;

        if (this.nextOutbreak > 0 || this.outbreaks.active.length >= outbreaks) {
            return;
        }

        this.nextOutbreak = world.rng.range(0.7, 1.35);
        this.outbreaks.start(world, world.rng.pick(BREAKS));
    }

    private visit(world: World, days: number) {
        this.nextVisit -= days / VISIT_EVERY;

        if (this.nextVisit <= 0 && !this.outbreaks.list.some((entry) => entry.kind === "strangers")) {
            this.nextVisit = world.rng.range(0.7, 1.35);
            this.outbreaks.start(world, "strangers");
        }
    }

    // ───────────── deeds ─────────────

    /** Seconds until a deed can be done again; 0 when ready. */
    waitFor(world: World, action: ChaosAction): number {
        return Math.max(0, (this.cooldowns[action.id] ?? 0) - world.elapsed);
    }

    perform(world: World, id: ChaosAction["id"]): boolean {
        const action = ACTIONS.find((entry) => entry.id === id)!;

        if (this.waitFor(world, action) > 0 || world.food < action.food) {
            return false;
        }

        world.loseFood(action.food);
        world.stock.flux += action.flux;
        this.stir(action.effect);
        this.cooldowns[action.id] = world.elapsed + DAY_SECONDS;
        world.log(`${action.name}: chaos ${action.effect > 0 ? "rises" : "settles"}.`);

        return true;
    }

    toData(): ChaosData {
        return {
            level: this.level,
            push: this.push,
            clock: this.clock,
            nextTrouble: this.nextTrouble,
            cooldowns: this.cooldowns,
            residue: [...this.residue],
            nextOutbreak: this.nextOutbreak,
            nextVisit: this.nextVisit,
            surgeAt: this.surgeAt,
            surgeTold: this.surgeTold,
            outbreaks: structuredClone(this.outbreaks.toData()),
        };
    }

    restore(world: World, data: ChaosData) {
        this.level = data.level;
        this.push = data.push;
        this.clock = data.clock;
        this.nextTrouble = data.nextTrouble;
        this.cooldowns = { ...data.cooldowns };
        this.residue = new Map(data.residue);
        this.nextOutbreak = data.nextOutbreak ?? this.nextOutbreak;
        this.nextVisit = data.nextVisit ?? this.nextVisit;
        this.surgeAt = data.surgeAt ?? null;
        this.surgeTold = data.surgeTold ?? false;
        this.outbreaks.restore(data.outbreaks);
        this.burning = [...world.settlement.buildings.values()].filter((building) => building.fire);
        this.heat.rebuild(world, this.residue);
        this.pressure = pressureOn(world);
    }
}

function pickWeighted<T extends { weight: number }>(world: World, options: T[]): T | null {
    let roll = world.rng.range(
        0,
        options.reduce((sum, option) => sum + option.weight, 0),
    );

    for (const option of options) {
        roll -= option.weight;

        if (roll <= 0) {
            return option;
        }
    }

    return options[options.length - 1] ?? null;
}
