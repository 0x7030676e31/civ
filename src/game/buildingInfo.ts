import { DISTRICTS, SERVING } from "../balance/districts";
import { centreOf, radiusOf } from "../settlement/districts";
import { boostOf, inUse, placementOf, type Building } from "../settlement/settlement";
import { getSpriteDef } from "../render/sprites";
import type { World } from "../settlement/world";
import { CALM_COST, FLUX_ERA, FLUX_ROOM, INFUSABLE, WARD_REACH, WARD_UPKEEP } from "./flux";
import { fluxHeld, infuseBlock } from "../settlement/flux";
import { JOB_NAMES, type Job } from "./jobs";
import { whereabouts } from "../chaos/outbreaks";
import { CROP_KINDS, CROPS, type CropKind, type CropKnowledge } from "./crops";
import { FLOORS, FOOD_VALUE, RESOURCE_NAMES, rulesFor, SCENERY, type Cost, type Resource } from "./resources";
import { CAMP_PILE, WOODPILE_ROOM, MOST_SLOTS, STORABLE, STORE_LEVELS, storeLevel } from "./storage";

export interface BuildingInfo {
    id: number;
    type: string;
    name: string;
    era: number;
    use: string;
    /** What is happening to it, most pressing first. */
    status: { text: string; tone: "bad" | "plain" | "good" }[];
    razing: boolean;
    site: { progress: number; need: Cost; delivered: Cost; urgent: boolean } | null;
    floor: { name: string; use: string } | null;
    beds: number;
    inside: string[];
    workers: { job: string; count: number } | null;
    /** Further facts, as label and value. */
    facts: [string, string][];
    store: StoreInfo | null;
    /** A woodpile's one place, which only ever takes wood. */
    pile: { adds: number; wood: Good } | null;
    field: FieldInfo | null;
    flux: FluxInfo | null;
    reach: ReachInfo | null;
}

/** How far a building that serves the places about it reaches, and what it would take to widen it. */
export interface ReachInfo {
    radius: number;
    level: number;
    levels: number;
    serves: string;
    /** How much of what it serves lies within the reach, in words. */
    covers: string;
    widen: { radius: number; cost: Cost; block: string | null } | null;
    widening: boolean;
}

/** Feeding a building with Flux, and what has come of it. */
export interface FluxInfo {
    boon: string;
    infused: boolean;
    woken: boolean;
    taint: number;
    /** Why it cannot be fed just now, or null. */
    block: string | null;
    canCalm: boolean;
}

export interface Good {
    id: Resource;
    name: string;
    amount: number;
    room: number;
    /** How far one unit goes as food, if it is food. */
    value: number | null;
}

export interface StoreInfo {
    name: string;
    capacity: number;
    /** The places that are open, and what each holds. */
    slots: (Resource | null)[];
    /** Why each place still shut is shut. */
    locked: string[];
    goods: Good[];
    upgrade: { name: string; cost: Cost; block: string | null; slots: number; capacity: number } | null;
    upgrading: boolean;
}

export interface CropChoice {
    id: CropKind;
    name: string;
    resource: Resource;
    about: string;
    knowledge: CropKnowledge;
    /** Yield on this ground, and how far a unit of it goes as food. */
    fit: number;
    value: number;
    /** Where it grows wild, while only heard of; and who is after it. */
    wild: string | null;
    seeker: string | null;
}

export interface FieldInfo {
    state: string;
    chosen: CropKind;
    /** The second crop of a shared field, and whether the field can be shared yet. */
    second: CropKind | null;
    shared: boolean;
    crops: CropChoice[];
}

/** Whether a goods is something the settlement has any notion of: unheard-of crops stay a secret. */
function imagined(world: World, resource: Resource): boolean {
    const grown = CROP_KINDS.filter((kind) => CROPS[kind].resource === resource);

    return !grown.length || world.stock[resource] > 0 || grown.some((kind) => world.crops[kind] !== "hidden");
}

export function goodsOf(world: World): Good[] {
    return STORABLE.filter((id) => imagined(world, id)).map((id) => ({
        id,
        name: RESOURCE_NAMES[id],
        amount: Math.floor(world.stock[id]),
        room: world.capacity(id),
        value: FOOD_VALUE[id] ?? null,
    }));
}

