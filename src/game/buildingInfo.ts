import { placementOf, type Building } from "../settlement/settlement";
import { getSpriteDef } from "../render/sprites";
import type { World } from "../settlement/world";
import { JOB_NAMES, type Job } from "./jobs";
import { CROPS, type CropKind } from "./crops";
import { eraOf } from "./eras";
import { FLOORS, rulesFor, type Cost, type Resource } from "./resources";
import { CAMP_PILE, STORABLE, STORE_LEVELS, storeLevel } from "./storage";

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
    field: FieldInfo | null;
}

export interface StoreInfo {
    name: string;
    slots: number;
    capacity: number;
    goods: { id: Resource; kept: boolean; amount: number; room: number }[];
    upgrade: { name: string; cost: Cost; block: string | null; slots: number; capacity: number } | null;
    upgrading: boolean;
}

export interface FieldInfo {
    state: string;
    crops: {
        id: CropKind;
        name: string;
        about: string;
        chosen: boolean;
        locked: string | null;
        fit: number;
    }[];
}

function storeInfo(world: World, building: Building): StoreInfo | null {
    const { store } = building;

    if (!store || (building.site && !building.site.upgrade)) {
        return null;
    }

    const level = storeLevel(store.level);
    const next = STORE_LEVELS[store.level];

    return {
        name: level.name,
        slots: level.slots,
        capacity: level.capacity,
        goods: STORABLE.map((id) => ({
            id,
            kept: store.goods.includes(id),
            amount: Math.floor(world.stock[id]),
            room: world.capacity(id),
        })),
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

function fieldInfo(world: World, building: Building): FieldInfo | null {
    const { crop, site } = building;

    if (!crop || site) {
        return null;
    }

    const chosen = crop.kind ?? "wheat";

    return {
        state: crop.loads
            ? `Ripe, ${crop.loads} loads to bring in`
            : `${Math.round(crop.growth * 100)}% grown`,
        crops: Object.values(CROPS).map(({ id, name, about, era }) => ({
            id,
            name,
            about,
            chosen: id === chosen,
            locked: era > world.era ? `From the ${eraOf(era).name} era` : null,
            fit: world.fieldFit(building, id),
        })),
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

    if (!status.length) {
        status.push({ text: "In good order", tone: "good" });
    }

    if (type === "campfire") {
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
        field: fieldInfo(world, building),
    };
}
