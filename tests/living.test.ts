import { describe, expect, test } from "bun:test";
import { suitability } from "../src/game/crops";
import { FOOD_VALUE } from "../src/game/resources";
import { CAMP_PILE, STORE_LEVELS } from "../src/game/storage";
import { standingTrees } from "../src/settlement/navigation";
import { footprintAt } from "../src/settlement/settlement";
import { tileKey, type Tile } from "../src/settlement/tiles";
import { World } from "../src/settlement/world";

const DAY = 300;

function pass(world: World, seconds: number, step = 0.1) {
    for (let i = 0; i < seconds / step; i++) {
        world.update(step);
    }
}

function search(world: World, accept: (tile: Tile) => boolean): Tile {
    for (let radius = 4; radius < 90; radius++) {
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const tile = { tx: world.site.tx + dx, ty: world.site.ty + dy };

                if (accept(tile)) {
                    return tile;
                }
            }
        }
    }

    throw new Error("no such tile near the village");
}

describe("storage", () => {
    test("the founding camp has room for what it starts with", () => {
        const world = new World("civ");

        for (const resource of ["wood", "stone", "berries", "grain"] as const) {
            expect(world.capacity(resource)).toBeGreaterThanOrEqual(world.stock[resource]);
        }
    });

    test("each place in a storehouse holds what it is set to, and enlarging opens another", () => {
        const world = new World("civ");
        const [store] = world.settlement.finished("storehouse");

        expect(world.setSlot(store!.id, 0, "stone")).toBe(true);
        expect(store!.store!.goods).toEqual(["stone"]);
        expect(world.capacity("stone")).toBe(CAMP_PILE + STORE_LEVELS[0]!.capacity);
        expect(world.setSlot(store!.id, 1, "wood")).toBe(false);

        world.era = 2;
        Object.assign(world.stock, { wood: 200, stone: 100 });
        expect(world.upgrade(store!.id)).toBe(true);
        // It stays in use while the work goes on.
        expect(world.capacity("stone")).toBeGreaterThan(CAMP_PILE);
        pass(world, 200);
        expect(store!.store!.level).toBe(2);
        expect(world.setSlot(store!.id, 1, "stone")).toBe(true);
        // Two places with the same thing hold twice as much of it.
        expect(world.capacity("stone")).toBe(CAMP_PILE + STORE_LEVELS[1]!.capacity * 2);

        world.setSlot(store!.id, 0, null);
        expect(
            new World(world.seed, world.save()).settlement.finished("storehouse")[0]!.store!.goods[0],
        ).toBeNull();
    });

    test("what has no room spoils, but not during the grace period", () => {
        const world = new World("civ");

        world.stock.fish = 500;
        pass(world, 60);
        expect(world.stock.fish).toBeGreaterThan(400);
        world.elapsed = DAY * 8;
        pass(world, DAY, 0.5);
        expect(world.stock.fish).toBeLessThan(400);
    });
});

describe("fields", () => {
    test("each crop has country it likes", () => {
        expect(suitability("maize", 0.75, 0.6)).toBeGreaterThan(suitability("maize", 0.3, 0.3));
        expect(suitability("barley", 0.3, 0.3)).toBeGreaterThan(suitability("barley", 0.8, 0.7));
    });

    test("a crop only heard of must be fetched from where it grows wild", () => {
        const world = new World("civ");
        const [plot] = world.settlement.finished("crop-plot");

        expect(world.crops.turnip).toBe("revealed");
        expect(world.crops.maize).toBe("hidden");
        expect(world.patches.turnip).toBeDefined();
        expect(world.sow(plot!.id, "turnip")).toBe(false);
        expect(world.fetchSeeds("maize")).toBe(false);
        expect(world.fetchSeeds("turnip")).toBe(true);
        expect(world.fetchSeeds("turnip")).toBe(false);
        world.stock.grain = 2000;
        pass(world, DAY, 0.2);
        expect(world.crops.turnip).toBe("known");
        expect(world.sow(plot!.id, "turnip")).toBe(true);
        plot!.crop!.loads = 4;
        pass(world, 90);
        expect(
            world.stock.roots +
                world.villagers.reduce((sum, v) => sum + (v.load?.resource === "roots" ? 1 : 0), 0),
        ).toBeGreaterThan(0);
    });

    test("foods go different distances", () => {
        const world = new World("civ");

        Object.assign(world.stock, { berries: 0, grain: 0, meat: 10 });
        expect(world.food).toBeCloseTo(10 * FOOD_VALUE.meat!);
        world.loseFood(7.5);
        expect(world.stock.meat).toBeCloseTo(5);
    });
});

