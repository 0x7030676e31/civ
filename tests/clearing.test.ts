import { describe, expect, test } from "bun:test";
import { BuildTool } from "../src/render/buildTool";
import { conditionsOf } from "../src/settlement/conditions";
import { footprintAt, type Building } from "../src/settlement/settlement";
import { World } from "../src/settlement/world";

describe("clearing the way", () => {
    test("woodcutters clear trees that crowd a building site, even ones no tile beside can be stood on", () => {
        // This land has trees packed so close that some have no free tile beside them.
        const world = new World("b");
        const sites: Building[] = [];

        world.stock.wood = 500;
        world.stock.stone = 500;

        for (let radius = 6; radius < 40 && sites.length < 4; radius += 2) {
            for (let step = 0; step < 12 && sites.length < 4; step++) {
                const angle = (step / 12) * Math.PI * 2;
                const area = footprintAt("hide-tent", {
                    tx: Math.round(world.site.tx + Math.cos(angle) * radius),
                    ty: Math.round(world.site.ty + Math.sin(angle) * radius),
                });

                if (
                    world.settlement.canBuild(area, "hide-tent") &&
                    world.settlement.obstructions(area).length
                ) {
                    const building = world.place("hide-tent", area, "s");

                    if (building) {
                        sites.push(building);
                    }
                }
            }
        }

        expect(sites.length).toBeGreaterThan(0);

        for (let t = 0; t < 300 * 8; t += 0.2) {
            world.update(0.2);
        }

        expect(sites.filter((building) => building.site?.blocked).length).toBe(0);
    });
});

describe("the clearing tools", () => {
    test("the left button always marks, and the right button calls marks off", () => {
        const world = new World("civ");
        const tool = new BuildTool(() => world);
        const tree = [...Array(30).keys()]
            .flatMap((dx) =>
                [...Array(30).keys()].map((dy) => ({
                    tx: world.site.tx - 15 + dx,
                    ty: world.site.ty - 15 + dy,
                })),
            )
            .find((tile) => world.settlement.standingOn(tile).length > 0);

        expect(tree).toBeDefined();
        tool.select({ kind: "clear" });

        tool.press(tree!);
        tool.release();
        expect(world.isMarked(tree!)).toBe(true);

        // Pressing again on what is marked does not take the mark off.
        tool.press(tree!);
        tool.release();
        expect(world.isMarked(tree!)).toBe(true);

        tool.press(tree!, true);
        expect(tool.changed).toBe(true);
        tool.release();
        expect(world.isMarked(tree!)).toBe(false);
    });

    test("a right click on nothing changes nothing, so it only puts the tool away", () => {
        const world = new World("civ");
        const tool = new BuildTool(() => world);

        tool.select({ kind: "demolish" });
        tool.press({ tx: world.site.tx + 3, ty: world.site.ty + 3 }, true);
        expect(tool.changed).toBe(false);
    });
});

describe("the weather's notes", () => {
    test("say each thing once", () => {
        const world = new World("civ");

        world.sky.hour = 6.4;
        world.sky.now.rain = 0.9;

        const { notes } = conditionsOf(world.sky);

        expect(new Set(notes).size).toBe(notes.length);
    });
});
