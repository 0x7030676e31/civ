import type { Resource } from "./resources";

export type CropKind = "wheat" | "turnip" | "barley" | "pumpkin" | "maize" | "rice";

/**
 * How much a settlement knows of a crop: it grows it, it has heard of it and
 * where it grows wild, or it has no idea there is such a thing.
 */
export type CropKnowledge = "known" | "revealed" | "hidden";

export interface Crop {
    id: CropKind;
    name: string;
    /** The era in which word of it first comes. */
    era: number;
    resource: Resource;
    /** What one load brings in on ground that suits it. */
    load: number;
    /** How fast it grows, against wheat. */
    pace: number;
    /** Share of its growth it keeps up through winter. */
    hardiness: number;
    /** The warmth and damp it likes best, and how far from them it still does well, 0 to 1. */
    warmth: [number, number];
    damp: [number, number];
    about: string;
}

const crop = (entry: Crop) => entry;

export const CROPS: Record<CropKind, Crop> = {
    wheat: crop({
        id: "wheat",
        name: "Wheat",
        era: 1,
        resource: "grain",
        load: 4,
        pace: 1,
        hardiness: 0,
        warmth: [0.55, 0.3],
        damp: [0.5, 0.35],
        about: "The steady choice for mild country",
    }),
    turnip: crop({
        id: "turnip",
        name: "Turnips",
        era: 1,
        resource: "roots",
        load: 5,
        pace: 0.85,
        hardiness: 0.35,
        warmth: [0.35, 0.3],
        damp: [0.55, 0.35],
        about: "Plentiful but thin fare, and it keeps growing a little through winter",
    }),
    barley: crop({
        id: "barley",
        name: "Barley",
        era: 2,
        resource: "barley",
        load: 4,
        pace: 1.2,
        hardiness: 0,
        warmth: [0.33, 0.35],
        damp: [0.3, 0.35],
        about: "Quick, and content with cold or dry ground",
    }),
    pumpkin: crop({
        id: "pumpkin",
        name: "Pumpkins",
        era: 2,
        resource: "pumpkin",
        load: 8,
        pace: 0.7,
        hardiness: 0,
        warmth: [0.6, 0.3],
        damp: [0.6, 0.35],
        about: "Great heaps of watery food, slow to come",
    }),
    maize: crop({
        id: "maize",
        name: "Maize",
        era: 3,
        resource: "maize",
        load: 7,
        pace: 0.8,
        hardiness: 0,
        warmth: [0.75, 0.25],
        damp: [0.6, 0.3],
        about: "Heavy harvests where it is warm and wet",
    }),
    rice: crop({
        id: "rice",
        name: "Rice",
        era: 3,
        resource: "rice",
        load: 5,
        pace: 0.9,
        hardiness: 0,
        warmth: [0.65, 0.3],
        damp: [0.85, 0.25],
        about: "The most filling grain of all, for wet country",
    }),
};

export const CROP_KINDS = Object.keys(CROPS) as CropKind[];

/** Crops whose harvest a mill can grind. */
export const GRAINS: Resource[] = ["grain", "barley", "maize", "rice"];

/** How well ground suits a crop, as a share of its usual yield. */
export function suitability(kind: CropKind, warmth: number, damp: number): number {
    const { warmth: likes, damp: drinks } = CROPS[kind];
    const off = Math.hypot((warmth - likes[0]) / likes[1], (damp - drinks[0]) / drinks[1]);

    return Math.max(0.5, Math.min(1.3, 1.42 - off * 0.42));
}
