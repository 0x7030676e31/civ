import { DAY_SECONDS, Sky } from "../atmosphere/sky";
import { Chaos, type ChaosData } from "../chaos/chaos";
import { SKILL, within } from "../chaos/outbreaks";
import { createRng, type Rng } from "../core/rng";
import { isTree } from "../world/vegetation";
import { getSpriteDef } from "../render/sprites";
import type { Season } from "../content/palette";
import { ERAS, eraOf, type Era } from "../game/eras";
import { dayNumber, FIRST_HOUR, GRACE_DAYS, inGrace, seasonAt } from "../game/calendar";
import { JOB_ERA, JOB_NAMES, type Job } from "../game/jobs";
import {
    emptyStock,
    foodIn,
    FLOORS,
    FOOD_VALUE,
    FOODS,
    ROADS,
    rulesFor,
    surfaceOf,
    type Cost,
    type Resource,
    type Stock,
    type SurfaceKind,
} from "../game/resources";
import { WorldGen } from "../world/worldgen";
import { CROP_KINDS, CROPS, suitability, type CropKind, type CropKnowledge } from "../game/crops";
import { buildReach, gapBetween } from "../game/reach";
import { findPatch } from "./seeds";
import {
    CAMP_PILE,
    GRANARY_GOODS,
    GRANARY_ROOM,
    spoilRate,
    STORABLE,
    STORE_LEVELS,
    storeLevel,
    WOODPILE_ROOM,
} from "../game/storage";
import { CALM, conditionsOf, type Conditions } from "./conditions";
import { spawnFish, type Fish } from "./fish";
import { NAMES, Villager, type Load } from "./people";
import { searchOutward } from "./search";
import { placementOf, Settlement, type Building, type SettlementData, type Site } from "./settlement";
import { TerrainMap } from "./terrainMap";
import { tileKey, type Tile, type TileArea } from "./tiles";
import { findSite, foundVillage, siteClearing } from "./village";
import { Beasts } from "./beasts";
import { Wildlife, type BeastData, type Creature, type Surroundings } from "./wildlife";
import { razeWork } from "./work";

/** Food each person eats in a day. */
export const APPETITE = 3.5;

/** How far around the camp the land is looked over, and how many tiles in one step. */
const SURVEY_RADIUS = 40;
/** Surveyed before the game begins, so that the first searches find something. */
const SURVEY_AT_ONCE = 16;
const SURVEY_PER_STEP = 24;

/** The jobs of the first eight settlers. */
const FOUNDERS: Job[] = [
    "woodcutter",
    "woodcutter",
    "forager",
    "forager",
    "farmer",
    "fisher",
    "builder",
    "stonecutter",
];

export interface Shore {
    land: Tile;
    water: Tile;
}

export interface Requirement {
    label: string;
    have: number;
    need: number;
}

export interface Message {
    id: number;
    text: string;
    tone: "good" | "bad" | "plain";
    /** Seconds since the founding. */
    at: number;
    /** The outbreak it tells of, which clicking it shows. */
    outbreak?: number;
}

export interface VillagerData {
    id: number;
    name: string;
    job: Job;
    x: number;
    y: number;
    phase: number;
    load: Load | null;
    errand?: Villager["errand"];
}

export interface WorldData {
    seed: string;
    elapsed: number;
    stock: Stock;
    hunger: number;
    settlement: SettlementData;
    villagers: VillagerData[];
    view: { x: number; y: number; zoom: number } | null;
    chaos?: ChaosData;
    era?: number;
    beasts?: BeastData[];
    crops?: Record<CropKind, CropKnowledge>;
    patches?: Partial<Record<CropKind, Tile>>;
    beastSeen?: boolean;
}

/**
 * One generated world, the settlement in it and everything living there: the whole
 * of the game's rules. It lives outside React and the renderer.
 */
export class World {
    readonly gen: WorldGen;
    readonly terrain: TerrainMap;
    readonly settlement: Settlement;
    readonly site: Tile;
    readonly sky: Sky;
    readonly rng: Rng;
    readonly stock: Stock = emptyStock();
    villagers: Villager[] = [];
    readonly wildlife: Wildlife;
    readonly beasts = new Beasts();
    /** What the camera is looking at: the wild is brought to life around it. */
    focus: Tile;
    readonly fish: Fish[];
    readonly chaos = new Chaos();
    /** What the sky is doing to life in the world right now. */
    conditions: Conditions = CALM;
    /** Seconds since the founding. */
    elapsed = 0;
    /** Days' worth of missed meals. */
    hunger = 0;
    /** The age the settlement has reached. */
    era = 1;
    /** What is known of each crop, and where those only heard of grow wild. */
    readonly crops = Object.fromEntries(
        CROP_KINDS.map((kind) => [kind, kind === "wheat" ? "known" : "hidden"]),
    ) as Record<CropKind, CropKnowledge>;

    patches: Partial<Record<CropKind, Tile>> = {};
    messages: Message[] = [];
    /** Overrides the calendar's season, for looking at the seasons in turn. */
    forcedSeason: Season | null = null;
    /** Where the camera was left, so that it can be restored. */
    view: { x: number; y: number; zoom: number } | null = null;

    /** The radius around the camp that has been looked over and can be searched cheaply. */
    surveyed = 0;

