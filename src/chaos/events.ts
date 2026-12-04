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

export interface Option {
    label: string;
    detail: string;
    cost?: Partial<Record<"wood" | "stone" | "food", number>>;
    take: (world: World) => void;
}

/** Something big enough that the game waits for an answer. */
export interface Dilemma {
    id: string;
    title: string;
    text: string;
    weight: number;
    from: BandId;
    applies?: (world: World) => boolean;
    options: Option[];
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
        !["campfire", "crop-plot", "lantern", "signpost"].includes(building.type)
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

export const DILEMMAS: Dilemma[] = [
    {
        id: "strangers",
        title: "Strangers at the fire",
        text: "Two travellers, thin and wary, ask to stay.",
        weight: 3,
        from: "stagnation",
        options: [
            {
                label: "Take them in",
                detail: "Two new people, with their troubles (chaos +6)",
                take: (world) => {
                    world.arrive();
                    world.arrive();
                    world.chaos.stir(6);
                },
            },
            {
                label: "Share a meal and send them on",
                detail: "They leave you what they know (knowledge +6)",
                cost: { food: 8 },
                take: (world) => {
                    world.stock.knowledge += 6;
                },
            },
            {
                label: "Turn them away",
                detail: "Some mutter at your coldness (chaos +3)",
                take: (world) => world.chaos.stir(3),
            },
        ],
    },
    {
        id: "meeting",
        title: "A restless gathering",
        text: "Voices rise around the fire. People want to be heard.",
        weight: 3,
        from: "flow",
        options: [
            {
                label: "Hold a feast",
                detail: "Full bellies, calmer heads (chaos −12)",
                cost: { food: 20 },
                take: (world) => world.chaos.stir(-12),
            },
            {
                label: "Lay down the law",
                detail: "Order returns, but someone walks out (chaos −8)",
                take: (world) => {
                    world.chaos.stir(-8);
                    world.depart("could not abide the new law");
                },
            },
            {
                label: "Let them argue",
                detail: "New ideas, new grudges (knowledge +10, chaos +10)",
                take: (world) => {
                    world.stock.knowledge += 10;
                    world.chaos.stir(10);
                },
            },
        ],
    },
    {
        id: "tear",
        title: "A tear in the air",
        text: "Something shimmers above the ground and will not close. Flux leaks from it.",
        weight: 3,
        from: "turmoil",
        options: [
            {
                label: "Wall it up",
                detail: "Stone and patience shut it (chaos −6)",
                cost: { stone: 15 },
                take: (world) => world.chaos.stir(-6),
            },
            {
                label: "Draw its Flux",
                detail: "Flux +6, but it spills over (chaos +10, a fire)",
                take: (world) => {
                    world.stock.flux += 6;
                    world.chaos.stir(10);
                    TROUBLES[0]!.strike(world);
                },
            },
            {
                label: "Study it",
                detail: "Knowledge +16, and someone gets too close",
                take: (world) => {
                    world.stock.knowledge += 16;
                    const victim = someone(world);

                    if (victim) {
                        world.injure(victim, "reached into the tear");
                    }
                },
            },
        ],
    },
    {
        id: "treeline",
        title: "Smoke on the treeline",
        text: "A wildfire is creeping towards the camp.",
        weight: 2,
        from: "turmoil",
        applies: (world) => world.season !== "winter" && world.sky.now.rain < 0.3,
        options: [
            {
                label: "All hands to the line",
                detail: "Nobody works for a while, and it is stopped",
                take: (world) =>
                    world.villagers.forEach((villager) => villager.sulk(60, "Fighting the wildfire")),
            },
            {
                label: "Cut a firebreak",
                detail: "Costs wood already felled to shore it up",
                cost: { wood: 20 },
                take: (world) => world.chaos.stir(-2),
            },
            {
                label: "Let it come",
                detail: "It takes the woods nearby, and maybe more (chaos +8)",
                take: (world) => {
                    world.burnWoods(60);
                    world.chaos.stir(8);

                    if (world.rng.chance(0.6)) {
                        TROUBLES[0]!.strike(world);
                    }
                },
            },
        ],
    },
    {
        id: "dull",
        title: "Nothing ever happens",
        text: "Days blur together. The young talk of leaving to find something new.",
        weight: 4,
        from: "stagnation",
        applies: (world) => world.chaos.level < 20,
        options: [
            {
                label: "Throw a night of misrule",
                detail: "Wild and wasteful (chaos +18)",
                cost: { food: 12 },
                take: (world) => world.chaos.stir(18),
            },
            {
                label: "Send out a party",
                detail: "They come back with tales (knowledge +5, chaos +8)",
                take: (world) => {
                    world.stock.knowledge += 5;
                    world.chaos.stir(8);
                },
            },
            {
                label: "Let it be",
                detail: "One of them goes",
                take: (world) => world.depart("left in search of something new"),
            },
        ],
    },
];

/** The name of a building, for messages. */
export function buildingName(building: Building): string {
    return getSpriteDef(building.type).name;
}
