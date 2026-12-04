import { useEffect, useState } from "react";
import { GameView } from "../game/GameView";
import { useGame } from "../game/gameStore";
import { Logo } from "../Logo";
import { useLab } from "./labStore";
import { playSfx } from "./audioBridge";
import { SpriteGallery } from "./SpriteGallery";
import { SoundLab } from "./SoundLab";
import { UiKit } from "./UiKit";

const TABS = ["Sprites", "Sound", "UI Kit"] as const;
type Tab = (typeof TABS)[number];

/** The gallery of art and sound, reached from the game's menu. */
function Gallery() {
    const [tab, setTab] = useState<Tab>("Sprites");
    const set = useLab((state) => state.set);

    return (
        <div className="lab">
            <header className="lab-header">
                <Logo sub="gallery" />
                <nav className="lab-tabs">
                    {TABS.map((name) => (
                        <button
                            key={name}
                            className={`btn sm ${tab === name ? "active" : ""}`}
                            onClick={() => {
                                setTab(name);
                                playSfx("ui-click");
                            }}
                        >
                            {name}
                        </button>
                    ))}
                </nav>
                <button className="btn sm primary back" onClick={() => set({ view: "game" })}>
                    Back to the game
                </button>
            </header>
            <main className="lab-body">
                {tab === "Sprites" && <SpriteGallery />}
                {tab === "Sound" && <SoundLab />}
                {tab === "UI Kit" && <UiKit />}
            </main>
        </div>
    );
}

export function StyleLab() {
    const view = useLab((state) => state.view);
    const override = useLab((state) => state.chaos);
    const level = useGame((state) => state.snapshot?.chaos.level ?? 0);
    const chaos = override ?? level / 100;

    // Chaos is exposed to CSS, so that the interface itself can glitch.
    useEffect(() => {
        document.documentElement.style.setProperty("--chaos", String(chaos));
    }, [chaos]);

    return view === "game" ? <GameView /> : <Gallery />;
}
