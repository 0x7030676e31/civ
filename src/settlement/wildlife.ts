import { DAY_SECONDS } from "../atmosphere/sky";
import { createRng, hashSeed, type Rng } from "../core/rng";
import type { BiomeId } from "../content/biomes";
import { BREEDS, type BreedId } from "../game/greatBeasts";
import type { Conditions } from "./conditions";
import { walkCost, type Size } from "./navigation";
import type { Settlement } from "./settlement";
import { tileCenter, type Tile, tileOf } from "./tiles";
import { Walker } from "./walker";

export interface Species {
    speed: number;
    size: Size;
    /** Fewest and most that keep together. */
    herd: [number, number];
    /** Country it likes, and keeps to when it can. */
    habitat: BiomeId[];
    /** How far the herd ranges from home, and how closely the others keep to their leader, in tiles. */
    roam: number;
    keeps: number;
    /** How near a person may come before it makes off, in tiles; 0 never. */
    shy: number;
    /** When it sleeps: through the night, through the day, or between two hours. */
    sleeps: "night" | "day" | [number, number];
    /** Meat on a body, and how long it lives at most, in days. */
    meat: number;
    years: number;
}

export const SPECIES: Record<string, Species> = {
    deer: {
        speed: 22,
        size: "small",
        herd: [3, 5],
        habitat: ["forest", "grassland", "taiga", "savanna"],
        roam: 7,
        keeps: 3,
        shy: 4,
        sleeps: "night",
        meat: 10,
        years: 22,
    },
    sheep: {
        speed: 9,
        size: "small",
        herd: [4, 6],
        habitat: ["grassland", "hills", "steppe"],
        roam: 4,
        keeps: 2,
        shy: 0,
        sleeps: "night",
        meat: 8,
        years: 24,
    },
    // Boar root about at dusk and through the night, and doze at midday.
    boar: {
        speed: 16,
        size: "large",
        herd: [1, 2],
        habitat: ["forest", "savanna"],
        roam: 5,
        keeps: 3,
        shy: 0,
        sleeps: [10, 16],
        meat: 12,
        years: 20,
    },
    wolf: {
        speed: 28,
        size: "small",
        herd: [2, 4],
        habitat: ["taiga", "forest", "tundra"],
        roam: 11,
        keeps: 2,
        shy: 0,
        sleeps: "day",
        meat: 4,
        years: 20,
    },
    hare: {
        speed: 32,
        size: "small",
        herd: [1, 2],
        habitat: ["grassland", "steppe", "hills"],
        roam: 6,
        keeps: 5,
        shy: 5,
        sleeps: [11, 15.5],
        meat: 3,
        years: 12,
    },
    mammoth: {
        speed: 11,
        size: "large",
        herd: [2, 3],
        habitat: ["tundra", "taiga", "steppe"],
        roam: 9,
        keeps: 4,
        shy: 0,
        sleeps: [0, 4.5],
        meat: 30,
        years: 40,
    },
    reindeer: {
        speed: 20,
        size: "small",
        herd: [3, 6],
        habitat: ["tundra", "taiga"],
        roam: 8,
        keeps: 3,
        shy: 5,
        sleeps: "night",
        meat: 12,
        years: 20,
    },
    snowfox: {
        speed: 26,
        size: "small",
        herd: [1, 2],
        habitat: ["tundra", "taiga", "glacier"],
        roam: 8,
        keeps: 2,
        shy: 9,
        sleeps: "day",
        meat: 3,
        years: 8,
    },
    polarbear: {
        speed: 14,
        size: "large",
        herd: [1, 1],
        habitat: ["tundra", "glacier"],
        roam: 6,
        keeps: 1,
        shy: 0,
        sleeps: "night",
        meat: 24,
        years: 30,
    },
    chicken: {
        speed: 12,
        size: "small",
        herd: [5, 5],
        habitat: ["grassland"],
        roam: 2,
        keeps: 2,
        shy: 0,
        sleeps: "night",
        meat: 2,
        years: 16,
    },
};

const BY_BIOME: Partial<Record<BiomeId, string[]>> = {
    forest: ["deer", "boar", "hare", "deer", "wolf"],
    taiga: ["wolf", "deer", "hare", "mammoth", "reindeer", "reindeer", "snowfox"],
    grassland: ["deer", "hare", "sheep", "hare"],
    savanna: ["deer", "boar"],
    steppe: ["hare", "sheep"],
    hills: ["hare", "boar", "sheep"],
    tundra: ["mammoth", "wolf", "reindeer", "reindeer", "snowfox", "polarbear"],
    glacier: ["polarbear", "snowfox"],
};

