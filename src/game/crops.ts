import type { Resource } from "./resources";

export type CropKind = "wheat" | "turnip" | "barley" | "maize";

export interface Crop {
    id: CropKind;
    name: string;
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

export const CROPS: Record<CropKind, Crop> = {
    wheat: {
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
    },
    turnip: {
        id: "turnip",
        name: "Turnips",
        era: 2,
        resource: "roots",
        load: 4,
        pace: 0.85,
        hardiness: 0.35,
        warmth: [0.35, 0.3],
        damp: [0.55, 0.35],
        about: "Slow, but keeps growing a little through winter",
    },
    barley: {
        id: "barley",
        name: "Barley",
        era: 2,
        resource: "grain",
        load: 4,
        pace: 1.15,
        hardiness: 0,
        warmth: [0.33, 0.35],
        damp: [0.3, 0.35],
        about: "Quick, and content with cold or dry ground",
    },
    maize: {
        id: "maize",
        name: "Maize",
        era: 3,
        resource: "grain",
        load: 7,
        pace: 0.75,
        hardiness: 0,
        warmth: [0.75, 0.25],
        damp: [0.6, 0.3],
        about: "Heavy harvests where it is warm and wet",
    },
};

/** How well ground suits a crop, as a share of its usual yield. */
export function suitability(kind: CropKind, warmth: number, damp: number): number {
    const crop = CROPS[kind];
    const off = Math.hypot((warmth - crop.warmth[0]) / crop.warmth[1], (damp - crop.damp[0]) / crop.damp[1]);

    return Math.max(0.5, Math.min(1.3, 1.42 - off * 0.42));
}
