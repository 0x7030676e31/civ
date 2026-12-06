import { useEffect, useState } from "react";
import { eraOf } from "../../game/eras";
import { loadGame } from "../../settlement/world";
import { playSfx } from "../lab/audioBridge";
import { Logo } from "../Logo";
import { gameStore } from "./gameStore";
import { dayNumber } from "../../game/calendar";

/** What waits in the browser's automatic save, in a line, or null when nothing does. */
function savedLine(): string | null {
    const data = loadGame();

    if (!data) {
        return null;
    }

    return `Day ${dayNumber(data.elapsed)} · ${eraOf(data.era ?? 1).name} · ${data.villagers.length} people`;
}

/**
 * The first thing seen: the title and the way into the game, over villages that change slowly
 * in the background. The pictures themselves are drawn by the game's own renderer.
 */
export function HomeScreen({ onContinue, onNew }: { onContinue: () => void; onNew: () => void }) {
    const [line] = useState(savedLine);

    const press = (action: () => void) => () => {
        playSfx("ui-click");
        action();
    };

    // Enter takes the main way in.
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Enter" && !gameStore.getState().chronicle && !gameStore.getState().panel) {
                (line ? onContinue : onNew)();
            }
        };

        window.addEventListener("keydown", onKey);

        return () => window.removeEventListener("keydown", onKey);
    }, [line, onContinue, onNew]);

    return (
        <div className="home">
            <div className="home-card">
                <Logo sub="" />
                <span className="home-tag">Chaos is Vital</span>

                <div className="home-menu">
                    {line ? (
                        <button className="btn primary big" onClick={press(onContinue)}>
                            Continue
                            <span className="dim block">{line}</span>
                        </button>
                    ) : null}
                    <button className={`btn big ${line ? "" : "primary"}`} onClick={press(onNew)}>
                        New run
                    </button>
                    <button
                        className="btn big"
                        onClick={press(() => gameStore.getState().set({ chronicle: { seed: null } }))}
                    >
                        The Chronicle
                    </button>
                    <button
                        className="btn big"
                        onClick={press(() => gameStore.getState().set({ panel: "menu" }))}
                    >
                        Saves, settings and gallery
                    </button>
                </div>
            </div>
        </div>
    );
}
