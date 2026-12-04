import { describe, expect, test } from "bun:test";
import { bandAt } from "../src/chaos/bands";
import { DILEMMAS } from "../src/chaos/events";
import { pressureOn } from "../src/chaos/pressure";
import { footprintAt } from "../src/settlement/settlement";
import { World } from "../src/settlement/world";

const DAY = 300;

function pass(world: World, seconds: number, step = 0.1) {
    for (let i = 0; i < seconds / step; i++) {
        world.update(step);
    }
}

/** A finished building somewhere free near the camp. */
function raise(world: World, type: string) {
    for (let radius = 3; radius < 40; radius++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const area = footprintAt(type, { tx: world.site.tx + dx, ty: world.site.ty - radius });
            const building = world.settlement.build(type, area);

            if (building) {
                return building;
            }
        }
    }

    throw new Error(`no room for a ${type}`);
}

describe("the chaos meter", () => {
    test("a new camp starts in Flow", () => {
        const world = new World("civ");

        expect(world.chaos.band.id).toBe("flow");
        expect(bandAt(10).id).toBe("stagnation");
        expect(bandAt(70).id).toBe("turmoil");
        expect(bandAt(99).id).toBe("collapse");
    });

    test("growth pushes it up and calming buildings pull it down", () => {
        const world = new World("civ");
        const before = pressureOn(world).target;

        for (let i = 0; i < 4; i++) {
            raise(world, "hide-tent");
        }

        const grown = pressureOn(world).target;

        raise(world, "shrine");
        raise(world, "shrine");

        expect(grown).toBeGreaterThan(before);
        expect(pressureOn(world).target).toBeLessThan(grown);
    });

    test("Flow teaches, stagnation does not", () => {
        const world = new World("civ");

        pass(world, 30);
        expect(world.stock.knowledge).toBeGreaterThan(0);
        expect(bandAt(5).insight).toBe(0);
    });
});

describe("events", () => {
    test("nothing happens during the grace period, however wild things are", () => {
        const world = new World("civ");

        for (let i = 0; i < 40; i++) {
            world.chaos.stir(100);
            pass(world, 20, 0.5);
        }

        expect(world.chaos.pending).toBeNull();
        expect(world.chaos.burning.length).toBe(0);
        expect(world.villagers.length).toBe(8);
    });

    test("a choice waits for an answer, and cannot be bought without the means", () => {
        const world = new World("civ");
        const meeting = DILEMMAS.find((entry) => entry.id === "meeting")!;

        world.chaos.pending = meeting;
        Object.assign(world.stock, { berries: 0, grain: 0, fish: 0, meat: 0 });

        expect(world.chaos.answer(world, 0)).toBe(false);
        expect(world.chaos.answer(world, 2)).toBe(true);
        expect(world.chaos.pending).toBeNull();
        expect(world.stock.knowledge).toBe(10);
    });

    test("an untended fire takes the building; wardens put it out", () => {
        const left = new World("civ");
        const doomed = raise(left, "cottage");

        for (const villager of left.villagers) {
            villager.assign("forager");
        }

        left.sky.weatherMode = "clear";
        left.chaos.ignite(left, doomed);
        pass(left, 150);
        expect(left.settlement.buildings.has(doomed.id)).toBe(false);

        const tended = new World("civ");
        const saved = raise(tended, "cottage");

        for (const villager of tended.villagers) {
            villager.assign("warden");
        }

        tended.sky.weatherMode = "clear";
        tended.chaos.ignite(tended, saved);
        pass(tended, 90);
        expect(saved.fire).toBeUndefined();
        expect(tended.settlement.buildings.has(saved.id)).toBe(true);
    });

    test("a second injury before healing is fatal", () => {
        const world = new World("civ");
        const victim = world.villagers[0]!;

        world.injure(victim, "fell");
        expect(victim.hurt).toBeGreaterThan(0);
        expect(world.villagers.length).toBe(8);
        world.injure(victim, "fell again");
        expect(world.villagers.length).toBe(7);
    });

    test("injuries heal with rest", () => {
        const world = new World("civ");

        world.injure(world.villagers[0]!, "fell");
        pass(world, DAY + 5, 0.5);
        expect(world.villagers[0]!.hurt).toBe(0);
    });

    test("chaos survives saving and loading", () => {
        const world = new World("civ");

        world.chaos.stir(20);
        world.chaos.pending = DILEMMAS[0]!;
        pass(world, 5);

        const data = JSON.parse(JSON.stringify(world.save()));
        const loaded = new World(data.seed, data);

        expect(loaded.chaos.level).toBeCloseTo(world.chaos.level, 6);
        expect(loaded.chaos.clock).toBeCloseTo(world.chaos.clock, 6);
        expect(loaded.chaos.pending?.id).toBe(DILEMMAS[0]!.id);
    });
});
