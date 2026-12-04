import { describe, expect, test } from "bun:test";
import { ROCK_LINE } from "../src/world/land";
import { smooth } from "../src/world/math";
import { plantingAt } from "../src/world/vegetation";
import { waterAt } from "../src/world/water";
import { TILE, WorldGen, type Fields } from "../src/world/worldgen";

describe("vegetation", () => {
    test("nothing grows on water, ice or bare rock", () => {
        for (const seed of ["civ", "north", "k3j9"]) {
            const gen = new WorldGen(seed);
            const fields = {} as Fields;
            const probe = {} as Fields;
            let plants = 0;

            for (let row = -300; row < 300; row += 2) {
                for (let column = -300; column < 300; column += 2) {
                    const plant = plantingAt(gen, column, row, [], fields);

                    if (!plant) {
                        continue;
                    }

                    plants++;
                    gen.fields(plant.x / TILE, plant.y / TILE, probe);
                    expect(waterAt(gen, probe, { shore: 0, depth: 0 })).toBe(false);
                    expect(probe.elevation).toBeLessThanOrEqual(ROCK_LINE);
                }
            }

            expect(plants).toBeGreaterThan(1000);
        }
    });
});

describe("exponential smoothing", () => {
    test("gives the same result however the time is sliced", () => {
        const once = smooth(0, 100, 5, 0.5);
        let sliced = 0;

        for (let i = 0; i < 50; i++) {
            sliced = smooth(sliced, 100, 5, 0.01);
        }

        expect(sliced).toBeCloseTo(once, 8);
    });
});