    private surveyColumn = 0;
    private claims = new Map<string, number>();
    private fruitless = new Map<string, number>();
    private shores = new Map<number, Shore[]>();
    private nextMessage = 1;
    private tick = 0;
    private wasNight = false;
    private wasHungry = false;
    private toldHunger = -DAY_SECONDS;
    private toldSpoil = -DAY_SECONDS;

    constructor(
        readonly seed: string,
        saved?: WorldData,
    ) {
        this.gen = new WorldGen(seed);
        this.sky = new Sky(this.gen.seed);
        this.sky.hour = FIRST_HOUR;
        this.site = findSite(this.gen);
        this.terrain = new TerrainMap(this.gen, [siteClearing(this.site)]);
        this.settlement = new Settlement(this.terrain);
        this.rng = createRng(this.gen.seed ^ 0x5e77);

        if (saved) {
            this.restore(saved);
        } else {
            this.found();
        }

        for (const store of this.settlement.finished("storehouse")) {
            this.fitOut(store);
        }

        this.hearOfCrops();

        while (this.surveyed < SURVEY_AT_ONCE) {
            this.survey(64);
        }

        this.focus = this.site;
        this.wildlife = new Wildlife(this.gen.seed, this.settlement, this.site, saved?.beasts);
        this.beasts.seen = saved?.beastSeen ?? false;
        this.fish = spawnFish(this.terrain, this.site, this.rng);

        if (saved?.chaos) {
            this.chaos.restore(this, saved.chaos);
        } else {
            this.chaos.settle(this);
        }
    }

    private found() {
        foundVillage(this.settlement, this.site, this.rng);

        for (const plot of this.settlement.finished("crop-plot")) {
            plot.crop!.growth = 0.6;
        }

        Object.assign(this.stock, { wood: 50, stone: 20, berries: 30, grain: 40 });

        const spare = [...NAMES];

        this.villagers = FOUNDERS.map((job, index) => {
            const name = spare.splice(this.rng.int(0, spare.length - 1), 1)[0]!;
            const start = {
                tx: this.site.tx - 3 + (index % 6),
                ty: this.site.ty + 2 + Math.floor(index / 6),
            };

            return new Villager(index + 1, name, job, start, this.rng.range(0, 6), this.rng);
        });
        this.log(`Your people make camp. For ${GRACE_DAYS} days nobody will starve or leave.`, "good");
    }

    private restore(data: WorldData) {
        this.elapsed = data.elapsed;
        this.hunger = data.hunger;
        this.era = data.era ?? 1;

        if (data.crops) {
            Object.assign(this.crops, data.crops);
            this.patches = { ...data.patches };
        } else {
            // Saves from before crops had to be found keep what their age let them sow.
            for (const kind of ["turnip", "barley", "maize"] as const) {
                if (this.era >= (kind === "maize" ? 3 : 2)) {
                    this.crops[kind] = "known";
                }
            }
        }

        this.view = data.view;
        this.sky.hour = (FIRST_HOUR + (data.elapsed / DAY_SECONDS) * 24) % 24;
        Object.assign(this.stock, data.stock);
        this.settlement.restore(data.settlement);
        this.villagers = data.villagers.map((saved) => {
            const villager = new Villager(saved.id, saved.name, saved.job, this.site, saved.phase, this.rng);

            villager.walker.x = saved.x;
            villager.walker.y = saved.y;
            villager.load = saved.load;
            villager.errand = saved.errand ? { ...saved.errand } : null;

            return villager;
        });

        // Loads that were on their way to a site are still counted there.
        this.log("Your settlement is as you left it.", "plain");
    }

    save(): WorldData {
        return structuredClone({
            seed: this.seed,
            elapsed: this.elapsed,
            stock: this.stock,
            hunger: this.hunger,
            settlement: this.settlement.toData(),
            crops: this.crops,
            patches: this.patches,
            villagers: this.villagers.map(({ id, name, job, walker, phase, load, errand }) => ({
                id,
                name,
                job,
                x: walker.x,
                y: walker.y,
                phase,
                load,
                errand,
            })),
            view: this.view,
            chaos: this.chaos.toData(),
            era: this.era,
            beasts: this.wildlife.toData(),
            beastSeen: this.beasts.seen,
        });
    }

    get season(): Season {
        return this.forcedSeason ?? seasonAt(this.elapsed);
    }

    get day(): number {
        return dayNumber(this.elapsed);
    }

    get graceDaysLeft(): number {
        return Math.max(0, GRACE_DAYS - this.day + 1);
    }

    get creatures(): Creature[] {
        return this.wildlife.creatures;
    }

    log(text: string, tone: Message["tone"] = "plain", outbreak?: number) {
        this.messages.push({ id: this.nextMessage++, text, tone, at: this.elapsed, outbreak });
        this.messages = this.messages.slice(-12);
    }

