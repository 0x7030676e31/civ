import { useEffect, useState, type RefObject } from "react";
import type { WorldRenderer } from "../../render/worldRenderer";
import { SpriteCanvas } from "../SpriteCanvas";
import { chaosBand, ERAS, useLab } from "./labStore";
import { playSfx } from "./audioBridge";
import { BUILDABLE } from "./worldControls";

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

const EVENTS = {
    nature: [
        {
            title: "Wolves at the treeline",
            detail: "A pack circles the eastern tents. Hunters are on alert.",
        },
        { title: "Early frost", detail: "The harvest will be 20% smaller this autumn." },
    ],
    society: [
        { title: "Kindlers gather", detail: "A crowd at the temple demands festivals. Unrest +4." },
        { title: "Plague on the north road", detail: "Travellers carry fever between the huts." },
    ],
    systems: [
        { title: "Quota loop", detail: "Six builders reassigned every tick. Nothing gets built." },
        { title: "Supply cascade", detail: "The furnace is starved of tin; three workshops idle." },
    ],
    reality: [
        { title: "The ground forgets", detail: "Three tiles have rewritten themselves." },
        { title: "Rule mutation", detail: "Roads now decay twice as fast. Haulers move twice as fast." },
    ],
} as const;
type Phase = keyof typeof EVENTS;

function phasesFor(chaos: number): Phase[] {
    if (chaos < 0.2) {
        return ["nature"];
    }

    if (chaos < 0.6) {
        return ["nature", "society"];
    }

    if (chaos < 0.85) {
        return ["society", "systems"];
    }

    return ["systems", "reality"];
}

