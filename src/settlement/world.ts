import { DAY_SECONDS, Sky } from "../atmosphere/sky";
import { Chaos } from "../chaos/chaos";
import { SKILL } from "../chaos/outbreaks";
import { Finale } from "../chaos/finale";
import { createRng, hashSeed, type Rng } from "../core/rng";
import { isTree } from "../world/vegetation";
import { getSpriteDef } from "../render/sprites";
import type { Season } from "../content/palette";
import { ERAS, eraOf, PLENTY, type Era } from "../game/eras";
import { DISCOVERIES, discoveryOf, type DiscoveryId } from "../game/research";
import { updateFlux } from "./flux";
import { Fog, FOG_CELL } from "./fog";
import {
    CLEARING_REACH,
    CLEARING_SECONDS,
    haulOf,
    SALVAGE,
    scatterSites,
    SITES,
    type Haul,
    type Site as Place,
} from "./sites";

import { dayNumber, FIRST_HOUR, inGrace, seasonAt } from "../game/calendar";
import { APPETITE, GRACE_DAYS, NEWCOMERS } from "../balance/village";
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
import { TILE, WorldGen } from "../world/worldgen";
import { CROP_KINDS, CROPS, suitability, type CropKind, type CropKnowledge } from "../game/crops";
import { buildReach, gapBetween } from "../game/reach";
import { HEALING_DAYS } from "../balance/hardship";
import { COMBAT } from "../balance/combat";
import { LEVELS } from "../balance/levels";
import { REWARD, WARNING } from "../balance/expedition";
import { Skirmish, type Stance, type Stand } from "./skirmish";
import type { Look } from "../render/art/places";
import { easing, type Result } from "./combat";
import { DISTRICTS, SERVING } from "../balance/districts";
import { calmSum, strengthAt } from "./districts";
import { dangerOf, fightersOf as fightersFor, type Danger, type Member, type Region } from "./expedition";

/** The most that can be sent to one place. */
const MAX_PARTY = 4;
import { findPatch } from "./seeds";
import {
    CAMP_PILE,
    GRANARY_GOODS,
    GRANARY_ROOM,
    MOST_SLOTS,
    STORABLE,
    STORE_LEVELS,
    storeLevel,
    WOODPILE_ROOM,
} from "../game/storage";
import { CALM, conditionsOf, type Conditions } from "./conditions";
import { spawnFish, type Fish } from "./fish";
import { SeaBeast, SHARK_ALARM, spawnSeaBeasts } from "./sea";
import { NAMES, Villager } from "./people";
import { searchOutward } from "./search";
import { boostOf, Settlement, type Building, type Facing4, type Site } from "./settlement";
import { TerrainMap } from "./terrainMap";
import { tileCenter, tileKey, type Tile, type TileArea } from "./tiles";
import { note, seenIn } from "../game/codex";
import { eat, growCrops, hazards, spoil, upkeepOf, wear } from "./daily";
import { addHome, findSite, foundVillage, siteClearing } from "./village";
import {
    LANDS,
    PERKS,
    PLAIN_START,
    REMEMBERED,
    shelterOf,
    siteOf,
    type BoonId,
    type SiteKind,
    type Start,
} from "../game/chronicle";
import { Beasts } from "./beasts";
import type { Message, Requirement, Shore, WorldData } from "./data";
import { Wildlife, type Creature, type Surroundings } from "./wildlife";
import { razeWork } from "./work";

const WATERS = ["lake", "shallows", "ocean", "deepOcean"];

