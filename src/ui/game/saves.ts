import { eraOf } from "../../game/eras";
import { ENDINGS } from "../../game/score";
import { dayNumber } from "../../game/calendar";
import type { WorldData } from "../../settlement/data";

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

/** A saved game in a line: how far it has come, and by default which world it is. */
export function describeSave(data: WorldData, withSeed = true): string {
    const outcome = data.finale?.outcome;
    const line = outcome
        ? `Ended: ${ENDINGS[outcome.ending].name} · ${outcome.total} embers`
        : `Day ${dayNumber(data.elapsed)} · ${eraOf(data.era ?? 1).name} · ${data.villagers.length} people`;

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
