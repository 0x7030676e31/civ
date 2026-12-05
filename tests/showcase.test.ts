import { describe, expect, test } from "bun:test";
import { BUILDING_RULES } from "../src/game/resources";
import { createShowcase } from "../src/settlement/showcase";
import { saveGame } from "../src/settlement/world";

describe("the gallery", () => {
    const { world, sections } = createShowcase();
    const buildings = [...world.settlement.buildings.values()];

    test("shows every building, in its states and from every side", () => {
        for (const type of Object.keys(BUILDING_RULES)) {
            const shown = buildings.filter((building) => building.type === type);

            expect(new Set(shown.map((building) => building.facing ?? "s")).size).toBe(4);
            expect(shown.some((building) => building.site)).toBe(true);
            expect(shown.some((building) => building.razing)).toBe(true);
            expect(shown.some((building) => !building.site && !building.razing)).toBe(true);
        }

        expect(sections.length).toBe(8);
        expect(world.creatures.length).toBe(0);
    });

    test("stands still and is never saved", () => {
        const before = JSON.stringify(world.save());

        for (let i = 0; i < 100; i++) {
            world.update(0.5);
        }

        expect(JSON.stringify(world.save())).toBe(before);
        expect(saveGame(world)).toBe(false);
    });
});
