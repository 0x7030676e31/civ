import { describe, expect, test } from "bun:test";
import { DAY_SECONDS } from "../src/atmosphere/sky";
import { LEVELS, levelOf, progressOf } from "../src/balance/levels";
import { fighterOf } from "../src/settlement/combat";
import { World } from "../src/settlement/world";

describe("profession levels", () => {
    test("levels come from work done, and the age holds them back", () => {
        expect(levelOf(0, 3)).toBe(1);
        expect(levelOf(LEVELS.reach[1]!, 3)).toBe(2);
        expect(levelOf(100000, 3)).toBe(3);
        expect(levelOf(100000, LEVELS.cap(3))).toBe(7);
        expect(LEVELS.cap(1)).toBe(3);
        expect(progressOf(LEVELS.reach[1]! / 2, 3)).toBeCloseTo(0.5, 1);
        expect(progressOf(100000, 3)).toBe(1);
    });

    test("working teaches, and changing trade starts over", () => {
        const world = new World("civ");
        const cutter = world.villagers.find((villager) => villager.job === "woodcutter")!;

        for (let t = 0; t < DAY_SECONDS * 2; t += 0.2) {
            world.update(0.2);
        }

        expect(cutter.experience).toBeGreaterThan(100);

        cutter.assign("forager");
        expect(cutter.experience).toBe(0);
        expect(cutter.level).toBe(1);
    });

    test("it is kept in a save", () => {
        const world = new World("civ");

        world.villagers[0]!.experience = 900;

        const again = new World(world.seed, world.save());

        expect(again.villagers[0]!.experience).toBe(900);
    });

    test("the least practised are moved out of a trade first", () => {
        const world = new World("civ");

        world.villagers
            .filter((villager) => villager.job === "idle")
            .forEach((villager) => villager.assign("woodcutter"));
        const all = world.villagers.filter((villager) => villager.job === "woodcutter");

        expect(all.length).toBeGreaterThan(1);
        all.forEach((villager, index) => (villager.experience = 1000 - index * 100));
        const least = all.at(-1)!;

        world.changeJob("woodcutter", -1);
        expect(least.job).toBe("idle");
    });

    test("the practised fight harder and last longer", () => {
        const novice = fighterOf(1, "warden", false, "beasts", 1);
        const master = fighterOf(1, "warden", false, "beasts", 5);

        expect(master.strike).toBeGreaterThan(novice.strike);
        expect(master.max).toBeGreaterThan(novice.max);
    });
});
