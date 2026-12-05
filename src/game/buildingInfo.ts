import { placementOf } from "../settlement/settlement";
import { getSpriteDef } from "../render/sprites";
import type { World } from "../settlement/world";
import { JOB_NAMES, type Job } from "./jobs";
import { FLOORS, rulesFor, type Cost } from "./resources";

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

    const { type, site, fire, crop } = building;
    const rules = rulesFor(type);
    const status: BuildingInfo["status"] = [];
    const facts: [string, string][] = [];

    if (fire) {
        status.push({ text: `On fire: ${Math.round(fire.damage * 100)}% destroyed`, tone: "bad" });
    }

    if (site?.blocked) {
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

    if (!status.length) {
        status.push({ text: "In good order", tone: "good" });
    }

    if (crop && !site) {
        facts.push([
            "Wheat",
            crop.loads ? `ripe, ${crop.loads} loads to bring in` : `${Math.round(crop.growth * 100)}% grown`,
        ]);
    }

    if (type === "storehouse" || type === "campfire") {
        facts.push(["Food", `${Math.floor(world.food)}`]);
        facts.push(["Wood", `${Math.floor(world.stock.wood)}`]);
        facts.push(["Stone", `${Math.floor(world.stock.stone)}`]);
    }

    const job = WORKPLACE[type];
    const floorTier = settlement.floorUnder(building);

    return {
        id,
        type,
        name: getSpriteDef(type).name,
        era: rules.era,
        use: rules.use,
        status,
        razing: !!building.razing,
        site: site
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
    };
}