export function Hud({ rendererRef }: { rendererRef: RefObject<WorldRenderer | null> }) {
    const chaos = useLab((state) => state.chaos);
    const era = useLab((state) => state.era);
    const season = useLab((state) => state.season);
    const band = chaosBand(chaos);
    const glitchy = chaos > 0.75 ? "glitch" : "";
    const eraInfo = ERAS.find((entry) => entry.era === era);
    const [speed, setSpeed] = useState(1);

    const resources: { icon: string; value: number; change?: number }[] = [
        { icon: "icon-people", value: 38, change: 2 },
        { icon: "icon-food", value: 412, change: 14 },
        { icon: "icon-wood", value: 248, change: 9 },
        { icon: "icon-stone", value: 96, change: -3 },
        { icon: "icon-fish", value: 57, change: 4 },
        {
            icon: "icon-knowledge",
            value: band.id === "stagnation" ? 31 : 31 + Math.round(chaos * 40),
            change: band.id === "stagnation" ? 0 : 3,
        },
        { icon: "icon-flux", value: Math.round(chaos * 140), change: Math.round(chaos * 9) },
    ];

    return (
        <div className="hud">
            <div className="panel hud-era">
                <span className={`roman ${glitchy}`}>{ROMAN[era]}</span>
                <div>
                    <div style={{ fontWeight: 600 }}>{eraInfo?.name} Age</div>
                    <div className="dim" style={{ fontSize: 13, textTransform: "capitalize" }}>
                        {season}, <Clock rendererRef={rendererRef} />
                    </div>
                </div>
            </div>

            <div className="panel hud-res">
                {resources.map((resource) => (
                    <div className="res" key={resource.icon}>
                        <SpriteCanvas id={resource.icon} scale={2} />
                        <span className={`num ${glitchy}`}>{resource.value}</span>
                        {resource.change ? (
                            <span className={`num delta ${resource.change > 0 ? "up" : "down"}`}>
                                {resource.change > 0 ? "+" : ""}
                                {resource.change}
                            </span>
                        ) : null}
                    </div>
                ))}
            </div>

            <div className="panel hud-chaos">
                <div className="row" style={{ justifyContent: "space-between" }}>
                    <span style={{ fontWeight: 600 }} className={glitchy}>
                        {band.label}
                    </span>
                    <span className="num dim">
                        {band.id === "stagnation"
                            ? "research halted"
                            : band.id === "flow"
                              ? "innovation +25%"
                              : band.id === "turmoil"
                                ? "events ×3"
                                : "cascading!"}
                    </span>
                </div>
                <div className="band">
                    <i />
                    <i />
                    <i />
                    <i />
                    <span className="marker" style={{ left: `${chaos * 100}%` }} />
                </div>
                <div className="row" style={{ justifyContent: "space-between", fontSize: 12 }}>
                    <span className="dim">Grand Chaos</span>
                    <span className="num">{String(Math.floor(23 - chaos * 20)).padStart(2, "0")}:14</span>
                </div>
                <div className="clock">
                    <i style={{ width: `${30 + chaos * 65}%` }} />
                </div>
            </div>

            <div className="hud-log">
                <SkyCard rendererRef={rendererRef} />
                {phasesFor(chaos).map((phase, index) => {
                    const event = EVENTS[phase][index % EVENTS[phase].length]!;

                    return (
                        <div
                            key={phase}
                            className={`panel event ${phase} ${phase === "reality" ? glitchy : ""}`}
                        >
                            <div>
                                <b>{event.title}</b>
                                <span className="dim">{event.detail}</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            <BuildBar />

            <div className="panel hud-speed">
                {[0, 1, 2, 4].map((option) => (
                    <button
                        key={option}
                        className={`btn sm ${speed === option ? "active" : ""}`}
                        onClick={() => {
                            setSpeed(option);
                            playSfx("ui-click");
                        }}
                        aria-label={option ? `${option}x speed` : "pause"}
                    >
                        <SpeedIcon speed={option} />
                    </button>
                ))}
            </div>

            <DebugReadout rendererRef={rendererRef} />
        </div>
    );
}

const TOOLS = [
    { kind: "select", label: "Look", key: "Esc", hint: "Drag to pan" },
    { kind: "road", label: "Road", key: "R", hint: "Drag from start to end. Trees in the way are felled" },
    { kind: "foundation", label: "Foundation", key: "F", hint: "Drag to lay bare foundation to build on" },
    { kind: "clear", label: "Clear", key: "C", hint: "Drag to fell trees and clear undergrowth" },
    { kind: "demolish", label: "Remove", key: "X", hint: "Drag to remove roads and buildings" },
] as const;

function BuildBar() {
    const era = useLab((state) => state.era);
    const tool = useLab((state) => state.tool);
    const set = useLab((state) => state.set);
    const current = BUILDABLE.find((building) => tool.kind === "build" && building.id === tool.type);
    const needs = current?.placement === "street" ? "on a road or foundation" : "click to place";
    const hint = current
        ? `${current.name}, ${current.footprint?.join(" × ")} tiles: ${needs}. Right click to stop`
        : TOOLS.find((entry) => entry.kind === tool.kind)?.hint;

    return (
        <div className="hud-build">
            <div className="hud-hint">{hint}</div>

            <div className="panel hud-tools">
                {TOOLS.map((entry) => (
                    <button
                        key={entry.kind}
                        className={`btn sm ${tool.kind === entry.kind ? "active" : ""}`}
                        onClick={() => {
                            set({ tool: { kind: entry.kind } });
                            playSfx("ui-click");
                        }}
                    >
                        {entry.label}
                        <span className="num dim">{entry.key}</span>
                    </button>
                ))}
            </div>

            <div className="panel hud-buildings">
                {BUILDABLE.map((building, index) => {
                    const locked = (building.era ?? 1) > era;
                    const selected = current?.id === building.id;

                    return (
                        <button
                            key={building.id}
                            className={`btn build-btn ${selected ? "active" : ""}`}
                            title={`${building.name}${locked ? ` (unlocks in era ${ROMAN[building.era!]})` : ""}`}
                            disabled={locked}
                            onClick={() => {
                                set({ tool: { kind: "build", type: building.id } });
                                playSfx("ui-click");
                            }}
                        >
                            {index < 9 ? <span className="key">{index + 1}</span> : null}
                            <SpriteCanvas id={building.id} scale={2} fit={44} fps={locked ? 0 : undefined} />
                            <span className="era-tag">{ROMAN[building.era ?? 1]}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

/** Pixel glyphs drawn as SVG shapes, crisp at any display density. */
function SpeedIcon({ speed }: { speed: number }) {
    if (speed === 0) {
        return (
            <svg width="12" height="12" viewBox="0 0 6 6" shapeRendering="crispEdges">
                <rect x="1" y="0" width="1.5" height="6" fill="currentColor" />
                <rect x="3.5" y="0" width="1.5" height="6" fill="currentColor" />
            </svg>
        );
    }

    const arrows = Math.min(speed, 3);

    return (
        <svg
            width={6 + arrows * 4}
            height="12"
            viewBox={`0 0 ${arrows * 3 + 1} 6`}
            shapeRendering="crispEdges"
        >
            {Array.from({ length: arrows }, (_, index) => (
                <path key={index} d={`M${index * 3} 0h1v1h1v1h1v2h-1v1h-1v1h-1z`} fill="currentColor" />
            ))}
        </svg>
    );
}

/** What the weather and the hour are doing to the world. */
function SkyCard({ rendererRef }: { rendererRef: RefObject<WorldRenderer | null> }) {
    const [sky, setSky] = useState({ title: "", notes: [] as string[] });

    useEffect(() => {
        const timer = window.setInterval(() => {
            const stats = rendererRef.current?.stats;

            if (stats) {
                setSky({ title: stats.title, notes: stats.notes });
            }
        }, 500);

        return () => window.clearInterval(timer);
    }, [rendererRef]);

    return (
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
    );
}

function Clock({ rendererRef }: { rendererRef: RefObject<WorldRenderer | null> }) {
    const [text, setText] = useState("");

    useEffect(() => {
        const timer = window.setInterval(() => {
            const stats = rendererRef.current?.stats;

            if (stats) {
                setText(`${stats.clock}, ${stats.weather}`);
            }
        }, 500);

        return () => window.clearInterval(timer);
    }, [rendererRef]);

    return <span style={{ textTransform: "none" }}>{text}</span>;
}

function DebugReadout({ rendererRef }: { rendererRef: RefObject<WorldRenderer | null> }) {
    const [stats, setStats] = useState({
        fps: 0,
        chunks: 0,
        pending: 0,
        clock: "",
        weather: "",
        title: "",
        notes: [] as string[],
    });

    useEffect(() => {
        const timer = window.setInterval(() => {
            if (rendererRef.current) {
                setStats({ ...rendererRef.current.stats });
            }
        }, 500);

        return () => window.clearInterval(timer);
    }, [rendererRef]);

    return (
        <div className="hud-debug">
            {Math.round(stats.fps)} fps · {stats.chunks} chunks cached · {stats.pending} generating · drag or
            WASD to pan, wheel to zoom
        </div>
    );
}
