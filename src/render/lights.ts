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

    for (const building of world.chaos.burning) {
        if (building.fire) {
            lights.push({
                x: (building.tx + building.width / 2) * TILE,
                y: (building.ty + building.height) * TILE - 18,
                radius: 40 + building.fire.strength * 50,
                color: 0xff8a3c,
                flicker: 1.6,
            });
        }
    }

    const glow: Record<string, number> = {
        leak: 0xe86ad8,
        embers: 0xff8a3c,
        whispers: 0x9fd0ff,
        blight: 0x8a8090,
    };

    for (const outbreak of world.chaos.outbreaks.active) {
        lights.push({
            x: (outbreak.tx + 0.5) * TILE,
            y: (outbreak.ty + 0.5) * TILE,
            radius: 30 + outbreak.strength * 60,
            color: glow[outbreak.kind]!,
            flicker: 1,
        });
    }

    // After dark the eyes of marked beasts are the first thing seen.
    for (const { walker } of world.wildlife.beasts) {
        lights.push({
            x: walker.x + (walker.flipX ? -9 : 9),
            y: walker.y - 11,
            radius: 9,
            color: 0xff4ab0,
            flicker: 0,
        });
    }

    return lights;
}
