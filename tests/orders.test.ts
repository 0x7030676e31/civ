import { beforeAll, describe, expect, test } from "bun:test";
import { Sky } from "../src/atmosphere/sky";
import { ERAS } from "../src/game/eras";
import { standingTrees } from "../src/settlement/navigation";
import { footprintAt } from "../src/settlement/settlement";
import { tileCenter, tileKey, type Tile } from "../src/settlement/tiles";
import { World } from "../src/settlement/world";

/** A village with plenty in store and nothing going wrong. */
function village(): World {
    const world = new World("civ");

    Object.assign(world.stock, { wood: 500, stone: 500, grain: 2000 });

    return world;
}

/** The nearest tile around the village that satisfies a condition. */
function search(world: World, accept: (tile: Tile) => boolean): Tile {
    for (let radius = 6; radius < 90; radius++) {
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

function pass(world: World, seconds: number, step = 0.1) {
    for (let i = 0; i < seconds / step; i++) {
        world.update(step);
    }
}

const wooded = (world: World) =>
    search(
        world,
        (tile) =>
            world.settlement.canPave(tile.tx, tile.ty) &&
            !world.settlement.isPaved(tile.tx, tile.ty) &&
            standingTrees(world.settlement, tile.tx, tile.ty) > 0,
    );

describe("ordered work", () => {
    let world: World;
    let tile: Tile;

    beforeAll(() => {
        world = village();
        tile = wooded(world);
    });

    test("an ordered road leaves the trees standing", () => {
        expect(world.order("road", [tile], 1)).toBe(1);
        expect(standingTrees(world.settlement, tile.tx, tile.ty)).toBeGreaterThan(0);
        expect(world.settlement.hasRoad(tile.tx, tile.ty)).toBe(false);
        expect(world.settlement.isReady(tileKey(tile.tx, tile.ty))).toBe(false);
    });

    test("without a woodcutter it stays that way", () => {
        for (const villager of world.villagers) {
            if (villager.job === "woodcutter") {
                villager.assign("idle");
            }
        }

        pass(world, 60);
        expect(world.settlement.hasRoad(tile.tx, tile.ty)).toBe(false);
    });

    test("woodcutters fell what is in the way and builders then lay it", () => {
        world.changeJob("woodcutter", 1);
        world.changeJob("woodcutter", 1);
        pass(world, 600);
        expect(standingTrees(world.settlement, tile.tx, tile.ty)).toBe(0);
        expect(world.settlement.hasRoad(tile.tx, tile.ty)).toBe(true);
        expect(world.settlement.plans.size).toBe(0);
    });

    test("a building in the woods waits to be cleared before it is built", () => {
        const fresh = village();
        const spot = search(
            fresh,
            (at) =>
                fresh.settlement.canBuild(footprintAt("hide-tent", at), "hide-tent") &&
                fresh.settlement.obstructions(footprintAt("hide-tent", at)).length > 1,
        );
        const tent = fresh.place("hide-tent", footprintAt("hide-tent", spot))!;

        expect(tent.site!.blocked).toBe(true);
        expect(fresh.settlement.hasFoundation(tent.tx, tent.ty)).toBe(false);
        pass(fresh, 900);
        expect(tent.site).toBeUndefined();
        expect(fresh.settlement.hasFoundation(tent.tx, tent.ty)).toBe(true);
    });

    test("surviving a save, orders are still there", () => {
        const fresh = village();
        const at = wooded(fresh);

        fresh.order("road", [at], 1);

        const again = new World(fresh.seed, fresh.save());

        expect(again.settlement.plans.size).toBe(1);
        expect(again.settlement.orders.size).toBe(fresh.settlement.orders.size);
    });
});

describe("eras and grades", () => {
    test("later things are locked until their era is reached", () => {
        const world = village();
        const spot = search(world, (at) =>
            world.settlement.canBuild(footprintAt("round-hut", at), "round-hut"),
        );

        expect(world.place("round-hut", footprintAt("round-hut", spot))).toBeNull();
        expect(world.advance()).toBe(false);
        world.era = 2;
        expect(world.place("round-hut", footprintAt("round-hut", spot))).not.toBeNull();
    });

    test("advancing spends the knowledge once everything asked for is there", () => {
        const world = village();
        const needs = ERAS[1]!.needs!;

        Object.assign(world.stock, { grain: 100, berries: 100 });
        world.stock.knowledge = needs.knowledge + 100;
        world.artifacts = needs.artifacts;

        while (world.villagers.length < needs.people) {
            world.arrive();
        }

        for (const type of ["hide-tent", "totem", needs.monument]) {
            const spot = search(world, (at) => world.settlement.canBuild(footprintAt(type, at), type));

            world.settlement.build(type, footprintAt(type, spot));
        }

        expect(world.canAdvance).toBe(false);
        expect(world.research("axes")).toBe(true);
        expect(world.research("baskets")).toBe(true);
        world.stock.knowledge = needs.knowledge + 5;
        // Without Flux to offer, the age will not open.
        world.stock.flux = needs.flux - 1;
        expect(world.canAdvance).toBe(false);
        world.stock.flux = needs.flux + 2;
        expect(world.canAdvance).toBe(true);
        expect(world.advance()).toBe(true);
        expect(world.era).toBe(2);
        expect(Math.round(world.stock.knowledge)).toBe(5);
        expect(world.stock.flux).toBe(2);
        expect(world.artifacts).toBe(needs.artifacts);
    });

    test("better floors under a home add beds", () => {
        const world = village();
        const [tent] = world.settlement.finished("hide-tent");
        const before = world.settlement.bedsIn(tent!);
        const tiles = Array.from({ length: tent!.width * tent!.height }, (_, i) => ({
            tx: tent!.tx + (i % tent!.width),
            ty: tent!.ty + Math.floor(i / tent!.width),
        }));

        world.settlement.lay(tiles, 3);
        expect(world.settlement.bedsIn(tent!)).toBe(before + 2);
    });

    test("grades survive a save", () => {
        const world = village();
        const [key] = world.settlement.roads.keys();

        world.settlement.roads.set(key!, 3);
        expect(new World(world.seed, world.save()).settlement.roads.get(key!)).toBe(3);
    });
});

describe("removal and the way out", () => {
    test("a standing building is only taken down by builders", () => {
        const world = village();
        const [tent] = world.settlement.finished("hide-tent");
        const wood = world.stock.wood;

        expect(world.demolish(tent!.tx, tent!.ty)).toBe(true);
        expect(world.settlement.buildings.has(tent!.id)).toBe(true);
        expect(world.settlement.bedsIn(tent!)).toBe(0);
        pass(world, 400);
        expect(world.settlement.buildings.has(tent!.id)).toBe(false);
        expect(world.stock.wood).toBeGreaterThanOrEqual(wood);
    });

    test("a removal can be called off", () => {
        const world = village();
        const [tent] = world.settlement.finished("hide-tent");

        world.demolish(tent!.tx, tent!.ty);
        expect(world.keep(tent!.tx, tent!.ty)).toBe(true);
        expect(tent!.razing).toBeUndefined();
    });

    test("nobody stays stuck inside something built over them", () => {
        const world = village();
        const villager = world.villagers[0]!;
        const spot = search(world, (at) => world.settlement.canBuild(footprintAt("cottage", at), "cottage"));
        const centre = tileCenter(spot.tx, spot.ty);

        villager.drop();
        villager.walker.x = centre.x;
        villager.walker.y = centre.y;
        world.settlement.build("cottage", footprintAt("cottage", spot));
        pass(world, 10);

        const { tx, ty } = villager.walker.tile;

        expect(world.settlement.obstacleAt(tx, ty)).toBeUndefined();
    });

    test("no tree is left standing across a diagonal road", () => {
        const world = village();
        const start = search(
            world,
            (at) =>
                [0, 1, 2, 3].every((step) => world.settlement.canPave(at.tx + step, at.ty + step)) &&
                standingTrees(world.settlement, at.tx + 1, at.ty + 1) > 0,
        );
        const road = [0, 1, 2, 3].map((step) => ({ tx: start.tx + step, ty: start.ty + step }));

        world.settlement.pave(road);

        // The middle of each diagonal stretch is free of trunks and crowns.
        for (let step = 0; step < 3; step++) {
            const x = (start.tx + step + 1) * 16;
            const y = (start.ty + step + 1) * 16;
            const across = [-2, -1, 0, 1].flatMap((dx) =>
                [-1, 0, 1, 2].flatMap(
                    (dy) => world.terrain.at(start.tx + step + 1 + dx, start.ty + step + 1 + dy).plants,
                ),
            );

            for (const plant of across) {
                if (!world.settlement.isRemoved(plant)) {
                    expect(Math.hypot(plant.x - x, plant.y - y)).toBeGreaterThan(4);
                }
            }
        }
    });
});

describe("seasons", () => {
    test("summer days are longer than winter days", () => {
        const lit = (season: "summer" | "winter") => {
            const sky = new Sky(1);

            return Array.from({ length: 96 }, (_, quarter) => {
                sky.hour = quarter / 4;
                sky.update(0, season);

                return sky.sunlight > 0.5 ? 1 : 0;
            }).reduce<number>((sum, value) => sum + value, 0);
        };

        expect(lit("summer")).toBeGreaterThan(lit("winter") + 24);
    });
});