    /**
     * Looks over the land ring by ring, a little at a time. Doing it all the first
     * time somebody searches would stall the game.
     */
    private survey(budget: number) {
        while (budget > 0 && this.surveyed < SURVEY_RADIUS) {
            const ring = this.surveyed + 1;
            const side = ring * 2;
            const index = this.surveyColumn++;

            if (index >= side * 4) {
                this.surveyColumn = 0;
                this.surveyed = ring;
                continue;
            }

            const along = (index % side) - ring;
            const edge = Math.floor(index / side);
            const [dx, dy] = [
                [along, -ring],
                [ring, along],
                [-along, ring],
                [-ring, -along],
            ][edge]!;

            this.terrain.at(this.site.tx + dx!, this.site.ty + dy!);
            budget--;
        }
    }

    // ───────────── shared targets ─────────────

    claim(key: string, seconds = 90) {
        this.claims.set(key, this.elapsed + seconds);
    }

    release(key: string) {
        this.claims.delete(key);
    }

    shun(key: string) {
        this.claim(key, 45);
    }

    isClaimed(key: string): boolean {
        return (this.claims.get(key) ?? 0) > this.elapsed;
    }

    /** Runs a search of the land, and does not repeat one that found nothing for a while. */
    searchFor<T>(sort: string, search: () => T | null): T | null {
        if ((this.fruitless.get(sort) ?? 0) > this.elapsed) {
            return null;
        }

        const found = search();

        // While the land is still being looked over, finding nothing means little.
        if (found === null && this.surveyed >= SURVEY_RADIUS) {
            this.fruitless.set(sort, this.elapsed + 25);
        }

        return found;
    }

    /** Land tiles beside water, nearest first, each with the water to cast into. */
    shoreNear(center: Tile): Shore[] {
        const key = tileKey(center.tx, center.ty);
        let shore = this.shores.get(key);
        const reach = Math.min(34, this.surveyed);

        if (!shore) {
            const found: Shore[] = [];

            searchOutward(center, reach, (tile) => {
                const land = this.terrain.at(tile.tx, tile.ty);

                if (!land.water && !land.steep) {
                    const water = [
                        { tx: tile.tx, ty: tile.ty + 1 },
                        { tx: tile.tx - 1, ty: tile.ty },
                        { tx: tile.tx + 1, ty: tile.ty },
                        { tx: tile.tx, ty: tile.ty - 1 },
                    ].find((next) => this.terrain.at(next.tx, next.ty).water);

                    if (water) {
                        found.push({ land: tile, water });
                    }
                }

                return found.length >= 24 ? true : null;
            });
            shore = found;

            // An empty or short list is looked for again once more land is known.
            if (shore.length >= 24 || this.surveyed >= SURVEY_RADIUS) {
                this.shores.set(key, shore);
            }
        }

        return shore.filter(({ land }) => !this.settlement.obstacleAt(land.tx, land.ty));
    }

    // ───────────── building ─────────────

    /** Stores not already promised to building sites and planned roads. */
    get available(): Cost {
        const free = { wood: this.stock.wood, stone: this.stock.stone };

        for (const { site } of this.settlement.buildings.values()) {
            if (site) {
                free.wood -= site.need.wood - site.delivered.wood - site.coming.wood;
                free.stone -= site.need.stone - site.delivered.stone - site.coming.stone;
            }
        }

        for (const { kind, tier } of this.settlement.plans.values()) {
            if (kind === "remove") {
                continue;
            }

            const { cost } = surfaceOf(kind, tier);

            free.wood -= cost.wood;
            free.stone -= cost.stone;
        }

        // What builders already carry towards those roads has left the stores.
        for (const { load } of this.villagers) {
            if (load?.plan && (load.resource === "wood" || load.resource === "stone")) {
                free[load.resource] += load.amount;
            }
        }

        return free;
    }

    knows(type: string): boolean {
        return rulesFor(type).era <= this.era;
    }

    /** Whether stores suffice for a building, or for a tile of road or floor. */
    /** Whether an area lies close enough to what already stands to be built on. */
    inReach(area: TileArea): boolean {
        const reach = buildReach(this.era);
        const standing = [...this.settlement.buildings.values()].filter(
            (building) => !building.site || building.site.upgrade,
        );

        // With everything gone, the camp can be begun again where it first stood.
        return standing.length
            ? standing.some((building) => gapBetween(area, building) <= reach)
            : gapBetween(area, { ...this.site, width: 1, height: 1 }) <= reach;
    }

    canAfford(type: string): boolean {
        const surface = [...ROADS, ...FLOORS].find(({ id }) => id === type);
        const { cost } = surface ?? rulesFor(type);
        const free = this.available;

        // Whatever a building does not need never stands in its way.
        return (!cost.wood || free.wood >= cost.wood) && (!cost.stone || free.stone >= cost.stone);
    }

    /** Marks out a building site. Builders fetch the materials and put it up. */
    place(type: string, area: TileArea): Building | null {
        if (!this.knows(type) || !this.canAfford(type) || !this.inReach(area)) {
            return null;
        }

        const { cost } = rulesFor(type);
        const site: Site = {
            need: { ...cost },
            delivered: { wood: 0, stone: 0 },
            coming: { wood: 0, stone: 0 },
            progress: 0,
        };
        const building = this.settlement.build(type, area, site);

        if (building) {
            this.checkHands();
        }

        return building;
    }