/** Wild animals worth hunting. */
const GAME = ["deer", "boar", "hare", "mammoth", "reindeer"];

/** Marked animals that go for people; the rest trample and linger. */
export const SAVAGE = ["wolf", "boar", "mammoth"];

/** A hare covers ground while airborne and barely moves while gathering (see its eight frames). */
function hopStride(gait: number): number {
    const frame = Math.floor(gait * 12) % 8;

    return frame >= 2 && frame <= 5 ? 1.8 : 0.2;
}

/** Something an animal can be wary of, or drawn to, in tiles. */
export interface Presence {
    tx: number;
    ty: number;
}

/** What an animal knows of the world as it decides what to do. */
export interface Surroundings {
    settlement: Settlement;
    conditions: Conditions;
    hour: number;
    people: Presence[];
    beasts: Presence[];
    /** The middle of the settlement. */
    camp: Presence;
}

const nearest = (from: Presence, others: Presence[]) => {
    let best: { to: Presence; distance: number } | null = null;

    for (const to of others) {
        const distance = Math.hypot(to.tx - from.tx, to.ty - from.ty);

        if (!best || distance < best.distance) {
            best = { to, distance };
        }
    }

    return best;
};

/** How long a body lies before it is gone, and how much of its meat an old animal still has. */
const ROTS = DAY_SECONDS * 1.5;
const OLD_MEAT = 0.6;

export interface Carcass {
    meat: number;
    /** What it had to begin with. */
    full: number;
    until: number;
}

/** The days a slain beast lies whole, and then as bones, before the ground takes it. */
export const LIES = { body: DAY_SECONDS * 2, bones: DAY_SECONDS };

/** What is left of a beast chaos had touched. Nobody eats it. */
export interface Remains {
    species: string;
    breed?: BreedId;
    /** Where it fell, in world pixels, and which way it was turned. */
    x: number;
    y: number;
    flip: boolean;
    /** When it fell. */
    at: number;
}

let created = 0;

export class Creature {
    readonly id = ++created;
    readonly walker: Walker;
    /** Asleep, or sitting out a storm. */
    resting = false;
    /** Seconds it stays frozen because a hunter is closing in. */
    stalked = 0;
    /** Set once it is gone: the time at which another takes its place. */
    deadUntil = 0;
    /** Present while its body lies where it fell. */
    carcass: Carcass | null = null;
    /** Seconds lived, and how many it has in it. */
    age: number;
    private lifespan: number;
    /** Touched by chaos: it neither sleeps nor flees, and it watches. */
    marked = false;
    /** Seconds before a marked beast can do harm again. */
    spent = 0;
    /** Which of the great beasts it is, if it is one. */
    breed?: BreedId;
    /** Left alone by hunters and wardens. */
    spared = false;
    /** When a great beast arrived. */
    since = 0;
    /** Where a great beast is making for, in place of creeping at the camp. */
    bound: Tile | null = null;
    leader: Creature | null = null;
    private rest: number;
    private fleeing = 0;

    constructor(
        readonly species: string,
        public home: Tile,
        readonly phase: number,
        private rng: Rng,
        at: Tile = home,
    ) {
        const { speed, size } = SPECIES[species]!;

        this.walker = new Walker(tileCenter(at.tx, at.ty), speed, size);
        this.walker.gait = phase;

        if (species === "hare") {
            this.walker.stride = hopStride;
        }

        this.rest = rng.range(0, 4);
        this.lifespan = SPECIES[species]!.years * DAY_SECONDS * rng.range(0.6, 1);
        this.age = this.lifespan * rng.range(0, 0.85);
    }

    get alive(): boolean {
        return !this.carcass && !this.deadUntil;
    }

    get kind(): Species {
        return SPECIES[this.species]!;
    }

    /** Whether hunters may go after it. */
    get isGame(): boolean {
        return this.alive && (this.marked || GAME.includes(this.species));
    }

    /** Falls where it stands, leaving a body. */
    die(now: number, share = 1) {
        const meat = Math.max(1, Math.round(this.kind.meat * share));

        this.carcass = { meat, full: this.kind.meat, until: now + ROTS };
        this.walker.stop();
        this.resting = false;
        this.stalked = 0;
    }

    /** Grows older. Returns whether its time has come. */
    grow(delta: number): boolean {
        this.age += delta;

        return !this.marked && this.age > this.lifespan;
    }

    /** Brings back an animal to where it lived. */
    revive() {
        const { x, y } = tileCenter(this.home.tx, this.home.ty);

        this.deadUntil = 0;
        this.age = 0;
        this.walker.x = x;
        this.walker.y = y;
    }

