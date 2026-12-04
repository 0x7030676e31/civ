export const RESOURCES = ["wood", "stone", "berries", "grain", "fish", "meat", "knowledge", "flux"] as const;

export type Resource = (typeof RESOURCES)[number];

/** What people can eat, in the order it is eaten: what keeps worst goes first. */
export const FOODS: Resource[] = ["berries", "fish", "meat", "grain"];

export type Stock = Record<Resource, number>;

export function emptyStock(): Stock {
    return Object.fromEntries(RESOURCES.map((resource) => [resource, 0])) as Stock;
}

export function foodIn(stock: Stock): number {
    return FOODS.reduce((sum, food) => sum + stock[food], 0);
}

/** Building materials. */
export interface Cost {
    wood: number;
    stone: number;
}

export interface BuildingRules {
    cost: Cost;
    /** Seconds of one builder's work once the materials have arrived. */
    work: number;
    /** What it is for, shown to the player. */
    use: string;
    /** How many people can sleep in it. */
    beds?: number;
}

const rules = (wood: number, stone: number, use: string, beds?: number): BuildingRules => ({
    cost: { wood, stone },
    work: 6 + (wood + stone) * 0.6,
    use,
    beds,
});

export const BUILDING_RULES: Record<string, BuildingRules> = {
    campfire: rules(4, 0, "A place to gather, which calms. Goods are dropped here if there is no storehouse"),
    storehouse: rules(30, 3, "Gatherers carry their goods to the nearest one"),
    "hide-tent": rules(10, 0, "A home for 3", 3),
    "round-hut": rules(20, 3, "A home for 4", 4),
    cottage: rules(30, 13, "A home for 5", 5),
    "crop-plot": rules(8, 0, "Farmers grow grain here from spring to autumn"),
    shrine: rules(8, 12, "Calms chaos around it"),
    temple: rules(30, 60, "Calms chaos far around, and a priest here gathers knowledge"),
    "flux-altar": rules(5, 35, "A flux-weaver draws Flux from it, by day or night"),
    lantern: rules(4, 0, "Lights the way, keeps wolves wary and calms a little"),
    well: rules(4, 12, "Water to fight fires nearby, and a little calm"),
    woodpile: rules(3, 0, "No use yet"),
    smithy: rules(40, 34, "No use yet"),
    windmill: rules(50, 24, "No use yet"),
    workshop: rules(60, 65, "No use yet"),
    "market-stall": rules(12, 0, "No use yet"),
    signpost: rules(2, 0, "No use yet"),
};

export function rulesFor(type: string): BuildingRules {
    return BUILDING_RULES[type] ?? rules(0, 0, "");
}

/** Stone needed for each tile of foundation laid by hand. Dirt roads are free. */
export const FOUNDATION_STONE = 1;
