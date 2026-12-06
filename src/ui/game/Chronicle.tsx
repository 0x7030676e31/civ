import { useEffect, useState } from "react";
import {
    BOONS,
    LANDS,
    chooseSite,
    embersOf,
    lockedFor,
    readLedger,
    startOf,
    unlock,
    type Ledger,
    type Start,
} from "../../game/chronicle";
import { playSfx } from "../lab/audioBridge";
import { gameStore, useGame } from "./gameStore";

/**
 * What the people remember from the runs before. Embers earned by the score of every run buy
 * new lands to start on and knowledge that carries into the later ages. With a seed it also
 * opens a new run; without, it is only to be read and spent from.
 */
export function Chronicle({ onBegin }: { onBegin: (seed: string, start: Start) => void }) {
    const open = useGame((state) => state.chronicle);
    const running = useGame((state) => !state.snapshot?.finale.outcome);
    const [ledger, setLedger] = useState<Ledger>(readLedger);

    const close = () => gameStore.getState().set({ chronicle: null });

    useEffect(() => {
        if (!open) {
            return;
        }

        setLedger(readLedger());

        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                close();
            }
        };

        window.addEventListener("keydown", onKey);

        return () => window.removeEventListener("keydown", onKey);
    }, [open]);

    if (!open) {
        return null;
    }

    const buy = (id: string) => {
        playSfx("ui-click");
        setLedger(unlock(id));
    };

    const start = startOf(ledger);
    const seed = open.seed;

    return (
        <div className="veil" onPointerDown={(event) => event.target === event.currentTarget && close()}>
            <div className="panel modal scrolls chronicle">
                <div className="row spread">
                    <h2 className="title">The Chronicle</h2>
                    <div className="row">
                        <span className="embers">{embersOf(ledger)} embers</span>
                        <button className="btn sm ghost" onClick={close}>
                            Close (Esc)
                        </button>
                    </div>
                </div>
                <span className="dim">
                    Every run, however it ends, leaves embers equal to its score. Spend them on where the next
                    people begin and on what they remember.
                </span>

                {seed !== null ? (
                    <div className="row">
                        <button
                            className="btn primary"
                            onClick={() => {
                                playSfx("ui-click");
                                close();
                                onBegin(seed, start);
                            }}
                        >
                            Begin the run
                        </button>
                        {running ? <span className="note">This replaces the running game.</span> : null}
                    </div>
                ) : null}

                <h3>Where to begin</h3>
                <div className="chronicle-grid">
                    {LANDS.map((site) => {
                        const owned = ledger.owned.includes(site.id);
                        const why = lockedFor(ledger, site.id);

                        return (
                            <div
                                key={site.id}
                                className={`lore ${owned ? "owned" : ""} ${start.site === site.id ? "chosen" : ""}`}
                            >
                                <b>{site.name}</b>
                                <span className="dim">{site.about}</span>
                                {owned ? (
                                    <button
                                        className={`btn sm ${start.site === site.id ? "primary" : ""}`}
                                        onClick={() => setLedger(chooseSite(site.id))}
                                    >
                                        {start.site === site.id ? "Chosen" : "Begin here"}
                                    </button>
                                ) : (
                                    <button className="btn sm" disabled={!!why} onClick={() => buy(site.id)}>
                                        {why && why !== "Not enough embers" ? why : `Unlock · ${site.cost}`}
                                        {why === "Not enough embers" ? ` (${site.cost})` : ""}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>

                <h3>What they remember</h3>
                <div className="chronicle-grid">
                    {BOONS.map((boon) => {
                        const owned = ledger.owned.includes(boon.id);
                        const why = lockedFor(ledger, boon.id);

                        return (
                            <div key={boon.id} className={`lore ${owned ? "owned" : ""}`}>
                                <b>{boon.name}</b>
                                <span className="dim">{boon.about}</span>
                                {owned ? (
                                    <span className="note">Remembered</span>
                                ) : (
                                    <button className="btn sm" disabled={!!why} onClick={() => buy(boon.id)}>
                                        {boon.after && why?.startsWith("Needs")
                                            ? why
                                            : `Remember · ${boon.cost}`}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
