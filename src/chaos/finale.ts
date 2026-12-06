import { PERKS } from "../game/chronicle";
import { DAY_SECONDS, type WeatherKind } from "../atmosphere/sky";
import type { BiomeId } from "../content/biomes";
import type { Season } from "../content/palette";
import { inGrace } from "../game/calendar";
import { score, type Outcome } from "../game/score";
import { warded } from "../settlement/flux";
import { boostOf, inUse, type Building } from "../settlement/settlement";
import type { World } from "../settlement/world";
import { flammable } from "./events";
import { OUTBREAKS, spotNear, type OutbreakKind } from "./outbreaks";

/*
 * The Grand Chaos: the end every run comes to. A day of omens, then three trials
 * with a short breath between them. The settlement comes through if its hearth is
 * still burning, and enough people are left about it, when the last one passes.
 */

export type TrialId = "turning" | "fracture" | "unmaking";
export type StageId = "omens" | TrialId | "lull";

export interface Stage {
    id: StageId;
    /** How long it lasts, in days. */
    days: number;
}

export const STAGES: Stage[] = [
    { id: "omens", days: 1 },
    { id: "turning", days: 0.9 },
    { id: "lull", days: 0.3 },
    { id: "fracture", days: 0.9 },
    { id: "lull", days: 0.3 },
    { id: "unmaking", days: 0.9 },
];

export type Clime = "winter" | "drought" | "deluge";

export const CLIMES: Record<Clime, { name: string; text: string; season: Season; fuel: number }> = {
    winter: {
        name: "The Endless Winter",
        text: "Winter falls out of season and does not lift. Nothing grows, and the water freezes.",
        season: "winter",
        fuel: 1.25,
    },
    drought: {
        name: "The Long Drought",
        text: "The sky bakes. Nothing grows, and timber catches at a spark.",
        season: "summer",
        fuel: 0.75,
    },
    deluge: {
        name: "The Deluge",
        text: "It rains without end, in sheets that drive people indoors. Nothing grows.",
        season: "autumn",
        fuel: 1.25,
    },
};

export const TRIALS: Record<TrialId, { name: string; text: string; counsel: string }> = {
    turning: {
        name: "The Turning",
        text: "The land itself turns against you.",
        counsel: "Keep plenty of wood: the hearth eats it, and dies without. Have food put by.",
    },
    fracture: {
        name: "The Fracture",
        text: "Fear splits your people. The angry stop working, and in time turn on the hearth.",
        counsel: "Wardens, priests and shrines hold unrest down. Share out food when it runs high.",
    },
    unmaking: {
        name: "The Unmaking",
        text: "Rifts tear open about the hearth and drink from it.",
        counsel:
            "Send people to the rifts or pay them shut. Ward stones keep them off. Flux feeds the hearth.",
    },
};

/** The clock must be at least this full before the end can be called down early. */
export const CALL_FROM = 50;
/** A settlement of fewer than this is no longer one. */
export const FEWEST = 3;

/** Wood the hearth eats in a day of the Turning, and for each mouth on top. */
const FUEL = { base: 90, each: 10 };
/** Health the hearth loses in a day without fuel. */
const STARVED = 70;
/** Days between the harm each Turning does: cold bites people, drought sets fires, damp rots the stores. */
const BITES = 0.08;
/** Share of the food the damp takes each time. */
const ROT = 0.1;
/** Seconds between the driving rains of a deluge. */
const SQUALL = { every: 80, lasting: 22 };

/** How fast unrest rises in a day, and what each thing adds or takes away. */
const UNREST = { start: 30, base: 118, chaos: 0.8, crowded: 8, hungry: 60, warden: 14, priest: 12 };
const SOOTHING: Record<string, number> = {
    totem: 5,
    shrine: 15,
    temple: 30,
    cairn: 12,
    "great-hall": 25,
};
/** Days between the things angry people do, and what a blow at the hearth takes. */
const TEMPER = 0.09;
const BLOW = 10;
/** Share of the people who walk out when unrest boils over. */
const SCHISM = 0.13;

