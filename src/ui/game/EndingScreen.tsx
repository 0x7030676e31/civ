import { randomSeed } from "../../core/rng";
import { useEffect, useState } from "react";
import { eraOf } from "../../game/eras";
import { earn } from "../../game/chronicle";
import { keepRecord, type RunRecord } from "../../game/records";
import { EDGE } from "../../balance/score";
import { ENDINGS } from "../../game/score";
import type { World } from "../../settlement/world";
import { playSfx } from "../audioBridge";
import { gameStore, useGame } from "./gameStore";
import { Embers } from "./Embers";
import { PastRuns } from "./PastRuns";

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** How a run ended, what it scored, and the way into the next. */
export function EndingScreen({ world, onNew }: { world: World; onNew: (seed: string) => void }) {
    const outcome = useGame((state) => state.snapshot?.finale.outcome ?? null);
    const hidden = useGame((state) => state.endingHidden);
    const [records, setRecords] = useState<RunRecord[]>([]);

    useEffect(() => {
        if (outcome) {
            setRecords(keepRecord(outcome));
            earn(outcome);
        }
    }, [outcome?.id]);

    if (!outcome || hidden) {
        return null;
    }

    const ending = ENDINGS[outcome.ending];
    const kept = outcome.muster ? outcome.people / outcome.muster : 0;

    const begin = (seed: string) => {
        playSfx("ui-click");
        onNew(seed);
    };

    return (
        <div className={`veil ending ${outcome.ending}`}>
            <div className="panel modal scrolls ending-modal">
                <span className="age-count">
                    The {eraOf(outcome.era).name} era, day {outcome.day}
                </span>
                <h2 className="title">{ending.name}</h2>
                <span>{ending.text}</span>
                <span className="dim">{outcome.reason}</span>

                <div className="score">
                    {outcome.lines.map((line) => (
                        <div key={line.label} className={`score-line ${line.points ? "" : "nothing"}`}>
                            <span>{line.label}</span>
                            <span className="dim">{line.detail}</span>
                            <span className="num">{line.points}</span>
                        </div>
                    ))}
                    <div className="score-line total">
                        <span>Score</span>
                        <span />
                        <Embers amount={outcome.total} big />
                    </div>
                </div>

                {outcome.ending === "remnant" ? (
                    <span className="dim">
                        The Edge asks for {percent(EDGE.kept)} of your people to come through (you kept{" "}
                        {percent(kept)}) and {percent(outcome.flowNeeded ?? EDGE.flow)} of life since the
                        grace spent in flow (yours: {percent(outcome.flow)}).
                    </span>
                ) : null}

                <span className="dim">
                    <Embers amount={outcome.total} /> go into the Chronicle, to spend before the next run.
                </span>

                <h3>Past runs</h3>
                <PastRuns records={records} current={outcome.id} />

                <div className="row">
                    <button className="btn primary" onClick={() => begin(randomSeed())}>
                        A new world
                    </button>
                    <button className="btn" onClick={() => begin(world.seed)}>
                        This land again
                    </button>
                    <button
                        className="btn ghost"
                        onClick={() => gameStore.getState().set({ endingHidden: true })}
                    >
                        Look at what is left
                    </button>
                </div>
            </div>
        </div>
    );
}
