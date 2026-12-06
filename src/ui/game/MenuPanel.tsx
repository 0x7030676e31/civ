import { randomSeed } from "../../core/rng";
import { ENDINGS } from "../../game/score";
import { readRecords } from "../../game/records";
import { PastRuns } from "./PastRuns";
import { spotNear } from "../../chaos/outbreaks";
import { BREED_IDS, BREEDS } from "../../game/greatBeasts";
import { useEffect, useState } from "react";
import type { TimeMode, WeatherMode } from "../../atmosphere/sky";
import { SEASONS, type Season } from "../../content/palette";
import { eraOf } from "../../game/eras";
import { DEFAULT_GRAPHICS, type Graphics, type Quality } from "../../render/detail";
import type { World, WorldData } from "../../settlement/world";
import { playSfx } from "../lab/audioBridge";
import { labStore, UI_SCALES, useLab } from "../lab/labStore";
import { ACTIONS, FIXED, keyFor, keyName, rebind, type ActionId } from "./keys";
import { gameStore, useGame } from "./gameStore";
import { Modal } from "./Modal";
import { Dropdown, plainOptions, Switch } from "./Widgets";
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
const QUALITIES: Quality[] = ["auto", "high", "medium", "low"];

/** What the mouse does, which is not for changing. */
const MOUSE: [string, string][] = [
    ["Left click", "Use the tool, or look at a person, building or outbreak"],
    ["Left or right drag", "Move around"],
    ["Right click", "Put the tool away"],
    ["Middle click", "Open the build panel, taking up whatever is pointed at"],
    [
        "Hold a side button",
        "Glide towards the pointer (Firefox from version 162; the glide key works always)",
    ],
    ["Wheel", "Zoom"],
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
        <div className="row spread">
            <span>{props.label}</span>
            <Dropdown {...props} options={plainOptions(props.options)} />
        </div>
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
    /** Whether the gallery of every building is what is running. */
    showcase: boolean;
    /** Opens that gallery, or goes back from it. */
    onShowcase: () => void;
    /** Puts the game safely away and goes back to the home screen. */
    onHome: () => void;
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
            <dd className="num">
                {snapshot.finale.outcome
                    ? ENDINGS[snapshot.finale.outcome.ending].name
                    : snapshot.finale.stage
                      ? "upon you"
                      : `${Math.round(snapshot.chaos.clock)}% near`}
            </dd>
        </dl>
    );
}

