import { describe, expect, test } from "bun:test";
import { DISTRICTS, SERVING } from "../src/balance/districts";
import { calmOf, radiusOf, strengthAt } from "../src/settlement/districts";
import { footprintAt, type Building } from "../src/settlement/settlement";
import { World } from "../src/settlement/world";

/** A finished building on the nearest free ground to a tile. */
function put(world: World, type: string, tx: number, ty: number): Building {
    for (let radius = 0; radius < 30; radius++) {
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) {
                    continue;
                }

                const area = footprintAt(type, { tx: tx + dx, ty: ty + dy });
                const building = world.settlement.build(type, area);

                if (building) {
                    return building;
                }
            }
        }
    }

    throw new Error(`no room for a ${type} near ${tx},${ty}`);
}

describe("buildings that serve the places about them", () => {
    test("a service reaches as far as its radius, widened by level, Flux and what is known", () => {
        const world = new World("civ");
        const lamp = put(world, "lantern", world.site.tx + 6, world.site.ty - 6);
        const base = radiusOf(world, lamp);

        expect(base).toBe(SERVING.lantern!.radius);

        lamp.level = 3;
        expect(radiusOf(world, lamp)).toBeCloseTo(base * (1 + 2 * DISTRICTS.perLevel), 5);

        lamp.infused = true;
        expect(radiusOf(world, lamp)).toBeGreaterThan(base * (1 + 2 * DISTRICTS.perLevel));
    });

    test("what is far away is not served", () => {
        const world = new World("civ");
        const near = put(world, "smithy", world.site.tx + 5, world.site.ty - 8);
        const at = { tx: world.site.tx, ty: world.site.ty };

        expect(strengthAt(world, "smithy", at, 1)).toBeGreaterThan(0);
        near.tx += 80;
        expect(strengthAt(world, "smithy", at, 1)).toBe(0);
    });

    test("a lantern among the buildings is worth more than one out in the wild", () => {
        const world = new World("civ");
        const lamp = put(world, "lantern", world.site.tx + 4, world.site.ty - 5);
        const among = calmOf(world, lamp);

        lamp.tx += 90;
        expect(calmOf(world, lamp)).toBeLessThan(among);
        expect(calmOf(world, lamp)).toBeGreaterThanOrEqual(DISTRICTS.floor);
    });

    test("a building can be widened level by level, an age at a time, and for materials", () => {
        const world = new World("civ");
        const lamp = put(world, "lantern", world.site.tx + 6, world.site.ty - 6);

        world.stock.wood = 500;
        world.stock.stone = 500;
        expect(world.widenBlock(lamp)).toContain("era");

        world.era = 2;
        expect(world.widenBlock(lamp)).toBeNull();
        expect(world.upgrade(lamp.id)).toBe(true);
        expect(lamp.site?.upgrade).toBe(true);

        lamp.site = undefined;
        lamp.level = 3;
        expect(world.widenBlock(lamp)).toContain("as far");
    });
});
