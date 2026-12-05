import { describe, expect, test } from "bun:test";
import { pressureOn } from "../src/chaos/pressure";
import { seatsAbout } from "../src/settlement/evening";
import { footprintAt } from "../src/settlement/settlement";
import { World } from "../src/settlement/world";

const SEEDS = ["civ", "ember", "27g0x", "reed", "moss"];

function pass(world: World, seconds: number, step = 0.2) {
    for (let i = 0; i < seconds / step; i++) {
        world.update(step);
    }
}

describe("the founding camp", () => {
    test("has everything about its hearth, every door on a path and no road leading far off", () => {
        for (const seed of SEEDS) {
            const world = new World(seed);
            const { settlement, site } = world;
            const count = (type: string) => settlement.finished(type).length;

            expect(
                ["campfire", "storehouse", "woodpile", "hide-tent", "crop-plot", "log-seat", "lantern"].map(
                    count,
                ),
            ).toEqual([1, 1, 1, 3, 2, 3, 2]);

            for (const building of settlement.buildings.values()) {
                expect(settlement.isConnected(building)).toBe(true);
            }

            for (const key of settlement.roads.keys()) {
                const tx = (key % (1 << 21)) - (1 << 20);
                const ty = Math.floor(key / (1 << 21)) - (1 << 20);

                expect(Math.hypot(tx - site.tx, ty - site.ty)).toBeLessThan(16);
            }
        }
    });

    test("benches and pots add nothing to the weight of chaos", () => {
        const world = new World("civ");
        const before = pressureOn(world).target;
        const [seat] = world.settlement.finished("log-seat");

        for (let radius = 6; radius < 20; radius++) {
            const area = footprintAt("cook-pot", { tx: world.site.tx + radius, ty: world.site.ty + 2 });

            if (world.settlement.build("cook-pot", area)) {
                break;
            }
        }

        expect(pressureOn(world).target).toBeCloseTo(before, 5);
        world.settlement.demolish(seat!.tx, seat!.ty);
        expect(pressureOn(world).target).toBeCloseTo(before, 5);
    });

    test("people sit by the fire after dark and then go to bed", () => {
        const world = new World("civ");

        const hour = (to: number) => {
            while (Math.abs(world.sky.hour - to) > 0.1) {
                world.update(0.2);
            }
        };

        expect(seatsAbout(world).length).toBeGreaterThanOrEqual(world.villagers.length);
        hour(21.5);
        expect(world.villagers.filter((villager) => villager.sitting).length).toBeGreaterThan(3);
        hour(23.5);
        pass(world, 5);
        expect(world.villagers.filter((villager) => villager.sitting).length).toBe(0);
    });
});
