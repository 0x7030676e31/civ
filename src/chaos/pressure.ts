import { LOOSE_CHAOS } from "../game/flux";
import { FLOOR_CALM, SCENERY } from "../game/resources";
import { looseFlux } from "../settlement/flux";
import { SERVING } from "../balance/districts";
import { calmSum } from "../settlement/districts";
import { boostOf, inUse } from "../settlement/settlement";
import type { World } from "../settlement/world";

/** One thing pushing chaos up or holding it down. */
export interface Force {
    label: string;
    value: number;
    hint: string;
}

export interface Pressure {
    sources: Force[];
    sinks: Force[];
    /** The level things are drifting towards. */
    target: number;
}

/** How much each calming building holds chaos down, and how many of a kind still count. */
const CALMING: Record<string, { each: number; most: number }> = {
    campfire: { each: 3, most: 2 },
    totem: { each: 4, most: 2 },
    lantern: { each: 1.1, most: 8 },
    well: { each: 2, most: 3 },
    shrine: { each: 7, most: 5 },
    temple: { each: 13, most: 2 },
    cairn: { each: 6, most: 1 },
    "great-hall": { each: 10, most: 1 },
};

const force = (label: string, value: number, hint: string): Force => ({ label, value, hint });

export function pressureOn(world: World): Pressure {
    const { settlement } = world;
    const built = [...settlement.buildings.values()].filter(inUse);
    const beds = built.reduce((sum, entry) => sum + settlement.bedsIn(entry), 0);
    const crowded = Math.max(0, world.villagers.length - beds);
    // A good foundation keeps what stands on it in order.
    const weighty = built.filter((entry) => !SCENERY.includes(entry.type));
    const bulk = weighty.reduce((sum, entry) => sum + 1 - FLOOR_CALM[settlement.floorUnder(entry)]!, 0);
    const paved = [...settlement.roads.values()].reduce((sum, tier) => sum + (tier === 3 ? 0.5 : 1), 0);
    const kinds = new Set(weighty.map((building) => building.type)).size;

    const sources = [
        force("The world itself", 5, "There is always some chaos"),
        force("People", world.villagers.length, "Every mind adds its own"),
        force("Buildings", bulk * 0.8, "More to run, more to go wrong"),
        force("Variety", kinds * 1.1, "Each new kind of thing complicates life"),
        force("Roads and paving", (paved + settlement.foundations.size) * 0.045, "Connections carry trouble"),
        force(
            "Stripped land",
            [...settlement.stripped()].length * 0.3,
            "Felled woods and broken rock, until they recover",
        ),
        force("Hunger", Math.min(1, world.hunger) * 24 + (world.hunger > 0.08 ? 6 : 0), "Empty bellies"),
        force("Crowding", crowded * 3, "People without a bed"),
        force("Loose Flux", looseFlux(world) * LOOSE_CHAOS, "Flux with no vessel to keep it hums with chaos"),
        force("Anchored rifts", world.chaos.outbreaks.anchored.length * 3, "Held open, they leak a little"),
        ...world
            .demands()
            .filter((demand) => !demand.met)
            .map((demand) => force(demand.label, demand.force, "This age asks for it, and it is lacking")),
        force("Storm", world.conditions.storm ? 8 : 0, "Wild weather"),
        force(
            "Outbreaks",
            world.chaos.outbreaks.active.reduce((sum, entry) => sum + entry.strength * 4, 0),
            "Chaos broken loose and not yet contained",
        ),
        force(
            "Marked beasts",
            world.wildlife.beastsNear(world.site, 40) * 0.7,
            "Something is wrong with some of the animals",
        ),
        force("Fires", world.chaos.burning.length * 7, "Buildings ablaze"),
    ];

    const sinks = Object.entries(CALMING).map(([type, { each, most }]) => {
        // An infused one counts twice and a woken one not at all; the best are the ones counted.
        // Those that serve the places about them count for as much of the settlement as they reach.
        const count = SERVING[type]
            ? calmSum(world, type, most)
            : built
                  .filter((building) => building.type === type)
                  .map(boostOf)
                  .sort((a, b) => b - a)
                  .slice(0, most)
                  .reduce((sum, boost) => sum + boost, 0);
        const words = type.replace("-", " ");
        const name = words.charAt(0).toUpperCase() + words.slice(1) + (most > 1 ? "s" : "");

        return force(name, count * each, `${each} each, up to ${most}`);
    });

    const hushed = world.chaos.outbreaks.anchored.filter((entry) => entry.kind === "silence").length;

    sinks.push(force("Held silence", hushed * 9, "Nothing stirs where nothing sounds"));
    sinks.push(force("The old oak", world.beasts.oakNear(world) ? 14 : 0, "Something old is keeping watch"));
    sinks.push(force("Customs", world.has("customs") ? 6 : 0, "Shared ways everyone keeps"));
    sinks.push(force("Wardens", world.jobCount("warden") * 4.5, "People keeping order"));
    sinks.push(force("Priests", world.jobCount("priest") * 2.5, "Counsel and ritual"));

    const total = (forces: Force[]) => forces.reduce((sum, entry) => sum + entry.value, 0);

    return {
        sources: sources.filter((entry) => entry.value > 0.05),
        sinks: sinks.filter((entry) => entry.value > 0.05),
        target: Math.max(0, Math.min(100, total(sources) - total(sinks))),
    };
}