    /** Orders road or foundation, for as far as the materials would reach. */
    order(kind: SurfaceKind, tiles: Tile[], tier: number): number {
        const surface = surfaceOf(kind, tier);

        if (surface.era > this.era) {
            return 0;
        }

        const free = this.available;
        const covered: Tile[] = [];

        for (const tile of tiles) {
            if (!this.settlement.wants(kind, tier, tile.tx, tile.ty)) {
                continue;
            }

            if (
                (surface.cost.wood && free.wood < surface.cost.wood) ||
                (surface.cost.stone && free.stone < surface.cost.stone)
            ) {
                this.log(`There is not enough material for more ${surface.name.toLowerCase()}.`, "bad");
                break;
            }

            free.wood -= surface.cost.wood;
            free.stone -= surface.cost.stone;
            covered.push(tile);
        }

        const ordered = this.settlement.plan(kind, covered, tier);

        if (ordered) {
            this.checkHands();
        }

        return ordered;
    }

    /** Asks for ground to be cleared. */
    mark(tiles: Tile[]): number {
        const marked = this.settlement.mark(tiles);

        if (marked) {
            this.checkHands();
        }

        return marked;
    }

    /** Warns when ordered work has nobody to do it. */
    private checkHands() {
        const trees = [...this.settlement.orders.values()].some((order) => order.tree);
        const building =
            this.settlement.plans.size > 0 ||
            [...this.settlement.buildings.values()].some((entry) => entry.site || entry.razing);

        const warn = (text: string) => {
            if (!this.messages.some((message) => message.text === text && this.elapsed - message.at < 60)) {
                this.log(text, "bad");
            }
        };

        if (trees && !this.jobCount("woodcutter")) {
            warn("Trees are in the way and nobody cuts wood. Add a woodcutter.");
        }

        if (building && !this.jobCount("builder")) {
            warn("Nobody is assigned to build. Add a builder.");
        }
    }

    /** A builder's labour on a site, in seconds. */
    workOn(building: Building, seconds: number) {
        const { site } = building;

        if (!site) {
            return;
        }

        const workshops = Math.min(2, this.settlement.finished("workshop").length);

        site.progress += (seconds * (1 + workshops * 0.25)) / rulesFor(building.type).work;

        if (site.progress >= 1) {
            building.site = undefined;

            if (site.upgrade) {
                building.store!.level++;
                this.log(
                    `The storehouse is now a ${storeLevel(building.store!.level).name.toLowerCase()}.`,
                    "good",
                );
            } else {
                this.log(`${getSpriteDef(building.type).name} finished.`, "good");
            }

            if (building.type === "storehouse") {
                this.fitOut(building);
            }

            this.settlement.touch(building);
        }
    }

    // ───────────── storage and fields ─────────────

    /** How much of some goods can be kept under cover. */
    capacity(resource: Resource): number {
        if (!STORABLE.includes(resource)) {
            return Infinity;
        }

        const { settlement } = this;
        let room = settlement.finished("campfire").length ? CAMP_PILE : 0;

        for (const { store } of settlement.finished("storehouse")) {
            if (store) {
                room +=
                    store.goods.filter((good) => good === resource).length * storeLevel(store.level).capacity;
            }
        }

        if (resource === "wood") {
            room += settlement.finished("woodpile").length * WOODPILE_ROOM;
        }

        if (GRANARY_GOODS.includes(resource)) {
            room += settlement.finished("granary").length * GRANARY_ROOM;
        }

        return room;
    }

    /** The goods furthest short of room, most pressing first. */
    private get crowded(): Resource[] {
        const over = (resource: Resource) => this.stock[resource] - this.capacity(resource);

        const grown = (resource: Resource) => CROP_KINDS.filter((kind) => CROPS[kind].resource === resource);
        // Nothing is set aside for a crop nobody has.
        const had = STORABLE.filter(
            (resource) =>
                !grown(resource).length || grown(resource).some((kind) => this.crops[kind] === "known"),
        );

        return had.sort((a, b) => over(b) - over(a));
    }

    /** Gives each place a new storehouse has something to keep. */
    private fitOut(building: Building) {
        building.store ??= { level: 1, goods: [] };

        const { store } = building;

        while (store.goods.length < storeLevel(store.level).slots) {
            store.goods.push(this.crowded.find((resource) => !store.goods.includes(resource))!);
        }
    }

    /** Sets what one place in a storehouse holds, or empties it. */
    setSlot(id: number, slot: number, resource: Resource | null): boolean {
        const store = this.settlement.buildings.get(id)?.store;

        if (!store || slot < 0 || slot >= storeLevel(store.level).slots) {
            return false;
        }

        store.goods[slot] = resource;

        return true;
    }

    /** Why a storehouse cannot be enlarged just now, or null if it can. */
    upgradeBlock(building: Building): string | null {
        const next = building.store && STORE_LEVELS[building.store.level];

        if (!next) {
            return "It is as large as it gets";
        }

        if (next.era > this.era) {
            return `Needs the ${eraOf(next.era).name} era`;
        }

        if (building.site || building.razing) {
            return "Work is already under way";
        }

        const free = this.available;

        return free.wood < next.cost.wood || free.stone < next.cost.stone ? "Not enough materials" : null;
    }

