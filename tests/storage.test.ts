import { describe, expect, test } from "bun:test";
import { readJson, removeKey, writeJson } from "../src/core/storage";
import { randomSeed } from "../src/core/rng";

const store = new Map<string, string>();

(globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
} as Storage;

describe("browser storage", () => {
    test("keeps and gives back what was written, and falls back otherwise", () => {
        expect(readJson("a", 5)).toBe(5);
        expect(writeJson("a", { x: 1 })).toBe(true);
        expect(readJson("a", null)).toEqual({ x: 1 });

        store.set("broken", "{not json");

        expect(readJson("broken", "fallback")).toBe("fallback");

        removeKey("a");

        expect(readJson("a", 0)).toBe(0);
    });

    test("seeds are short and different", () => {
        expect(randomSeed().length).toBeGreaterThan(3);
        expect(randomSeed()).not.toBe(randomSeed());
    });
});
