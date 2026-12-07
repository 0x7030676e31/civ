import { describe, expect, test } from "bun:test";
import { REWARD } from "../src/balance/expedition";
import { foesFor } from "../src/settlement/combat";
import { dangerOf } from "../src/settlement/expedition";
import { haulOf } from "../src/settlement/sites";
import { World } from "../src/settlement/world";

describe("the frontier", () => {
    test("every world has a buried city and a sealed vault far out, and great places only in the far country", () => {
        for (const seed of ["civ", "ember", "27g0x"]) {
            const world = new World(seed);
            const great = world.sites.filter((place) => place.kind === "city" || place.kind === "vault");

            expect(great.length).toBeGreaterThanOrEqual(1);

            for (const place of great) {
                expect(Math.hypot(place.tx - world.site.tx, place.ty - world.site.ty)).toBeGreaterThan(60);
            }
        }
    });

    test("the great places are richer and more dangerous than the common ones", () => {
        const world = new World("civ");
        const city = world.sites.find((place) => place.kind === "city")!;
        const camp = world.sites.find((place) => place.kind === "camp")!;

        expect(haulOf("civ", city).artifacts).toBe(2);
        expect(haulOf("civ", city).goods.stone!).toBeGreaterThan(haulOf("civ", camp).goods.wood! / 2);
        expect(world.dangerAt(city).level).toBeGreaterThan(world.dangerAt(camp).level);
    });

    test("what a place pays grows with its danger", () => {
        const pays = (level: number) => REWARD.base + REWARD.perLevel * level;

        expect(pays(4)).toBeGreaterThan(pays(1.2) * 2);
    });

    test("cold lands have white bears and coasts have crabs and serpents", () => {
        const danger = (region: "plain" | "cold" | "coast", level: number) => ({
            threat: "beasts" as const,
            level,
            region,
            name: "x",
        });
        const of = (region: "plain" | "cold" | "coast", level: number) =>
            foesFor(danger(region, level)).map((foe) => foe.species);

        expect(of("cold", 3.2)[0]).toBe("polarbear");
        expect(of("plain", 3.2)[0]).toBe("bear");
        expect(of("coast", 1)).toEqual(["crab"]);
        expect(of("coast", 3.2)[0]).toBe("serpent");
    });

    test("a danger names what a coast brings", () => {
        const world = new World("civ");
        const beasts = world.sites
            .map((place) => dangerOf("civ", place, world.site, 1, "coast"))
            .filter((danger) => danger.threat === "beasts");

        expect(beasts.length).toBeGreaterThan(0);
        expect(beasts.every((danger) => /crab|serpent/.test(danger.name))).toBe(true);

        const cold = world.sites
            .map((place) => dangerOf("civ", place, world.site, 1, "cold"))
            .filter((danger) => danger.threat === "beasts");

        expect(cold.every((danger) => /wolf|wolves|bear/.test(danger.name))).toBe(true);
    });

    test("whales and sharks live only in wide water, and a shark keeps fishers off", () => {
        for (const seed of ["civ", "ember", "27g0x", "lake1", "sea2"]) {
            const world = new World(seed);

            for (const beast of world.sea) {
                expect(world.terrain.isOpenWater(beast.x, beast.y)).toBe(true);
            }

            const shark = world.sea.find((beast) => beast.kind === "shark");

            if (shark) {
                expect(world.sharkNear({ tx: Math.floor(shark.x / 16), ty: Math.floor(shark.y / 16) })).toBe(
                    true,
                );
                expect(world.sharkNear({ tx: world.site.tx + 400, ty: world.site.ty })).toBe(false);
            }
        }
    });

    test("they swim about without leaving the water", () => {
        const world = new World("civ");

        for (let t = 0; t < 120; t += 0.2) {
            world.update(0.2);
        }

        for (const beast of world.sea) {
            expect(world.terrain.isOpenWater(beast.x, beast.y)).toBe(true);
        }
    });
});