    /** Orders a storehouse enlarged. It stays in use while builders work on it. */
    upgrade(id: number): boolean {
        const building = this.settlement.buildings.get(id);

        if (!building || this.upgradeBlock(building)) {
            return false;
        }

        building.site = {
            need: { ...STORE_LEVELS[building.store!.level]!.cost },
            delivered: { wood: 0, stone: 0 },
            coming: { wood: 0, stone: 0 },
            progress: 0,
            upgrade: true,
        };
        this.checkHands();

        return true;
    }

    /** How well the ground under a field suits a crop, as a share of its usual yield. */
    fieldFit(building: Building, kind: CropKind = building.crop?.kind ?? "wheat"): number {
        const { temperature, moisture } = this.gen.fields(building.tx + 1, building.ty + 1);

        return suitability(kind, temperature, moisture);
    }

    /** Sows something else. Whatever stood there is lost. */
    sow(id: number, kind: CropKind): boolean {
        const building = this.settlement.buildings.get(id);

        if (!building?.crop || this.crops[kind] !== "known" || (building.crop.kind ?? "wheat") === kind) {
            return false;
        }

        building.crop = { kind, growth: 0, loads: 0 };
        this.settlement.touch(building);

        return true;
    }

    /** Word comes of the crops of the age, and of where they grow wild. */
    private hearOfCrops() {
        for (const kind of CROP_KINDS) {
            if (this.crops[kind] === "hidden" && CROPS[kind].era <= this.era) {
                this.crops[kind] = "revealed";
            }

            if (this.crops[kind] === "revealed" && !this.patches[kind]) {
                this.patches[kind] = findPatch(this, kind) ?? undefined;
            }
        }
    }

    /** Whether somebody is already out after a crop. */
    seekerOf(kind: CropKind): Villager | undefined {
        return this.villagers.find((villager) => villager.errand?.kind === kind);
    }

    /** Sends somebody out for the seed of a crop that has been heard of. */
    fetchSeeds(kind: CropKind): boolean {
        if (this.crops[kind] !== "revealed" || !this.patches[kind] || this.seekerOf(kind)) {
            return false;
        }

        const free = this.villagers.filter(
            (villager) => !villager.hurt && !villager.errand && villager.mission === null && !villager.load,
        );
        const chosen =
            free.find((villager) => villager.job === "idle") ??
            free.find((villager) => villager.job === "forager") ??
            free[0];

        if (!chosen) {
            return false;
        }

        chosen.sendFor({ kind, back: false });
        this.log(`${chosen.name} sets out to find wild ${CROPS[kind].name.toLowerCase()}.`);

        return true;
    }

    /** Seed has been brought home. */
    learn(kind: CropKind) {
        this.crops[kind] = "known";
        delete this.patches[kind];
        this.log(`${CROPS[kind].name} can now be sown. Click a field.`, "good");
    }

    /** Whatever has no room lies outside and is slowly lost. */
    private spoil(delta: number) {
        if (inGrace(this.elapsed)) {
            return;
        }

        for (const resource of STORABLE) {
            const over = this.stock[resource] - this.capacity(resource);

            if (over <= 0) {
                continue;
            }

            this.stock[resource] -= over * Math.min(1, (spoilRate(resource) * delta) / DAY_SECONDS);

            if (over > 25 && this.elapsed - this.toldSpoil > DAY_SECONDS) {
                this.toldSpoil = this.elapsed;
                this.log(`There is no room for the ${resource}: it is spoiling outside.`, "bad");
            }
        }
    }

    /** Street items with no path beside them fall into disrepair and in the end fall down. */
    private wear(delta: number) {
        for (const building of [...this.settlement.buildings.values()]) {
            if (placementOf(building.type) !== "street" || building.site) {
                continue;
            }

            if (this.settlement.hasPathBy(building.tx, building.ty)) {
                building.decay = undefined;
                continue;
            }

            const name = getSpriteDef(building.type).name;

            if (building.decay === undefined) {
                this.log(`The ${name} has lost its path and is falling into disrepair.`, "bad");
            }

            building.decay = (building.decay ?? 0) + delta / (DAY_SECONDS * 2);

            if (building.decay >= 1) {
                const { cost } = rulesFor(building.type);

                this.stock.wood += Math.floor(cost.wood / 2);
                this.stock.stone += Math.floor(cost.stone / 2);
                this.settlement.demolish(building.tx, building.ty);
                this.log(`The ${name} has collapsed for want of a path.`, "bad");
            }
        }
    }

    /**
     * Orders what is on a tile to be taken away. Things not yet begun are simply
     * called off; anything standing waits for builders to take it down.
     */
    demolish(tx: number, ty: number): boolean {
        const { settlement } = this;
        const building = settlement.buildingAt(tx, ty);
        const key = tileKey(tx, ty);

        if (building) {
            const { site } = building;

            // Calling off an enlargement leaves the building as it was.
            if (site?.upgrade) {
                this.stock.wood += site.delivered.wood;
                this.stock.stone += site.delivered.stone;
                building.site = undefined;
                settlement.touch(building);

                return true;
            }

            if (site && !site.progress && !site.delivered.wood && !site.delivered.stone) {
                return settlement.demolish(tx, ty);
            }

            if (building.razing) {
                return false;
            }

            building.razing = { progress: 0 };
            settlement.touch(building);
            this.checkHands();

            return true;
        }

        if (settlement.plans.get(key)?.kind === "remove") {
            return false;
        }

        if (settlement.plans.has(key) || settlement.marked.has(key)) {
            return settlement.demolish(tx, ty);
        }

        const ordered = settlement.planRemoval(tx, ty);

        if (ordered) {
            this.checkHands();
        }

        return ordered;
    }