/** Days between rifts in the Unmaking, how near they open and how they sap the hearth. */
/** They come faster as it goes on, and in a large village sometimes two at a time. */
const TEARS = { first: 0.075, last: 0.045, crowd: 18, twice: 0.4 };
const TEAR_FROM = 5;
const TEAR_TO = 11;
const DRAIN = { reach: 18, idle: 0.3, daily: 46, erupted: 12 };
const UNMAKERS: OutbreakKind[] = ["leak", "embers", "hollow", "silence", "echo", "timepocket", "whispers"];

/** Mending: what one spell of work gives the hearth, and the wood it takes. */
export const MEND = { wood: 2, health: 1 };

/** The calm a village can bring to its end, and the most a wild one adds: shares of every blow. */
const MENACE = { least: 0.8, calm: 40, most: 0.6 };

export interface Deed {
    id: "share" | "oath" | "kindle" | "shield";
    name: string;
    detail: string;
    /** The trial it can be done in; "any" for all of them. */
    trial: TrialId | "any";
}

/** The shield: how long it lasts, how much harm still lands, the Flux each raising costs. */
export const SHIELD = { seconds: 100, harm: 0.4, costs: [8, 14] };

/** What the deeds cost: food a head, and Flux. */
const PRICE = { shareFood: 4, oathFlux: 25, kindleFlux: 15 };

/** Each can be done only once: there is no buying a way through. */
export const DEEDS: Deed[] = [
    {
        id: "share",
        name: "Share out food",
        detail: `${PRICE.shareFood} food a head calms the angry`,
        trial: "fracture",
    },
    {
        id: "oath",
        name: "Swear on the Flux",
        detail: `${PRICE.oathFlux} Flux binds them together again`,
        trial: "fracture",
    },
    {
        id: "kindle",
        name: "Feed the hearth Flux",
        detail: "Flux mends the hearth at once",
        trial: "unmaking",
    },
    {
        id: "shield",
        name: "Raise a Flux shield",
        detail: "Blunts harm to the hearth for a while. Twice a trial at most, dearer the second time",
        trial: "any",
    },
];

export interface FinaleData {
    /** Which stage is running, or -1 while the end has not begun. */
    stage: number;
    /** Seconds spent in it. */
    spent: number;
    /** The hearth's health, 0 to 100. */
    hearth: number;
    unrest: number;
    /** How full the clock was when the end was called down early, or null. */
    called: number | null;
    /** How many there were when the omens began. */
    muster: number;
    /** Seconds lived since the grace ended, and those of them spent in flow. */
    lived: number;
    flowed: number;
    /** Seconds towards the next thing a trial does. */
    tally: number;
    used: Deed["id"][];
    /** Seconds left of a Flux shield over the hearth. */
    shield: number;
    /** How hard the end hits, set by how wild things were when it was heralded. */
    menace: number;
    outcome: Outcome | null;
}

const fresh = (): FinaleData => ({
    stage: -1,
    spent: 0,
    hearth: 100,
    unrest: 0,
    called: null,
    muster: 0,
    lived: 0,
    flowed: 0,
    tally: 0,
    used: [],
    shield: 0,
    menace: 1,
    outcome: null,
});

/** How hard the end hits a village at a level of chaos, as a share of every blow. */
export function menaceOf(level: number): number {
    return MENACE.least + Math.max(0, Math.min(MENACE.most, (level - MENACE.calm) / 100));
}

/** What kind of Turning the land about the camp brings. */
export function climeOf(biome: BiomeId): Clime {
    if (["taiga", "tundra", "glacier"].includes(biome)) {
        return "winter";
    }

    return ["desert", "scrubland", "steppe", "savanna", "volcanic"].includes(biome) ? "drought" : "deluge";
}

export class Finale {
    data = fresh();

    get begun(): boolean {
        return this.data.stage >= 0;
    }

    get over(): boolean {
        return this.data.outcome !== null;
    }

    get stage(): Stage | null {
        return this.over ? null : (STAGES[this.data.stage] ?? null);
    }

    get trial(): TrialId | null {
        const id = this.stage?.id;

        return id && id !== "omens" && id !== "lull" ? id : null;
    }

    /** The trial that is running, or else the one that comes next. */
    get ahead(): TrialId | null {
        const next = STAGES.slice(Math.max(0, this.data.stage)).find(
            ({ id }) => id !== "omens" && id !== "lull",
        );

        return (next?.id as TrialId) ?? null;
    }

