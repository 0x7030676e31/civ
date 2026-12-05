import { useState } from "react";
import type { TimeMode, WeatherMode } from "../../atmosphere/sky";
import { SEASONS, type Season } from "../../content/palette";
import { eraOf } from "../../game/eras";
import type { Quality } from "../../render/detail";
import type { World, WorldData } from "../../settlement/world";
import { playSfx } from "../lab/audioBridge";
import { UI_SCALES, useLab } from "../lab/labStore";
import { useGame } from "./gameStore";
import { Modal } from "./Modal";
import { clearSlot, describeSave, downloadSave, parseSave, readSlot, SLOTS, writeSlot } from "./saves";

const SEASON_CHOICES: (Season | "auto")[] = ["auto", ...SEASONS];
const TIMES: TimeMode[] = ["cycle", "dawn", "noon", "dusk", "night"];
const WEATHERS: WeatherMode[] = [
    "auto",
    "clear",
    "cloudy",
    "rain",
    "storm",
    "snow",
    "fog",
    "violet-storm",
    "ashfall",
    "flux-mist",
];
const QUALITIES: Quality[] = ["auto", "high", "low"];

const CONTROLS: [string, string][] = [
    ["Drag, W A S D, arrows", "Move around"],
    ["Mouse wheel", "Zoom"],
    ["Click", "Look at a person or a building"],
    ["Home or G", "Return to the village"],
    ["B · V · K · M", "Build, people, chaos, menu"],
    ["1 to 9", "Pick from the open page of the build panel"],
    ["R · F", "Road, floor"],
    ["C · X", "Mark for clearing, mark for removal"],
    ["H", "Show where chaos gathers"],
    ["Space", "Pause and resume"],
    ["Right click or Esc", "Put the tool away, close what is open"],
];

const PAGES = ["Game", "Settings", "Controls", "Testing"] as const;
type Page = (typeof PAGES)[number];

function Choice<T extends string>(props: {
    label: string;
    value: T;
    options: T[];
    onChange: (value: T) => void;
}) {
    return (
        <label className="row spread">
            <span>{props.label}</span>
            <select value={props.value} onChange={(event) => props.onChange(event.target.value as T)}>
                {props.options.map((option) => (
                    <option key={option}>{option}</option>
                ))}
            </select>
        </label>
    );
}

function Volume(props: { label: string; value: number; onChange: (value: number) => void }) {
    return (
        <label className="volume">
            <span>{props.label}</span>
            <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={props.value}
                onChange={(event) => props.onChange(Number(event.target.value))}
            />
            <span className="num">{Math.round(props.value * 100)}%</span>
        </label>
    );
}

interface Props {
    world: World;
    /** Writes the running game to its automatic save. */
    onSave: () => boolean;
    onNew: (seed: string) => void;
    onLoad: (data: WorldData) => boolean;
}

/** The running game in figures. */
function Summary({ world }: { world: World }) {
    const snapshot = useGame((state) => state.snapshot);

    if (!snapshot) {
        return null;
    }

    return (
        <dl className="kv summary">
            <dt>Settlement</dt>
            <dd>
                Day {snapshot.day}, {eraOf(snapshot.era).name} era, {snapshot.villagers.length} people
            </dd>
            <dt>World seed</dt>
            <dd className="num">{world.seed}</dd>
            <dt>Time played</dt>
            <dd className="num">{Math.floor(world.elapsed / 60)} min</dd>
            <dt>Grand Chaos</dt>
            <dd className="num">{Math.round(snapshot.chaos.clock)}% near</dd>
        </dl>
    );
}

