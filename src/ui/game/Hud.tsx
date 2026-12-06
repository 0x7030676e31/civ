import { DAYS_PER_SEASON } from "../../game/calendar";
import { ERAS } from "../../game/eras";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../audioBridge";
import { useSettings } from "../settingsStore";
import { FinalePanel } from "./FinalePanel";
import { gameStore, inspect, useGame } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

export const SPEEDS = [0, 1, 2, 4];

/** The age the settlement is in, across the head of the panel, and the way into the ages. */
function EraBanner({ line }: { line?: string }) {
    const era = useGame((state) => ERAS[(state.snapshot?.era ?? 1) - 1]!);
    const ready = useGame((state) => state.snapshot?.canAdvance ?? false);

    return (
        <button
            className={`era-banner ${ready ? "ready" : ""}`}
            onClick={() => {
                gameStore.getState().set({ panel: "era" });
                playSfx("ui-click");
            }}
        >
            <span className="era-icon">
                <SpriteCanvas id={era.icon} scale={3} />
            </span>
            <span className="era-words">
                <span className="title">{era.name}</span>
                <span className="era-line">
                    {ready ? "Ready to advance!" : (line ?? `Era ${era.numeral} · view the ages`)}
                </span>
            </span>
            <span className="chevron right" />
        </button>
    );
}

function DayPanel() {
    const snapshot = useGame((state) => state.snapshot);
    const folded = useSettings((state) => state.dayCollapsed);
    // While the end is on, its panel and the rifts need the room.
    const ending = useGame((state) => !!state.snapshot?.finale.stage);
    const collapsed = folded || ending;
    const setLab = useSettings((state) => state.set);

    if (!snapshot) {
        return null;
    }

    const { day, season, clock, weather, graceDays, sky, daylight, demands, surge, upkeep } = snapshot;

    return (
        <div className="panel hud-day">
            <EraBanner line={collapsed ? `Day ${day} · ${clock} · ${sky.title}` : undefined} />

            {collapsed ? null : (
                <div className="day-body">
                    <div>
                        <b>
                            Day {day} · <span style={{ textTransform: "capitalize" }}>{season}</span>
                        </b>
                        <span className="dim block">
                            {clock}, {weather.replace("-", " ")} · season day{" "}
                            {((day - 1) % DAYS_PER_SEASON) + 1} of {DAYS_PER_SEASON}
                        </span>
                        <span className="dim block">{daylight}</span>
                    </div>
                    {surge === null ? null : (
                        <span className="warn">
                            A surge of chaos in {Math.floor(surge / 60)}:
                            {String(Math.floor(surge % 60)).padStart(2, "0")}
                        </span>
                    )}
                    {graceDays || !upkeep ? null : (
                        <span className="dim block">Repairs take {upkeep} wood each morning</span>
                    )}
                    {graceDays ? (
                        <Tip
                            block
                            content={
                                <TipText title="Grace period">
                                    Until it ends nobody starves or leaves, and nothing burns, breaks or
                                    raids.
                                </TipText>
                            }
                        >
                            <span className="grace">
                                Grace: {graceDays} {graceDays === 1 ? "day" : "days"} left
                            </span>
                        </Tip>
                    ) : null}
                    {demands
                        .filter((demand) => !demand.met)
                        .map((demand) => (
                            <span key={demand.label} className="warn">
                                Lacking: {demand.label.toLowerCase()}
                            </span>
                        ))}
                    <div className="sky-line">
                        <b>{sky.title}</b>
                        {sky.notes.map((note) => (
                            <span key={note} className="dim">
                                {note}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {ending ? null : (
                <button
                    className="fold"
                    aria-label={collapsed ? "Show the day's details" : "Fold the panel away"}
                    aria-expanded={!collapsed}
                    onClick={() => {
                        setLab({ dayCollapsed: !collapsed });
                        playSfx("ui-click");
                    }}
                >
                    <span className={`chevron ${collapsed ? "down" : "up"}`} />
                </button>
            )}
        </div>
    );
}

/** Every outbreak still going, so that none is forgotten. Clicking one goes to it. */
function Alerts({ onLook }: { onLook: (id: number) => void }) {
    const outbreaks = useGame((state) => state.snapshot?.chaos.outbreaks);
    const chosen = useGame((state) => state.outbreak);

    return (
        <>
            {outbreaks?.map((outbreak) => (
                <button
                    key={outbreak.id}
                    className={`panel alert ${outbreak.visit ? "visit" : ""} ${chosen === outbreak.id ? "chosen" : ""}`}
                    onClick={() => {
                        inspect({ outbreak: outbreak.id });
                        onLook(outbreak.id);
                        playSfx("ui-click");
                    }}
                >
                    <SpriteCanvas id="icon-alert" scale={2} />
                    <span>
                        <b>{outbreak.name}</b>
                        <span className="dim block">
                            {outbreak.where}
                            {outbreak.helpers.length ? ` · ${outbreak.helpers.length} sent` : ""}
                        </span>
                        {outbreak.visit ? null : (
                            <span className="meter">
                                <i
                                    style={{
                                        width: `${outbreak.strength * 100}%`,
                                        background: "var(--rift)",
                                    }}
                                />
                            </span>
                        )}
                    </span>
                </button>
            ))}
        </>
    );
}

function News() {
    const messages = useGame((state) => state.snapshot?.messages);
    const standing = useGame((state) => state.snapshot?.chaos.outbreaks);

    return (
        <>
            {messages
                // An outbreak still going has its own card, so its announcement is not repeated.
                ?.filter((message) => !standing?.some((entry) => entry.id === message.outbreak))
                .map((message) => (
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

export function Hud({ onLookAtOutbreak }: { onLookAtOutbreak: (id: number) => void }) {
    const ending = useGame((state) => !!state.snapshot?.finale.stage);

    return (
        <>
            <div className="hud-left scrolls">
                <FinalePanel />
                {ending ? <Alerts onLook={onLookAtOutbreak} /> : null}
                <DayPanel />
                {ending ? null : <Alerts onLook={onLookAtOutbreak} />}
                <News />
            </div>
            <SpeedControls />
        </>
    );
}
