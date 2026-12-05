import { playSfx } from "../lab/audioBridge";
import { useGame } from "./gameStore";

/** Offered once the view has strayed out of sight of anything the player has built. */
export function HomeButton({ onHome }: { onHome: () => void }) {
    const away = useGame((state) => state.away);

    return away === null ? null : (
        <button
            className="btn primary hud-home"
            onClick={() => {
                onHome();
                playSfx("ui-click");
            }}
        >
            Return to the village · {away} tiles (Home)
        </button>
    );
}
