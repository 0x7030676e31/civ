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
                    expect(waterAt(probe, { shore: 0, depth: 0 })).toBe(false);
                    expect(probe.elevation).toBeLessThanOrEqual(ROCK_LINE);
                }
            }

            expect(plants).toBeGreaterThan(1000);
        }
    });
});

describe("world generation", () => {
    test("gives the same land whatever order it is looked at in", () => {
        const forwards = new WorldGen("civ");
        const backwards = new WorldGen("civ");
        const spots = Array.from(
            { length: 400 },
            (_, i) => [((i * 97) % 600) - 300, ((i * 53) % 600) - 300] as const,
        );
        const expected = spots.map(([x, y]) => forwards.fields(x, y));
        const actual = [...spots].reverse().map(([x, y]) => backwards.fields(x, y));

        expect(actual.reverse()).toEqual(expected);
    });

    test("has no sudden steps, which would show as straight edges", () => {
        const gen = new WorldGen("civ");
        const near = {} as Fields;
        const far = {} as Fields;

        for (let i = 0; i < 20000; i++) {
            const x = ((i * 37.37) % 500) - 250;
            const y = ((i * 11.91) % 500) - 250;

            gen.fields(x, y, near);
            gen.fields(x + 0.01, y + 0.01, far);
            expect(Math.abs(far.elevation - near.elevation)).toBeLessThan(0.02);
            expect(Math.abs(far.lake - near.lake)).toBeLessThan(0.15);
        }
    });

    test("has seas and lakes, and no rivers", () => {
        const gen = new WorldGen("civ");
        const kinds = new Set<string>();

        for (let y = -250; y < 250; y += 3) {
            for (let x = -250; x < 250; x += 3) {
                kinds.add(gen.biomeAt(x, y));
            }
        }

        expect(kinds).toContain("ocean");
        expect(kinds).toContain("lake");
        expect(kinds).not.toContain("river");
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
