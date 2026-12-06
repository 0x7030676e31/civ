import type { BreedId } from "../game/greatBeasts";
import { fluxHeld } from "../settlement/flux";
import type { Building } from "../settlement/settlement";
import type { World } from "../settlement/world";
import { TILE } from "../world/worldgen";
import { eyeOf } from "./beastEyes";
import type { Light } from "./effects/lighting";
import { pulseOf } from "./pulse";
import { getSpriteDef } from "./sprites";

const REACH = 120;

/** The light Flux gives off from a ward, a filled vessel or a building fed with it. */
function fluxLight(building: Building, held: Map<number, number>): Omit<Light, "x" | "y"> | null {
    if (building.site && !building.site.upgrade) {
        return null;
    }

    if (building.woken) {
        return { radius: 46, color: 0xff4ab0, flicker: 1 };
    }

    if (building.infused) {
        return { radius: 36, color: 0xe86ad8, flicker: 0.4 };
    }

    if (building.type === "ward-stone") {
        return building.dark ? null : { radius: 40, color: 0x9fe0ff, flicker: 0.2 };
    }

    const stored = held.get(building.id) ?? 0;

    return stored > 1 ? { radius: 12 + Math.min(34, stored), color: 0xe86ad8, flicker: 0.3 } : null;
}

/** The lamps, fires and windows currently near the view. */
/** The light the stags carry in their antlers. */
const GLOWS: Partial<Record<BreedId, { radius: number; color: number; flicker: number }>> = {
    burntip: { radius: 42, color: 0xffb04a, flicker: 1.2 },
    wisp: { radius: 46, color: 0x9fe8ee, flicker: 0.5 },
    lanternfruit: { radius: 38, color: 0xffa24a, flicker: 0.3 },
};

export function buildingLights(
    world: World,
    view: { left: number; top: number; width: number; height: number },
    lift: (x: number, y: number) => number,
): Light[] {
    const lights: Light[] = [];

    const held = fluxHeld(world);

    for (const building of world.settlement.buildings.values()) {
        const glowing = fluxLight(building, held);

        if (glowing) {
            lights.push({
                x: (building.tx + building.width / 2) * TILE,
                y: (building.ty + building.height) * TILE - 16,
                ...glowing,
            });
        }

        // Nothing half built is lit, and a lamp with no path to it has gone out.
        if (building.decay || (building.site && !building.site.upgrade)) {
            continue;
        }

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

        const { lights: front, sideLights } = getSpriteDef(building.type);
        const sideways = building.facing === "w" || building.facing === "e";
        // A building turned east is drawn as the mirror of one turned west.
        const mirror = building.facing === "e" ? -1 : 1;

        for (const source of (sideways ? (sideLights ?? front) : front) ?? []) {
            lights.push({
                x: x + source.x * mirror,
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
        timepocket: 0xd8e8ff,
        bloom: 0xffc97a,
        hollow: 0xc868d8,
        echo: 0x8fe0d8,
        silence: 0x6a6a80,
    };

    for (const outbreak of [...world.chaos.outbreaks.active, ...world.chaos.outbreaks.anchored]) {
        const x = (outbreak.tx + 0.5) * TILE;
        const y = (outbreak.ty + 0.5) * TILE;

        const { intensity, beat } = pulseOf(world, outbreak);

        lights.push({
            x,
            y: y - lift(x, y),
            radius: (30 + outbreak.strength * 60) * (0.85 + intensity * 0.15 + beat * 0.08 * intensity),
            color: glow[outbreak.kind]!,
            flicker: 0.25,
        });
    }

    // After dark the eyes of marked beasts are the first thing seen.
    for (const beast of world.wildlife.beasts) {
        const eye = eyeOf(beast, lift);

        if (eye) {
            lights.push({ ...eye, radius: 9, color: 0xff4ab0, flicker: 0 });
        }

        const glow = beast.breed && GLOWS[beast.breed];

        if (eye && glow) {
            // Antlers rise over and behind the eye.
            const back = beast.walker.flipX ? 1 : -1;

            lights.push({ x: eye.x + back * 4, y: eye.y - 14, ...glow });
        }
    }

    return lights;
}