    /** Whether this is an hour it sleeps through. */
    private drowsy({ conditions, hour }: Surroundings): boolean {
        const { sleeps } = this.kind;

        if (sleeps === "night") {
            return conditions.night;
        }

        if (sleeps === "day") {
            return !conditions.night && !conditions.twilight;
        }

        // No two of them nod off at quite the same minute.
        const own = hour + ((this.phase % 1) - 0.5) * 0.8;

        return own >= sleeps[0] && own < sleeps[1];
    }

    /** Heads for a tile near another, preferring the country it likes. */
    private wander(around: Presence, reach: number, settlement: Settlement, budget: number): boolean {
        let target: Tile | null = null;

        for (let attempt = 0; attempt < 4; attempt++) {
            const tile = {
                tx: Math.round(around.tx) + this.rng.int(-reach, reach),
                ty: Math.round(around.ty) + this.rng.int(-reach, reach),
            };

            target = tile;

            if (this.kind.habitat.includes(settlement.terrain.gen.biomeAt(tile.tx, tile.ty))) {
                break;
            }
        }

        // A short search: animals give up rather than take long detours.
        return !!target && this.walker.goTo(settlement, target, budget);
    }

    /** Marked beasts stand stock still and stare, then move in sudden starts. */
    private brood(around: Surroundings, delta: number) {
        const here = this.walker.tile;
        const person = nearest(here, around.people);

        this.walker.footing = { pace: 1.5, pavedPace: 1.5 };
        this.walker.update(around.settlement, delta);

        if (this.walker.moving) {
            return;
        }

        const watched = person && person.distance < 14 ? person.to : around.camp;

        this.walker.flipX = watched.tx < here.tx;
        this.rest -= delta;

        if (this.rest > 0) {
            return;
        }

        this.rest = this.rng.range(4, 11);

        // The great ones have ways of their own and go after nobody.
        const hunts = !this.breed && SAVAGE.includes(this.species) && person && person.distance < 7;
        // It creeps towards the settlement, a few steps at a time.
        const goal = hunts ? person.to : (this.bound ?? around.camp);
        const stride = hunts ? 1 : this.bound ? 0.5 : this.rng.range(0.1, 0.3);

        this.wander(
            { tx: here.tx + (goal.tx - here.tx) * stride, ty: here.ty + (goal.ty - here.ty) * stride },
            hunts ? 0 : 2,
            around.settlement,
            300,
        );
    }

    update(around: Surroundings, delta: number) {
        this.spent = Math.max(0, this.spent - delta);

        if (this.stalked > 0) {
            this.stalked -= delta;
            this.walker.stop();

            return;
        }

        if (this.marked) {
            this.resting = false;
            this.brood(around, delta);

            return;
        }

        const here = this.walker.tile;
        const dread = nearest(here, around.beasts);
        const person = this.kind.shy ? nearest(here, around.people) : null;
        const threat =
            dread && dread.distance < 7
                ? dread.to
                : person && person.distance < this.kind.shy
                  ? person.to
                  : null;

        this.fleeing = Math.max(0, this.fleeing - delta);
        this.resting = !threat && !this.fleeing && (around.conditions.storm || this.drowsy(around));

        if (this.resting) {
            this.walker.stop();

            return;
        }

        const hurry = this.fleeing ? 1.7 : 1;

        this.walker.footing = {
            pace: around.conditions.pace * hurry,
            pavedPace: around.conditions.pavedPace * hurry,
        };

        if (threat && !this.fleeing) {
            this.fleeing = 2.5;

            const away = { tx: here.tx * 2 - threat.tx, ty: here.ty * 2 - threat.ty };

            this.wander(
                { tx: away.tx + (here.tx - threat.tx), ty: away.ty + (here.ty - threat.ty) },
                2,
                around.settlement,
                200,
            );
        }

        this.walker.update(around.settlement, delta);

        if (this.walker.moving) {
            return;
        }

        this.rest -= delta;

        if (this.rest > 0) {
            return;
        }

        const leader = this.leader && !this.leader.deadUntil && !this.leader.marked ? this.leader : null;
        // After dark wolves range much further and waste less time.
        const prowling = this.species === "wolf" && around.conditions.night;
        const found = leader
            ? this.wander(leader.walker.tile, this.kind.keeps, around.settlement, 220)
            : this.wander(this.home, prowling ? this.kind.roam * 2 : this.kind.roam, around.settlement, 260);

        // With nowhere to go it stays put a while: looking again at once would only find the same.
        this.rest = !found
            ? this.rng.range(2, 5)
            : prowling
              ? this.rng.range(0.5, 1.5)
              : this.rng.range(2, 7);
    }
}

