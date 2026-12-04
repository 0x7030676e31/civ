import { BUILDING_SPRITES, PROP_SPRITES } from "../../content/sprites/buildings";
import { BUILDING_RULES, FLOORS, ROADS, type Category, type Surface } from "../../game/resources";
import type { SpriteDef } from "../../content/sprites/types";
import type { Tool } from "../../render/buildTool";

export type BuildCategory = "paths" | "floors" | Category;

export const CATEGORIES: { id: BuildCategory; label: string; hint: string }[] = [
    { id: "paths", label: "Roads", hint: "Better roads are walked faster and last longer" },
    { id: "floors", label: "Floors", hint: "Better foundations improve the buildings that stand on them" },
    { id: "homes", label: "Homes", hint: "Beds. Spare ones draw newcomers" },
    { id: "food", label: "Food", hint: "Growing and keeping food" },
    { id: "craft", label: "Works", hint: "Stores, tools and labour" },
    { id: "order", label: "Order", hint: "What calms chaos, and what harvests it" },
    { id: "decor", label: "Street", hint: "Things that stand on roads and floors" },
];

const SPRITES = [...BUILDING_SPRITES, ...PROP_SPRITES];

export const BUILDABLE: SpriteDef[] = Object.keys(BUILDING_RULES).map((id) =>
    SPRITES.find((sprite) => sprite.id === id)!,
);

/** Something that can be picked from the build panel. */
export interface Entry {
    id: string;
    name: string;
    era: number;
    tool: Tool;
    surface?: Surface;
}

export function entriesOf(category: BuildCategory): Entry[] {
    if (category === "paths" || category === "floors") {
        return (category === "paths" ? ROADS : FLOORS).map((surface) => ({
            id: surface.id,
            name: surface.name,
            era: surface.era,
            tool: { kind: surface.kind === "road" ? "road" : "foundation", tier: surface.tier },
            surface,
        }));
    }

    return BUILDABLE.filter((sprite) => BUILDING_RULES[sprite.id]!.category === category)
        .map((sprite) => ({
            id: sprite.id,
            name: sprite.name,
            era: BUILDING_RULES[sprite.id]!.era,
            tool: { kind: "build" as const, type: sprite.id },
        }))
        .sort((a, b) => a.era - b.era);
}

export function isTool(a: Tool, b: Tool): boolean {
    return (
        a.kind === b.kind &&
        (a.kind !== "build" || a.type === (b as typeof a).type) &&
        (!("tier" in a) || a.tier === (b as typeof a).tier)
    );
}