/** How far the cloud is lifted at the start, and by those who are about, in tiles. */
const START_SIGHT = 30;
const BUILDING_SIGHT = 14;
const PERSON_SIGHT = 8;
const SCOUT_SIGHT = 13;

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
    /** Whales and sharks in the big water, for the sight of them and the fear of the sharks. */
    readonly sea: SeaBeast[];
    readonly chaos = new Chaos();
    /** The end the run is coming to. */
    readonly finale = new Finale();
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
    /** What has been worked out by research. */
    readonly discovered = new Set<DiscoveryId>();
    /** Old things brought back from the ruins. */
    artifacts = 0;
    /** What of the world has been seen. */
    readonly fog = new Fog();
    /** Places worth walking to, and those already emptied. */
    sites: Place[] = [];
    readonly looted = new Set<string>();
    /** Parties that have come to a place and are waiting on what is there. Not saved: they meet it again. */
    readonly meetings = new Map<string, { left: number; at: number; danger: Danger; fighting: boolean }>();

    /** What is shown of a meeting: the foes, coming, fighting and going. Not saved either. */
    readonly skirmishes = new Map<string, Skirmish>();
    /** Emptied places ordered cleared away, with how far builders have got, and those gone. */
    readonly clearingSites = new Map<string, number>();
    readonly razedSites = new Set<string>();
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
    private noticed = new Set<string>();
    private tick = 0;
    /** What the daily routines remember from one moment to the next. */
    readonly daily = {
        wasNight: false,
        wasMorning: true,
        /** Days spent without firewood since the last frostbite. */
        chilled: 0,
        wasHungry: false,
        toldHunger: -DAY_SECONDS,
        toldSpoil: -DAY_SECONDS,
    };

    /** Whether what is seen here is written into the Codex: not for pictures made only to look at. */
    records = true;
    private codexTimer = 0;

    /** What this run began with, from the Chronicle. */
    readonly start: Start;

    constructor(
        readonly seed: string,
        saved?: WorldData,
        start?: Start,
    ) {
        this.start = saved?.start ?? start ?? PLAIN_START;
        this.finale.shelter = shelterOf(this.start.boons);
        this.gen = new WorldGen(seed);
        this.sky = new Sky(this.gen.seed);
        this.sky.hour = FIRST_HOUR;
        this.site = this.gen.flat ? { tx: 0, ty: 0 } : this.landFor(this.start.site);
        this.terrain = new TerrainMap(this.gen, [siteClearing(this.site)]);
        this.settlement = new Settlement(this.terrain);
        this.rng = createRng(this.gen.seed ^ 0x5e77);

        if (saved) {
            this.restore(saved);
        } else if (!this.gen.flat) {
            this.found();
        }

        for (const store of this.settlement.finished("storehouse")) {
            this.fitOut(store);
        }

        this.fog.reveal(this.site.tx, this.site.ty, START_SIGHT + (this.boon("sight") ? PERKS.sight : 0));
        this.look();
        this.sites = this.gen.flat ? [] : scatterSites(this);
        this.settlement.openGlades(this.sites);
        // The ground of a place cleared away stays open.
        this.sites = this.sites.filter((place) => !this.razedSites.has(place.id));
        this.hearOfCrops();

        while (this.surveyed < SURVEY_AT_ONCE) {
            this.survey(64);
        }

        this.focus = this.site;
        this.wildlife = new Wildlife(this.gen.seed, this.settlement, this.site, saved?.beasts);
        this.beasts.seen = saved?.beastSeen ?? false;
        this.beasts.due = saved?.beastDue ?? Math.max(this.beasts.due, saved?.elapsed ?? 0);
        this.beasts.growths = saved?.growths?.map((growth) => ({ ...growth })) ?? [];
        this.wildlife.remains = saved?.remains?.map((body) => ({ ...body })) ?? [];
        this.fish = spawnFish(this.terrain, this.site, this.rng);
        this.sea = this.gen.flat
            ? []
            : spawnSeaBeasts(this.terrain, this.site, createRng(hashSeed(`${seed}:sea`)));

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

        this.stock.flux += this.boon("spark") ? PERKS.spark : 0;

        for (const [resource, amount] of Object.entries(siteOf(this.start.site).stock)) {
            this.stock[resource as Resource] += amount;
        }

        for (const id of this.start.boons) {
            REMEMBERED[id]?.forEach((discovery) => this.discovered.add(discovery));
        }

        const spare = [...NAMES];

        // Kin from afar come with a tent of their own.
        if (this.boon("kin")) {
            addHome(this.settlement, this.site, -8, -8);
        }

        if (this.boon("kin2")) {
            addHome(this.settlement, this.site, 8, -9);
        }

        const kin = ((this.boon("kin") ? 1 : 0) + (this.boon("kin2") ? 1 : 0)) * PERKS.kinEach;
        const founders: Job[] = [...FOUNDERS, ...Array<Job>(kin).fill("idle")];

        this.villagers = founders.map((job, index) => {
            const name = spare.splice(this.rng.int(0, spare.length - 1), 1)[0]!;
            const start = {
                tx: this.site.tx - 3 + (index % 6),
                ty: this.site.ty + 2 + Math.floor(index / 6),
            };

            return new Villager(index + 1, name, job, start, this.rng.range(0, 6), this.rng);
        });
        this.log(`Your people make camp. For ${GRACE_DAYS} days nobody will starve or leave.`, "good");
    }

    /** Each kind of land keeps clear of the ones before it, so that they differ. */
    private landFor(kind: SiteKind): Tile {
        const chosen: Tile[] = [];

        for (const site of LANDS) {
            chosen.push(findSite(this.gen, site.lean, chosen));

            if (site.id === kind) {
                break;
            }
        }

        return chosen[chosen.length - 1]!;
    }

    boon(id: BoonId): boolean {
        return this.start.boons.includes(id);
    }

    private restore(data: WorldData) {
        this.elapsed = data.elapsed;
        this.hunger = data.hunger;
        this.era = data.era ?? 1;
        data.discovered?.forEach((id) => this.discovered.add(id));
        this.artifacts = data.artifacts ?? 0;
        this.finale.restore(data.finale);
        this.fog.restore(data.fog ?? []);
        data.looted?.forEach((id) => this.looted.add(id));
        data.razedSites?.forEach((id) => this.razedSites.add(id));
        data.clearingSites?.forEach(([id, done]) => this.clearingSites.set(id, done));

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
            villager.experience = saved.experience ?? 0;

            return villager;
        });

        // Loads that were on their way to a site are still counted there.
        this.log("Your settlement is as you left it.", "plain");
    }

    save(): WorldData {
        return structuredClone({
            seed: this.seed,
            finale: this.finale.toData(),
            start: this.start,
            elapsed: this.elapsed,
            stock: this.stock,
            hunger: this.hunger,
            settlement: this.settlement.toData(),
            crops: this.crops,
            discovered: [...this.discovered],
            artifacts: this.artifacts,
            fog: this.fog.toData(),
            looted: [...this.looted],
            razedSites: [...this.razedSites],
            clearingSites: [...this.clearingSites],
            patches: this.patches,
            villagers: this.villagers.map(({ id, name, job, walker, phase, load, errand, experience }) => ({
                id,
                name,
                job,
                x: walker.x,
                y: walker.y,
                phase,
                load,
                errand,
                experience: Math.round(experience),
            })),
            view: this.view,
            chaos: this.chaos.toData(),
            era: this.era,
            beasts: this.wildlife.toData(),
            beastSeen: this.beasts.seen,
            beastDue: this.beasts.due,
            growths: this.beasts.growths,
            remains: this.wildlife.remains,
        });
    }

    /** Wood every standing building asks for in repairs of a morning. */
    get upkeep(): number {
        return upkeepOf(this);
    }

    get season(): Season {
        return this.forcedSeason ?? this.finale.season(this) ?? seasonAt(this.elapsed);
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
        return this.reachTest()(area);
    }

    /** The same question for asking of many places at once. */
    reachTest(): (area: TileArea) => boolean {
        const reach = buildReach(this.era);
        const standing = [...this.settlement.buildings.values()].filter(
            (building) => !building.site || building.site.upgrade,
        );

        // With everything gone, the camp can be begun again where it first stood.
        const from: TileArea[] = standing.length ? standing : [{ ...this.site, width: 1, height: 1 }];

        return (area) => from.some((other) => gapBetween(area, other) <= reach);
    }

    /** Calls hunters and wardens off a beast, or sets them on it. */
    spare(id: number, spared: boolean): boolean {
        const beast = this.wildlife.beasts.find((entry) => entry.id === id);

        if (!beast) {
            return false;
        }

        beast.spared = spared;

        if (spared) {
            beast.stalked = 0;
        }

        return true;
    }

    /** Whether as many of a building stand as ever may. */
    atLimit(type: string): boolean {
        const { most } = rulesFor(type);

        return (
            most !== undefined &&
            [...this.settlement.buildings.values()].filter((building) => building.type === type).length >=
                most
        );
    }

    canAfford(type: string): boolean {
        const surface = [...ROADS, ...FLOORS].find(({ id }) => id === type);
        const { cost } = surface ?? rulesFor(type);
        const free = this.available;

        if (!surface && rulesFor(type).flux! > this.stock.flux) {
            return false;
        }

        // Whatever a building does not need never stands in its way.
        return (!cost.wood || free.wood >= cost.wood) && (!cost.stone || free.stone >= cost.stone);
    }

    /** Marks out a building site. Builders fetch the materials and put it up. */
    place(type: string, area: TileArea, facing?: Facing4): Building | null {
        if (!this.knows(type) || !this.canAfford(type) || !this.inReach(area) || this.atLimit(type)) {
            return null;
        }

        const { cost } = rulesFor(type);
        const site: Site = {
            need: { ...cost },
            delivered: { wood: 0, stone: 0 },
            coming: { wood: 0, stone: 0 },
            progress: 0,
        };
        const building = this.settlement.build(type, area, site, facing);

        if (building) {
            this.stock.flux -= rulesFor(type).flux ?? 0;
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
        const marked =
            this.settlement.mark(tiles) + this.beasts.orderPines(tiles, true) + this.orderSites(tiles, true);

        if (marked) {
            this.checkHands();
        }

        return marked;
    }

    /** Calls off the clearing of some tiles. */
    unmark(tiles: Tile[]): number {
        return (
            this.settlement.unmark(tiles) +
            this.beasts.orderPines(tiles, false) +
            this.orderSites(tiles, false)
        );
    }

    /** Whether the plants rooted on a tile have been asked to come down. */
    isMarked({ tx, ty }: Tile): boolean {
        const place = this.emptiedAt({ tx, ty });

        return (
            this.settlement.marked.has(tileKey(tx, ty)) ||
            !!this.beasts.pineAt({ tx, ty })?.ordered ||
            (!!place && this.clearingSites.has(place.id))
        );
    }

    /** The emptied place whose remains cover a tile. */
    emptiedAt({ tx, ty }: Tile): Place | undefined {
        return this.sites.find(
            (place) =>
                this.looted.has(place.id) &&
                Math.abs(place.tx - tx) <= 1 &&
                ty - place.ty <= 0 &&
                place.ty - ty <= 1,
        );
    }

    /** Orders an emptied place cleared away, or calls that off. */
    clearSite(id: string, ordered: boolean): boolean {
        const place = this.sites.find((entry) => entry.id === id);

        if (!place || !this.looted.has(id) || this.clearingSites.has(id) === ordered) {
            return false;
        }

        if (!ordered) {
            this.clearingSites.delete(id);

            return true;
        }

        if (Math.hypot(place.tx - this.site.tx, place.ty - this.site.ty) > CLEARING_REACH) {
            this.log("That is too far from the camp for builders to clear.", "bad");

            return false;
        }

        this.clearingSites.set(id, 0);

        if (!this.jobCount("builder")) {
            this.log("Nobody is building: the old place waits for builders.", "bad");
        }

        return true;
    }

    private orderSites(tiles: Tile[], ordered: boolean): number {
        const places = new Set(tiles.map((tile) => this.emptiedAt(tile)?.id));

        return [...places].filter((id) => id && this.clearSite(id, ordered)).length;
    }

    /** A builder's labour at carting an old place away, in seconds. */
    clearOn(id: string, seconds: number) {
        const done = this.clearingSites.get(id);
        const place = this.sites.find((entry) => entry.id === id);

        if (done === undefined || !place) {
            return;
        }

        if (done + seconds < CLEARING_SECONDS) {
            this.clearingSites.set(id, done + seconds);

            return;
        }

        const { resource, amount } = SALVAGE[place.kind];

        this.stock[resource] += amount;
        this.clearingSites.delete(id);
        this.razedSites.add(id);
        this.sites = this.sites.filter((entry) => entry !== place);
        this.log(
            `The ${SITES[place.kind].name.toLowerCase()} is cleared away: ${resource} +${amount}.`,
            "good",
        );
    }

    /** Warns when ordered work has nobody to do it. */
    private checkHands() {
        const trees =
            [...this.settlement.orders.values()].some((order) => order.tree) ||
            this.beasts.growths.some((growth) => growth.ordered);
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

        const workshops = strengthAt(this, "workshop", { tx: building.tx, ty: building.ty }, 2);
        const haste = (1 + workshops * 0.25) * (this.has("smelting") ? 1.25 : 1);

        site.progress += (seconds * haste) / rulesFor(building.type).work;

        if (site.progress >= 1) {
            building.site = undefined;

            const { stages, cost } = rulesFor(building.type);

            if (stages) {
                building.stage = (building.stage ?? 0) + 1;

                if (building.stage < stages) {
                    building.site = {
                        need: { ...cost },
                        delivered: { wood: 0, stone: 0 },
                        coming: { wood: 0, stone: 0 },
                        progress: 0,
                    };
                    this.settlement.touch(building);
                    this.log(
                        `${getSpriteDef(building.type).name}: stage ${building.stage} of ${stages} raised.`,
                        "good",
                    );

                    return;
                }
            }

            if (site.upgrade && building.store) {
                building.store.level++;
                this.log(
                    `The storehouse is now a ${storeLevel(building.store.level).name.toLowerCase()}.`,
                    "good",
                );
            } else if (site.upgrade) {
                building.level = (building.level ?? 1) + 1;
                this.log(
                    `The ${getSpriteDef(building.type).name.toLowerCase()} now reaches farther.`,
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

        for (const building of settlement.finished("storehouse")) {
            const { store } = building;

            if (store) {
                const places = store.goods.filter((good) => good === resource).length;

                room += places * this.placeRoom(store.level) * boostOf(building);
            }
        }

        if (resource === "wood") {
            room += settlement.strength("woodpile") * WOODPILE_ROOM;
        }

        if (GRANARY_GOODS.includes(resource)) {
            room += settlement.strength("granary") * GRANARY_ROOM;
        }

        return room;
    }

    /** How many places a storehouse of some level has. */
    placesIn(level: number): number {
        return Math.min(MOST_SLOTS, storeLevel(level).slots + (this.has("bins") ? 1 : 0));
    }

    /** How much each of those places holds. */
    placeRoom(level: number): number {
        return Math.round(storeLevel(level).capacity * (this.has("cellars") ? 1.5 : 1));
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

        while (store.goods.length < this.placesIn(store.level)) {
            store.goods.push(this.crowded.find((resource) => !store.goods.includes(resource))!);
        }
    }

    /** Sets what one place in a storehouse holds, or empties it. */
    setSlot(id: number, slot: number, resource: Resource | null): boolean {
        const store = this.settlement.buildings.get(id)?.store;

        if (!store || slot < 0 || slot >= this.placesIn(store.level)) {
            return false;
        }

        store.goods[slot] = resource;

        return true;
    }

    /** Why a storehouse cannot be enlarged just now, or null if it can. */
    upgradeBlock(building: Building): string | null {
        if (!building.store && SERVING[building.type]) {
            return this.widenBlock(building);
        }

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

    /** What widening a building's reach costs: its own price again for each level it already has. */
    widenCost(building: Building): Cost {
        const { cost } = rulesFor(building.type);
        const level = building.level ?? 1;

        return { wood: cost.wood * level, stone: cost.stone * level };
    }

    /** Why a building's reach cannot be widened just now, or null if it can. */
    widenBlock(building: Building): string | null {
        const level = building.level ?? 1;

        if (level >= DISTRICTS.levels) {
            return "It reaches as far as it can";
        }

        // Each widening waits for an age: the second from the second, the third from the third.
        if (level + 1 > this.era) {
            return `Needs the ${eraOf(level + 1).name} era`;
        }

        if (building.site || building.razing) {
            return "Work is already under way";
        }

        const need = this.widenCost(building);
        const free = this.available;

        return free.wood < need.wood || free.stone < need.stone ? "Not enough materials" : null;
    }

    /** Orders a storehouse enlarged, or a building made to reach farther. It stays in use while builders work on it. */
    upgrade(id: number): boolean {
        const building = this.settlement.buildings.get(id);

        if (!building || this.upgradeBlock(building)) {
            return false;
        }

        building.site = {
            need: building.store ? { ...STORE_LEVELS[building.store.level]!.cost } : this.widenCost(building),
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

        building.crop = { kind, second: building.crop.second, growth: 0, loads: 0 };
        this.settlement.touch(building);

        return true;
    }

    /** Sows or clears the second crop of a field, once rotation is understood. */
    sowSecond(id: number, kind: CropKind | null): boolean {
        const building = this.settlement.buildings.get(id);

        if (!building?.crop || !this.has("rotation") || (kind && this.crops[kind] !== "known")) {
            return false;
        }

        building.crop.second = kind ?? undefined;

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
        return this.villagers.find((villager) => villager.errand?.crop === kind);
    }

    /** Sends somebody out for the seed of a crop that has been heard of. */
    fetchSeeds(kind: CropKind): boolean {
        if (this.crops[kind] !== "revealed" || !this.patches[kind] || this.seekerOf(kind)) {
            return false;
        }

        const [chosen] = this.travellers;

        if (!chosen) {
            return false;
        }

        chosen.sendFor({ crop: kind, back: false });
        this.log(`${chosen.name} sets out to find wild ${CROPS[kind].name.toLowerCase()}.`);

        return true;
    }

    // ───────────── research ─────────────

    has(id: DiscoveryId): boolean {
        return this.discovered.has(id);
    }

    /** Why something cannot be worked out just now, or null if it can. */
    researchBlock(id: DiscoveryId): string | null {
        const { era, after, cost } = discoveryOf(id);

        if (this.has(id)) {
            return "Already understood";
        }

        if (era > this.era) {
            return `Needs the ${eraOf(era).name} era`;
        }

        if (after && !this.has(after)) {
            return `Needs ${discoveryOf(after).name.toLowerCase()} first`;
        }

        return this.stock.knowledge < cost ? "Not enough knowledge" : null;
    }

    research(id: DiscoveryId): boolean {
        if (this.researchBlock(id)) {
            return false;
        }

        this.stock.knowledge -= discoveryOf(id).cost;
        this.discovered.add(id);

        if (id === "bins") {
            // The new place stands empty until somebody says what goes in it.
            for (const { store } of this.settlement.buildings.values()) {
                if (store && store.goods.length < this.placesIn(store.level)) {
                    store.goods.push(null);
                }
            }
        }

        this.log(`${discoveryOf(id).name} understood.`, "good");

        return true;
    }

    // ───────────── the wider world ─────────────

    /** Lifts the cloud around everything built and everyone out of doors. */
    private look() {
        for (const building of this.settlement.buildings.values()) {
            this.fog.reveal(building.tx, building.ty, BUILDING_SIGHT);
        }

        for (const villager of this.villagers) {
            const { tx, ty } = villager.walker.tile;
            const far = villager.job === "explorer" || !!villager.errand;
            const skilled = villager.job === "explorer" ? Math.floor((villager.level - 1) / LEVELS.sight) : 0;
            const sight = far ? SCOUT_SIGHT + (this.has("wayfinding") ? 5 : 0) + skilled : PERSON_SIGHT;

            if (this.fog.reveal(tx, ty, sight) && far) {
                this.noticeSites(tx, ty, sight);
            }
        }
    }

    /** Word of places that have just come into sight. */
    private noticeSites(tx: number, ty: number, sight: number) {
        for (const place of this.sites) {
            const near = Math.hypot(place.tx - tx, place.ty - ty) <= sight + FOG_CELL;

            if (near && !this.noticed.has(place.id) && this.fog.knows(place.tx, place.ty)) {
                this.noticed.add(place.id);
                this.log(`Something has been sighted: ${SITES[place.kind].name.toLowerCase()}.`, "good");
            }
        }
    }

    /** Leaves a square of the unknown alone for long: no way to it could be found. */
    giveUp({ tx, ty }: Tile) {
        this.claim(`fog:${Math.floor(tx / FOG_CELL)},${Math.floor(ty / FOG_CELL)}`, DAY_SECONDS * 30);
    }

    /** A square of the unknown for an explorer to make for: close by, on the edge of what is known. */
    frontierFor(villager: Villager): Tile | null {
        const { tx, ty } = villager.walker.tile;
        const column = Math.floor(this.site.tx / FOG_CELL);
        const row = Math.floor(this.site.ty / FOG_CELL);
        let best: { tile: Tile; score: number; key: string } | null = null;

        // Rings out from home; anything much farther than the best found could not score better.
        for (let reach = 1; reach <= 40 && !(best && reach * 3 > best.score); reach++) {
            for (let dy = -reach; dy <= reach; dy++) {
                for (let dx = -reach; dx <= reach; dx++) {
                    if (
                        Math.max(Math.abs(dx), Math.abs(dy)) !== reach ||
                        this.fog.cell(column + dx, row + dy)
                    ) {
                        continue;
                    }

                    const key = `fog:${column + dx},${row + dy}`;
                    const tile = {
                        tx: (column + dx) * FOG_CELL + FOG_CELL / 2,
                        ty: (row + dy) * FOG_CELL + FOG_CELL / 2,
                    };

                    // Asking only what kind of country it is spares making all of it just to rule it out.
                    if (this.isClaimed(key) || WATERS.includes(this.gen.biomeAt(tile.tx, tile.ty))) {
                        continue;
                    }

                    // Near to hand counts for more than near to home.
                    const score = Math.hypot(tile.tx - tx, tile.ty - ty) + reach * 3;

                    if (!best || score < best.score) {
                        best = { tile, score, key };
                    }
                }
            }
        }

        if (best) {
            this.claim(best.key, 240);
        }

        return best?.tile ?? null;
    }

    /** Whoever is free to go on a journey, the best suited first. */
    get travellers(): Villager[] {
        const keen = (villager: Villager) =>
            villager.job === "explorer" ? 2 : villager.job === "idle" ? 1 : 0;

        return this.villagers
            .filter(
                (villager) =>
                    !villager.hurt && !villager.errand && villager.mission === null && !villager.load,
            )
            .sort((a, b) => keen(b) - keen(a));
    }

    /** What the country about an old place is like: cold, by the water, or neither; and which way the water lies. */
    private regions = new Map<string, { region: Region; water: number | null }>();

    private regionAt(place: Place): { region: Region; water: number | null } {
        let found = this.regions.get(place.id);

        if (found) {
            return found;
        }

        let water: number | null = null;
        let nearest = Infinity;

        for (let step = 0; step < 16; step++) {
            const angle = (step / 16) * Math.PI * 2;

            for (const away of [3, 5, 7, 9]) {
                const biome = this.gen.biomeAt(
                    place.tx + Math.round(Math.cos(angle) * away),
                    place.ty + Math.round(Math.sin(angle) * away),
                );

                if (WATERS.includes(biome) && away < nearest) {
                    nearest = away;
                    water = angle;
                }
            }
        }

        const here = this.gen.biomeAt(place.tx, place.ty);
        const region: Region =
            water !== null
                ? "coast"
                : ["tundra", "taiga", "glacier", "ice"].includes(here)
                  ? "cold"
                  : "plain";

        found = { region, water };
        this.regions.set(place.id, found);

        return found;
    }

    private looks = new Map<string, Look>();

    /** How an old place looks, by the country it stands in. */
    lookOf(place: Place): Look {
        let look = this.looks.get(place.id);

        if (!look) {
            const biome = this.gen.biomeAt(place.tx, place.ty);

            look = ["tundra", "taiga", "glacier", "ice"].includes(biome)
                ? "cold"
                : ["desert", "savanna", "steppe"].includes(biome)
                  ? "arid"
                  : ["jungle", "lake", "shallows"].includes(biome)
                    ? "wet"
                    : "temperate";
            this.looks.set(place.id, look);
        }

        return look;
    }

    /** What waits at an old place, as the people there expect it. */
    dangerAt(site: Place): Danger {
        return dangerOf(this.seed, site, this.site, this.era, this.regionAt(site).region);
    }

    /** Where each of a party stands. */
    private standsOf(id: string): Stand[] {
        return this.partyAt(id).map((villager) => ({
            id: villager.id,
            x: villager.walker.x,
            y: villager.walker.y,
        }));
    }

    /** How somebody is to be drawn while a fight goes on around them. */
    stanceOf(villager: number): Stance | null {
        for (const skirmish of this.skirmishes.values()) {
            const stance = skirmish.stances.get(villager);

            if (stance) {
                return stance;
            }
        }

        return null;
    }

    /** The members of a party, as the rules see them. */
    private membersOf(id: string): Member[] {
        return this.partyAt(id).map((villager) => ({
            id: villager.id,
            job: villager.job,
            guard: !!villager.errand?.guard,
            level: villager.level,
        }));
    }

    partyAt(id: string): Villager[] {
        return this.villagers.filter((villager) => villager.errand?.site === id);
    }

    /**
     * Sends a party of those named to search a place that has been seen. One of them may lead it
     * as its guardian: that one stands in front and takes the first blow.
     */
    expedition(id: string, who: number[], guardian: number | null): boolean {
        const place = this.sites.find((entry) => entry.id === id);

        if (!place || this.looted.has(id) || this.partyAt(id).length || !this.fog.knows(place.tx, place.ty)) {
            return false;
        }

        const free = this.travellers;
        const party = who
            .map((one) => free.find((villager) => villager.id === one))
            .filter((villager): villager is Villager => !!villager)
            .slice(0, MAX_PARTY);

        // Somebody has to stay behind.
        if (!party.length || this.villagers.length - party.length < 2) {
            return false;
        }

        const led = party.some((villager) => villager.id === guardian);

        for (const villager of party) {
            villager.sendFor({ site: id, back: false, guard: led && villager.id === guardian });
        }

        const names = party.map((villager) => villager.name);
        const lead = led ? party.find((villager) => villager.id === guardian)!.name : null;
        const where = SITES[place.kind].name.toLowerCase();

        this.log(
            lead
                ? `${lead} leads ${names.length === 1 ? "the way" : names.filter((name) => name !== lead).join(" and ")} to the ${where}.`
                : `${names.join(" and ")} set out for the ${where}.`,
        );

        return true;
    }

    /** Calls a party back before whatever waits for it comes. */
    callBack(id: string): boolean {
        const party = this.partyAt(id);

        // Once the blows have begun there is no calling anyone off.
        if (
            !party.length ||
            party.every((villager) => villager.errand?.back) ||
            this.meetings.get(id)?.fighting
        ) {
            return false;
        }

        for (const villager of party) {
            villager.errand!.back = true;
        }

        this.meetings.delete(id);
        this.skirmishes.get(id)?.dismiss();
        this.log(
            `${party.map((villager) => villager.name).join(" and ")} turned back from the ${SITES[this.sites.find((entry) => entry.id === id)!.kind].name.toLowerCase()}.`,
        );

        return true;
    }

    /**
     * Whether a party at a place is still waiting on what it has met. The first to arrive sees the
     * sign of it; there is a little time to call the party back, and then it comes.
     */
    facing(villager: Villager, delta: number): string | null {
        const id = villager.errand?.site;
        const place = this.sites.find((entry) => entry.id === id);

        if (!place || !id) {
            return null;
        }

        // The first days are quiet.
        if (inGrace(this.elapsed)) {
            for (const member of this.partyAt(id)) {
                member.errand!.faced = true;
            }

            return null;
        }

        let meeting = this.meetings.get(id);

        if (!meeting) {
            meeting = { left: WARNING, at: -1, danger: this.dangerAt(place), fighting: false };
            this.meetings.set(id, meeting);

            // Whatever comes from the sea comes from the water; the rest come from beyond.
            const away =
                meeting.danger.region === "coast" && this.regionAt(place).water !== null
                    ? this.regionAt(place).water!
                    : Math.atan2(place.ty - this.site.ty, place.tx - this.site.tx);

            this.skirmishes.set(
                id,
                new Skirmish(
                    `${this.seed}:${id}`,
                    tileCenter(place.tx, place.ty),
                    meeting.danger,
                    away,
                    easing(this.partyAt(id).map((member) => member.job)),
                ),
            );
            this.log(
                `${meeting.danger.name[0]!.toUpperCase()}${meeting.danger.name.slice(1)} is near the ${SITES[place.kind].name.toLowerCase()}.`,
                "bad",
            );
        }

        // Several are waiting, but the time passes once.
        if (!meeting.fighting && meeting.at !== this.elapsed) {
            meeting.at = this.elapsed;
            meeting.left -= delta;
        }

        const skirmish = this.skirmishes.get(id);

        if (!meeting.fighting) {
            if (meeting.left > 0) {
                return `Waiting on ${meeting.danger.name}`;
            }

            meeting.fighting = true;
            skirmish?.fight(fightersFor(this.membersOf(id), meeting.danger.threat));
        }

        // The blows fall in the picture, and what comes of them is what happens.
        if (skirmish && !skirmish.result) {
            return `Fighting ${meeting.danger.name}`;
        }

        this.resolve(id, place, meeting.danger, skirmish!.result!);

        return null;
    }

    /** What comes of a party meeting what waited for it. */
    private resolve(id: string, place: Place, danger: Danger, outcome: Result) {
        const party = this.partyAt(id);
        const where = SITES[place.kind].name.toLowerCase();

        this.meetings.delete(id);

        for (const member of party) {
            member.errand!.faced = true;
            // A fight is learned from, and more from a won one.
            member.train(LEVELS.fought + (outcome.held ? LEVELS.won : 0));
        }

        if (!outcome.down.length && !outcome.hurt.length) {
            // A party that came through unhurt finds more.
            for (const member of party) {
                member.errand!.flawless = true;
            }

            this.log(`The party got past ${danger.name} at the ${where} unharmed.`, "good");

            return;
        }

        const chance = COMBAT.fall.base + (outcome.routed ? COMBAT.fall.routed : 0);

        for (const who of [...outcome.down, ...outcome.hurt]) {
            const victim = party.find((member) => member.id === who);

            if (!victim) {
                continue;
            }

            if (outcome.down.includes(who) && this.rng.chance(chance)) {
                this.remove(victim, `${victim.name} did not come back from the ${where}: ${danger.name}.`);
            } else {
                victim.wound(DAY_SECONDS * HEALING_DAYS);
                this.log(`${victim.name} was hurt by ${danger.name} at the ${where} and must rest.`, "bad");
            }
        }

        if (outcome.routed) {
            for (const member of this.partyAt(id)) {
                member.errand!.back = true;
            }

            this.log(`The rest turned back from the ${where} with nothing.`, "bad");
        }
    }

    /** The first of a party to finish searching takes what there is. */
    searched(villager: Villager) {
        const place = this.sites.find((entry) => entry.id === villager.errand?.site);

        if (!place || this.looted.has(place.id)) {
            return;
        }

        const company = this.partyAt(place.id).length;
        // The worse the danger, the more a place pays; and more again for a party that came through unhurt.
        const worth = REWARD.base + REWARD.perLevel * this.dangerAt(place).level;
        const flawless = this.partyAt(place.id).some((member) => member.errand?.flawless)
            ? REWARD.flawless
            : 1;
        const share = (1 + 0.25 * (company - 1)) * (this.has("cartography") ? 1.5 : 1) * worth * flawless;
        const haul = haulOf(this.seed, place);

        for (const [what, amount] of Object.entries(haul.goods) as [Resource, number][]) {
            haul.goods[what] = Math.round(amount * share);
        }

        this.looted.add(place.id);
        villager.errand!.haul = haul;
    }

    /** What a traveller carried home is added to the stores. */
    unpack(villager: Villager, haul: Haul) {
        const got = Object.entries(haul.goods).map(([what, amount]) => `${amount} ${what}`);

        for (const [what, amount] of Object.entries(haul.goods) as [Resource, number][]) {
            this.stock[what] += amount;
        }

        if (haul.artifacts) {
            this.artifacts += haul.artifacts;
            got.push("an artifact");
        }

        if (haul.seed) {
            const unfamiliar = CROP_KINDS.filter((kind) => this.crops[kind] !== "known");

            if (unfamiliar.length) {
                this.learn(
                    unfamiliar.find((kind) => this.crops[kind] === "revealed") ?? this.rng.pick(unfamiliar),
                );
            }
        }

        this.log(`${villager.name} is back with ${got.join(", ")}.`, "good");
    }

    /** Seed has been brought home. */
    learn(kind: CropKind) {
        this.crops[kind] = "known";
        delete this.patches[kind];
        this.log(`${CROPS[kind].name} can now be sown. Click a field.`, "good");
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

            // The hearth is what the settlement is.
            if (building === this.finale.hearthOf(this)) {
                return false;
            }

            // Calling off an enlargement leaves the building as it was.
            if (site?.upgrade) {
                this.stock.wood += site.delivered.wood;
                this.stock.stone += site.delivered.stone;
                building.site = undefined;
                settlement.touch(building);

                return true;
            }

            if (site && !site.progress && !site.delivered.wood && !site.delivered.stone) {
                this.stock.flux += rulesFor(building.type).flux ?? 0;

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
        this.stock.flux += Math.floor((rulesFor(building.type).flux ?? 0) * share);
        this.settlement.demolish(building.tx, building.ty);
        this.log(`${getSpriteDef(building.type).name} taken down.`, "plain");
    }

    // ───────────── eras ─────────────

    /** The era that comes next, if there is one to go to. */
    get nextEra(): Era | null {
        return ERAS[this.era] ?? null;
    }

    /** Kinds of food there is plenty of. */
    get foodKinds(): number {
        return FOODS.filter((food) => this.stock[food] >= PLENTY).length;
    }

    /** What the next era asks for, and how far along the settlement is. */
    requirements(): Requirement[] {
        const needs = this.nextEra?.needs;

        if (!needs) {
            return [];
        }

        const worked = DISCOVERIES.filter((entry) => entry.era === this.era && this.has(entry.id)).length;

        return [
            { label: "knowledge", have: Math.floor(this.stock.knowledge), need: needs.knowledge },
            { label: "Flux offered", have: Math.floor(this.stock.flux), need: needs.flux },
            { label: "people", have: this.villagers.length, need: needs.people },
            ...needs.buildings.map(({ label, types, count }) => ({
                label,
                have: types.reduce((sum, type) => sum + this.settlement.finished(type).length, 0),
                need: count,
            })),
            { label: `discoveries of ${eraOf(this.era).name}`, have: worked, need: needs.discoveries },
            { label: "artifacts", have: this.artifacts, need: needs.artifacts },
            {
                label: getSpriteDef(needs.monument).name.toLowerCase(),
                have: this.settlement.finished(needs.monument).length,
                need: 1,
            },
            { label: "kinds of food in plenty", have: this.foodKinds, need: needs.foods },
        ];
    }

    /** What life in this age asks for, and whether it is being given. */
    demands(): { label: string; met: boolean; force: number }[] {
        const demands: { label: string; met: boolean; force: number }[] = [];

        if (this.season === "winter") {
            demands.push({ label: "Firewood for the winter", met: this.stock.wood >= 1, force: 10 });
        }

        if (this.era >= 3) {
            const holy = this.settlement.strength("shrine") + this.settlement.strength("temple") * 2;

            demands.push({ label: "Three kinds of food", met: this.foodKinds >= 3, force: 6 });
            demands.push({
                label: "A shrine for every dozen people",
                met: holy >= Math.ceil(this.villagers.length / 12),
                force: 5,
            });
        }

        return demands;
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
        this.stock.flux -= next.needs!.flux;
        this.era = next.id;
        this.hearOfCrops();
        this.chaos.stir(6);
        this.log(`A new age: the ${eraOf(this.era).name} era begins.`, "good");

        return true;
    }

    /** Knowledge people come upon in a day. */
    get insight(): number {
        // A stall helps as much as it reaches of the homes.
        const stalls = calmSum(this, "market-stall", 3);

        return this.villagers.length * this.chaos.band.insight * (1 + stalls * 0.15);
    }

    /** Food eaten in a day. */
    get appetite(): number {
        const granaries = this.settlement.strength("granary", 3);

        const hardship = this.finale.trial === "turning" ? 1.25 : 1;

        return this.villagers.length * APPETITE * (1 - granaries * 0.06) * hardship;
    }

    /**
     * Word of a good place spreads: with beds and food to spare, newcomers turn up of a
     * morning and again at midday, a couple at a time.
     */
    welcome() {
        const beds = [...this.settlement.buildings.values()].reduce(
            (sum, building) => sum + this.settlement.bedsIn(building),
            0,
        );

        for (let guest = 0; guest < NEWCOMERS; guest++) {
            if (
                this.finale.begun ||
                !this.villagers.length ||
                this.villagers.length >= beds ||
                this.food <= this.appetite * 2 ||
                this.chaos.level >= 85
            ) {
                return;
            }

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
        // The least practised move first, so that those who have learned a trade keep it; and with free hands.
        candidates.sort((a, b) => a.experience - b.experience);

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

        villager.wound(DAY_SECONDS * HEALING_DAYS);
        this.log(`${villager.name} ${how} and must rest.`, "bad");
    }

    depart(why: string) {
        if (this.villagers.length > 1) {
            const leaver = this.rng.pick(this.villagers);

            this.remove(leaver, `${leaver.name} ${why}.`);
        }
    }

    remove(villager: Villager, news: string) {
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

    private updateSkirmishes(delta: number) {
        for (const [id, skirmish] of this.skirmishes) {
            const place = this.sites.find((entry) => entry.id === id);

            skirmish.update(delta, place ? this.standsOf(id) : []);

            if (skirmish.done || !place) {
                this.skirmishes.delete(id);
            }
        }
    }

    update(delta: number) {
        // The gallery stands still: only its light can be changed.
        if (this.gen.flat) {
            this.sky.update(this.sky.timeMode === "cycle" ? 0 : delta, "summer");
            this.conditions = conditionsOf(this.sky);

            return;
        }

        // Once the story has ended, nothing moves on: what is left stays as it was left.
        if (this.finale.over) {
            this.sky.omen = null;
            this.conditions = conditionsOf(this.sky);

            return;
        }

        this.elapsed += delta;
        this.survey(SURVEY_PER_STEP);
        this.sky.omen = this.finale.weather(this);
        this.sky.update(delta, this.season, this.chaos.level);
        this.conditions = conditionsOf(this.sky, !!this.finale.trial);

        for (const villager of this.villagers) {
            villager.update(this, delta);
        }

        this.updateSkirmishes(delta);
        this.updateWildlife(delta);
        this.updateFish(delta);
        this.chaos.update(this, delta);
        this.finale.update(this, delta);
        updateFlux(this, delta);
        eat(this, delta);
        growCrops(this, delta);
        hazards(this, delta);
        spoil(this, delta);
        wear(this, delta);

        this.tick += delta;
        this.codexTimer += delta;

        if (this.codexTimer > 5) {
            this.codexTimer = 0;

            if (this.records) {
                note(seenIn(this));
            }
        }

        if (this.tick > 2) {
            this.tick = 0;
            this.settlement.regrow(this.elapsed);
            this.look();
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

    /** Whether a shark is near enough to a place on the shore to keep people off the water there. */
    sharkNear(tile: Tile): boolean {
        const { x, y } = tileCenter(tile.tx, tile.ty);

        return this.sea.some(
            (beast) => beast.kind === "shark" && Math.hypot(beast.x - x, beast.y - y) < SHARK_ALARM * TILE,
        );
    }

    private updateFish(delta: number) {
        for (const beast of this.sea) {
            beast.update(this.terrain, delta);
        }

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
}
