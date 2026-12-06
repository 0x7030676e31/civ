import { readJson, writeJson } from "../core/storage";
import type { Outcome } from "./score";

/** The runs that have come to an end, kept across worlds. */
export type RunRecord = Pick<Outcome, "id" | "ending" | "seed" | "day" | "era" | "people" | "total">;

const KEY = "civ.records.v1";
const KEPT = 30;

export function readRecords(): RunRecord[] {
    const data = readJson<unknown>(KEY, []);

    return Array.isArray(data) ? (data as RunRecord[]) : [];
}

/** Writes a finished run down, newest first. A run already there is left as it is. */
export function keepRecord({ id, ending, seed, day, era, people, total }: Outcome): RunRecord[] {
    const records = readRecords();

    if (records.some((record) => record.id === id)) {
        return records;
    }

    const next = [{ id, ending, seed, day, era, people, total }, ...records].slice(0, KEPT);

    // If it cannot be kept the run is still shown, only not remembered.
    writeJson(KEY, next);

    return next;
}
