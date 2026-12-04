import type { World } from "../settlement/world";
import { TILE } from "../world/worldgen";
import type { Light } from "./effects/lighting";
import { getSpriteDef } from "./sprites";

const REACH = 120;

/** The lamps, fires and windows currently near the view. */
export function buildingLights(
    world: World,
    view: { left: number; top: number; width: number; height: number },
): Light[] {
    const lights: Light[] = [];

    for (const building of world.settlement.buildings.values()) {
        const x = (building.tx + building.width / 2) * TILE;
        const footY = (building.ty + building.height) * TILE - 2;

        if (
            x < view.left - REACH ||
            x > view.left + view.width + REACH ||
            footY < view.top - REACH ||
            footY > view.top + view.height + REACH
        ) {
            continue;
        }

        for (const source of getSpriteDef(building.type).lights ?? []) {
            lights.push({
                x: x + source.x,
                y: footY - source.up,
                radius: source.radius,
                color: source.color,
                flicker: source.flicker ?? 0,
            });
        }
    }

    return lights;
}
