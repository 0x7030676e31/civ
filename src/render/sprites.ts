import { BUILDING_SPRITES, PROP_SPRITES } from "../content/sprites/buildings";
import { ANIMAL_SPRITES, UNIT_SPRITES } from "../content/sprites/creatures";
import { ICON_SPRITES } from "../content/sprites/icons";
import type { SpriteDef } from "../content/sprites/types";
import type { KeyGrid } from "./pixels";

export const SPRITE_DEFS: SpriteDef[] = [
    ...BUILDING_SPRITES,
    ...PROP_SPRITES,
    ...UNIT_SPRITES,
    ...ANIMAL_SPRITES,
    ...ICON_SPRITES,
];

const definitions = new Map(SPRITE_DEFS.map((definition) => [definition.id, definition]));

const cache = new Map<string, Record<string, KeyGrid[]>>();

export function getSpriteDef(id: string): SpriteDef {
    const definition = definitions.get(id);

    if (!definition) {
        throw new Error(`Unknown sprite "${id}"`);
    }

    return definition;
}

/** All animations of a sprite, built on first use and cached. */
export function getAnimations(id: string, variant?: string): Record<string, KeyGrid[]> {
    const key = `${id}:${variant ?? ""}`;
    let animations = cache.get(key);

    if (!animations) {
        animations = getSpriteDef(id).build(variant);
        cache.set(key, animations);
    }

    return animations;
}
