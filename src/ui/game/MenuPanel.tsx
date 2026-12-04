import { useState } from "react";
import type { TimeMode, WeatherMode } from "../../atmosphere/sky";
import { SEASONS, type Season } from "../../content/palette";
import type { Quality } from "../../render/detail";
import { useLab } from "../lab/labStore";
import { Modal } from "./Modal";

const SEASON_CHOICES: (Season | "auto")[] = ["auto", ...SEASONS];
const TIMES: TimeMode[] = ["cycle", "dawn", "noon", "dusk", "night"];
const WEATHERS: WeatherMode[] = ["auto", "clear", "cloudy", "rain", "storm", "snow", "fog"];
const QUALITIES: Quality[] = ["auto", "high", "low"];

function Choice<T extends string>(props: {
    label: string;
    value: T;
    options: T[];
    onChange: (value: T) => void;
}) {
    return (
        <label className="row spread">
            <span className="dim">{props.label}</span>
            <select value={props.value} onChange={(event) => props.onChange(event.target.value as T)}>
                {props.options.map((option) => (
                    <option key={option}>{option}</option>
                ))}
            </select>
        </label>
    );
}

/** Overrides for trying out the looks without waiting for them. */
function TestControls() {
    const chaos = useLab((state) => state.chaos);
    const season = useLab((state) => state.season);
    const time = useLab((state) => state.time);
    const weather = useLab((state) => state.weather);
    const set = useLab((state) => state.set);

    return (
        <div className="stack">
            <span className="dim">These change what you see, for testing.</span>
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
            <label className="row spread">
                <span className="dim">Chaos look</span>
                <span className="num">{chaos === null ? "auto" : `${Math.round(chaos * 100)}%`}</span>
            </label>
            <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={chaos ?? 0}
                onChange={(event) => set({ chaos: Number(event.target.value) })}
            />
            <button className="btn sm ghost" onClick={() => set({ chaos: null })}>
                Follow the game
            </button>
        </div>
    );
}

interface Props {
    seed: string;
    onSave: () => boolean;
    onNew: (seed: string) => void;
}

export function MenuPanel({ seed, onSave, onNew }: Props) {
    const [draft, setDraft] = useState(seed);
    const [note, setNote] = useState("The game saves by itself");
    const [confirming, setConfirming] = useState(false);
    const [testing, setTesting] = useState(false);
    const quality = useLab((state) => state.quality);
    const set = useLab((state) => state.set);

    return (
        <Modal title="Menu" className="menu-modal">
            <button
                className="btn sm"
                onClick={() => setNote(onSave() ? "Game saved" : "The browser refused to save")}
            >
                Save now
            </button>
            <form
                className="row"
                onSubmit={(event) => {
                    event.preventDefault();

                    if (!confirming) {
                        setConfirming(true);
                        setNote("This replaces your save. Press again.");

                        return;
                    }

                    setConfirming(false);
                    onNew(draft.trim() || Math.random().toString(36).slice(2, 8));
                }}
            >
                <input
                    type="text"
                    value={draft}
                    placeholder="seed"
                    onChange={(event) => {
                        setDraft(event.target.value);
                        setConfirming(false);
                    }}
                    style={{ width: 110 }}
                />
                <button className={`btn sm ${confirming ? "primary" : ""}`} type="submit">
                    New game
                </button>
            </form>
            <span className="dim">{note}</span>

            <Choice
                label="Detail"
                value={quality}
                options={QUALITIES}
                onChange={(next) => set({ quality: next })}
            />

            <button className={`btn sm ${testing ? "active" : "ghost"}`} onClick={() => setTesting(!testing)}>
                Test controls
            </button>
            {testing ? <TestControls /> : null}

            <button className="btn sm ghost" onClick={() => set({ view: "lab" })}>
                Art and sound gallery
            </button>
        </Modal>
    );
}
