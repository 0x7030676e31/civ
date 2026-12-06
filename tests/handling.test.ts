import { describe, expect, test } from "bun:test";
import { getAnimations } from "../src/render/sprites";
import { isOpen } from "../src/settlement/settlement";
import { LIES } from "../src/settlement/wildlife";
import { standBy } from "../src/settlement/work";
import { World } from "../src/settlement/world";
import { loadWorld } from "../src/settlement/current";

describe("sprung pines", () => {
    test("can be ordered down with the clear tool and the order called off", () => {
        const world = new World("civ");
        const tile = { tx: world.site.tx + 6, ty: world.site.ty + 6 };

        world.beasts.growths.push({ kind: "pine", ...tile, left: 2, until: Infinity });

        expect(world.mark([tile])).toBeGreaterThan(0);
        expect(world.isMarked(tile)).toBe(true);
        expect(loadWorld(world.save()).isMarked(tile)).toBe(true);

        world.unmark([tile]);

        expect(world.beasts.pineAt(tile)!.ordered).toBeUndefined();
    });

    test("come out whole once ordered", () => {
        const world = new World("civ");
        const tile = { tx: world.site.tx + 6, ty: world.site.ty + 6 };

        world.beasts.growths.push({ kind: "pine", ...tile, left: 2, until: Infinity });
        world.mark([tile]);
        world.beasts.gather(world, world.beasts.pineAt(tile)!);

        expect(world.beasts.pineAt(tile)).toBeUndefined();
    });
});

describe("open structures", () => {
    test("are walked up to from whichever side is nearest", () => {
        const world = new World("civ");
        const field = world.settlement.finished("crop-plot")[0]!;
        const middle = field.tx + 1;

        expect(isOpen(field.type)).toBe(true);

        const north = standBy(world, field, { tx: middle, ty: field.ty - 9 });
        const south = standBy(world, field, { tx: middle, ty: field.ty + field.height + 9 });

        expect(north.ty).toBeLessThan(south.ty);
    });

    test("buildings with a door are still entered by it", () => {
        const world = new World("civ");
        const store = world.settlement.finished("storehouse")[0]!;

        expect(isOpen(store.type)).toBe(false);
        expect(standBy(world, store, { tx: store.tx, ty: store.ty - 9 })).toEqual(standBy(world, store));
    });
});

describe("slain beasts", () => {
    test("leave a body, which turns to nothing in time and is saved until then", () => {
        const world = new World("civ");
        const beast = world.beasts.arrive(world, "oldoak")!;

        world.wildlife.slay(beast, world.elapsed);

        expect(world.wildlife.beasts).not.toContain(beast);
        expect(world.wildlife.remains).toHaveLength(1);
        expect(loadWorld(world.save()).wildlife.remains).toHaveLength(1);

        world.wildlife.pass(world.elapsed + LIES.body + LIES.bones + 1, 0, 0);

        expect(world.wildlife.remains).toHaveLength(0);
    });

    test("have a picture for every kind that can be slain", () => {
        for (const species of ["deer", "boar", "wolf", "hare", "mammoth", "sheep"]) {
            const frames = getAnimations(species, "marked");

            expect(frames.dead).toHaveLength(1);
            expect(frames.bones).toHaveLength(1);
        }
    });
});
