import { PERKS } from "../game/chronicle";
import { DAY_SECONDS } from "../atmosphere/sky";
import { ANCHOR_COST } from "../game/flux";
import { BUYING_OFF } from "../game/hardship";
import { inGrace } from "../game/calendar";
import type { Job } from "../game/jobs";
import { warded } from "../settlement/flux";
import { walkCost } from "../settlement/navigation";
import { tileFrom } from "../settlement/settlement";
import type { Tile } from "../settlement/tiles";
import type { World } from "../settlement/world";
import { flammable } from "./events";

/*
 * Chaos breaks out in a place. It spreads while nobody sees to it, and is ended
 * either by paying for a quick fix or by sending people to contain it, which
 * takes longer and brings something back. The game never stops to ask.
 */

export type OutbreakKind =
    | "leak"
    | "blight"
    | "whispers"
    | "embers"
    | "timepocket"
    | "bloom"
    | "hollow"
    | "echo"
    | "silence"
    | "strangers";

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
    /** What it gives if held open with Flux instead of ended. Not every rift can be. */
    anchor?: string;
}

export const OUTBREAKS: Record<OutbreakKind, OutbreakRules> = {
    leak: {
        name: "Flux leak",
        text: "Raw Flux seeps from a crack in the ground. The air around it hums.",
        pay: { label: "Wall it in", stone: 15 },
        reward: { flux: 3 },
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
        reward: { flux: 2 },
        threat: "Left alone it sets buildings alight",
    },
    timepocket: {
        name: "Time pocket",
        text: "It is winter in one patch of ground. People who step inside grow slow and cold.",
        pay: { label: "Burn it warm", wood: 20 },
        reward: { flux: 2, knowledge: 6 },
        threat: "Left alone it freezes every crop within reach",
        anchor: "Crops inside grow three times as fast, in any season",
    },
    bloom: {
        name: "Wild bloom",
        text: "Growth gone mad: caps taller than a child push up through the paving.",
        pay: { label: "Cut it back", food: 15 },
        reward: { flux: 2, knowledge: 4 },
        threat: "Left alone it swallows the roads about it",
        anchor: "Foragers gather from it without end, winter too",
    },
    hollow: {
        name: "Hollow",
        text: "A pit with no bottom, and stones hanging in the air above it. Things stored nearby go missing.",
        pay: { label: "Fill it in", stone: 20 },
        reward: { flux: 2, knowledge: 3 },
        threat: "Left alone it swallows a good share of the stores",
        anchor: "Gives up stone, a load at a time",
    },
    echo: {
        name: "Echo",
        text: "People near it are walked beside by thin copies of themselves, and lose track of which is which.",
        pay: { label: "Drum them away", food: 15 },
        reward: { knowledge: 10 },
        threat: "Left alone those caught in it forget which of them they are",
        anchor: "The doubles can be questioned: knowledge, steadily",
    },
    silence: {
        name: "Silence",
        text: "Colour and sound drain out of a patch of the village. Lamps die and work stops.",
        pay: { label: "Light it up", wood: 20 },
        reward: { flux: 2 },
        threat: "Left alone it spreads its hush over everything near",
        anchor: "Held small and still, it keeps chaos low",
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
    /** Held open with Flux: it neither ripens nor ends, and gives its boon. */
    anchored?: boolean;
    /** Whether, ripe, it has had its draught of the hearth. */
    drank?: boolean;
    /** Seconds towards the next thing it takes or gives. */
    tally?: number;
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
/** How often a hollow takes from the stores, and an anchored rift gives something up. */
const TAKES = DAY_SECONDS / 6;
const GIVES: Partial<Record<OutbreakKind, number>> = {
    hollow: DAY_SECONDS / 8,
    echo: DAY_SECONDS / 4,
    silence: DAY_SECONDS / 8,
};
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

/** A walkable spot some way from another, favouring heated districts and shunning wards. */
export function spotNear(
    world: World,
    around: Tile,
    from: number,
    to: number,
    shunWards = true,
): Tile | null {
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

        if (shunWards && warded(world, tile)) {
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
        kind === "blight"
            ? building.crop
            : kind === "whispers" || kind === "echo"
              ? world.settlement.bedsIn(building)
              : true,
    );
    const anchor = favoured.length ? world.rng.pick(favoured) : null;

    if (kind === "strangers") {
        return spotNear(world, world.site, 7, 11, false);
    }

    if (kind === "timepocket") {
        const plots = buildings.filter((building) => building.crop);

        return spotNear(world, plots.length ? world.rng.pick(plots) : (anchor ?? world.site), 3, 6);
    }

    if (kind === "bloom") {
        const roads = [...world.settlement.roads.keys()];

        return spotNear(world, roads.length ? tileFrom(world.rng.pick(roads)) : world.site, 1, 4);
    }

    if (kind === "hollow") {
        const stores = buildings.filter((building) => building.store);

        return spotNear(world, stores.length ? world.rng.pick(stores) : world.site, 3, 6);
    }

    if (kind === "echo" || kind === "silence") {
        return spotNear(world, anchor ?? world.site, 3, 7);
    }

    if (kind === "blight" || kind === "whispers") {
        return spotNear(world, anchor ?? world.site, 4, 9);
    }

    return spotNear(world, anchor ?? world.site, 7, 20);
}

/** The road tiles within some way of a rift, nearest first. */
function roadsWithin(world: World, around: Tile, reach: number): number[] {
    const away = (key: number) => {
        const { tx, ty } = tileFrom(key);

        return Math.hypot(tx - around.tx, ty - around.ty);
    };

    return [...world.settlement.roads.keys()]
        .filter((key) => away(key) <= reach)
        .sort((a, b) => away(a) - away(b));
}

export class Outbreaks {
    list: Outbreak[] = [];
    stains: Stain[] = [];
    /** How many rifts have lately been bought off, which makes the next one dearer. */
    private bought = 0;
    private nextId = 1;

    find(id: number): Outbreak | undefined {
        return this.list.find((entry) => entry.id === id);
    }

    /** The chaos outbreaks loose just now, visits and anchored rifts aside. */
    get active(): Outbreak[] {
        return this.list.filter((entry) => !OUTBREAKS[entry.kind].visit && !entry.anchored);
    }

    get anchored(): Outbreak[] {
        return this.list.filter((entry) => entry.anchored);
    }

    canAnchor(world: World, outbreak: Outbreak): boolean {
        return !!OUTBREAKS[outbreak.kind].anchor && !outbreak.anchored && world.stock.flux >= ANCHOR_COST;
    }

    /** Spends Flux to hold a rift open and take what it gives. */
    anchor(world: World, id: number): boolean {
        const outbreak = this.find(id);

        if (!outbreak || !this.canAnchor(world, outbreak)) {
            return false;
        }

        world.stock.flux -= ANCHOR_COST;
        outbreak.anchored = true;
        outbreak.strength = 0.6;
        outbreak.contained = 0;

        for (const villager of world.villagers.filter((entry) => entry.mission === id)) {
            villager.send(null);
        }

        world.log(`The ${OUTBREAKS[outbreak.kind].name.toLowerCase()} is anchored.`, "good", id);

        return true;
    }

    /** Gives up an anchored rift, which closes with nothing more to show for it. */
    close(world: World, id: number): boolean {
        const outbreak = this.find(id);

        if (!outbreak?.anchored) {
            return false;
        }

        this.end(world, outbreak);

        return true;
    }

    /** An anchor that can no longer be paid for fails, and the rift starts afresh. */
    breakLoose(outbreak: Outbreak) {
        outbreak.anchored = undefined;
        outbreak.strength = 0.5;
        outbreak.age = 0;
        outbreak.erupted = false;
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

    /** What ending an outbreak at once would cost just now. */
    priceOf(world: World, outbreak: Outbreak): { wood: number; stone: number; food: number } {
        const { pay, visit } = OUTBREAKS[outbreak.kind];
        const markup = visit
            ? 1
            : (1 + this.bought * BUYING_OFF.dearer) * (world.finale.begun ? BUYING_OFF.finale : 1);
        const dear = (amount = 0) => Math.ceil(amount * markup);

        return { wood: dear(pay.wood), stone: dear(pay.stone), food: dear(pay.food) };
    }

    canPay(world: World, outbreak: Outbreak): boolean {
        const { wood, stone, food } = this.priceOf(world, outbreak);
        const free = world.available;

        return (
            (!wood || free.wood >= wood) && (!stone || free.stone >= stone) && (!food || world.food >= food)
        );
    }

    /** The quick fix: it costs, and it brings nothing back. */
    pay(world: World, id: number): boolean {
        const outbreak = this.find(id);

        if (!outbreak || outbreak.anchored || !this.canPay(world, outbreak)) {
            return false;
        }

        const { pay, name, visit } = OUTBREAKS[outbreak.kind];

        const price = this.priceOf(world, outbreak);

        world.stock.wood -= price.wood;
        world.stock.stone -= price.stone;
        world.loseFood(price.food);
        this.bought += visit ? 0 : 1;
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

    /** Takes an outbreak away, leaving its mark. */
    remove(id: number) {
        this.list = this.list.filter((entry) => entry.id !== id);
    }

    private contain(world: World, outbreak: Outbreak) {
        const { name, reward } = OUTBREAKS[outbreak.kind];

        // One left to ripen before it is closed is worth more, and hurts more while it is tended.
        const worth = 1 + Math.max(0, outbreak.strength - 0.3) * 1.2;
        const flux = Math.ceil((reward.flux ?? 0) * worth * (world.boon("riftlore") ? PERKS.rifts : 1));
        const knowledge = Math.round((reward.knowledge ?? 0) * worth);

        world.stock.flux += flux;
        world.stock.knowledge += knowledge;
        world.chaos.stir(-5);
        this.end(world, outbreak);

        const gained = [flux ? `flux +${flux}` : "", knowledge ? `knowledge +${knowledge}` : ""]
            .filter(Boolean)
            .join(", ");

        world.log(`${name} contained: ${gained}.`, "good");
    }

    /** Puts everything within reach of a silence out of use for a while. */
    private hush(world: World, outbreak: Outbreak, reach: number, seconds: number) {
        const until = world.elapsed + seconds;

        for (const building of world.settlement.buildings.values()) {
            const away = Math.hypot(
                building.tx + building.width / 2 - outbreak.tx,
                building.ty + building.height / 2 - outbreak.ty,
            );

            if (away <= reach && building.type !== "campfire" && (building.stilled?.until ?? 0) < until) {
                building.stilled = { until, by: "silence" };
            }
        }
    }

    /** What a rift takes while it is loose. */
    private take(world: World, outbreak: Outbreak, delta: number) {
        if (inGrace(world.elapsed)) {
            return;
        }

        if (outbreak.kind === "silence") {
            this.hush(world, outbreak, reachOf(outbreak), 3);
        } else if (outbreak.kind === "hollow") {
            outbreak.tally = (outbreak.tally ?? 0) + delta;

            if (outbreak.tally < TAKES) {
                return;
            }

            outbreak.tally = 0;

            const most = world.stock.wood >= world.stock.stone ? "wood" : "stone";

            if (world.stock[most] >= 3) {
                world.stock[most] -= 3;
            } else {
                world.loseFood(2);
            }
        }
    }

    /** What an anchored rift gives up as time goes by. */
    private give(world: World, outbreak: Outbreak, delta: number) {
        const every = GIVES[outbreak.kind];

        if (!every) {
            return;
        }

        outbreak.tally = (outbreak.tally ?? 0) + delta;

        if (outbreak.tally < every) {
            return;
        }

        outbreak.tally = 0;

        if (outbreak.kind === "hollow" && world.stock.stone < world.capacity("stone")) {
            world.stock.stone += 1;
        } else if (outbreak.kind === "echo") {
            world.stock.knowledge += 1;
        } else if (outbreak.kind === "silence") {
            world.chaos.scar(outbreak.tx, outbreak.ty, -0.05);
        }
    }

    /** The worst an outbreak can do, once it has ripened. */
    private erupt(world: World, outbreak: Outbreak) {
        outbreak.erupted = true;

        // Somebody standing in it when it breaks is likely hurt.
        const caught = world.villagers.find(
            ({ walker, indoors, hurt }) =>
                !indoors && !hurt && within(outbreak, walker.tile.tx, walker.tile.ty),
        );

        if (caught && world.rng.chance(0.6)) {
            world.injure(caught, "was caught as the rift broke");
        }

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
        } else if (outbreak.kind === "timepocket") {
            for (const plot of world.settlement.finished("crop-plot")) {
                if (Math.hypot(plot.tx - outbreak.tx, plot.ty - outbreak.ty) < 12) {
                    plot.crop!.growth = 0;
                    plot.crop!.loads = 0;
                }
            }

            const caught = world.villagers.find(
                ({ walker, indoors }) => !indoors && within(outbreak, walker.tile.tx, walker.tile.ty),
            );

            if (caught) {
                world.injure(caught, "was caught in the sudden frost");
            }

            world.log("A hard frost has killed the nearby crops.", "bad", outbreak.id);
        } else if (outbreak.kind === "hollow") {
            const wood = Math.floor(world.stock.wood * 0.3);
            const stone = Math.floor(world.stock.stone * 0.3);

            world.stock.wood -= wood;
            world.stock.stone -= stone;
            world.loseFood(world.food * 0.2);
            world.log(`The hollow has swallowed ${wood} wood, ${stone} stone and much food.`, "bad");
        } else if (outbreak.kind === "echo") {
            const caught = world.villagers
                .filter(
                    ({ walker }) =>
                        Math.hypot(walker.tile.tx - outbreak.tx, walker.tile.ty - outbreak.ty) < 12,
                )
                .slice(0, 3);

            caught.forEach((villager) => villager.sulk(DAY_SECONDS / 2, "Not sure which of them they are"));
            world.log(`${caught.length} people no longer know which of them they are.`, "bad", outbreak.id);
        } else if (outbreak.kind === "silence") {
            this.hush(world, outbreak, 12, DAY_SECONDS);
            world.log("The silence has spread over everything near it.", "bad", outbreak.id);
        } else if (outbreak.kind === "bloom") {
            const swallowed = roadsWithin(world, outbreak, 9)
                .slice(0, 8)
                .filter((key) => world.settlement.washOut(key));

            world.log(`The bloom has swallowed ${swallowed.length} tiles of road.`, "bad", outbreak.id);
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
        this.bought = Math.max(0, this.bought - (BUYING_OFF.forgotten * delta) / DAY_SECONDS);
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

            // What is anchored stays just as it is.
            if (outbreak.anchored) {
                this.give(world, outbreak, delta);
                continue;
            }

            this.take(world, outbreak, delta);

            if (outbreak.kind === "bloom" && !inGrace(world.elapsed) && world.rng.chance(delta / 50)) {
                const [road] = roadsWithin(world, outbreak, reachOf(outbreak));

                if (road !== undefined) {
                    world.settlement.washOut(road);
                }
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
                if (
                    outbreak.strength > 0.65 &&
                    !inGrace(world.elapsed) &&
                    world.rng.chance((delta / 180) * (world.boon("wildfire") ? PERKS.tendingRisk : 1))
                ) {
                    world.injure(world.rng.pick(helpers), "got too close to the chaos");
                }
            }

            // A single capable pair of hands is enough to hold it where it is, and so is a ward.
            if (skill < 1 && !warded(world, outbreak)) {
                // Where chaos already runs high, it ripens faster.
                const fed =
                    1 +
                    Math.max(0, (world.chaos.level - 45) / 90) +
                    Math.max(0, world.chaos.heat.at(outbreak.tx, outbreak.ty)) * 0.4;

                // In the Unmaking everything ripens in half the time.
                const fever = world.finale.trial === "unmaking" ? 2 : 1;

                outbreak.strength = Math.min(
                    1,
                    outbreak.strength + ((1 - skill) * delta * 0.75 * fed * fever) / RIPEN,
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
        return { list: this.list, stains: this.stains, nextId: this.nextId, bought: this.bought };
    }

    restore(data: ReturnType<Outbreaks["toData"]> | undefined) {
        if (data) {
            this.list = data.list.map((entry) => ({ ...entry }));
            this.stains = data.stains.map((entry) => ({ ...entry }));
            this.nextId = data.nextId;
            this.bought = data.bought ?? 0;
        }
    }
}
