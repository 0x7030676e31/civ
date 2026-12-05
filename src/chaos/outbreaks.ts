import { DAY_SECONDS } from "../atmosphere/sky";
import { inGrace } from "../game/calendar";
import type { Job } from "../game/jobs";
import { walkCost } from "../settlement/navigation";
import type { Tile } from "../settlement/tiles";
import type { World } from "../settlement/world";
import { flammable } from "./events";

/*
 * Chaos breaks out in a place. It spreads while nobody sees to it, and is ended
 * either by paying for a quick fix or by sending people to contain it, which
 * takes longer and brings something back. The game never stops to ask.
 */

export type OutbreakKind = "leak" | "blight" | "whispers" | "embers" | "strangers";

export interface OutbreakRules {
    name: string;
    text: string;
    /** The quick fix, and what it takes. */
    pay: { label: string; wood?: number; stone?: number; food?: number };
    /** What containing it by hand brings back. */
    reward: { flux?: number; knowledge?: number };
    /** What happens when it is left to ripen. */
    threat: string;
    /** Not chaos at all, but a visit: it neither spreads nor can be contained. */
    visit?: boolean;
}

export const OUTBREAKS: Record<OutbreakKind, OutbreakRules> = {
    leak: {
        name: "Flux leak",
        text: "Raw Flux seeps from a crack in the ground. The air around it hums.",
        pay: { label: "Wall it in", stone: 15 },
        reward: { flux: 6 },
        threat: "Left alone it tears open a second crack",
    },
    blight: {
        name: "Creeping blight",
        text: "Grey rot spreads through the soil. Nothing near it will grow.",
        pay: { label: "Burn offerings", food: 20 },
        reward: { knowledge: 5 },
        threat: "Left alone it takes every crop within reach",
    },
    whispers: {
        name: "Whispering ground",
        text: "Voices rise from nowhere. People who stray close lose their thread.",
        pay: { label: "Feast the fear away", food: 15 },
        reward: { knowledge: 8 },
        threat: "Left alone somebody follows the voices and is gone",
    },
    embers: {
        name: "Ember rift",
        text: "The earth glows from beneath and spits sparks.",
        pay: { label: "Smother it", wood: 25 },
        reward: { flux: 4 },
        threat: "Left alone it sets buildings alight",
    },
    strangers: {
        name: "Strangers at the edge",
        text: "Two travellers, thin and wary, wait to be asked in.",
        pay: { label: "Take them in", food: 15 },
        reward: {},
        threat: "Ignored, they move on",
        visit: true,
    },
};

export interface Outbreak {
    id: number;
    kind: OutbreakKind;
    tx: number;
    ty: number;
    /** 0 to 1. At 1 it does its worst. */
    strength: number;
    /** 0 to 1: how far those sent have got with it. */
    contained: number;
    /** Seconds it has lasted. */
    age: number;
    erupted: boolean;
}

/** Marks left on the land where something broke out, fading with time. */
export interface Stain {
    kind: OutbreakKind;
    tx: number;
    ty: number;
    radius: number;
    from: number;
    until: number;
}

/** How well each job contains chaos. Others cannot be sent. */
export const SKILL: Partial<Record<Job, number>> = {
    warden: 1,
    priest: 1.25,
    "flux-weaver": 1,
    idle: 0.45,
};

const START = 0.25;
/** Seconds for an untended outbreak to ripen fully. */
const RIPEN = DAY_SECONDS * 1.2;
/** Seconds it takes one skilled person to contain a young outbreak. */
const CONTAIN = 55;
/** How long a ripened outbreak lingers before burning itself out. */
const LINGER = DAY_SECONDS * 1.3;
const VISIT = DAY_SECONDS * 0.8;
const STAIN = DAY_SECONDS * 1.5;

/** How far an outbreak is felt, in tiles. */
export function reachOf(outbreak: Pick<Outbreak, "strength" | "kind">): number {
    return outbreak.kind === "strangers" ? 1.5 : 2.5 + outbreak.strength * 4.5;
}

export function within(outbreak: Outbreak, tx: number, ty: number): boolean {
    return Math.hypot(tx - outbreak.tx, ty - outbreak.ty) <= reachOf(outbreak);
}

const COMPASS = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];

/** Where something is, as seen from the camp. */
export function whereabouts(world: World, { tx, ty }: Tile): string {
    const dx = tx - world.site.tx;
    const dy = ty - world.site.ty;
    const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    const distance = Math.round(Math.hypot(dx, dy));

    return distance < 5 ? "in the camp" : `${COMPASS[(sector + 8) % 8]} of camp, ${distance} tiles`;
}

