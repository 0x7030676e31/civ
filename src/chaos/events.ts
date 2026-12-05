import { SCENERY } from "../game/resources";
import { getSpriteDef } from "../render/sprites";
import type { Building } from "../settlement/settlement";
import type { Villager } from "../settlement/people";
import type { World } from "../settlement/world";
import type { BandId } from "./bands";

/** Something that simply happens. Returns false if there was nothing for it to strike. */
export interface Trouble {
    id: string;
    weight: number;
    from: BandId;
    strike: (world: World) => boolean;
}

/** Picks a building, favouring those in heated districts. */
function pickBuilding(world: World, accept: (building: Building) => boolean): Building | null {
    const options = [...world.settlement.buildings.values()].filter(accept);
    const weights = options.map(
        (building) => 0.15 + Math.max(0, world.chaos.heat.at(building.tx, building.ty)),
    );
    let roll = world.rng.range(
        0,
        weights.reduce((sum, weight) => sum + weight, 0),
    );

    for (let i = 0; i < options.length; i++) {
        roll -= weights[i]!;

        if (roll <= 0) {
            return options[i]!;
        }
    }

    return options[options.length - 1] ?? null;
}

const outdoors = (world: World) => world.villagers.filter((villager) => !villager.indoors);

export function flammable(building: Building) {
    return (
        !building.site &&
        !building.fire &&
        !["campfire", "crop-plot", "lantern", "signpost", "ward-stone", "flux-jar", ...SCENERY].includes(
            building.type,
        )
    );
}

function someone(world: World, from: Villager[] = world.villagers): Villager | null {
    return from.length ? world.rng.pick(from) : null;
}

export const TROUBLES: Trouble[] = [
    {
        id: "fire",
        weight: 3,
        from: "flow",
        strike: (world) => {
            const building = pickBuilding(world, flammable);

            if (!building) {
                return false;
            }

            world.chaos.ignite(world, building);

            return true;
        },
    },
    {
        id: "blight",
        weight: 2,
        from: "flow",
        strike: (world) => {
            const plot = pickBuilding(world, (building) => Boolean(building.crop && !building.site));

            if (!plot || (!plot.crop!.loads && plot.crop!.growth < 0.2)) {
                return false;
            }

            plot.crop!.loads = 0;
            plot.crop!.growth = 0;
            world.chaos.scar(plot.tx, plot.ty, 0.3);
            world.log("Blight has withered a wheat plot.", "bad");

            return true;
        },
    },
    {
        id: "rot",
        weight: 2,
        from: "flow",
        strike: (world) => {
            const lost = Math.floor(world.loseFood(8 + world.chaos.level * 0.2));

            if (lost < 3) {
                return false;
            }

            world.log(`Damp got into the stores: ${lost} food has rotted.`, "bad");

            return true;
        },
    },
    {
        id: "accident",
        weight: 2,
        from: "flow",
        strike: (world) => {
            const victim = someone(
                world,
                outdoors(world).filter((villager) => villager.working),
            );

            if (!victim) {
                return false;
            }

            world.injure(victim, "had an accident at work");

            return true;
        },
    },
    {
        id: "quarrel",
        weight: 2.5,
        from: "turmoil",
        strike: (world) => {
            const first = someone(world, outdoors(world));
            const second = someone(
                world,
                outdoors(world).filter((villager) => villager !== first),
            );

            if (!first || !second) {
                return false;
            }

            first.sulk(90);
            second.sulk(90);
            world.chaos.stir(3);
            world.log(`${first.name} and ${second.name} have quarrelled and will not work.`, "bad");

            return true;
        },
    },
    {
        id: "rift",
        weight: 2,
        from: "turmoil",
        strike: (world) => {
            const roads = [...world.settlement.roads.keys()];

            if (roads.length < 6) {
                return false;
            }

            const start = world.rng.int(0, roads.length - 4);
            const broken = roads.slice(start, start + 4).filter((tile) => world.settlement.washOut(tile));

            world.chaos.stir(2);
            world.log(`The ground cracked open and swallowed ${broken.length} tiles of road.`, "bad");

            return broken.length > 0;
        },
    },
    {
        id: "beasts",
        weight: 2,
        from: "turmoil",
        strike: (world) => {
            const wolves = world.creatures.some(
                (creature) => creature.species === "wolf" && !creature.deadUntil,
            );
            const victim = someone(world, outdoors(world));

            if (!wolves || !victim || world.rng.chance(world.jobCount("warden") * 0.3)) {
                return false;
            }

            world.injure(victim, "was mauled by a wolf");

            return true;
        },
    },
    {
        id: "inferno",
        weight: 2,
        from: "collapse",
        strike: (world) => {
            const first = pickBuilding(world, flammable);

            if (!first) {
                return false;
            }

            world.chaos.ignite(world, first);

            const second = pickBuilding(world, flammable);

            if (second) {
                world.chaos.ignite(world, second);
            }

            return true;
        },
    },
];

/** The name of a building, for messages. */
export function buildingName(building: Building): string {
    return getSpriteDef(building.type).name;
}
