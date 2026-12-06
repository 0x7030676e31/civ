import { describe, expect, test } from "bun:test";
import { SALVAGE } from "../src/settlement/sites";
import { World } from "../src/settlement/world";
import { loadWorld } from "../src/settlement/current";
import { tileKey } from "../src/settlement/tiles";

describe("clearing old places", () => {
    test("only emptied ones can be ordered away, and the order is saved", () => {
        const world = new World("civ");
        const place = world.sites[0]!;

        expect(world.clearSite(place.id, true)).toBe(false);

        world.looted.add(place.id);

        expect(world.mark([place])).toBeGreaterThan(0);
        expect(world.isMarked(place)).toBe(true);
        expect(loadWorld(world.save()).clearingSites.has(place.id)).toBe(true);

        world.unmark([place]);

        expect(world.clearingSites.size).toBe(0);
    });

    test("once carted off it is gone for good and its stone or wood kept", () => {
        const world = new World("civ");
        const place = world.sites[0]!;
        const { resource, amount } = SALVAGE[place.kind];
        const before = world.stock[resource];

        world.looted.add(place.id);
        world.clearSite(place.id, true);
        world.clearOn(place.id, 100);

        expect(world.stock[resource]).toBe(before + amount);
        expect(world.sites.some((entry) => entry.id === place.id)).toBe(false);
        expect(loadWorld(world.save()).sites.some((entry) => entry.id === place.id)).toBe(false);
    });
});

describe("newcomers", () => {
    test("come two at a time, morning and midday, while there are beds and food", () => {
        const world = new World("civ");

        world.villagers = world.villagers.slice(0, 4);
        world.stock.grain = 2000;

        // From mid-morning to just past midday.
        for (let i = 0; i < 400 && world.sky.hour < 13.2; i++) {
            world.update(0.25);
        }

        expect(world.villagers.length).toBe(6);
    });
});

describe("seats on paths", () => {
    test("a log seat may stand on a path, a crop plot may not", () => {
        const world = new World("civ");
        const { settlement, site } = world;
        const one = { width: 1, height: 1 };
        let spot = site;

        // Somewhere open, near the camp.
        search: for (let dy = -8; dy <= 8; dy++) {
            for (let dx = -12; dx <= 12; dx++) {
                const at = { tx: site.tx + dx, ty: site.ty + dy };

                if (settlement.canBuild({ ...at, ...one }, "log-seat")) {
                    spot = at;
                    break search;
                }
            }
        }

        settlement.roads.set(tileKey(spot.tx, spot.ty), 1);

        expect(settlement.canBuild({ ...spot, ...one }, "log-seat")).toBe(true);
        expect(settlement.canBuild({ ...spot, ...one }, "crop-plot")).toBe(false);
    });
});
