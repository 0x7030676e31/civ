import { beforeEach, describe, expect, test } from "bun:test";
import {
    BOONS,
    LANDS,
    chooseSite,
    forget,
    lockedFor,
    earn,
    embersOf,
    readLedger,
    shelterOf,
    startOf,
    unlock,
} from "../src/game/chronicle";
import type { Outcome } from "../src/game/score";
import { World } from "../src/settlement/world";

const store = new Map<string, string>();

(globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
} as Storage;

const run = (id: string, total: number) => ({ id, total }) as Outcome;

describe("the Chronicle", () => {
    beforeEach(() => store.clear());

    test("a finished run pays out once", () => {
        earn(run("a", 500));
        earn(run("a", 500));

        expect(embersOf(readLedger())).toBe(500);
    });

    test("things are bought with embers, and in order", () => {
        earn(run("a", 400));

        expect(unlock("kin2").owned).not.toContain("kin2");
        expect(unlock("kin").owned).toContain("kin");
        expect(embersOf(readLedger())).toBe(100);
        expect(unlock("lakeshore").owned).not.toContain("lakeshore");
    });

    test("only an owned land can be chosen", () => {
        expect(chooseSite("highlands").site).toBe("meadow");

        earn(run("a", 2000));
        unlock("highlands");

        expect(startOf(chooseSite("highlands")).site).toBe("highlands");
    });

    test("rival stars cannot be held together, and a star can be given up for its embers", () => {
        earn(run("a", 6000));
        unlock("granary");
        unlock("wintering");
        unlock("customs");

        expect(lockedFor(readLedger(), "wildfire")).toBe("Closed by Elder customs");

        unlock("riftlore");

        expect(unlock("wildfire").owned).not.toContain("wildfire");
        expect(forget("wintering").owned).toContain("wintering");

        const before = embersOf(readLedger());

        expect(forget("customs").owned).not.toContain("customs");
        expect(embersOf(readLedger())).toBe(before + 800);
        expect(unlock("wildfire").owned).toContain("wildfire");
    });

    test("hearth-song shelters the hearth", () => {
        expect(shelterOf([])).toBe(1);
        expect(shelterOf(["hearth", "hearth2"])).toBeCloseTo(0.667, 2);
    });
});

describe("a run with memories", () => {
    test("every boon can be remembered at once", () => {
        const world = new World("civ", undefined, {
            site: "meadow",
            boons: BOONS.map((boon) => boon.id),
        });

        expect(world.villagers.length).toBe(12);
        expect(world.has("axes")).toBe(true);
        expect(world.finale.shelter).toBeCloseTo(0.667, 2);
        expect(new World("civ", world.save()).boon("kin2")).toBe(true);
    });

    test("a Kindler's start carries Flux", () => {
        const world = new World("civ", undefined, { site: "meadow", boons: ["spark"] });

        expect(world.stock.flux).toBe(15);
    });

    test("kin come with a tent of their own", () => {
        const plain = new World("civ", undefined, { site: "meadow", boons: [] });
        const kin = new World("civ", undefined, { site: "meadow", boons: ["kin"] });

        expect(kin.settlement.finished("hide-tent").length).toBe(
            plain.settlement.finished("hide-tent").length + 1,
        );
    });

    test("each land is found and carries its own supplies", () => {
        const sites = new Set<string>();

        for (const site of LANDS) {
            const world = new World("ember", undefined, { site: site.id, boons: [] });

            sites.add(`${world.site.tx},${world.site.ty}`);

            for (const [resource, amount] of Object.entries(site.stock)) {
                expect(world.stock[resource as keyof typeof world.stock]).toBeGreaterThanOrEqual(amount);
            }
        }

        expect(sites.size).toBeGreaterThan(1);
    });
});