/** A walkable spot some way from another, favouring heated districts. */
function spotNear(world: World, around: Tile, from: number, to: number): Tile | null {
    const costOf = walkCost(world.settlement, "small");
    let best: { tile: Tile; heat: number } | null = null;

    for (let attempt = 0; attempt < 24; attempt++) {
        const angle = world.rng.range(0, Math.PI * 2);
        const distance = world.rng.range(from, to);
        const tile = {
            tx: Math.round(around.tx + Math.cos(angle) * distance),
            ty: Math.round(around.ty + Math.sin(angle) * distance),
        };

        if (costOf(tile.tx, tile.ty) === Infinity || world.settlement.buildingAt(tile.tx, tile.ty)) {
            continue;
        }

        const heat = world.chaos.heat.at(tile.tx, tile.ty) + world.rng.range(0, 0.25);

        if (!best || heat > best.heat) {
            best = { tile, heat };
        }
    }

    return best?.tile ?? null;
}

/** Where an outbreak of a kind likes to appear. */
function placeFor(world: World, kind: OutbreakKind): Tile | null {
    const buildings = [...world.settlement.buildings.values()];
    const favoured = buildings.filter((building) =>
        kind === "blight" ? building.crop : kind === "whispers" ? world.settlement.bedsIn(building) : true,
    );
    const anchor = favoured.length ? world.rng.pick(favoured) : null;

    if (kind === "strangers") {
        return spotNear(world, world.site, 7, 11);
    }

    if (kind === "blight" || kind === "whispers") {
        return spotNear(world, anchor ?? world.site, 4, 9);
    }

    return spotNear(world, anchor ?? world.site, 7, 20);
}

export class Outbreaks {
    list: Outbreak[] = [];
    stains: Stain[] = [];
    private nextId = 1;

    find(id: number): Outbreak | undefined {
        return this.list.find((entry) => entry.id === id);
    }

    /** The chaos outbreaks, visits aside. */
    get active(): Outbreak[] {
        return this.list.filter((entry) => !OUTBREAKS[entry.kind].visit);
    }

    start(world: World, kind: OutbreakKind, at?: Tile): Outbreak | null {
        const tile = at ?? placeFor(world, kind);

        if (!tile) {
            return null;
        }

        const outbreak: Outbreak = {
            id: this.nextId++,
            kind,
            tx: tile.tx,
            ty: tile.ty,
            strength: START,
            contained: 0,
            age: 0,
            erupted: false,
        };

        this.list.push(outbreak);
        world.log(
            `${OUTBREAKS[kind].name} ${whereabouts(world, outbreak)}.`,
            OUTBREAKS[kind].visit ? "plain" : "bad",
            outbreak.id,
        );

        return outbreak;
    }

    /** Ends an outbreak, leaving its mark on the land. */
    private end(world: World, outbreak: Outbreak) {
        this.list = this.list.filter((entry) => entry !== outbreak);

        if (!OUTBREAKS[outbreak.kind].visit) {
            this.stains.push({
                kind: outbreak.kind,
                tx: outbreak.tx,
                ty: outbreak.ty,
                radius: reachOf(outbreak) * 0.8,
                from: world.elapsed,
                until: world.elapsed + STAIN,
            });
        }
    }

    canPay(world: World, outbreak: Outbreak): boolean {
        const { wood = 0, stone = 0, food = 0 } = OUTBREAKS[outbreak.kind].pay;
        const free = world.available;

        return (
            (!wood || free.wood >= wood) && (!stone || free.stone >= stone) && (!food || world.food >= food)
        );
    }

    /** The quick fix: it costs, and it brings nothing back. */
    pay(world: World, id: number): boolean {
        const outbreak = this.find(id);

        if (!outbreak || !this.canPay(world, outbreak)) {
            return false;
        }

        const { pay, name, visit } = OUTBREAKS[outbreak.kind];

        world.stock.wood -= pay.wood ?? 0;
        world.stock.stone -= pay.stone ?? 0;
        world.loseFood(pay.food ?? 0);
        this.end(world, outbreak);

        // Seeing to trouble settles people a little.
        if (!visit) {
            world.chaos.stir(-2);
        }

        if (outbreak.kind === "strangers") {
            world.arrive();
            world.arrive();
            world.chaos.stir(5);
        } else {
            world.log(`${name}: ${pay.label.toLowerCase()}. It is over.`, "good");
        }

        return true;
    }

