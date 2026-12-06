import { describe, expect, test } from "bun:test";
import { SALVAGE } from "../src/settlement/sites";
import { loadWorld, World } from "../src/settlement/world";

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
