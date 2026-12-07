export const RESOURCES = [
    "wood",
    "stone",
    "berries",
    "grain",
    "roots",
    "barley",
    "pumpkin",
    "maize",
    "rice",
    "fish",
    "meat",
    "knowledge",
    "flux",
] as const;

export type Resource = (typeof RESOURCES)[number];

/** What people can eat, in the order it is eaten: what keeps worst goes first. */
export const FOODS: Resource[] = [
    "berries",
    "fish",
    "meat",
    "pumpkin",
    "maize",
    "roots",
    "rice",
    "barley",
    "grain",
];

/** How far one unit of each food goes. */
export const FOOD_VALUE: Partial<Record<Resource, number>> = {
    berries: 0.7,
    fish: 1.1,
    meat: 1.5,
    pumpkin: 0.8,
    maize: 1.1,
    roots: 0.9,
    rice: 1.35,
    barley: 1,
    grain: 1.2,
};

export const RESOURCE_NAMES: Record<Resource, string> = {
    wood: "Wood",
    stone: "Stone",
    berries: "Berries",
    grain: "Wheat",
    roots: "Turnips",
    barley: "Barley",
    pumpkin: "Pumpkins",
    maize: "Maize",
    rice: "Rice",
    fish: "Fish",
    meat: "Meat",
    knowledge: "Knowledge",
    flux: "Flux",
};

export type Stock = Record<Resource, number>;

export function emptyStock(): Stock {
    return Object.fromEntries(RESOURCES.map((resource) => [resource, 0])) as Stock;
}

export function foodIn(stock: Stock): number {
    return FOODS.reduce((sum, food) => sum + stock[food] * FOOD_VALUE[food]!, 0);
}

/** Building materials. */
export interface Cost {
    wood: number;
    stone: number;
}

export type Category = "homes" | "food" | "craft" | "order" | "decor";

export interface BuildingRules {
    /** The era in which it becomes known. */
    era: number;
    category: Category;
    cost: Cost;
    /** Seconds of one builder's work once the materials have arrived. */
    work: number;
    /** What it is for, shown to the player. */
    use: string;
    /** How many people can sleep in it. */
    beds?: number;
    /** The most that may stand at once. */
    most?: number;
    /** A great work is raised in stages, each taking the full cost again. */
    stages?: number;
    /** Flux set into it, paid when it is ordered. */
    flux?: number;
}

const rules = (
    era: number,
    category: Category,
    wood: number,
    stone: number,
    use: string,
    beds?: number,
): BuildingRules => ({
    era,
    category,
    cost: { wood, stone },
    work: 6 + (wood + stone) * 0.6,
    use,
    beds,
});

/** In the order the build panel lists them. */
export const BUILDING_RULES: Record<string, BuildingRules> = {
    "hide-tent": rules(1, "homes", 10, 0, "A home for 3", 3),
    "round-hut": rules(2, "homes", 20, 3, "A home for 4", 4),
    cottage: rules(3, "homes", 30, 13, "A home for 6", 6),

    "crop-plot": rules(1, "food", 8, 0, "A field. Click it to choose what is sown there"),
    granary: rules(
        2,
        "food",
        28,
        6,
        "Room for 50 more grain and roots, and people need 6% less food. Up to 3 count",
    ),
    windmill: rules(3, "food", 50, 24, "Grain harvested from fields near it comes in 2 larger"),

    storehouse: rules(
        1,
        "craft",
        30,
        3,
        "Holds goods in its places. Click it to set them; it can be enlarged later",
    ),
    woodpile: rules(1, "craft", 10, 0, "Room for 40 more wood, and a place for woodcutters to drop it"),
    smithy: rules(
        3,
        "craft",
        40,
        34,
        "Better tools for woodcutters and stonecutters near it: loads 1 larger",
    ),
    workshop: rules(3, "craft", 60, 40, "Builders working near it build 25% faster. Up to 2 count"),

    cairn: rules(
        1,
        "order",
        12,
        10,
        "The great work of Embers, raised in three stages. It calms far and wide",
    ),
    "great-hall": rules(
        2,
        "order",
        26,
        16,
        "The great work of Hearth, raised in three stages. It calms far and wide",
    ),
    "flux-jar": rules(2, "craft", 0, 6, "Keeps 10 Flux quiet. Brimming, it may burst"),
    "flux-vault": rules(3, "craft", 10, 30, "Keeps 60 Flux quiet. Brimming, it may burst"),

    "ward-stone": rules(2, "order", 0, 15, "Holds rifts outside its ring while it has 1 Flux a day to burn"),
    campfire: rules(1, "order", 4, 0, "The heart of the settlement. There is only ever one"),
    "log-seat": rules(1, "decor", 3, 0, "Somewhere to sit by the fire of an evening"),
    "cook-pot": rules(1, "decor", 3, 2, "Something warm on the go"),
    totem: rules(1, "order", 12, 4, "Something to believe in: calms a little around it"),
    lantern: rules(1, "order", 4, 0, "Lights the way, keeps wolves wary and calms the buildings near it"),
    well: rules(2, "order", 4, 12, "Water to fight fires nearby, and a little calm"),
    shrine: rules(2, "order", 8, 12, "Calms chaos for the buildings near it. A priest can study here"),
    temple: rules(
        3,
        "order",
        30,
        60,
        "Calms chaos for the buildings far around. A priest gathers twice the knowledge",
    ),
    "flux-altar": rules(3, "order", 5, 35, "A flux-weaver draws Flux from it, by day or night"),

    signpost: rules(
        1,
        "decor",
        2,
        0,
        "Marks the way: gatherers working near it roam 6 tiles farther. Up to 2 count",
    ),
    "market-stall": rules(
        2,
        "decor",
        12,
        0,
        "Talk and trade: 15% more knowledge from the homes near it. Up to 3 count",
    ),
};

