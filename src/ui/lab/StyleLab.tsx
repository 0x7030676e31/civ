import { useEffect, useState } from "react";
import type { TimeMode, WeatherMode } from "../../atmosphere/sky";
import { SEASONS, type Season } from "../../content/palette";
import type { Quality } from "../../render/detail";
import { Logo } from "../Logo";
import { chaosBand, ERAS, useLab } from "./labStore";
import { playSfx } from "./audioBridge";
import { WorldView } from "./WorldView";
import { SpriteGallery } from "./SpriteGallery";
import { SoundLab } from "./SoundLab";
import { UiKit } from "./UiKit";

const TIMES: TimeMode[] = ["cycle", "dawn", "noon", "dusk", "night"];
const WEATHERS: WeatherMode[] = ["auto", "clear", "cloudy", "rain", "storm", "snow", "fog"];
const QUALITIES: Quality[] = ["auto", "high", "low"];
const TABS = ["World", "Sprites", "Sound", "UI Kit"] as const;
type Tab = (typeof TABS)[number];

export function StyleLab() {
    const [tab, setTab] = useState<Tab>("World");
    const chaos = useLab((state) => state.chaos);
    const season = useLab((state) => state.season);
    const era = useLab((state) => state.era);
    const time = useLab((state) => state.time);
    const weather = useLab((state) => state.weather);
    const quality = useLab((state) => state.quality);
    const set = useLab((state) => state.set);

    // expose chaos to CSS so the UI itself can glitch
    useEffect(() => {
        document.documentElement.style.setProperty("--chaos", String(chaos));
    }, [chaos]);

    return (
        <div className="lab">
            <header className="lab-header">
                <Logo sub="style lab" />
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
                <div className="lab-controls">
                    <div className="slider">
                        <label>
                            <span>Chaos</span>
                            <span className={`num ${chaos > 0.85 ? "glitch" : ""}`}>
                                {Math.round(chaos * 100)}% · {chaosBand(chaos).label}
                            </span>
                        </label>
                        <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={chaos}
                            onChange={(event) => set({ chaos: Number(event.target.value) })}
                        />
                    </div>
                    <label className="row" style={{ gap: 6 }}>
                        <span className="dim">Season</span>
                        <select
                            value={season}
                            onChange={(event) => set({ season: event.target.value as Season })}
                        >
                            {SEASONS.map((option) => (
                                <option key={option}>{option}</option>
                            ))}
                        </select>
                    </label>
                    <label className="row" style={{ gap: 6 }}>
                        <span className="dim">Time</span>
                        <select
                            value={time}
                            onChange={(event) => set({ time: event.target.value as TimeMode })}
                        >
                            {TIMES.map((option) => (
                                <option key={option}>{option}</option>
                            ))}
                        </select>
                    </label>
                    <label className="row" style={{ gap: 6 }}>
                        <span className="dim">Weather</span>
                        <select
                            value={weather}
                            onChange={(event) => set({ weather: event.target.value as WeatherMode })}
                        >
                            {WEATHERS.map((option) => (
                                <option key={option}>{option}</option>
                            ))}
                        </select>
                    </label>
                    <label className="row" style={{ gap: 6 }}>
                        <span className="dim">Detail</span>
                        <select
                            value={quality}
                            onChange={(event) => set({ quality: event.target.value as Quality })}
                        >
                            {QUALITIES.map((option) => (
                                <option key={option}>{option}</option>
                            ))}
                        </select>
                    </label>
                    <label className="row" style={{ gap: 6 }}>
                        <span className="dim">Era</span>
                        <select value={era} onChange={(event) => set({ era: Number(event.target.value) })}>
                            {ERAS.map((entry) => (
                                <option key={entry.era} value={entry.era}>
                                    {entry.roman} · {entry.name}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
            </header>
            <main className="lab-body">
                {tab === "World" && <WorldView />}
                {tab === "Sprites" && <SpriteGallery />}
                {tab === "Sound" && <SoundLab />}
                {tab === "UI Kit" && <UiKit />}
            </main>
        </div>
    );
}
