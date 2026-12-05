import type { Outcome } from "./score";

/** The runs that have come to an end, kept across worlds. */
export type RunRecord = Pick<Outcome, "id" | "ending" | "seed" | "day" | "era" | "people" | "total">;

const KEY = "civ.records.v1";
const KEPT = 30;

/** Browser storage may be missing or refuse to be used. */
export function readRecords(): RunRecord[] {
    try {
        const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");

        return Array.isArray(data) ? (data as RunRecord[]) : [];
    } catch {
        return [];
    }
}

/** Writes a finished run down, newest first. A run already there is left as it is. */
export function keepRecord({ id, ending, seed, day, era, people, total }: Outcome): RunRecord[] {
    const records = readRecords();

    if (records.some((record) => record.id === id)) {
        return records;
    }

    const next = [{ id, ending, seed, day, era, people, total }, ...records].slice(0, KEPT);

    try {
        localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
        // The run is still shown, only not remembered.
    }

    return next;
}
