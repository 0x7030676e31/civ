import { useEffect, useState } from "react";
import { loadGame } from "../../settlement/current";
import { readRecords } from "../../game/records";
import { playSfx } from "../audioBridge";
import { Logo } from "../Logo";
import { gameStore } from "./gameStore";
import { Scrim } from "./Modal";
import { PastRuns } from "./PastRuns";
import { describeSave } from "./saves";

/** What waits in the browser's automatic save, in a line, or null when nothing does. */
function savedLine(): string | null {
    const data = loadGame();

    return data ? describeSave(data, false) : null;
}

/**
 * The first thing seen: the title and the way into the game, over villages that change slowly
 * in the background. The pictures themselves are drawn by the game's own renderer.
 */
export function HomeScreen({
    onContinue,
    onNew,
    onCodex,
}: {
    onContinue: () => void;
    onNew: () => void;
    onCodex: () => void;
}) {
    const [line] = useState(savedLine);
    // A run that has ended can be looked back on, but the way on is a new one.
    const [ended] = useState(() => !!loadGame()?.finale?.outcome);
    const [runs, setRuns] = useState(false);

    const press = (action: () => void) => () => {
        playSfx("ui-click");
        action();
    };

    // Enter takes the main way in.
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (
                event.key === "Enter" &&
                !runs &&
                !gameStore.getState().chronicle &&
                !gameStore.getState().panel
            ) {
                (line && !ended ? onContinue : onNew)();
            }
        };

        window.addEventListener("keydown", onKey);

        return () => window.removeEventListener("keydown", onKey);
    }, [line, ended, runs, onContinue, onNew]);

    return (
        <div className="home">
            <div className="home-card">
                <Logo sub="" />
                <span className="home-tag">Chaos is Vital</span>

                <div className="home-menu">
                    {line ? (
                        <button className={`btn big ${ended ? "" : "primary"}`} onClick={press(onContinue)}>
                            {ended ? "Look back" : "Continue"}
                            <span className="dim block">{line}</span>
                        </button>
                    ) : null}
                    <button className={`btn big ${line && !ended ? "" : "primary"}`} onClick={press(onNew)}>
                        New run
                    </button>
                    <button
                        className="btn big"
                        onClick={press(() => gameStore.getState().set({ chronicle: { seed: null } }))}
                    >
                        The Chronicle
                    </button>
                    <button className="btn big" onClick={press(() => setRuns(true))}>
                        Past runs
                    </button>
                    <button className="btn big" onClick={press(onCodex)}>
                        The Codex
                    </button>
                    <button
                        className="btn big"
                        onClick={press(() => gameStore.getState().set({ panel: "menu" }))}
                    >
                        Settings and saves
                    </button>
                </div>
            </div>

            {runs ? (
                <Scrim onClose={() => setRuns(false)}>
                    <div className="panel modal scrolls runs-modal">
                        <div className="row spread">
                            <h2 className="title">Past runs</h2>
                            <button className="btn sm ghost" onClick={() => setRuns(false)}>
                                Close (Esc)
                            </button>
                        </div>
                        <PastRuns records={readRecords()} />
                    </div>
                </Scrim>
            ) : null}
        </div>
    );
}
