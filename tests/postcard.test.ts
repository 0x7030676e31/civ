import { describe, expect, test } from "bun:test";
import { createPostcard } from "../src/settlement/postcard";

describe("home screen postcards", () => {
    test("each stage grows the village further", () => {
        const camp = createPostcard("ember", "camp", "meadow");
        const village = createPostcard("ember", "village", "meadow");
        const town = createPostcard("ember", "town", "meadow");
        const count = (card: typeof camp) => card.world.settlement.buildings.size;

        expect(count(village)).toBeGreaterThan(count(camp));
        expect(count(town)).toBeGreaterThan(count(village));
        expect(town.world.villagers.length).toBeGreaterThan(camp.world.villagers.length);
    });

    test("the same seed always gives the same picture", () => {
        const one = createPostcard("27g0x", "village", "woodland");
        const two = createPostcard("27g0x", "village", "woodland");

        expect(one.look).toEqual(two.look);
        expect(one.world.site).toEqual(two.world.site);
    });
});
