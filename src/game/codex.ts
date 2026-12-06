import { readJson, writeJson } from "../core/storage";
import { ROADS, FLOORS } from "./resources";
import type { World } from "../settlement/world";

/**
 * The Codex remembers what has been seen across every run: a building built, a great beast met, a
 * kind of rift, a road laid. The gallery blacks out whatever has not been, unless this is on.
 */
export const SHOW_EVERYTHING = true;

const KEY = "civ.codex.v1";

/** What an entry is, then which: "building:round-hut", "beast:mossback", "rift:leak", "surface:road-2". */
export type EntryKey = `${"building" | "beast" | "rift" | "surface"}:${string}`;

let known: Set<string> | null = null;

function loaded(): Set<string> {
    known ??= new Set(readJson<string[]>(KEY, []));

    return known;
}

export function isKnown(key: string): boolean {
    return SHOW_EVERYTHING || loaded().has(key);
}

/** How many entries have been discovered. */
export function discovered(): number {
    return loaded().size;
}

/** Writes down what has been seen, keeping it only if something in it was new. */
export function note(keys: Iterable<string>) {
    const set = loaded();
    const before = set.size;

    for (const key of keys) {
        set.add(key);
    }

    if (set.size !== before) {
        writeJson(KEY, [...set]);
    }
}

/** Everything about a world that is worth an entry in the Codex. */
export function seenIn(world: World): EntryKey[] {
    const { settlement } = world;
    const seen = new Set<EntryKey>();

    for (const building of settlement.buildings.values()) {
        seen.add(`building:${building.type}`);
    }

    for (const beast of world.wildlife.beasts) {
        if (beast.breed) {
            seen.add(`beast:${beast.breed}`);
        }
    }

    for (const outbreak of world.chaos.outbreaks.list) {
        seen.add(`rift:${outbreak.kind}`);
    }

    for (const tier of new Set(settlement.roads.values())) {
        seen.add(`surface:${ROADS[tier - 1]!.id}`);
    }

    for (const tier of new Set(settlement.foundations.values())) {
        seen.add(`surface:${FLOORS[tier - 1]!.id}`);
    }

    return [...seen];
}