describe("room to build", () => {
    test("nothing can be put up far from everything else", () => {
        const world = new World("civ");
        const far = search(
            world,
            (tile) =>
                Math.hypot(tile.tx - world.site.tx, tile.ty - world.site.ty) > 34 &&
                world.settlement.canBuild(footprintAt("hide-tent", tile), "hide-tent"),
        );

        world.stock.wood = 100;
        expect(world.inReach(footprintAt("hide-tent", far))).toBe(false);
        expect(world.place("hide-tent", footprintAt("hide-tent", far))).toBeNull();
        expect(world.inReach(footprintAt("hide-tent", world.site))).toBe(true);
    });
});

describe("street items", () => {
    test("may stand beside a path, and fall down once it is gone", () => {
        const world = new World("civ");
        const spot = search(
            world,
            (tile) =>
                world.settlement.canBuildOn(tile.tx, tile.ty, "campfire") &&
                !world.settlement.hasPathBy(tile.tx, tile.ty) &&
                world.settlement.canPave(tile.tx + 1, tile.ty),
        );

        expect(world.settlement.build("lantern", footprintAt("lantern", spot))).toBeNull();
        world.settlement.pave([{ tx: spot.tx + 1, ty: spot.ty }]);

        const lantern = world.settlement.build("lantern", footprintAt("lantern", spot))!;
        const before = world.settlement.finished("lantern").length;

        expect(lantern).not.toBeNull();
        world.settlement.demolish(spot.tx + 1, spot.ty);
        pass(world, 10);
        expect(lantern.decay).toBeGreaterThan(0);
        expect(world.settlement.finished("lantern").length).toBe(before - 1);
        pass(world, DAY * 2.1, 0.5);
        expect(world.settlement.buildings.has(lantern.id)).toBe(false);
    });
});

describe("death among the animals", () => {
    test("a body holds meat, which hunters carry off until nothing is left", () => {
        const world = new World("civ");
        const deer = world.wildlife.summon("deer", { tx: world.site.tx + 8, ty: world.site.ty + 4 });

        deer.marked = false;
        world.wildlife.kill(deer, world.elapsed);
        expect(deer.carcass!.meat).toBe(10);
        expect(deer.alive).toBe(false);

        for (const villager of world.villagers) {
            villager.assign("hunter");
        }

        const meat = world.stock.meat;

        pass(world, 120);
        expect(deer.carcass).toBeNull();
        expect(world.stock.meat).toBeGreaterThan(meat);
    });

    test("old animals die, and bodies do not lie for ever", () => {
        const world = new World("civ");
        const hare = world.wildlife.summon("hare", { tx: world.site.tx + 8, ty: world.site.ty + 4 });

        hare.marked = false;
        hare.age = DAY * 100;
        pass(world, 1);
        expect(hare.carcass).not.toBeNull();

        for (const villager of world.villagers) {
            villager.assign("idle");
        }

        pass(world, DAY * 1.6, 0.5);
        expect(hare.carcass).toBeNull();
    });
});

describe("clearing", () => {
    test("a marking can be called off", () => {
        const world = new World("civ");
        const tile = search(world, (at) => standingTrees(world.settlement, at.tx, at.ty) > 0);

        world.mark([tile]);
        expect(world.settlement.marked.has(tileKey(tile.tx, tile.ty))).toBe(true);
        expect(world.settlement.unmark([tile])).toBe(1);
        expect(world.settlement.orders.size).toBe(0);
    });
});
