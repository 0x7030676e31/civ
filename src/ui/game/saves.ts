import { readText, removeKey, writeJson } from "../../core/storage";
import { eraOf } from "../../game/eras";
import { dayNumber } from "../../game/calendar";
import type { WorldData } from "../../settlement/world";

export const SLOTS = [1, 2, 3];

const key = (slot: number) => `civ.slot.${slot}`;

/** Whether this looks enough like a saved game to be worth trying to load. */
function isSave(value: unknown): value is WorldData {
    const data = value as Partial<WorldData> | null;

    return typeof data?.seed === "string" && !!data.settlement && Array.isArray(data.villagers);
}

export function parseSave(text: string): WorldData | null {
    try {
        const data: unknown = JSON.parse(text);

        return isSave(data) ? data : null;
    } catch {
        return null;
    }
}

export function readSlot(slot: number): WorldData | null {
    const stored = readText(key(slot));

    return stored ? parseSave(stored) : null;
}

export function writeSlot(slot: number, data: WorldData): boolean {
    return writeJson(key(slot), data);
}

export function clearSlot(slot: number) {
    removeKey(key(slot));
}

/** A saved game in a line: how far it has come, and by default which world it is. */
export function describeSave(data: WorldData, withSeed = true): string {
    const line = `Day ${dayNumber(data.elapsed)} · ${eraOf(data.era ?? 1).name} · ${data.villagers.length} people`;

    return withSeed ? `${line} · seed ${data.seed}` : line;
}

/** Hands a saved game to the player as a file. */
export function downloadSave(data: WorldData) {
    const link = document.createElement("a");

    link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    link.download = `civ-${data.seed}-day-${dayNumber(data.elapsed)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
}