    isBeingRemoved(tx: number, ty: number): boolean {
        return (
            !!this.settlement.buildingAt(tx, ty)?.razing ||
            this.settlement.plans.get(tileKey(tx, ty))?.kind === "remove"
        );
    }

    /** Calls off an order to take something away. */
    keep(tx: number, ty: number): boolean {
        const building = this.settlement.buildingAt(tx, ty);
        const key = tileKey(tx, ty);

        if (building?.razing) {
            building.razing = undefined;
            this.settlement.touch(building);

            return true;
        }

        return this.settlement.plans.get(key)?.kind === "remove" && this.settlement.plans.delete(key);
    }

    /** A builder's labour at taking a building down, in seconds. Half its materials are recovered. */
    razeOn(building: Building, seconds: number) {
        const { razing, site } = building;

        if (!razing) {
            return;
        }

        razing.progress += seconds / razeWork(building.type);

        if (razing.progress < 1) {
            return;
        }

        const back = site ? site.delivered : rulesFor(building.type).cost;
        const share = site ? 1 : 0.5;

        this.stock.wood += Math.floor(back.wood * share);
        this.stock.stone += Math.floor(back.stone * share);
        this.settlement.demolish(building.tx, building.ty);
        this.log(`${getSpriteDef(building.type).name} taken down.`, "plain");
    }

    // ───────────── eras ─────────────

    /** The era that comes next, if there is one to go to. */
    get nextEra(): Era | null {
        return ERAS[this.era] ?? null;
    }

    /** What the next era asks for, and how far along the settlement is. */
    requirements(): Requirement[] {
        const needs = this.nextEra?.needs;

        if (!needs) {
            return [];
        }

        return [
            { label: "knowledge", have: Math.floor(this.stock.knowledge), need: needs.knowledge },
            { label: "people", have: this.villagers.length, need: needs.people },
            ...needs.buildings.map(({ label, types, count }) => ({
                label,
                have: types.reduce((sum, type) => sum + this.settlement.finished(type).length, 0),
                need: count,
            })),
        ];
    }

    get canAdvance(): boolean {
        return this.nextEra !== null && this.requirements().every(({ have, need }) => have >= need);
    }

    /** Moves into the next era, spending the knowledge it takes. */
    advance(): boolean {
        const next = this.nextEra;

        if (!next || !this.canAdvance) {
            return false;
        }

        this.stock.knowledge -= next.needs!.knowledge;
        this.era = next.id;
        this.hearOfCrops();
        this.chaos.stir(6);
        this.log(`A new age: the ${eraOf(this.era).name} era begins.`, "good");

        return true;
    }

    /** Knowledge people come upon in a day. */
    get insight(): number {
        const stalls = Math.min(3, this.settlement.finished("market-stall").length);

        return this.villagers.length * this.chaos.band.insight * (1 + stalls * 0.15);
    }

    /** Food eaten in a day. */
    get appetite(): number {
        const granaries = Math.min(3, this.settlement.finished("granary").length);

        return this.villagers.length * APPETITE * (1 - granaries * 0.06);
    }

    /** Word of a good place spreads: with beds and food to spare, newcomers turn up of a morning. */
    private welcome() {
        const beds = [...this.settlement.buildings.values()].reduce(
            (sum, building) => sum + this.settlement.bedsIn(building),
            0,
        );

        if (
            this.villagers.length &&
            this.villagers.length < beds &&
            this.food > this.appetite * 2 &&
            this.chaos.level < 85 &&
            this.rng.chance(0.75)
        ) {
            this.arrive();
        }
    }

    // ───────────── people ─────────────

    jobCount(job: Job): number {
        return this.villagers.filter((villager) => villager.job === job).length;
    }

    /** Moves one person into a job from the unassigned, or out of it again. */
    changeJob(job: Job, by: 1 | -1): boolean {
        if (by > 0 && (JOB_ERA[job] ?? 1) > this.era) {
            return false;
        }

        const from: Job = by > 0 ? "idle" : job;
        const to: Job = by > 0 ? job : "idle";
        const candidates = this.villagers.filter((villager) => villager.job === from);
        // Whoever has their hands free moves first.
        const chosen = candidates.find((villager) => !villager.load) ?? candidates[0];

        chosen?.assign(to);

        return chosen !== undefined;
    }

    assign(id: number, job: Job) {
        const villager = this.villagers.find((entry) => entry.id === id);

        if (villager && villager.job !== job && (JOB_ERA[job] ?? 1) <= this.era) {
            villager.assign(job);
            this.log(`${villager.name} is now: ${JOB_NAMES[job]}.`);
        }
    }

    // ───────────── seeing to outbreaks ─────────────