function GamePage({ world, onSave, onNew, onLoad, onHome }: Props) {
    const home = useGame((state) => !!state.home);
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
            {home ? null : <Summary world={world} />}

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
                                disabled={home}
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
                    disabled={home}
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

            {home ? null : (
                <>
                    <h3>Main menu</h3>
                    <div className="row">
                        <button className="btn sm" onClick={onHome}>
                            Save and go to the main menu
                        </button>
                    </div>
                </>
            )}

            <h3>New world</h3>
            <form
                className="row"
                onSubmit={(event) => {
                    event.preventDefault();
                    onNew(seed.trim() || randomSeed());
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
                <button className="btn sm" type="submit">
                    Start a new world
                </button>
            </form>
            <div className="row">
                <button
                    className="btn sm"
                    onClick={() => gameStore.getState().set({ panel: null, chronicle: { seed: null } })}
                >
                    Open the Chronicle
                </button>
            </div>

            <span className="note">{note}</span>

            <h3>Past runs</h3>
            <PastRuns records={readRecords()} />
        </>
    );
}

function SettingsPage() {
    const settings = useLab((state) => state);
    const { set } = settings;
    const graphics = { ...DEFAULT_GRAPHICS, ...settings.graphics };
    const change = (patch: Partial<Graphics>) => set({ graphics: { ...graphics, ...patch } });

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
            <Switch
                label="Always show building signs"
                value={settings.showSigns}
                onChange={(showSigns) => set({ showSigns })}
            />
            <Switch
                label="Show frame rate"
                value={settings.showFps}
                onChange={(showFps) => set({ showFps })}
            />

            <h3>Quality</h3>
            <Choice
                label="World detail"
                value={settings.quality}
                options={QUALITIES}
                onChange={(quality) => set({ quality })}
            />
            <span className="dim">
                "auto" drops to low if the machine struggles. What follows can only take away from the level.
            </span>
            <Choice
                label="Sharpness"
                value={graphics.sharpness}
                options={["auto", "full", "half"]}
                onChange={(sharpness) => change({ sharpness })}
            />
            <Choice
                label="Weather particles"
                value={graphics.particles}
                options={["full", "few", "none"]}
                onChange={(particles) => change({ particles })}
            />
            <Switch label="Swaying plants" value={graphics.sway} onChange={(sway) => change({ sway })} />
            <Switch
                label="Tree and cloud shadows"
                value={graphics.shadows}
                onChange={(shadows) => change({ shadows })}
            />
            <Choice
                label="Chaos distortion and shaking"
                value={graphics.chaosEffects}
                options={["full", "gentle", "off"]}
                onChange={(chaosEffects) => change({ chaosEffects })}
            />
            <Choice
                label="Frame limit"
                value={graphics.frameLimit}
                options={["none", "60", "30"]}
                onChange={(frameLimit) => change({ frameLimit })}
            />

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

/** Every key, each of which can be changed, and what the mouse does. */
function ControlsPage() {
    const bindings = useLab((state) => state.bindings);
    const set = useLab((state) => state.set);
    const [waiting, setWaiting] = useState<ActionId | null>(null);

    useEffect(() => {
        if (!waiting) {
            return;
        }

        const listen = (event: KeyboardEvent) => {
            event.preventDefault();
            // The key being chosen must not also do whatever it does in the game.
            event.stopPropagation();

            const taken = event.code === "Escape" || /^(Digit|Shift|Control|Alt|Meta)/.test(event.code);

            if (!taken && !FIXED[event.code]) {
                set({ bindings: rebind(labStore.getState().bindings, waiting, event.code) });
            }

            setWaiting(null);
        };

        window.addEventListener("keydown", listen, true);

        return () => window.removeEventListener("keydown", listen, true);
    }, [waiting, set]);

    return (
        <>
            <h3>Mouse</h3>
            <dl className="kv">
                {MOUSE.map(([what, does]) => (
                    <div key={what} style={{ display: "contents" }}>
                        <dt>{what}</dt>
                        <dd>{does}</dd>
                    </div>
                ))}
            </dl>

            <h3>Keys</h3>
            <span className="dim">
                Click a key to change it. Arrows also move, Shift moves faster, 1 to 9 pick from the build
                panel and Esc backs out.
            </span>
            <div className="keys">
                {ACTIONS.map((action) => (
                    <div className="row spread" key={action.id}>
                        <span>{action.label}</span>
                        <button
                            className={`btn sm ${waiting === action.id ? "primary" : ""}`}
                            onClick={() => setWaiting(action.id)}
                        >
                            {waiting === action.id ? "press a key" : keyName(keyFor(bindings, action.id))}
                        </button>
                    </div>
                ))}
            </div>
            <button className="btn sm ghost" onClick={() => set({ bindings: {} })}>
                Restore the usual keys
            </button>
        </>
    );
}

/** Overrides for trying out the looks without waiting for them. */
function TestingPage({ world, showcase, onShowcase }: Pick<Props, "world" | "showcase" | "onShowcase">) {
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
            <div className="row spread">
                <span>Every building in every state</span>
                <button className="btn sm" onClick={onShowcase}>
                    {showcase ? "Back to my settlement" : "Open the gallery"}
                </button>
            </div>
            <span className="dim">These change the running game.</span>
            <div className="row">
                <button
                    className="btn sm"
                    onClick={() => {
                        const kinds = [
                            "leak",
                            "blight",
                            "whispers",
                            "embers",
                            "timepocket",
                            "bloom",
                            "hollow",
                            "echo",
                            "silence",
                        ] as const;
                        const started = world.chaos.outbreaks.start(
                            world,
                            kinds[Math.floor(Math.random() * kinds.length)]!,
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
                <button
                    className="btn sm"
                    onClick={() => {
                        const breed = BREED_IDS[Math.floor(Math.random() * BREED_IDS.length)]!;
                        const at = spotNear(world, world.site, 9, 13);
                        const beast = at && world.beasts.arrive(world, breed, at);

                        if (beast) {
                            world.fog.reveal(at.tx, at.ty, 12);
                        }

                        setNote(beast ? `${BREEDS[breed].name} is near the camp.` : "No room for a beast.");
                    }}
                >
                    Bring a great beast
                </button>
                <button
                    className="btn sm"
                    onClick={() => {
                        world.stock.knowledge += 50;
                        setNote("Fifty knowledge granted.");
                    }}
                >
                    Grant knowledge
                </button>
                <button
                    className="btn sm"
                    onClick={() => {
                        world.stock.flux += 30;
                        setNote("Thirty Flux granted.");
                    }}
                >
                    Grant Flux
                </button>
                <button
                    className="btn sm"
                    onClick={() => {
                        world.fog.reveal(world.site.tx, world.site.ty, 90);
                        setNote("The cloud is lifted far around.");
                    }}
                >
                    Lift the cloud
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

            <div className="page scrolls">
                {page === "Game" ? (
                    props.showcase ? (
                        <>
                            <span className="dim">
                                You are in the gallery. Saving and loading wait until you are back.
                            </span>
                            <button className="btn" onClick={props.onShowcase}>
                                Back to my settlement
                            </button>
                        </>
                    ) : (
                        <GamePage {...props} />
                    )
                ) : null}
                {page === "Settings" ? <SettingsPage /> : null}
                {page === "Controls" ? <ControlsPage /> : null}
                {page === "Testing" ? <TestingPage {...props} /> : null}
            </div>
        </Modal>
    );
}