// The settlement has one heart, and each great work is raised but once.
BUILDING_RULES.campfire!.most = 1;
Object.assign(BUILDING_RULES["ward-stone"]!, { most: 6, flux: 5 });
Object.assign(BUILDING_RULES.cairn!, { most: 1, stages: 3 });
Object.assign(BUILDING_RULES["great-hall"]!, { most: 1, stages: 3 });

/** Things that only make a place pleasant: they add nothing to the weight of chaos, and do not burn. */
export const SCENERY = ["log-seat", "cook-pot"];

export function rulesFor(type: string): BuildingRules {
    return BUILDING_RULES[type] ?? rules(1, "decor", 0, 0, "");
}

export type SurfaceKind = "road" | "floor";

/** One grade of road or foundation. */
export interface Surface {
    kind: SurfaceKind;
    tier: number;
    id: string;
    name: string;
    era: number;
    /** Per tile. */
    cost: Cost;
    /** Seconds of one builder's work per tile. */
    work: number;
    use: string;
}

const surface = (
    kind: SurfaceKind,
    tier: number,
    name: string,
    era: number,
    wood: number,
    stone: number,
    use: string,
): Surface => ({
    kind,
    tier,
    id: `${kind}-${tier}`,
    name,
    era,
    cost: { wood, stone },
    work: 0.8 + tier * 0.6,
    use,
});

export const ROADS: Surface[] = [
    surface("road", 1, "Trodden Path", 1, 0, 0, "Easy walking. Storms can wash it away"),
    surface("road", 2, "Gravel Road", 2, 0, 1, "Walking 18% faster. Washes out half as often"),
    surface("road", 3, "Stone Road", 3, 0, 2, "Walking 35% faster. Never washes out, carries less chaos"),
];

export const FLOORS: Surface[] = [
    surface("floor", 1, "Packed Earth", 1, 0, 0, "Level ground to build on. Laid free under new buildings"),
    surface("floor", 2, "Timber Floor", 2, 1, 0, "Buildings on it: homes sleep 1 more, a quarter less chaos"),
    surface(
        "floor",
        3,
        "Stone Flags",
        3,
        0,
        2,
        "Buildings on it: homes sleep 2 more, half the chaos, burn slowly",
    ),
];

export function surfaceOf(kind: SurfaceKind, tier: number): Surface {
    return (kind === "road" ? ROADS : FLOORS)[tier - 1]!;
}

/** How much faster each grade of road is walked, by tier. */
export const ROAD_PACE = [1, 1, 1.18, 1.35];

/** What a foundation does for the building on it, by tier. */
export const FLOOR_BEDS = [0, 0, 1, 2];
export const FLOOR_CALM = [0, 0, 0.25, 0.5];
export const FLOOR_FIREPROOF = [0, 0, 0, 0.5];
