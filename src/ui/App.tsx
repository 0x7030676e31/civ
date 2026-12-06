import { useEffect } from "react";
import { GameView } from "./game/GameView";
import { useGame } from "./game/gameStore";
import { Gallery } from "./gallery/Gallery";
import { useSettings } from "./settingsStore";

/** The whole interface: the game, or the gallery of art and sound that the menu leads to. */
export function App() {
    const view = useSettings((state) => state.view);
    const override = useSettings((state) => state.chaos);
    const level = useGame((state) => state.snapshot?.chaos.level ?? 0);
    const chaos = override ?? level / 100;

    // Chaos is exposed to CSS, so that the interface itself can glitch.
    useEffect(() => {
        document.documentElement.style.setProperty("--chaos", String(chaos));
    }, [chaos]);

    return view === "game" ? <GameView /> : <Gallery />;
}
