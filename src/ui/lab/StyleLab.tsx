import { useEffect, useState } from "react";
import type { TimeMode, WeatherMode } from "../../atmosphere/sky";
import { SEASONS, type Season } from "../../content/palette";
import type { Quality } from "../../render/detail";
import { GameView } from "../game/GameView";
import { Logo } from "../Logo";
import { chaosBand, useLab } from "./labStore";
import { playSfx } from "./audioBridge";
import { SpriteGallery } from "./SpriteGallery";
import { SoundLab } from "./SoundLab";
import { UiKit } from "./UiKit";

const SEASON_CHOICES: (Season | "auto")[] = ["auto", ...SEASONS];
const TIMES: TimeMode[] = ["cycle", "dawn", "noon", "dusk", "night"];
const WEATHERS: WeatherMode[] = ["auto", "clear", "cloudy", "rain", "storm", "snow", "fog"];
const QUALITIES: Quality[] = ["auto", "high", "low"];
const TABS = ["Game", "Sprites", "Sound", "UI Kit"] as const;
type Tab = (typeof TABS)[number];

interface ChoiceProps<T extends string> {
    label: string;
    value: T;
    options: T[];
    onChange: (value: T) => void;
}

function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
    return (
        <label className="row">
            <span className="dim">{label}</span>
            <select value={value} onChange={(event) => onChange(event.target.value as T)}>
                {options.map((option) => (
                    <option key={option}>{option}</option>
                ))}
            </select>
        </label>
    );
}

/** Overrides for trying out the looks without waiting for them. */
function DebugControls() {
    const chaos = useLab((state) => state.chaos);
    const season = useLab((state) => state.season);
    const time = useLab((state) => state.time);
    const weather = useLab((state) => state.weather);
    const set = useLab((state) => state.set);

    return (
        <>
            <div className="slider">
                <label>
                    <span>Chaos look</span>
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
            <Choice
                label="Season"
                value={season}
                options={SEASON_CHOICES}
                onChange={(next) => set({ season: next })}
            />
            <Choice label="Time" value={time} options={TIMES} onChange={(next) => set({ time: next })} />
            <Choice
                label="Weather"
                value={weather}
                options={WEATHERS}
                onChange={(next) => set({ weather: next })}
            />
        </>
    );
}

export function StyleLab() {
    const [tab, setTab] = useState<Tab>("Game");
    const chaos = useLab((state) => state.chaos);
    const quality = useLab((state) => state.quality);
    const set = useLab((state) => state.set);
    const [debug, setDebug] = useState(false);

    // expose chaos to CSS so the UI itself can glitch
    useEffect(() => {
        document.documentElement.style.setProperty("--chaos", String(chaos));
    }, [chaos]);

    return (
        <div className="lab">
            <header className="lab-header">
                <Logo sub="Chaos is Vital" />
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
                    {debug ? <DebugControls /> : null}
                    <Choice
                        label="Detail"
                        value={quality}
                        options={QUALITIES}
                        onChange={(next) => set({ quality: next })}
                    />
                    <button
                        className={`btn sm ${debug ? "active" : "ghost"}`}
                        onClick={() => setDebug(!debug)}
                    >
                        Test controls
                    </button>
                </div>
            </header>
            <main className="lab-body">
                {tab === "Game" && <GameView />}
                {tab === "Sprites" && <SpriteGallery />}
                {tab === "Sound" && <SoundLab />}
                {tab === "UI Kit" && <UiKit />}
            </main>
        </div>
    );
}
