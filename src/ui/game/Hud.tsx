import { DAYS_PER_SEASON } from "../../game/calendar";
import { playSfx } from "../lab/audioBridge";
import { useGame } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

export const SPEEDS = [0, 1, 2, 4];

function DayPanel() {
    const snapshot = useGame((state) => state.snapshot);

    if (!snapshot) {
        return null;
    }

    const { day, season, clock, weather, graceDays, sky } = snapshot;

    return (
        <div className="panel hud-day">
            <Tip
                block
                content={
                    <TipText title="Calendar">
                        <span>A day lasts 5 minutes, a season {DAYS_PER_SEASON} days.</span>
                        <span>Nothing grows in winter and the water freezes.</span>
                    </TipText>
                }
            >
                <b>
                    Day {day} · <span style={{ textTransform: "capitalize" }}>{season}</span>
                </b>
                <span className="dim">
                    {clock}, {weather} · season day {((day - 1) % DAYS_PER_SEASON) + 1} of {DAYS_PER_SEASON}
                </span>
            </Tip>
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
            <Tip
                block
                content={
                    <TipText title={sky.title}>
                        {sky.notes.map((note) => (
                            <span key={note}>{note}</span>
                        ))}
                    </TipText>
                }
            >
                <span className="sky-line">
                    <b>{sky.title}</b>
                    <span className="dim">{sky.notes[0]}</span>
                </span>
            </Tip>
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
                <Tip
                    key={option}
                    content={
                        <TipText title={option ? `${option}× speed` : "Pause (Space)"}>
                            {option ? "" : "You can still look around and give orders."}
                        </TipText>
                    }
                >
                    <button
                        className={`btn sm ${speed === option ? "active" : ""}`}
                        onClick={() => {
                            set({ speed: option });
                            playSfx("ui-click");
                        }}
                    >
                        {option ? `${option}×` : "Pause"}
                    </button>
                </Tip>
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
