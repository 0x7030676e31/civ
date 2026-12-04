import type { PlantKind } from "../render/art/vegetation";

export const BIOME_IDS = [
    "deepOcean",
    "ocean",
    "shallows",
    "lake",
    "river",
    "ice",
    "beach",
    "grassland",
    "forest",
    "taiga",
    "tundra",
    "glacier",
    "steppe",
    "desert",
    "savanna",
    "jungle",
    "swamp",
    "hills",
    "mountain",
    "volcanic",
] as const;

export type BiomeId = (typeof BIOME_IDS)[number];

export interface BiomeDef {
    id: BiomeId;
    name: string;
    /** Representative colour for overview maps and legends. */
    mapColor: string;
    water?: boolean;
    /** Chance per planting spot for each plant. */
    plants: Partial<Record<PlantKind, number>>;
    /** Tree that forms dense groves inside an otherwise open biome. */
    groveTree?: PlantKind;
    resources: string[];
    pros: string[];
    cons: string[];
}

export const BIOMES: Record<BiomeId, BiomeDef> = {
    deepOcean: {
        id: "deepOcean",
        name: "Deep Ocean",
        mapColor: "#2a4a73",
        water: true,
        plants: {},
        resources: ["whales (VI)", "oil (VIII)"],
        pros: ["trade routes later"],
        cons: ["impassable early"],
    },
    ocean: {
        id: "ocean",
        name: "Ocean",
        mapColor: "#37719a",
        water: true,
        plants: {},
        resources: ["fish", "whales (VI)"],
        pros: ["deep-sea fishing"],
        cons: ["storms", "sea raiders"],
    },
    shallows: {
        id: "shallows",
        name: "Shallows",
        mapColor: "#69b6bb",
        water: true,
        plants: {},
        resources: ["fish", "shellfish", "salt"],
        pros: ["easy fishing"],
        cons: ["floods coast"],
    },
    lake: {
        id: "lake",
        name: "Lake",
        mapColor: "#4f9db3",
        water: true,
        plants: {},
        resources: ["fish", "fresh water", "reeds"],
        pros: ["fresh water", "fishing"],
        cons: ["freezes in cold winters"],
    },
    river: {
        id: "river",
        name: "River",
        mapColor: "#58a8bb",
        water: true,
        plants: {},
        resources: ["fish", "salmon runs", "clay banks", "watermills (V)"],
        pros: ["fertile banks", "water power"],
        cons: ["floods", "needs bridges"],
    },
    ice: {
        id: "ice",
        name: "Pack Ice",
        mapColor: "#c3dfea",
        water: true,
        plants: {},
        resources: ["ice (VII)", "seals"],
        pros: ["ice fishing later"],
        cons: ["blocks boats", "cannot be built on"],
    },
    beach: {
        id: "beach",
        name: "Coast",
        mapColor: "#e8d3a0",
        plants: { palm: 0.04, rock: 0.01 },
        resources: ["sand", "salt", "shellfish"],
        pros: ["fishing access", "sea trade (VI)"],
        cons: ["storms", "tsunamis (late)"],
    },
    grassland: {
        id: "grassland",
        name: "Grassland",
        mapColor: "#8fbb5e",
        plants: { oak: 0.012, bush: 0.02, flowers: 0.09, tuft: 0.16, rock: 0.004 },
        groveTree: "oak",
        resources: ["grain", "horses", "aurochs"],
        pros: ["best farmland", "fast roads"],
        cons: ["little wood/stone", "wildfires", "exposed to raids"],
    },
    forest: {
        id: "forest",
        name: "Temperate Forest",
        mapColor: "#5c8f4c",
        plants: { oak: 0.78, pine: 0.1, bush: 0.06, flowers: 0.03 },
        resources: ["hardwood", "deer", "boar", "berries", "honey"],
        pros: ["balanced and forgiving"],
        cons: ["dense trees slow building", "wolves"],
    },
    taiga: {
        id: "taiga",
        name: "Taiga",
        mapColor: "#4f7a5e",
        plants: { pine: 0.8, rock: 0.02, tuft: 0.05 },
        resources: ["conifer wood", "furs", "amber"],
        pros: ["endless wood", "fur trade"],
        cons: ["short growing season", "wolves & bears"],
    },
    tundra: {
        id: "tundra",
        name: "Tundra",
        mapColor: "#b7bda8",
        plants: { pine: 0.012, rock: 0.02, tuft: 0.07 },
        groveTree: "pine",
        resources: ["reindeer", "mammoth (I)", "peat"],
        pros: ["open land", "big herds"],
        cons: ["brutal winters", "warmth need", "no early farming"],
    },
    glacier: {
        id: "glacier",
        name: "Glacier",
        mapColor: "#e6eef2",
        plants: { rock: 0.006 },
        resources: ["ice (VII)"],
        pros: ["natural barrier"],
        cons: ["nearly unbuildable", "extreme cold"],
    },
    steppe: {
        id: "steppe",
        name: "Steppe",
        mapColor: "#c3bd74",
        plants: { tuft: 0.2, bush: 0.012, rock: 0.01, flowers: 0.015 },
        groveTree: "pine",
        resources: ["horses", "grazing", "salt"],
        pros: ["herding", "early horses"],
        cons: ["poor soil", "droughts"],
    },
    desert: {
        id: "desert",
        name: "Desert",
        mapColor: "#e6c98a",
        plants: { cactus: 0.022, rock: 0.012 },
        resources: ["sand→glass", "salt", "gold", "oil (VIII)", "camels"],
        pros: ["rare minerals", "few predators"],
        cons: ["water need", "heat", "sandstorms"],
    },
    savanna: {
        id: "savanna",
        name: "Savanna",
        mapColor: "#cbb35f",
        plants: { oak: 0.025, bush: 0.025, tuft: 0.2, rock: 0.006 },
        groveTree: "oak",
        resources: ["big game", "cotton", "elephants"],
        pros: ["rich hunting"],
        cons: ["predators", "dry season"],
    },
    jungle: {
        id: "jungle",
        name: "Jungle",
        mapColor: "#438650",
        plants: { jungle: 0.6, palm: 0.25, bush: 0.1 },
        resources: ["rubber (VIII)", "spices", "exotic wood", "fruit"],
        pros: ["plenty of food"],
        cons: ["disease", "slow clearing", "monkeys"],
    },
    swamp: {
        id: "swamp",
        name: "Swamp",
        mapColor: "#65805a",
        plants: { reeds: 0.2, oak: 0.08, tuft: 0.1, bush: 0.03 },
        groveTree: "oak",
        resources: ["reeds", "clay", "peat", "fowl"],
        pros: ["early clay & reeds"],
        cons: ["disease", "floods", "poor foundations"],
    },
    hills: {
        id: "hills",
        name: "Hills",
        mapColor: "#86a661",
        plants: { pine: 0.14, oak: 0.06, rock: 0.05, tuft: 0.1, flowers: 0.03 },
        groveTree: "pine",
        resources: ["stone", "copper", "sheep"],
        pros: ["mixed economy"],
        cons: ["slopes slow roads"],
    },
    mountain: {
        id: "mountain",
        name: "Mountains",
        mapColor: "#8f8489",
        plants: {},
        resources: ["stone", "ores", "gems", "goats", "springs"],
        pros: ["ores", "natural defense"],
        cons: ["hard to build", "avalanches", "cold"],
    },
    volcanic: {
        id: "volcanic",
        name: "Volcanic",
        mapColor: "#5a4650",
        plants: { rock: 0.08 },
        resources: ["obsidian", "sulfur", "geothermal (IX)"],
        pros: ["very rich", "fertile ash"],
        cons: ["eruptions"],
    },
};

export const BIOME_INDEX = Object.fromEntries(BIOME_IDS.map((id, index) => [id, index])) as Record<
    BiomeId,
    number
>;
