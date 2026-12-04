import { useState } from "react";
import type { Resource } from "../../game/resources";
import { FOODS } from "../../game/resources";
import { DAYS_PER_SEASON } from "../../game/calendar";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { useGame } from "./gameStore";

export const SPEEDS = [0, 1, 2, 4];

function DayPanel() {
    const snapshot = useGame((state) => state.snapshot);

    if (!snapshot) {
        return null;
    }

    const { day, season, clock, weather, graceDays } = snapshot;

    return (
        <div className="panel hud-day">
            <b>
                Day {day} · <span style={{ textTransform: "capitalize" }}>{season}</span>
            </b>
            <span className="dim">
                {clock}, {weather} · season day {((day - 1) % DAYS_PER_SEASON) + 1} of {DAYS_PER_SEASON}
            </span>
            {graceDays ? (
                <span className="grace">
                    Grace: {graceDays} {graceDays === 1 ? "day" : "days"} left
                </span>
            ) : null}
        </div>
    );
}

function Resources() {
    const snapshot = useGame((state) => state.snapshot);

    if (!snapshot) {
        return null;
    }

    const { stock, food, appetite, villagers, beds, free } = snapshot;
    const daysOfFood = appetite ? food / appetite : 0;
    const foods = FOODS.map((name) => `${name} ${Math.floor(stock[name])}`).join(", ");
    const item = (icon: string, value: string, title: string, warn = false) => (
        <div className="res" key={icon} title={title}>
            <SpriteCanvas id={icon} scale={2} />
            <span className={`num ${warn ? "warn" : ""}`}>{value}</span>
        </div>
    );
    const plain = (name: Resource) => String(Math.floor(stock[name]));

    return (
        <div className="panel hud-res">
            {item("icon-people", `${villagers.length}/${beds}`, "People and beds", villagers.length > beds)}
            {item(
                "icon-food",
                `${Math.floor(food)}`,
                `${foods}. Lasts ${daysOfFood.toFixed(1)} days at ${appetite} a day`,
                daysOfFood < 1,
            )}
            <span className={`num ${daysOfFood < 1 ? "warn" : "dim"}`}>{daysOfFood.toFixed(1)}d</span>
            {item(
                "icon-wood",
                plain("wood"),
                `Wood in store, ${Math.floor(free.wood)} not yet promised to sites`,
            )}
            {item(
                "icon-stone",
                plain("stone"),
                `Stone in store, ${Math.floor(free.stone)} not yet promised to sites`,
            )}
            {item("icon-knowledge", plain("knowledge"), "Knowledge, for advancing later")}
            {item("icon-flux", plain("flux"), "Flux, for later")}
        </div>
    );
}

function News() {
    const sky = useGame((state) => state.snapshot?.sky);
    const messages = useGame((state) => state.snapshot?.messages);

    return (
        <div className="hud-log">
            {sky ? (
                <div className="panel event systems">
                    <div>
                        <b>{sky.title}</b>
                        {sky.notes.map((note) => (
                            <span className="dim" key={note} style={{ display: "block" }}>
                                {note}
                            </span>
                        ))}
                    </div>
                </div>
            ) : null}

            {messages?.map((message) => (
                <div
                    key={message.id}
                    className={`panel event ${message.tone === "bad" ? "society" : message.tone === "good" ? "nature" : ""}`}
                >
                    <div>{message.text}</div>
                </div>
            ))}
        </div>
    );
}

function SpeedControls() {
    const speed = useGame((state) => state.speed);
    const set = useGame((state) => state.set);

    return (
        <div className="panel hud-speed">
            {SPEEDS.map((option) => (
                <button
                    key={option}
                    className={`btn sm ${speed === option ? "active" : ""}`}
                    onClick={() => {
                        set({ speed: option });
                        playSfx("ui-click");
                    }}
                >
                    {option ? `${option}×` : "Pause"}
                </button>
            ))}
        </div>
    );
}

export function GameMenu({
    seed,
    onSave,
    onNew,
}: {
    seed: string;
    onSave: () => boolean;
    onNew: (seed: string) => void;
}) {
    const [draft, setDraft] = useState(seed);
    const [note, setNote] = useState("Saved automatically");
    const [confirming, setConfirming] = useState(false);

    return (
        <form
            className="panel hud-menu"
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
            <div className="row" style={{ gap: 6 }}>
                <button
                    className="btn sm"
                    type="button"
                    onClick={() => setNote(onSave() ? "Game saved" : "The browser refused to save")}
                >
                    Save
                </button>
                <input
                    type="text"
                    value={draft}
                    placeholder="seed"
                    onChange={(event) => {
                        setDraft(event.target.value);
                        setConfirming(false);
                    }}
                    style={{ width: 72 }}
                />
                <button className={`btn sm ${confirming ? "primary" : "ghost"}`} type="submit">
                    New game
                </button>
            </div>
            <span className="dim">{note}</span>
        </form>
    );
}

export function Hud() {
    return (
        <>
            <DayPanel />
            <Resources />
            <News />
            <SpeedControls />
        </>
    );
}