    /** How many trials have been come through. */
    get weathered(): number {
        const past = this.over && this.data.outcome!.ending !== "ashes" ? STAGES.length : this.data.stage;

        return STAGES.slice(0, Math.max(0, past)).filter(({ id }) => id !== "omens" && id !== "lull").length;
    }

    /** Seconds left of the present stage. */
    get left(): number {
        return this.stage ? Math.max(0, this.stage.days * DAY_SECONDS - this.data.spent) : 0;
    }

    clime(world: World): Clime {
        return climeOf(world.gen.biomeAt(world.site.tx, world.site.ty));
    }

    /** The season the Turning forces on the world, if it is on. */
    season(world: World): Season | null {
        return this.trial === "turning" ? CLIMES[this.clime(world)].season : null;
    }

    weather(world: World): WeatherKind | null {
        const stage = this.stage?.id;

        if (stage === "omens") {
            return "flux-mist";
        }

        if (stage === "unmaking") {
            return "flux-mist";
        }

        if (stage !== "turning") {
            return null;
        }

        const clime = this.clime(world);

        if (clime === "winter") {
            return "snow";
        }

        if (clime === "drought") {
            return "clear";
        }

        return this.data.spent % SQUALL.every < SQUALL.lasting ? "storm" : "rain";
    }

    /** Wood the hearth eats in a day of the Turning. */
    fuel(world: World): number {
        const size = FUEL.base + FUEL.each * world.villagers.length;

        return size * CLIMES[this.clime(world)].fuel * this.data.menace;
    }

    /** How fast unrest is moving, in points a day. */
    unrestRate(world: World): number {
        const beds = [...world.settlement.buildings.values()].reduce(
            (sum, building) => sum + world.settlement.bedsIn(building),
            0,
        );
        const rising =
            UNREST.base +
            world.chaos.level * UNREST.chaos +
            Math.max(0, world.villagers.length - beds) * UNREST.crowded +
            Math.min(1, world.hunger) * UNREST.hungry;
        const soothing = [...world.settlement.buildings.values()]
            .filter(inUse)
            .reduce((sum, building) => sum + (SOOTHING[building.type] ?? 0) * boostOf(building), 0);

        return (
            rising -
            soothing -
            world.jobCount("warden") * UNREST.warden -
            world.jobCount("priest") * UNREST.priest
        );
    }

    hearthOf(world: World): Building | undefined {
        return world.settlement.finished("campfire")[0];
    }

    canCall(world: World): boolean {
        return !this.begun && world.chaos.clock >= CALL_FROM && !inGrace(world.elapsed);
    }

    /** Calls the end down before the clock is full, for a better score. */
    call(world: World): boolean {
        if (!this.canCall(world)) {
            return false;
        }

        this.data.called = world.chaos.clock;
        world.chaos.clock = 100;
        this.begin(world);

        return true;
    }

    private begin(world: World) {
        this.data.stage = 0;
        this.data.spent = 0;
        this.data.hearth = 100;
        this.data.muster = world.villagers.length;
        this.data.menace = menaceOf(world.chaos.level);
        world.log("Omens: the sky holds its breath. In a day the Grand Chaos breaks. Make ready!", "bad");
    }

    private enter(world: World, index: number) {
        const leaving = this.trial;

        this.data.stage = index;
        this.data.spent = 0;
        this.data.tally = 0;
        this.data.used = [];
        this.data.shield = 0;

        if (leaving === "unmaking" || index >= STAGES.length) {
            this.finish(world, true);

            return;
        }

        if (leaving) {
            world.log(`${TRIALS[leaving].name} has passed. Draw breath.`, "good");
        }

        const { trial } = this;

        if (!trial) {
            return;
        }

        const title = trial === "turning" ? CLIMES[this.clime(world)].name : TRIALS[trial].name;

        world.log(`${title} begins. ${TRIALS[trial].counsel}`, "bad");

        if (trial === "fracture") {
            this.data.unrest = UNREST.start;
        } else if (trial === "unmaking") {
            // Nothing held open stays held.
            for (const rift of world.chaos.outbreaks.anchored) {
                world.chaos.outbreaks.breakLoose(rift);
            }

            world.chaos.stir(25);
            // The first tear comes at once.
            this.data.tally = TEARS.first * DAY_SECONDS;
        }
    }