/** Side of a stretch of country whose animals come and go together, in tiles. */
const CELL = 22;
/** How many cells out from a point of interest are kept alive. */
const NEAR = 2;

export interface BeastData {
    species: string;
    tx: number;
    ty: number;
    breed?: BreedId;
    spared?: boolean;
    since?: number;
}

/**
 * The animals of the whole endless world. Only the country around the camp and
 * the view is peopled: each stretch grows its herds from the seed when it comes
 * near, and lets them go when it is left far behind.
 */
export class Wildlife {
    private cells = new Map<string, Creature[]>();
    /** The village's own animals, and those marked by chaos, which never fade away. */
    private village: Creature[] = [];
    beasts: Creature[] = [];
    /** Bodies of the beasts that have been brought down. */
    remains: Remains[] = [];
    /** Everything alive in the world just now. */
    creatures: Creature[] = [];
    /** Animals taken out of the wild, and when the wild makes up for them. */
    private gone = new Map<string, number>();
    private names = new WeakMap<Creature, string>();
    private rng: Rng;

    constructor(
        private seed: number,
        private settlement: Settlement,
        private site: Tile,
        beasts: BeastData[] = [],
    ) {
        this.rng = createRng(seed ^ 0xa21);

        // Nothing roams the gallery to stand in the way of what is shown.
        if (settlement.terrain.gen.flat) {
            return;
        }

        this.found();

        for (const { species, tx, ty, breed, spared, since } of beasts) {
            const beast = this.summon(species, { tx, ty }, breed, since);

            beast.spared = spared ?? beast.spared;
        }

        // The country around the camp is peopled from the start.
        while (this.grow(site, 0)) {
            // One cell at a time.
        }
    }

    private walkable(species: string, tile: Tile): boolean {
        return walkCost(this.settlement, SPECIES[species]!.size)(tile.tx, tile.ty) !== Infinity;
    }

    /** Gathers a herd about a home, the first of it leading. */
    private herd(species: string, home: Tile, count: number, rng: Rng): Creature[] {
        const herd: Creature[] = [];

        for (let attempt = 0; attempt < count * 4 && herd.length < count; attempt++) {
            const at = { tx: home.tx + rng.int(-2, 2), ty: home.ty + rng.int(-2, 2) };

            if (this.walkable(species, at)) {
                const creature = new Creature(species, home, rng.range(0, 8), this.rng, at);

                creature.leader = herd[0] ?? null;
                herd.push(creature);
            }
        }

        return herd;
    }

    private found() {
        const { tx, ty } = this.site;

        this.village = [
            ...this.herd("chicken", { tx: tx - 8, ty: ty + 7 }, 5, this.rng),
            ...this.herd("sheep", { tx: tx - 13, ty: ty + 6 }, 5, this.rng),
        ];
    }

    private sprout(column: number, row: number): Creature[] {
        const key = `${column},${row}`;
        const rng = createRng(hashSeed(`${this.seed}:${key}`));
        const herds = rng.chance(0.2) ? 0 : rng.chance(0.65) ? 1 : 2;
        const grown: Creature[] = [];

        for (let index = 0; index < herds; index++) {
            for (let attempt = 0; attempt < 5; attempt++) {
                const home = {
                    tx: column * CELL + rng.int(2, CELL - 3),
                    ty: row * CELL + rng.int(2, CELL - 3),
                };
                const options = BY_BIOME[this.settlement.terrain.gen.biomeAt(home.tx, home.ty)];

                if (!options) {
                    continue;
                }

                const species = rng.pick(options);
                const camp = Math.hypot(home.tx - this.site.tx, home.ty - this.site.ty);

                // Nothing dangerous dens on the doorstep.
                if (camp < 12 || (camp < 28 && (species === "wolf" || species === "mammoth"))) {
                    continue;
                }

                const [fewest, most] = SPECIES[species]!.herd;
                const herd = this.herd(species, home, rng.int(fewest, most), rng);

                herd.forEach((creature, member) => this.names.set(creature, `${key},${index},${member}`));
                grown.push(...herd);
                break;
            }
        }

        return grown.filter((creature) => !this.gone.has(this.names.get(creature)!));
    }

