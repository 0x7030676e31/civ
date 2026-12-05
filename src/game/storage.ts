import { FOODS, type Cost, type Resource } from "./resources";

/** The most places any storehouse can come to have. */
export const MOST_SLOTS = 4;

/** Goods that need somewhere to be kept. Knowledge and Flux look after themselves. */
export const STORABLE: Resource[] = ["wood", "stone", ...FOODS];

export interface StoreLevel {
    level: number;
    name: string;
    era: number;
    /** How many kinds of goods it holds, and how much of each. */
    slots: number;
    capacity: number;
    /** What it takes to bring a storehouse up to this level. */
    cost: Cost;
}

export const STORE_LEVELS: StoreLevel[] = [
    { level: 1, name: "Storehouse", era: 1, slots: 1, capacity: 120, cost: { wood: 0, stone: 0 } },
    { level: 2, name: "Great storehouse", era: 2, slots: 2, capacity: 170, cost: { wood: 30, stone: 15 } },
    { level: 3, name: "Warehouse", era: 3, slots: 3, capacity: 230, cost: { wood: 45, stone: 40 } },
];

export function storeLevel(level: number): StoreLevel {
    return STORE_LEVELS[level - 1]!;
}

/** What can be heaped by the campfire, of each kind of goods. */
export const CAMP_PILE = 40;
/** Extra room for wood on a woodpile, and for harvests in a granary. */
export const WOODPILE_ROOM = 40;
export const GRANARY_ROOM = 50;
export const GRANARY_GOODS: Resource[] = ["grain", "roots", "barley", "pumpkin", "maize", "rice"];

/** Share of whatever is left lying outside that is lost in a day. */
export function spoilRate(resource: Resource): number {
    return FOODS.includes(resource) ? 0.4 : 0.15;
}
