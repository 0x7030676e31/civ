import { useState } from "react";
import { Logo } from "../Logo";
import { playSfx } from "../audioBridge";
import { useSettings } from "../settingsStore";
import { SoundLab } from "./SoundLab";
import { SpriteGallery } from "./SpriteGallery";
import { UiKit } from "./UiKit";

const TABS = ["Sprites", "Sound", "UI Kit"] as const;
type Tab = (typeof TABS)[number];

/** The gallery of art and sound, reached from the game's menu. */
export function Gallery() {
    const [tab, setTab] = useState<Tab>("Sprites");
    const set = useSettings((state) => state.set);

    return (
        <div className="gallery">
            <header className="gallery-header">
                <Logo sub="gallery" />
                <nav className="gallery-tabs">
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
            <main className="gallery-body">
                {tab === "Sprites" && <SpriteGallery />}
                {tab === "Sound" && <SoundLab />}
                {tab === "UI Kit" && <UiKit />}
            </main>
        </div>
    );
}