    /** The part of harm to the hearth that still lands, from what the people remember. */
    shelter = 1;

    /** Harm to the hearth. */
    strike(amount: number) {
        this.data.hearth = Math.max(
            0,
            this.data.hearth -
                amount * this.data.menace * this.shelter * (this.data.shield > 0 ? SHIELD.harm : 1),
        );
    }

    mend(amount: number) {
        this.data.hearth = Math.min(100, this.data.hearth + amount);
    }

    isDone(deed: Deed): boolean {
        // A shield can be raised twice in a trial; every other deed once.
        return deed.id === "shield"
            ? this.data.used.filter((id) => id === "shield").length >= SHIELD.costs.length
            : this.data.used.includes(deed.id);
    }

    /** What a deed asks, and whether it can be paid just now. */
    priceOf(world: World, deed: Deed): { food: number; flux: number; affordable: boolean } {
        const food = deed.id === "share" ? Math.ceil(world.villagers.length * PRICE.shareFood) : 0;
        const raised = this.data.used.filter((id) => id === "shield").length;
        const flux =
            deed.id === "oath"
                ? PRICE.oathFlux
                : deed.id === "kindle"
                  ? world.boon("kindled")
                      ? PERKS.kindledCost
                      : PRICE.kindleFlux
                  : deed.id === "shield"
                    ? (SHIELD.costs[raised] ?? 0)
                    : 0;

        return { food, flux, affordable: world.food >= food && world.stock.flux >= flux };
    }

    perform(world: World, id: Deed["id"]): boolean {
        const deed = DEEDS.find((entry) => entry.id === id)!;
        const price = this.priceOf(world, deed);

        if (
            !this.trial ||
            (deed.trial !== "any" && this.trial !== deed.trial) ||
            this.isDone(deed) ||
            !price.affordable
        ) {
            return false;
        }

        world.loseFood(price.food);
        world.stock.flux -= price.flux;
        this.data.used.push(id);

        if (id === "share") {
            this.data.unrest = Math.max(0, this.data.unrest - 20);
        } else if (id === "oath") {
            this.data.unrest = Math.max(0, this.data.unrest - 30);
        } else if (id === "shield") {
            this.data.shield = SHIELD.seconds;
        } else {
            this.mend(world.boon("kindled") ? PERKS.kindledMend : 18);
        }

        world.log(`${deed.name}: done.`, "good");

        return true;
    }

    update(world: World, delta: number) {
        if (this.over) {
            return;
        }

        this.data.shield = Math.max(0, this.data.shield - delta);

        if (!inGrace(world.elapsed)) {
            this.data.lived += delta;
            this.data.flowed += world.chaos.band.id === "flow" ? delta : 0;

            if (world.villagers.length < FEWEST) {
                this.finish(world, false, "Too few were left to call it a people.");

                return;
            }
        }

        if (!this.begun) {
            if (world.chaos.clock >= 100) {
                this.begin(world);
            }

            return;
        }

        const stage = this.stage!;

        this.data.spent += delta;

        if (stage.id === "turning") {
            this.turn(world, delta);
        } else if (stage.id === "fracture") {
            this.fracture(world, delta);
        } else if (stage.id === "unmaking") {
            this.unmake(world, delta);
        }

        if (this.data.hearth <= 0) {
            this.finish(world, false, "The hearth went out.");
        } else if (this.data.spent >= stage.days * DAY_SECONDS) {
            this.enter(world, this.data.stage + 1);
        }
    }

    private turn(world: World, delta: number) {
        const days = delta / DAY_SECONDS;
        const wanted = this.fuel(world) * days;

        if (world.stock.wood >= wanted) {
            world.stock.wood -= wanted;
        } else {
            world.stock.wood = 0;
            this.strike(STARVED * days);
        }

        this.data.tally += delta;

        if (this.data.tally >= BITES * DAY_SECONDS) {
            this.data.tally = 0;
            this.bite(world);
        }
    }