    /** Those who could still be sent to an outbreak, best suited and nearest first. */
    helpersFor(id: number): Villager[] {
        const outbreak = this.chaos.outbreaks.find(id);

        if (!outbreak) {
            return [];
        }

        const worth = (villager: Villager) => {
            const { tx, ty } = villager.walker.tile;

            return (SKILL[villager.job] ?? 0) * 100 - Math.hypot(tx - outbreak.tx, ty - outbreak.ty);
        };

        return this.villagers
            .filter((villager) => SKILL[villager.job] && villager.mission === null && !villager.hurt)
            .sort((a, b) => worth(b) - worth(a));
    }

    /** Sends one more person to contain an outbreak. */
    dispatch(id: number): boolean {
        const [chosen] = this.helpersFor(id);

        chosen?.send(id);

        return chosen !== undefined;
    }

    /** Calls one person back from an outbreak. */
    recall(id: number): boolean {
        const helper = this.villagers.filter((villager) => villager.mission === id).at(-1);

        helper?.send(null);

        return helper !== undefined;
    }

    // ───────────── misfortune and fortune ─────────────

    get food(): number {
        return foodIn(this.stock);
    }

    /** Eats or loses food worth some amount, spoiling kinds first. Returns how much was had. */
    loseFood(amount: number): number {
        let left = amount;

        for (const food of FOODS) {
            const worth = FOOD_VALUE[food]!;
            const taken = Math.min(left / worth, this.stock[food]);

            this.stock[food] -= taken;
            left -= taken * worth;
        }

        return amount - left;
    }

    /** A second injury before the first has healed is fatal. */
    injure(villager: Villager, how: string) {
        if (villager.hurt > 0) {
            this.remove(villager, `${villager.name} ${how} and did not survive.`);

            return;
        }

        villager.wound(DAY_SECONDS);
        this.log(`${villager.name} ${how} and must rest.`, "bad");
    }

    depart(why: string) {
        if (this.villagers.length > 1) {
            const leaver = this.rng.pick(this.villagers);

            this.remove(leaver, `${leaver.name} ${why}.`);
        }
    }

    private remove(villager: Villager, news: string) {
        villager.drop();
        this.villagers = this.villagers.filter((entry) => entry !== villager);
        this.log(news, "bad");

        if (!this.villagers.length) {
            this.log("The settlement has been abandoned. Start a new game.", "bad");
        }
    }

    /** A newcomer joins, without work as yet. */
    arrive() {
        const taken = new Set(this.villagers.map((villager) => villager.name));
        const spare = NAMES.filter((name) => !taken.has(name));
        const id = Math.max(0, ...this.villagers.map((villager) => villager.id)) + 1;
        const name = spare.length ? this.rng.pick(spare) : `Newcomer ${id}`;
        const start = { tx: this.site.tx + this.rng.int(-2, 2), ty: this.site.ty + 2 };

        this.villagers.push(new Villager(id, name, "idle", start, this.rng.range(0, 6), this.rng));
        this.log(`${name} has joined you.`, "good");
    }

    /** A building lost to fire, with whoever was caught inside. */
    ruin(building: Building) {
        this.log(`The ${getSpriteDef(building.type).name} has burned to the ground.`, "bad");

        for (const villager of this.villagers.filter((entry) => entry.indoors?.id === building.id)) {
            if (this.rng.chance(0.2)) {
                this.remove(villager, `${villager.name} died in the fire.`);
            } else {
                this.injure(villager, "escaped the flames, burned");
            }
        }

        this.chaos.stir(6);
        this.settlement.demolish(building.tx, building.ty);
    }

    /** Fire takes the trees nearest the camp. */
    burnWoods(count: number) {
        let burned = 0;

        searchOutward(this.site, Math.min(30, this.surveyed), (tile) => {
            for (const plant of this.terrain.at(tile.tx, tile.ty).plants) {
                if (isTree(plant.kind) && !this.settlement.isRemoved(plant)) {
                    this.settlement.fell(plant, this.elapsed + 4 * DAY_SECONDS);
                    burned++;
                }
            }

            return burned >= count ? true : null;
        });
    }

    // ───────────── the passing of time ─────────────

    update(delta: number) {
        this.elapsed += delta;
        this.survey(SURVEY_PER_STEP);
        this.sky.update(delta, this.season, this.chaos.level);
        this.conditions = conditionsOf(this.sky);

        for (const villager of this.villagers) {
            villager.update(this, delta);
        }

        this.updateWildlife(delta);
        this.updateFish(delta);
        this.chaos.update(this, delta);
        this.eat(delta);
        this.growCrops(delta);
        this.hazards(delta);
        this.spoil(delta);
        this.wear(delta);

        this.tick += delta;

        if (this.tick > 2) {
            this.tick = 0;
            this.settlement.regrow(this.elapsed);
        }
    }

    private updateWildlife(delta: number) {
        this.wildlife.update(this.focus, this.elapsed);

        const around: Surroundings = {
            settlement: this.settlement,
            conditions: this.conditions,
            hour: this.sky.hour,
            people: this.villagers.filter((villager) => !villager.indoors).map(({ walker }) => walker.tile),
            beasts: this.wildlife.beasts.map(({ walker }) => walker.tile),
            camp: this.site,
        };

        this.wildlife.pass(this.elapsed, delta, DAY_SECONDS * 3);

        for (const creature of this.creatures) {
            if (creature.alive) {
                creature.update(around, delta);
            }
        }

        this.beasts.update(this, delta);
    }