    /** Peoples one cell near a point that has none yet. Returns whether there was one. */
    private grow(around: Tile, now: number): boolean {
        for (const [name, until] of this.gone) {
            if (until <= now) {
                this.gone.delete(name);
            }
        }

        const column = Math.floor(around.tx / CELL);
        const row = Math.floor(around.ty / CELL);

        for (let reach = 0; reach <= NEAR; reach++) {
            for (let dy = -reach; dy <= reach; dy++) {
                for (let dx = -reach; dx <= reach; dx++) {
                    const key = `${column + dx},${row + dy}`;

                    if (!this.cells.has(key)) {
                        this.cells.set(key, this.sprout(column + dx, row + dy));
                        this.collect();

                        return true;
                    }
                }
            }
        }

        return false;
    }

    private collect() {
        this.creatures = [...this.village, ...this.beasts, ...[...this.cells.values()].flat()];
    }

    /** Peoples new country as it comes near and forgets what has been left far behind. */
    update(focus: Tile, now: number) {
        if (!this.grow(focus, now)) {
            this.grow(this.site, now);
        }

        const far = (key: string, point: Tile) => {
            const [column, row] = key.split(",").map(Number) as [number, number];

            return (
                Math.max(
                    Math.abs(column - Math.floor(point.tx / CELL)),
                    Math.abs(row - Math.floor(point.ty / CELL)),
                ) >
                NEAR + 1
            );
        };

        let faded = false;

        for (const key of this.cells.keys()) {
            if (far(key, focus) && far(key, this.site)) {
                this.cells.delete(key);
                faded = true;
            }
        }

        if (faded) {
            this.collect();
        }
    }

    /** Brings a marked beast into being at a spot. */
    summon(species: string, at: Tile, breed?: BreedId, now = 0): Creature {
        const beast = new Creature(species, at, this.rng.range(0, 8), this.rng);

        beast.marked = true;

        if (breed) {
            beast.breed = breed;
            beast.spared = BREEDS[breed].spared;
            beast.since = now;
        }

        this.beasts.push(beast);
        this.collect();

        return beast;
    }

    /** Chaos takes hold of a wild animal. */
    mark(creature: Creature) {
        const name = this.names.get(creature);

        if (name) {
            this.gone.set(name, Infinity);
        }

        for (const [key, herd] of this.cells) {
            if (herd.includes(creature)) {
                this.cells.set(
                    key,
                    herd.filter((other) => other !== creature),
                );
            }
        }

        this.village = this.village.filter((other) => other !== creature);
        creature.marked = true;
        creature.spared = false;
        creature.leader = null;
        creature.walker.stop();
        this.beasts.push(creature);
        this.collect();
    }

    /** Brings an animal down. */
    kill(creature: Creature, now: number) {
        creature.die(now);
    }

    /** Clears a body away, until the wild makes up for the loss. */
    bury(creature: Creature, until: number) {
        creature.carcass = null;
        creature.deadUntil = until;
    }

    /** Brings down a marked beast, whose body stays where it dropped. */
    slay(beast: Creature, now: number) {
        const { species, breed, walker } = beast;

        this.remains.push({ species, breed, x: walker.x, y: walker.y, flip: walker.flipX, at: now });
        this.remove(beast, Infinity);
    }

    /** Ages every animal, lets the old die and the long dead disappear. */
    pass(now: number, delta: number, returns: number) {
        // A body is gone in time, or sooner if something is built over it.
        this.remains = this.remains.filter(({ x, y, at }) => {
            const { tx, ty } = tileOf(x, y);

            return now - at < LIES.body + LIES.bones && !this.settlement.buildingAt(tx, ty);
        });

        for (const creature of this.creatures) {
            if (creature.deadUntil) {
                if (creature.deadUntil <= now) {
                    creature.revive();
                }
            } else if (creature.carcass) {
                if (creature.carcass.until <= now) {
                    this.bury(creature, now + returns);
                }
            } else if (creature.grow(delta)) {
                creature.die(now, OLD_MEAT);
            }
        }
    }

    /** Takes an animal out of the world, until the wild makes up for it. */
    remove(creature: Creature, until: number) {
        this.bury(creature, until);
        creature.walker.stop();

        if (creature.marked) {
            this.beasts = this.beasts.filter((other) => other !== creature);
            this.collect();
        }
    }

    beastsNear(point: Tile, reach: number): number {
        return this.beasts.filter(({ walker }) => {
            const { tx, ty } = walker.tile;

            return Math.hypot(tx - point.tx, ty - point.ty) < reach;
        }).length;
    }

    toData(): BeastData[] {
        return this.beasts.map(({ species, walker, breed, spared, since }) => ({
            species,
            ...walker.tile,
            ...(breed ? { breed, spared, since } : { spared: spared || undefined }),
        }));
    }
}
