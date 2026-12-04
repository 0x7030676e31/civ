import { beforeAll, describe, expect, test } from "bun:test";
import { findPath, standingTrees, walkCost } from "../src/settlement/navigation";
import { footprintAt } from "../src/settlement/settlement";
import { tileOf, type Tile } from "../src/settlement/tiles";
import { doorOf } from "../src/settlement/village";
import { World } from "../src/settlement/world";

let world: World;

beforeAll(() => {
    world = new World("civ");
});

/** The first tile around the village site that satisfies a condition. */
function search(accept: (tile: Tile) => boolean): Tile {
    for (let radius = 0; radius < 120; radius++) {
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

describe("starting village", () => {
    test("places every building and connects the doors by road", () => {
        const buildings = [...world.settlement.buildings.values()];

        expect(buildings.length).toBe(17);

        const homes = buildings.filter((building) => building.type === "cottage");

        for (const home of homes) {
            const door = doorOf(home);

            expect(world.settlement.hasRoad(door.tx, door.ty)).toBe(true);
        }
    });
});

describe("founding", () => {
    test("finds room for the whole village even on awkward seeds", () => {
        expect(new World("27g0x").settlement.buildings.size).toBe(17);
    });
});

describe("grid rules", () => {
    test("buildings cannot overlap each other or stand on water", () => {
        const [first] = world.settlement.buildings.values();

        expect(world.settlement.build("cottage", first!)).toBeNull();

        const water = search((tile) => world.terrain.at(tile.tx, tile.ty).water);

        expect(world.settlement.build("lantern", footprintAt("lantern", water))).toBeNull();
        expect(world.settlement.pave([water])).toBe(0);
    });

    test("laying a road fells the trees on its tile, and removing it leaves the ground clear", () => {
        const wooded = search(
            (tile) =>
                world.settlement.canPave(tile.tx, tile.ty) &&
                !world.settlement.hasRoad(tile.tx, tile.ty) &&
                standingTrees(world.settlement, tile.tx, tile.ty) > 0,
        );

        expect(world.settlement.pave([wooded])).toBe(1);
        expect(standingTrees(world.settlement, wooded.tx, wooded.ty)).toBe(0);
        expect(world.settlement.demolish(wooded.tx, wooded.ty)).toBe(true);
        expect(standingTrees(world.settlement, wooded.tx, wooded.ty)).toBe(0);
    });

    test("large animals stay out of dense forest, which only slows everyone else", () => {
        const deep = search((tile) => {
            const large = walkCost(world.settlement, "large")(tile.tx, tile.ty);
            const small = walkCost(world.settlement, "small")(tile.tx, tile.ty);

            return large === Infinity && small !== Infinity;
        });

        expect(walkCost(world.settlement, "small")(deep.tx, deep.ty)).toBeGreaterThanOrEqual(1);
    });

    test("paths never cut a blocked corner", () => {
        const wall = new Set(["1,0"]);
        const path = findPath({ tx: 0, ty: 0 }, { tx: 1, ty: 1 }, (tx, ty) =>
            wall.has(`${tx},${ty}`) ? Infinity : 1,
        );

        expect(path).toEqual([
            { tx: 0, ty: 1 },
            { tx: 1, ty: 1 },
        ]);
    });
});

describe("life", () => {
    test("nobody ever walks onto water, cliffs or buildings, and people do get to work", () => {
        const worked = new Set<string>();
        const trespass: string[] = [];

        for (let step = 0; step < 4000; step++) {
            world.update(0.05);

            for (const villager of world.villagers) {
                if (villager.working) {
                    worked.add(villager.role);
                }
            }

            for (const { walker } of [...world.villagers, ...world.creatures]) {
                const { tx, ty } = tileOf(walker.x, walker.y);
                const terrain = world.terrain.at(tx, ty);

                if (terrain.water || terrain.steep || world.settlement.buildingAt(tx, ty)) {
                    trespass.push(`${tx},${ty}`);
                }
            }

            for (const fish of world.fish) {
                expect(world.terrain.isOpenWater(fish.x, fish.y) || fish.leap !== null).toBe(true);
            }
        }

        expect(trespass).toEqual([]);
        expect(worked.size).toBeGreaterThanOrEqual(5);
    });
});
