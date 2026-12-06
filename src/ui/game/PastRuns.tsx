import { eraOf } from "../../game/eras";
import type { RunRecord } from "../../game/records";
import { Embers } from "./Embers";
import { ENDINGS } from "../../game/score";

/** The runs that have ended, the best of them marked. */
export function PastRuns({ records, current }: { records: RunRecord[]; current?: string }) {
    if (!records.length) {
        return <span className="dim">No run has ended yet.</span>;
    }

    const best = Math.max(...records.map((record) => record.total));

    return (
        <div className="runs scrolls">
            {records.map((record) => (
                <div key={record.id} className={`run ${record.id === current ? "current" : ""}`}>
                    <b>{ENDINGS[record.ending].name}</b>
                    <span className="dim">
                        {eraOf(record.era).name} · day {record.day} · {record.people} people · seed{" "}
                        {record.seed}
                    </span>
                    <span className="best">
                        <Embers amount={record.total} />
                        <span className="mark">{record.total === best ? "★" : ""}</span>
                    </span>
                </div>
            ))}
        </div>
    );
}
