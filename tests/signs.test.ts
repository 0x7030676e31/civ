import { describe, expect, test } from "bun:test";
import { plaqueFoot } from "../src/render/scene";

const outline = (id: number, footY: number, top: number) => ({
    id,
    footY,
    top,
    bottom: footY,
    left: 0,
    right: 64,
});

describe("plaques", () => {
    test("hang at the foot of a wall that shows", () => {
        const alone = outline(1, 100, 40);

        expect(plaqueFoot(alone, [alone], 32, 13)).toBe(103);
    });

    test("move up clear of a building standing in front", () => {
        const behind = outline(1, 100, 40);
        const front = outline(2, 132, 72);

        expect(plaqueFoot(behind, [behind, front], 32, 13)).toBe(71);
        expect(plaqueFoot(front, [behind, front], 32, 13)).toBe(135);
    });

    test("never climb above their own roof", () => {
        const behind = outline(1, 100, 40);
        const front = outline(2, 104, 20);

        expect(plaqueFoot(behind, [behind, front], 32, 13)).toBe(54);
    });
});