    private updateFish(delta: number) {
        // At most a couple of fish are ever out of the water at once.
        let airborne = this.fish.filter((fish) => fish.leap !== null).length;

        for (const fish of this.fish) {
            const was = fish.leap;

            fish.update(this.terrain, this.conditions.leaping, airborne < 2, delta);

            if (was === null && fish.leap !== null) {
                airborne++;
            }
        }
    }

    private eat(delta: number) {
        const needed = (this.appetite * delta) / DAY_SECONDS;
        const wanted = needed - this.loseFood(needed);

        const days = delta / DAY_SECONDS;

        this.hunger =
            wanted > needed * 0.01
                ? this.hunger + days * (wanted / needed)
                : Math.max(0, this.hunger - days * 2);

        const hungry = this.hunger > 0.08;

        // Said once a day at most, however often the stores run dry and fill again.
        if (hungry && !this.wasHungry && this.elapsed - this.toldHunger > DAY_SECONDS) {
            this.toldHunger = this.elapsed;
            this.log(
                inGrace(this.elapsed)
                    ? "The food has run out. Nobody leaves yet, but act soon."
                    : "The food has run out!",
                "bad",
            );
        }

        this.wasHungry = hungry;

        if (inGrace(this.elapsed)) {
            // Hunger is never banked up against the day the grace ends.
            this.hunger = Math.min(this.hunger, 0.5);

            return;
        }

        if (this.hunger > 1 && this.villagers.length) {
            const leaver =
                this.villagers.find((villager) => villager.job === "idle") ?? this.rng.pick(this.villagers);

            this.hunger -= 0.5;
            this.remove(leaver, `${leaver.name} has left: there was nothing to eat.`);
        }
    }

    private growCrops(delta: number) {
        const rate = { spring: 0.5, summer: 0.65, autumn: 0.4, winter: 0 }[this.season];
        const rained = this.sky.now.rain > 0.3 ? 1.5 : 1;
        const battered = this.conditions.storm && !inGrace(this.elapsed) ? 0.4 : 0;
        const choked = this.conditions.ash ? 0.5 : 1;
        const blighted = this.chaos.outbreaks.active.filter((entry) => entry.kind === "blight");

        for (const plot of this.settlement.finished("crop-plot")) {
            const { crop } = plot;

            if (!crop || crop.loads > 0) {
                continue;
            }

            const kind = CROPS[crop.kind ?? "wheat"];
            const seasonal = this.season === "winter" ? kind.hardiness * 0.5 : rate;
            const rotting = blighted.some((entry) => within(entry, plot.tx + 1, plot.ty));
            const growth = rotting ? -0.4 : battered ? -battered : seasonal * kind.pace * rained * choked;

            crop.growth = Math.max(0, crop.growth + (growth * delta) / DAY_SECONDS);

            if (crop.growth >= 1) {
                crop.growth = 0;
                crop.loads = 4;
            }
        }
    }

    /** Troubles that only begin once the grace period is over. */
    private hazards(delta: number) {
        const nightfall = this.conditions.night && !this.wasNight;
        const morning = !this.conditions.night && this.wasNight;

        this.wasNight = this.conditions.night;

        if (morning) {
            this.welcome();
        }

        if (inGrace(this.elapsed)) {
            return;
        }

        if (this.conditions.storm && this.settlement.roads.size && this.rng.chance(delta / 100)) {
            const roads = [...this.settlement.roads];
            const [key, tier] = roads[this.rng.int(0, roads.length - 1)]!;
            // Gravel holds out half the time, stone always.
            const holds = tier === 3 || (tier === 2 && this.rng.chance(0.5));

            if (!holds && this.settlement.washOut(key)) {
                this.log("The storm washed out a stretch of road.", "bad");
            }
        }

        if (
            nightfall &&
            this.creatures.some((creature) => creature.species === "wolf" && !creature.deadUntil)
        ) {
            const lanterns = this.settlement.finished("lantern").length;

            if (
                this.rng.chance(
                    this.chaos.level / 130 / (1 + lanterns * 0.25 + this.jobCount("warden") * 0.5),
                ) &&
                foodIn(this.stock) > 1
            ) {
                this.loseFood(8);

                this.log("Wolves raided the stores in the night. Lanterns keep them wary.", "bad");
            }
        }
    }
}

const SAVE_KEY = "civ.save.v1";

/** Browser storage may be missing or refuse to be used. */
export function loadGame(): WorldData | null {
    try {
        const stored = localStorage.getItem(SAVE_KEY);

        return stored ? (JSON.parse(stored) as WorldData) : null;
    } catch {
        return null;
    }
}

export function saveGame(world: World): boolean {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(world.save()));

        return true;
    } catch {
        return false;
    }
}

let current: World | null = null;

/** The world being played: the one in memory, else the saved one, else a new one. */
export function currentWorld(): World {
    if (!current) {
        const saved = loadGame();

        current = saved ? new World(saved.seed, saved) : new World("civ");
    }

    return current;
}

/** Takes up a saved game in place of the running one. */
export function loadWorld(data: WorldData): World {
    current = new World(data.seed, data);
    saveGame(current);

    return current;
}

export function newGame(seed: string): World {
    current = new World(seed);
    saveGame(current);

    return current;
}