function GamePage({ world, onSave, onNew, onLoad }: Props) {
    const [seed, setSeed] = useState("");
    const [note, setNote] = useState("The game saves by itself every few seconds.");
    /** The button that asks to be pressed once more. */
    const [confirming, setConfirming] = useState("");
    // Kept as state: reading storage while drawing would not be noticed when it changes.
    const [slots, setSlots] = useState(() => SLOTS.map(readSlot));

    const refresh = () => setSlots(SLOTS.map(readSlot));

    /** Runs a destructive action only on the second press of the same button. */
    const twice = (id: string, warning: string, action: () => void) => () => {
        if (confirming !== id) {
            setConfirming(id);
            setNote(warning);

            return;
        }

        setConfirming("");
        action();
    };

    const load = (data: WorldData | null) => {
        if (!data || !onLoad(data)) {
            setNote("That is not a save this version can read.");
            playSfx("ui-error");
        }
    };

    return (
        <>
            <Summary world={world} />

            <h3>Saved games</h3>
            <div className="slots">
                {SLOTS.map((slot, index) => {
                    const data = slots[index] ?? null;

                    return (
                        <div className="slot" key={slot}>
                            <span>
                                <b>Slot {slot}</b>
                                <span className="dim block">{data ? describeSave(data) : "Empty"}</span>
                            </span>
                            <button
                                className={`btn sm ${confirming === `save-${slot}` ? "primary" : ""}`}
                                onClick={() => {
                                    const store = () => {
                                        onSave();
                                        setNote(
                                            writeSlot(slot, world.save())
                                                ? `Saved to slot ${slot}.`
                                                : "The browser refused to save.",
                                        );
                                        refresh();
                                    };

                                    if (data) {
                                        twice(`save-${slot}`, "Press again to overwrite that slot.", store)();
                                    } else {
                                        store();
                                    }
                                }}
                            >
                                Save
                            </button>
                            <button
                                className={`btn sm ${confirming === `load-${slot}` ? "primary" : ""}`}
                                disabled={!data}
                                onClick={twice(
                                    `load-${slot}`,
                                    "Press again to load. The running game is replaced.",
                                    () => load(data),
                                )}
                            >
                                Load
                            </button>
                            <button
                                className={`btn sm ghost ${confirming === `clear-${slot}` ? "primary" : ""}`}
                                disabled={!data}
                                onClick={twice(`clear-${slot}`, "Press again to delete that slot.", () => {
                                    clearSlot(slot);
                                    setNote(`Slot ${slot} is empty.`);
                                    refresh();
                                })}
                            >
                                Delete
                            </button>
                        </div>
                    );
                })}
            </div>

            <div className="row">
                <button
                    className="btn sm"
                    onClick={() => {
                        onSave();
                        downloadSave(world.save());
                    }}
                >
                    Export to a file
                </button>
                <label className="btn sm">
                    Import a file
                    <input
                        type="file"
                        accept=".json,application/json"
                        hidden
                        onChange={async (event) => {
                            const file = event.target.files?.[0];

                            if (file) {
                                load(parseSave(await file.text()));
                            }
                        }}
                    />
                </label>
            </div>

            <h3>New world</h3>
            <form
                className="row"
                onSubmit={(event) => {
                    event.preventDefault();
                    twice("new", "This replaces the running game. Press again.", () =>
                        onNew(seed.trim() || Math.random().toString(36).slice(2, 8)),
                    )();
                }}
            >
                <input
                    type="text"
                    value={seed}
                    placeholder="seed, or leave empty"
                    onChange={(event) => {
                        setSeed(event.target.value);
                        setConfirming("");
                    }}
                />
                <button className={`btn sm ${confirming === "new" ? "primary" : ""}`} type="submit">
                    Start a new world
                </button>
            </form>

            <span className="note">{note}</span>
        </>
    );
}