function storeInfo(world: World, building: Building): StoreInfo | null {
    const { store } = building;

    if (!store || (building.site && !building.site.upgrade)) {
        return null;
    }

    const level = storeLevel(store.level);
    const next = STORE_LEVELS[store.level];
    const open = world.placesIn(store.level);

    return {
        name: level.name,
        capacity: world.placeRoom(store.level) * boostOf(building),
        slots: store.goods,
        locked: Array.from({ length: MOST_SLOTS - open }, (_, index) => {
            const wanted = open + index + 1;
            const bins = world.has("bins") ? 1 : 0;
            const opening = STORE_LEVELS.find((entry) => entry.slots + bins === wanted);

            return opening
                ? `Opens as a ${opening.name.toLowerCase()}`
                : "Opens with storage bins, researched";
        }),
        goods: goodsOf(world),
        upgrade: next
            ? {
                  name: next.name,
                  cost: next.cost,
                  block: world.upgradeBlock(building),
                  slots: next.slots,
                  capacity: next.capacity,
              }
            : null,
        upgrading: !!building.site?.upgrade,
    };
}

function reachInfo(world: World, building: Building): ReachInfo | null {
    const serving = SERVING[building.type];

    if (!serving || (building.site && !building.site.upgrade)) {
        return null;
    }

    const level = building.level ?? 1;
    const radius = radiusOf(world, building);
    const centre = centreOf(building);
    const near = (entries: { tx: number; ty: number }[]) =>
        entries.filter((entry) => Math.hypot(entry.tx - centre.tx, entry.ty - centre.ty) <= radius).length;
    let covers: string;

    if (serving.service === "grain") {
        const fields = world.settlement.finished("crop-plot");

        covers = `${near(fields)} of ${fields.length} fields`;
    } else if (serving.service === "building" || serving.service === "reach" || serving.service === "tools") {
        const people = world.villagers.map((villager) => villager.walker.tile);

        covers = `${near(people)} of ${people.length} people are within it now`;
    } else {
        const homes = serving.service === "trade";
        const all = [...world.settlement.buildings.values()].filter(
            (entry) =>
                inUse(entry) &&
                !SCENERY.includes(entry.type) &&
                (!homes || world.settlement.bedsIn(entry) > 0),
        );

        covers = `${near(all)} of ${all.length} ${homes ? "homes" : "buildings"}`;
    }

    const next = level < DISTRICTS.levels ? level + 1 : null;

    return {
        radius: Math.round(radius),
        level,
        levels: DISTRICTS.levels,
        serves: serving.serves,
        covers,
        widen: next
            ? {
                  radius: Math.round(radiusOf(world, { ...building, level: next })),
                  cost: world.widenCost(building),
                  block: world.widenBlock(building),
              }
            : null,
        widening: !!building.site?.upgrade,
    };
}

function fieldInfo(world: World, building: Building): FieldInfo | null {
    const { crop, site } = building;

    if (!crop || site) {
        return null;
    }

    return {
        state: crop.loads
            ? `Ripe, ${crop.loads} loads to bring in`
            : `${Math.round(crop.growth * 100)}% grown`,
        chosen: crop.kind ?? "wheat",
        second: crop.second ?? null,
        shared: world.has("rotation"),
        crops: Object.values(CROPS).map(({ id, name, about, resource }) => {
            const patch = world.patches[id];

            return {
                id,
                name,
                about,
                resource,
                knowledge: world.crops[id],
                fit: world.fieldFit(building, id),
                value: FOOD_VALUE[resource]!,
                wild: patch ? whereabouts(world, patch) : null,
                seeker: world.seekerOf(id)?.name ?? null,
            };
        }),
    };
}

function fluxInfo(world: World, building: Building): FluxInfo | null {
    const boon = INFUSABLE[building.type];

    // Nothing is said of it before there is anybody who would understand.
    if (!boon || (building.site && !building.site.upgrade) || world.era < FLUX_ERA) {
        return null;
    }

    return {
        boon,
        infused: !!building.infused,
        woken: !!building.woken,
        taint: building.taint ?? 0,
        block: infuseBlock(world, building),
        canCalm: world.stock.flux >= CALM_COST,
    };
}

/** Which job each workplace belongs to. */
const WORKPLACE: Record<string, Job> = {
    "crop-plot": "farmer",
    shrine: "priest",
    temple: "priest",
    "flux-altar": "flux-weaver",
};