    private bite(world: World) {
        const clime = this.clime(world);

        if (clime === "drought") {
            this.kindleSomething(world);
        } else if (clime === "deluge") {
            const lost = Math.floor(world.loseFood(world.food * ROT));

            if (lost > 0) {
                world.log(`The damp has rotted ${lost} food in the stores.`, "bad");
            }
        } else {
            const out = world.villagers.filter((villager) => !villager.indoors && !villager.hurt);

            if (out.length && world.rng.chance(0.7)) {
                world.injure(world.rng.pick(out), "was bitten by the cold");
            }
        }
    }

    private kindleSomething(world: World): boolean {
        const timber = [...world.settlement.buildings.values()].filter(flammable);

        if (!timber.length) {
            return false;
        }

        world.chaos.ignite(world, world.rng.pick(timber));

        return true;
    }

    private fracture(world: World, delta: number) {
        const { data } = this;

        data.unrest = Math.max(
            0,
            Math.min(100, data.unrest + (this.unrestRate(world) * delta) / DAY_SECONDS),
        );

        if (data.unrest >= 100) {
            data.unrest = 55;

            const leaving = Math.max(3, Math.round(world.villagers.length * SCHISM));

            for (let gone = 0; gone < leaving; gone++) {
                world.depart("walked out with the angry and did not come back");
            }

            return;
        }

        data.tally += delta;

        if (data.tally < TEMPER * DAY_SECONDS) {
            return;
        }

        data.tally = 0;

        const calm = world.villagers.filter(
            (villager) => !villager.upset && villager.job !== "warden" && villager.job !== "priest",
        );

        if (calm.length && world.rng.chance(data.unrest / 80)) {
            world.rng.pick(calm).sulk(70, "Standing with the angry");
        }

        if (data.unrest <= 55) {
            return;
        }

        // Wardens stand in the way of some of it.
        if (world.rng.chance(Math.min(0.75, world.jobCount("warden") * 0.2))) {
            world.log("The wardens turned an angry crowd back from the hearth.", "good");
        } else if (data.unrest > 75 && world.rng.chance(0.35) && this.kindleSomething(world)) {
            world.log("The angry have set a fire.", "bad");
        } else {
            this.strike(BLOW);
            world.log("An angry crowd kicked at the hearth.", "bad");
        }
    }

    private unmake(world: World, delta: number) {
        const hearth = this.hearthOf(world);

        if (!hearth) {
            return;
        }

        const middle = { tx: hearth.tx + 1, ty: hearth.ty };

        this.data.tally += delta;

        const along = this.data.spent / (this.stage!.days * DAY_SECONDS);

        if (this.data.tally >= (TEARS.first + (TEARS.last - TEARS.first) * along) * DAY_SECONDS) {
            this.data.tally = 0;

            const crowded = world.villagers.length >= TEARS.crowd && world.rng.chance(TEARS.twice);

            for (let tear = crowded ? 2 : 1; tear > 0; tear--) {
                const spot = spotNear(world, middle, TEAR_FROM, TEAR_TO);

                if (spot) {
                    world.chaos.outbreaks.start(world, world.rng.pick(UNMAKERS), spot);
                }
            }
        }

        for (const rift of world.chaos.outbreaks.active) {
            const near = Math.hypot(rift.tx - middle.tx, rift.ty - middle.ty) <= DRAIN.reach;

            if (!near || OUTBREAKS[rift.kind].visit || warded(world, rift)) {
                continue;
            }

            // Even one held in check drinks a little.
            this.strike(((DRAIN.idle + rift.strength) * DRAIN.daily * delta) / DAY_SECONDS);

            if (rift.erupted && !rift.drank) {
                rift.drank = true;
                this.strike(DRAIN.erupted);
            }
        }
    }

    private finish(world: World, survived: boolean, reason = "The last trial has passed.") {
        this.data.outcome = score(world, this, survived, reason);

        if (survived) {
            for (const rift of [...world.chaos.outbreaks.list]) {
                world.chaos.outbreaks.remove(rift.id);
            }

            world.log("The Grand Chaos has passed over. You are still here.", "good");
        } else {
            world.log(`${reason} It is over.`, "bad");
        }
    }

    toData(): FinaleData {
        return structuredClone(this.data);
    }

    restore(data: FinaleData | undefined) {
        this.data = data ? { ...fresh(), ...structuredClone(data) } : fresh();
    }
}