function SettingsPage() {
    const settings = useLab((state) => state);
    const heat = useGame((state) => state.heat);
    const setGame = useGame((state) => state.set);
    const { set } = settings;

    return (
        <>
            <h3>Display</h3>
            <div className="row spread">
                <span>Interface size</span>
                <div className="row" style={{ gap: 6 }}>
                    {UI_SCALES.map((scale) => (
                        <button
                            key={scale}
                            className={`btn sm ${settings.uiScale === scale ? "active" : ""}`}
                            onClick={() => set({ uiScale: scale })}
                        >
                            {Math.round(scale * 100)}%
                        </button>
                    ))}
                </div>
            </div>
            <Choice
                label="World detail"
                value={settings.quality}
                options={QUALITIES}
                onChange={(quality) => set({ quality })}
            />
            <label className="row spread">
                <span>Show where chaos gathers (H)</span>
                <input
                    type="checkbox"
                    checked={heat}
                    onChange={(event) => setGame({ heat: event.target.checked })}
                />
            </label>

            <h3>Sound</h3>
            <Volume label="Effects" value={settings.sfxVolume} onChange={(sfxVolume) => set({ sfxVolume })} />
            <Volume
                label="Music"
                value={settings.musicOn ? settings.musicVolume : 0}
                onChange={(musicVolume) => set({ musicVolume, musicOn: musicVolume > 0 })}
            />
            <Volume
                label="Nature sounds"
                value={settings.ambienceOn ? settings.ambienceVolume : 0}
                onChange={(ambienceVolume) => set({ ambienceVolume, ambienceOn: ambienceVolume > 0 })}
            />
        </>
    );
}

/** Overrides for trying out the looks without waiting for them. */
function TestingPage({ world }: { world: World }) {
    const [note, setNote] = useState("");
    const chaos = useLab((state) => state.chaos);
    const season = useLab((state) => state.season);
    const time = useLab((state) => state.time);
    const weather = useLab((state) => state.weather);
    const set = useLab((state) => state.set);

    return (
        <>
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
            <Volume
                label={chaos === null ? "Chaos look (auto)" : "Chaos look"}
                value={chaos ?? 0}
                onChange={(next) => set({ chaos: next })}
            />
            <span className="dim">These change the running game.</span>
            <div className="row">
                <button
                    className="btn sm"
                    onClick={() => {
                        const kinds = ["leak", "blight", "whispers", "embers"] as const;
                        const started = world.chaos.outbreaks.start(
                            world,
                            kinds[Math.floor(Math.random() * 4)]!,
                        );

                        setNote(started ? "Something has broken out." : "No room for an outbreak.");
                    }}
                >
                    Break something out
                </button>
                <button
                    className="btn sm"
                    onClick={() => {
                        const wild = world.creatures.find(
                            (creature) =>
                                !creature.marked &&
                                creature.species !== "chicken" &&
                                Math.hypot(
                                    creature.walker.tile.tx - world.site.tx,
                                    creature.walker.tile.ty - world.site.ty,
                                ) < 30,
                        );

                        if (wild) {
                            world.wildlife.mark(wild);
                            setNote(`A ${wild.species} within 30 tiles of camp has changed.`);
                        } else {
                            setNote("No wild animal is near the camp.");
                        }
                    }}
                >
                    Turn an animal
                </button>
            </div>
            {note ? <span className="note">{note}</span> : null}

            <div className="row">
                <button className="btn sm ghost" onClick={() => set({ chaos: null })}>
                    Follow the game
                </button>
                <button className="btn sm ghost" onClick={() => set({ view: "lab" })}>
                    Art and sound gallery
                </button>
            </div>
        </>
    );
}

export function MenuPanel(props: Props) {
    const [page, setPage] = useState<Page>("Game");

    return (
        <Modal title="Menu" className="menu-modal">
            <nav className="row pages">
                {PAGES.map((name) => (
                    <button
                        key={name}
                        className={`btn sm ${page === name ? "active" : ""}`}
                        onClick={() => {
                            setPage(name);
                            playSfx("ui-click");
                        }}
                    >
                        {name}
                    </button>
                ))}
            </nav>

            <div className="page">
                {page === "Game" ? <GamePage {...props} /> : null}
                {page === "Settings" ? <SettingsPage /> : null}
                {page === "Controls" ? (
                    <dl className="kv">
                        {CONTROLS.map(([keys, what]) => (
                            <div key={keys} style={{ display: "contents" }}>
                                <dt>{keys}</dt>
                                <dd>{what}</dd>
                            </div>
                        ))}
                    </dl>
                ) : null}
                {page === "Testing" ? <TestingPage world={props.world} /> : null}
            </div>
        </Modal>
    );
}
