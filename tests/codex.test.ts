import { describe, expect, test } from "bun:test";
import { discovered, isKnown, note, SHOW_EVERYTHING, seenIn } from "../src/game/codex";
import { createPostcard } from "../src/settlement/postcard";
import { World } from "../src/settlement/world";
import { sketchChunk, CHUNK_PX, SKETCH_BLOCK } from "../src/world/chunk";
import { WorldGen } from "../src/world/worldgen";

const store = new Map<string, string>();

(globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
} as Storage;

describe("the Codex", () => {
    test("remembers what a world has shown", () => {
        const world = new World("civ");
        const seen = seenIn(world);

        expect(seen).toContain("building:campfire");
        expect(seen).toContain("building:hide-tent");

        note(seen);

        expect(discovered()).toBeGreaterThan(2);
        expect(isKnown("building:campfire")).toBe(true);
    });

    test("what has not been found is unknown, unless everything is shown", () => {
        if (!SHOW_EVERYTHING) {
            expect(isKnown("building:temple")).toBe(false);
        }

        expect(isKnown("building:campfire")).toBe(true);
    });

    test("a picture made only to look at writes nothing down", () => {
        const card = createPostcard("ember", "town", "meadow");

        expect(card.world.records).toBe(false);
    });
});

describe("the home screen's people", () => {
    test("do not all start at the same spot", () => {
        const { world } = createPostcard("ember", "village", "meadow");
        const spots = new Set(
            world.villagers.map(({ walker }) => `${Math.round(walker.x / 16)},${Math.round(walker.y / 16)}`),
        );

        expect(spots.size).toBeGreaterThan(world.villagers.length / 2);
    });
});

describe("a sketch of the ground", () => {
    test("is a small, opaque picture of the same land", () => {
        const sketch = sketchChunk(new WorldGen("civ"), 2, 1, "spring");

        expect(sketch.size).toBe(CHUNK_PX / SKETCH_BLOCK);
        expect(sketch.rgba.length).toBe(sketch.size * sketch.size * 4);
        expect(sketch.rgba.every((value, index) => index % 4 !== 3 || value === 255)).toBe(true);
    });
});