export function buildingInfo(world: World, id: number): BuildingInfo | null {
    const { settlement } = world;
    const building = settlement.buildings.get(id);

    if (!building) {
        return null;
    }

    const { type, site, fire } = building;
    const rules = rulesFor(type);
    const status: BuildingInfo["status"] = [];
    const facts: [string, string][] = [];

    if (fire) {
        status.push({ text: `On fire: ${Math.round(fire.damage * 100)}% destroyed`, tone: "bad" });
    }

    const { stages } = rules;

    if (stages && site) {
        status.push({ text: `Stage ${(building.stage ?? 0) + 1} of ${stages}`, tone: "plain" });
    }

    if (site?.upgrade) {
        status.push({ text: `Being enlarged: ${Math.round(site.progress * 100)}%`, tone: "plain" });
    } else if (site?.blocked) {
        const waiting = settlement.obstructions(building).length;

        status.push({ text: `Waiting for ${waiting} trees or boulders to be taken down`, tone: "bad" });
    } else if (site) {
        status.push({ text: `Being built: ${Math.round(site.progress * 100)}%`, tone: "plain" });
    }

    if (!settlement.isConnected(building)) {
        status.push({ text: "No road reaches the door", tone: "bad" });
    }

    if (building.razing) {
        status.push({
            text: `Marked for removal: ${Math.round(building.razing.progress * 100)}% taken down`,
            tone: "bad",
        });
    }

    if (building.decay) {
        status.push({
            text: `No path beside it: ${Math.round(building.decay * 100)}% fallen apart`,
            tone: "bad",
        });
    }

    if (building.stilled) {
        const why = {
            moss: "Overgrown",
            silence: "Hushed by the silence",
            wear: "Unrepaired, for want of wood",
        }[building.stilled.by];

        status.push({ text: `${why}: it stands idle for now`, tone: "bad" });
    }

    if (building.woken) {
        status.push({ text: "Woken: it has stopped working until it settles", tone: "bad" });
    } else if (building.infused) {
        status.push({ text: "Fed with Flux: twice the work", tone: "plain" });
    }

    if (building.dark) {
        status.push({ text: "Dark: there is no Flux for it to burn", tone: "bad" });
    }

    const room = FLUX_ROOM[building.type];

    if (room && !site) {
        const held = fluxHeld(world).get(building.id) ?? 0;

        facts.push(["Holds", `${Math.floor(held)} of ${room} Flux`]);

        if (held > room - 0.5) {
            status.push({ text: "Brimming: it may burst", tone: "bad" });
        }
    }

    if (type === "ward-stone" && !site) {
        facts.push(["Reach", `${WARD_REACH} tiles`], ["Burns", `${WARD_UPKEEP} Flux a day`]);
    }

    if (!status.length) {
        status.push({ text: "In good order", tone: "good" });
    }

    if (type === "campfire") {
        facts.push(["The hearth", "It cannot be taken down: lose it and all is lost"]);
        facts.push(["Food", `${Math.floor(world.food)}`]);
        facts.push(["Room outside", `${CAMP_PILE} of each goods`]);
    }

    const job = WORKPLACE[type];
    const floorTier = settlement.floorUnder(building);

    return {
        id,
        type,
        name: building.store ? storeLevel(building.store.level).name : getSpriteDef(type).name,
        era: rules.era,
        use: rules.use,
        status,
        razing: !!building.razing,
        site:
            site && !site.upgrade
                ? {
                      progress: site.progress,
                      need: site.need,
                      delivered: site.delivered,
                      urgent: !!site.urgent,
                  }
                : null,
        floor:
            placementOf(type) === "foundation" && floorTier
                ? { name: FLOORS[floorTier - 1]!.name, use: FLOORS[floorTier - 1]!.use }
                : null,
        beds: settlement.bedsIn(building),
        inside: world.villagers.filter((villager) => villager.indoors?.id === id).map(({ name }) => name),
        workers: job ? { job: JOB_NAMES[job], count: world.jobCount(job) } : null,
        facts,
        store: storeInfo(world, building),
        pile:
            type === "woodpile" && !site
                ? {
                      adds: Math.round(WOODPILE_ROOM * boostOf(building)),
                      wood: goodsOf(world).find((good) => good.id === "wood")!,
                  }
                : null,
        field: fieldInfo(world, building),
        flux: fluxInfo(world, building),
        reach: reachInfo(world, building),
    };
}