    /** Sends strangers on their way. */
    dismiss(world: World, id: number): boolean {
        const outbreak = this.find(id);

        if (!outbreak || !OUTBREAKS[outbreak.kind].visit) {
            return false;
        }

        this.end(world, outbreak);

        return true;
    }

    private contain(world: World, outbreak: Outbreak) {
        const { name, reward } = OUTBREAKS[outbreak.kind];

        world.stock.flux += reward.flux ?? 0;
        world.stock.knowledge += reward.knowledge ?? 0;
        world.chaos.stir(-5);
        this.end(world, outbreak);

        const gained = Object.entries(reward)
            .map(([what, amount]) => `${what} +${amount}`)
            .join(", ");

        world.log(`${name} contained: ${gained}.`, "good");
    }

    /** The worst an outbreak can do, once it has ripened. */
    private erupt(world: World, outbreak: Outbreak) {
        outbreak.erupted = true;
        world.chaos.stir(3);
        world.chaos.scar(outbreak.tx, outbreak.ty, 0.5);

        if (outbreak.kind === "leak") {
            const second = spotNear(world, outbreak, 6, 10);

            if (second) {
                this.start(world, "leak", second);
            }
        } else if (outbreak.kind === "blight") {
            for (const plot of world.settlement.finished("crop-plot")) {
                if (Math.hypot(plot.tx - outbreak.tx, plot.ty - outbreak.ty) < 12) {
                    plot.crop!.growth = 0;
                    plot.crop!.loads = 0;
                }
            }

            world.log("The blight has taken the nearby crops.", "bad", outbreak.id);
        } else if (outbreak.kind === "whispers") {
            world.depart("followed the voices and was not seen again");
        } else if (outbreak.kind === "embers") {
            const near = [...world.settlement.buildings.values()]
                .filter(flammable)
                .sort(
                    (a, b) =>
                        Math.hypot(a.tx - outbreak.tx, a.ty - outbreak.ty) -
                        Math.hypot(b.tx - outbreak.tx, b.ty - outbreak.ty),
                );

            for (const building of near.slice(0, 2)) {
                world.chaos.ignite(world, building);
            }
        }
    }

    update(world: World, delta: number) {
        this.stains = this.stains.filter((stain) => stain.until > world.elapsed);

        for (const outbreak of [...this.list]) {
            outbreak.age += delta;

            if (OUTBREAKS[outbreak.kind].visit) {
                if (outbreak.age > VISIT) {
                    this.end(world, outbreak);
                    world.log("The strangers have moved on.");
                }

                continue;
            }

            const helpers = world.villagers.filter(
                (villager) =>
                    villager.mission === outbreak.id &&
                    within(outbreak, villager.walker.tile.tx, villager.walker.tile.ty),
            );
            const skill = helpers.reduce((sum, villager) => sum + (SKILL[villager.job] ?? 0), 0);
            const bound = world.has("rites") ? 1.6 : 1;

            if (skill > 0) {
                outbreak.contained += (delta * skill * bound) / (CONTAIN * (0.5 + outbreak.strength));

                // Tending a ripe outbreak is dangerous work.
                if (outbreak.strength > 0.75 && !inGrace(world.elapsed) && world.rng.chance(delta / 220)) {
                    world.injure(world.rng.pick(helpers), "got too close to the chaos");
                }
            }

            // A single capable pair of hands is enough to hold it where it is.
            if (skill < 1) {
                // Where chaos already runs high, it ripens faster.
                const fed =
                    1 +
                    Math.max(0, (world.chaos.level - 45) / 90) +
                    Math.max(0, world.chaos.heat.at(outbreak.tx, outbreak.ty)) * 0.4;

                outbreak.strength = Math.min(
                    1,
                    outbreak.strength + ((1 - skill) * delta * 0.75 * fed) / RIPEN,
                );
            }

            if (outbreak.contained >= 1) {
                this.contain(world, outbreak);
            } else if (outbreak.strength >= 1 && !outbreak.erupted && !inGrace(world.elapsed)) {
                this.erupt(world, outbreak);
            } else if (outbreak.age > RIPEN + LINGER) {
                this.end(world, outbreak);
                world.log(`${OUTBREAKS[outbreak.kind].name} has burned itself out.`);
            }
        }
    }

    toData() {
        return { list: this.list, stains: this.stains, nextId: this.nextId };
    }

    restore(data: ReturnType<Outbreaks["toData"]> | undefined) {
        if (data) {
            this.list = data.list.map((entry) => ({ ...entry }));
            this.stains = data.stains.map((entry) => ({ ...entry }));
            this.nextId = data.nextId;
        }
    }
}
