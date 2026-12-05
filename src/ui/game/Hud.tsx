import { DAYS_PER_SEASON } from "../../game/calendar";
import { ERAS } from "../../game/eras";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { gameStore, useGame } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

export const SPEEDS = [0, 1, 2, 4];

function DayPanel() {
    const snapshot = useGame((state) => state.snapshot);

    if (!snapshot) {
        return null;
    }

    const { day, season, clock, weather, graceDays, sky, daylight, canAdvance } = snapshot;
    const era = ERAS[snapshot.era - 1]!;

    return (
        <div className="panel hud-day">
            <button
                className="era-badge"
                onClick={() => {
                    gameStore.getState().set({ panel: "era" });
                    playSfx("ui-click");
                }}
            >
                <SpriteCanvas id={era.icon} scale={3} />
                <span>
                    <span className="title">{era.name}</span>
                    <span className={canAdvance ? "grace" : "dim"}>
                        {canAdvance ? "Ready to advance!" : `Era ${era.numeral} · see the ages`}
                    </span>
                </span>
            </button>
            <div>
                <b>
                    Day {day} · <span style={{ textTransform: "capitalize" }}>{season}</span>
                </b>
                <span className="dim block">
                    {clock}, {weather} · season day {((day - 1) % DAYS_PER_SEASON) + 1} of {DAYS_PER_SEASON}
                </span>
                <span className="dim block">{daylight}</span>
            </div>
            {graceDays ? (
                <Tip
                    block
                    content={
                        <TipText title="Grace period">
                            Until it ends nobody starves or leaves, and nothing burns, breaks or raids.
                        </TipText>
                    }
                >
                    <span className="grace">
                        Grace: {graceDays} {graceDays === 1 ? "day" : "days"} left
                    </span>
                </Tip>
            ) : null}
            <div className="sky-line">
                <b>{sky.title}</b>
                {sky.notes.map((note) => (
                    <span key={note} className="dim">
                        {note}
                    </span>
                ))}
            </div>
        </div>
    );
}

function News() {
    const messages = useGame((state) => state.snapshot?.messages);

    return (
        <>
            {messages?.map((message) => (
                <div
                    key={message.id}
                    className={`panel event ${message.tone === "bad" ? "society" : message.tone === "good" ? "nature" : ""}`}
                >
                    <div>{message.text}</div>
                </div>
            ))}
        </>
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

export function Hud() {
    return (
        <>
            <div className="hud-left">
                <DayPanel />
                <News />
            </div>
            <SpeedControls />
        </>
    );
}
