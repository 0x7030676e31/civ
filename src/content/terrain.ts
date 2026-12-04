import type { Season } from "./palette";

/**
 * Ground colours. Terrain is blended continuously between these, so unlike sprites
 * it is not limited to the palette.
 */
export interface GroundColors {
    tundra: string;
    snow: string;
    taiga: string;
    steppe: string;
    grassland: string;
    forest: string;
    swamp: string;
    desert: string;
    savanna: string;
    jungle: string;
    hills: string;
    volcanic: string;
    beach: string;
    bank: string;
    meadow: string;
}

const SUMMER: GroundColors = {
    tundra: "#aeb596",
    snow: "#eef2f1",
    taiga: "#628660",
    steppe: "#c1bd72",
    grassland: "#93bd5c",
    forest: "#6b9a4c",
    swamp: "#6c8558",
    desert: "#e8cb8b",
    savanna: "#cdb662",
    jungle: "#518f4d",
    hills: "#8caa60",
    volcanic: "#5e4a52",
    beach: "#ead6a4",
    bank: "#bfa874",
    meadow: "#a9cb66",
};

export const GROUND: Record<Season, GroundColors> = {
    summer: SUMMER,
    spring: { ...SUMMER, grassland: "#8ec766", forest: "#639f55", hills: "#86b368", meadow: "#aed878" },
    autumn: {
        ...SUMMER,
        tundra: "#b5a784",
        taiga: "#78815a",
        steppe: "#c9a866",
        grassland: "#bcab58",
        forest: "#a08a49",
        swamp: "#857a50",
        hills: "#ab9a58",
        meadow: "#cfb65e",
    },
    winter: {
        ...SUMMER,
        tundra: "#dfe5e4",
        taiga: "#c3d1cd",
        steppe: "#d8d6c4",
        grassland: "#dde6df",
        forest: "#c6d3c8",
        swamp: "#a6b0a2",
        hills: "#d5ded9",
        meadow: "#eef2ee",
        bank: "#b9b3a6",
    },
};

export const WATER = {
    shallow: "#74c2bd",
    middle: "#4696ae",
    deep: "#2c5780",
    abyss: "#26466d",
    foam: "#d3f0e6",
    ice: "#bcdbe8",
    iceShade: "#a3c8dc",
    frost: "#e8f6f8",
};

export const ROCK = {
    shadow: "#534a66",
    mid: "#837682",
    light: "#b4a299",
    highlight: "#d6c4ab",
    snowShadow: "#b4c3da",
    snow: "#f8f6f0",
};
