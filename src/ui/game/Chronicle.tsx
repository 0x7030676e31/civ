import { useEffect, useMemo, useState } from "react";
import {
    ARMS,
    BOONS,
    LANDS,
    chooseSite,
    embersOf,
    forget,
    forgetBlock,
    lockedFor,
    readLedger,
    startOf,
    unlock,
    type Arm,
    type Ledger,
    type Start,
} from "../../game/chronicle";
import { playSfx } from "../lab/audioBridge";
import { gameStore, useGame } from "./gameStore";

/** The light each arm of the constellation gives. */
const LIGHT: Record<Arm, string> = {
    heritage: "#f2bc4c",
    lands: "#8fc765",
    wardens: "#72bac3",
    kindlers: "#df499d",
};

const WIDTH = 760;
const HEIGHT = 488;
const CENTRE = { x: 380, y: 255 };

interface Node {
    id: string;
    name: string;
    about: string;
    cost: number;
    arm: Arm;
    x: number;
    y: number;
    /** The star it hangs from; the first fire when there is none. */
    from: string | null;
    excludes: string[];
    land: boolean;
}

const NODES: Node[] = [
    ...LANDS.map<Node>((land) => ({
        id: land.id,
        name: land.name,
        about: land.about,
        cost: land.cost,
        arm: "lands",
        x: land.x,
        y: land.y,
        from: null,
        excludes: [],
        land: true,
    })),
    ...BOONS.map<Node>((boon) => ({
        id: boon.id,
        name: boon.name,
        about: boon.about,
        cost: boon.cost,
        arm: boon.arm,
        x: boon.x,
        y: boon.y,
        from: boon.after ?? null,
        excludes: boon.excludes ?? [],
        land: false,
    })),
];

/** The outline of a star of the given number of points. */
function starPath(x: number, y: number, outer: number, inner: number, points: number): string {
    const corners = Array.from({ length: points * 2 }, (_, index) => {
        const angle = (index * Math.PI) / points - Math.PI / 2;
        const radius = index % 2 ? inner : outer;

        return `${(x + Math.cos(angle) * radius).toFixed(1)} ${(y + Math.sin(angle) * radius).toFixed(1)}`;
    });

    return `M${corners.join("L")}Z`;
}

const nodeOf = (id: string) => NODES.find((node) => node.id === id)!;

/** Faint stars scattered over the page, always in the same places. */
const DUST = Array.from({ length: 70 }, (_, index) => ({
    x: (index * 137.5) % WIDTH,
    y: (index * 71.3 + (index % 7) * 29) % HEIGHT,
    r: index % 5 === 0 ? 1.4 : 0.8,
}));

/**
 * What the people remember from the runs before, drawn as a constellation. Embers earned by the
 * score of every run light new stars; the arms of the Wardens and the Kindlers rival each other,
 * and some stars cannot be held together. With a seed it also opens a new run; without, it is
 * only to be read and spent from.
 */
export function Chronicle({ onBegin }: { onBegin: (seed: string, start: Start) => void }) {
    const open = useGame((state) => state.chronicle);
    const running = useGame((state) => !state.home && !state.snapshot?.finale.outcome);
    const [ledger, setLedger] = useState<Ledger>(readLedger);
    const [picked, setPicked] = useState<string>("meadow");

    const close = () => gameStore.getState().set({ chronicle: null });

    useEffect(() => {
        if (!open) {
            return;
        }

        setLedger(readLedger());

        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                close();
            }
        };

        window.addEventListener("keydown", onKey);

        return () => window.removeEventListener("keydown", onKey);
    }, [open]);

    const rivals = useMemo(
        () =>
            NODES.flatMap((node) =>
                node.excludes
                    .filter((other) => node.id < other)
                    .map((other) => [node, nodeOf(other)] as const),
            ),
        [],
    );

    if (!open) {
        return null;
    }

    const own = (id: string) => ledger.owned.includes(id);
    const start = startOf(ledger);
    const seed = open.seed;
    const node = nodeOf(picked);
    const why = lockedFor(ledger, node.id);
    const kept = own(node.id);
    const holdBlock = kept ? forgetBlock(ledger, node.id) : null;

    const act = (action: () => Ledger) => {
        playSfx("ui-click");
        setLedger(action());
    };

    const state = (item: Node): "kept" | "open" | "dim" | "closed" => {
        const reason = lockedFor(ledger, item.id);

        return own(item.id) ? "kept" : !reason ? "open" : reason.startsWith("Closed") ? "closed" : "dim";
    };

    return (
        <div className="veil" onPointerDown={(event) => event.target === event.currentTarget && close()}>
            <div className="panel modal scrolls chronicle">
                <div className="row spread">
                    <h2 className="title">The Chronicle</h2>
                    <div className="row">
                        <span className="embers">{embersOf(ledger)} embers</span>
                        <button className="btn sm ghost" onClick={close}>
                            Close (Esc)
                        </button>
                    </div>
                </div>

                <svg className="constellation" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group">
                    <defs>
                        {(Object.keys(LIGHT) as Arm[]).map((arm) => (
                            <radialGradient key={arm} id={`glow-${arm}`}>
                                <stop offset="0" stopColor={LIGHT[arm]} stopOpacity="0.55" />
                                <stop offset="0.45" stopColor={LIGHT[arm]} stopOpacity="0.16" />
                                <stop offset="1" stopColor={LIGHT[arm]} stopOpacity="0" />
                            </radialGradient>
                        ))}
                        <radialGradient id="glow-fire">
                            <stop offset="0" stopColor="#fff2bd" stopOpacity="0.8" />
                            <stop offset="0.4" stopColor="#fbd975" stopOpacity="0.25" />
                            <stop offset="1" stopColor="#fbd975" stopOpacity="0" />
                        </radialGradient>
                    </defs>

                    {DUST.map((dust, index) => (
                        <circle key={index} className="dust" cx={dust.x} cy={dust.y} r={dust.r} />
                    ))}

                    {(Object.keys(ARMS) as Arm[]).map((arm) => {
                        const at = {
                            heritage: { x: 380, y: 28 },
                            lands: { x: 380, y: 476 },
                            wardens: { x: 100, y: 330 },
                            kindlers: { x: 670, y: 400 },
                        }[arm];

                        return (
                            <text
                                key={arm}
                                className="arm-name"
                                x={at.x}
                                y={at.y}
                                textAnchor="middle"
                                fill={LIGHT[arm]}
                            >
                                {ARMS[arm].name}
                            </text>
                        );
                    })}

                    {rivals.map(([one, other]) => (
                        <line
                            key={`${one.id}-${other.id}`}
                            className="rival"
                            x1={one.x}
                            y1={one.y}
                            x2={other.x}
                            y2={other.y}
                        />
                    ))}

                    {NODES.map((item) => {
                        const parent = item.from ? nodeOf(item.from) : CENTRE;
                        const lit = own(item.id) && (!item.from || own(item.from));

                        return (
                            <line
                                key={`edge-${item.id}`}
                                className={`thread ${lit ? "lit" : ""}`}
                                x1={parent.x}
                                y1={parent.y}
                                x2={item.x}
                                y2={item.y}
                                stroke={lit ? LIGHT[item.arm] : undefined}
                            />
                        );
                    })}

                    <circle cx={CENTRE.x} cy={CENTRE.y} r={46} fill="url(#glow-fire)" />
                    <path className="first-fire" d={starPath(CENTRE.x, CENTRE.y, 17, 6, 8)} />
                    <circle cx={CENTRE.x} cy={CENTRE.y} r={4} fill="#fff2bd" />
                    <text className="star-name" x={CENTRE.x} y={CENTRE.y + 30} textAnchor="middle">
                        The first fire
                    </text>

                    {NODES.map((item) => {
                        const mode = state(item);
                        const light = LIGHT[item.arm];
                        const chosen = item.land && start.site === item.id;
                        // Dearer stars burn larger.
                        const size = 9.5 + Math.min(item.cost, 1800) / 220;

                        return (
                            <g
                                key={item.id}
                                className={`star ${mode} ${picked === item.id ? "picked" : ""}`}
                                role="button"
                                tabIndex={0}
                                aria-label={item.name}
                                onClick={() => setPicked(item.id)}
                                onKeyDown={(event) => event.key === "Enter" && setPicked(item.id)}
                            >
                                <circle className="hit" cx={item.x} cy={item.y} r={24} />
                                {mode === "kept" ? (
                                    <circle
                                        cx={item.x}
                                        cy={item.y}
                                        r={size * 3}
                                        fill={`url(#glow-${item.arm})`}
                                    />
                                ) : null}
                                {item.land ? (
                                    <>
                                        <circle
                                            className="core"
                                            cx={item.x}
                                            cy={item.y}
                                            r={size * 0.75}
                                            fill={mode === "kept" ? light : "#2e1f2e"}
                                            stroke={light}
                                        />
                                        <ellipse
                                            className="ring"
                                            cx={item.x}
                                            cy={item.y}
                                            rx={size * 1.35}
                                            ry={size * 0.42}
                                            transform={`rotate(-18 ${item.x} ${item.y})`}
                                            stroke={light}
                                        />
                                        {chosen ? (
                                            <circle
                                                className="chosen-ring"
                                                cx={item.x}
                                                cy={item.y}
                                                r={size * 1.15}
                                            />
                                        ) : null}
                                    </>
                                ) : (
                                    <>
                                        <path
                                            className="core"
                                            d={starPath(
                                                item.x,
                                                item.y,
                                                size,
                                                size * 0.38,
                                                item.id.length % 2 ? 4 : 5,
                                            )}
                                            fill={mode === "kept" ? light : "#2e1f2e"}
                                            stroke={light}
                                        />
                                        {mode === "kept" ? (
                                            <>
                                                <path
                                                    className="flare"
                                                    d={`M${item.x - size * 1.5} ${item.y}H${item.x + size * 1.5}M${item.x} ${item.y - size * 1.5}V${item.y + size * 1.5}`}
                                                    stroke={light}
                                                />
                                                <circle cx={item.x} cy={item.y} r={2} fill="#fff2bd" />
                                            </>
                                        ) : null}
                                    </>
                                )}
                                {mode === "closed" ? (
                                    <path
                                        className="cross"
                                        d={`M${item.x - 4} ${item.y - 4}L${item.x + 4} ${item.y + 4}M${item.x + 4} ${item.y - 4}L${item.x - 4} ${item.y + 4}`}
                                    />
                                ) : null}
                                <text
                                    className="star-name"
                                    x={item.x}
                                    y={item.y + size + 17}
                                    textAnchor="middle"
                                >
                                    {item.name}
                                </text>
                            </g>
                        );
                    })}
                </svg>

                <div className="star-card" style={{ borderColor: LIGHT[node.arm] }}>
                    <div className="row spread">
                        <b style={{ color: LIGHT[node.arm] }}>{node.name}</b>
                        <span className="dim">
                            {ARMS[node.arm].name}
                            {node.cost ? ` · ${node.cost} embers` : ""}
                        </span>
                    </div>
                    <span>{node.about}</span>
                    {node.excludes.length ? (
                        <span className="dim">
                            Rivals: {node.excludes.map((other) => nodeOf(other).name).join(", ")}. Only one of
                            the two can be held.
                        </span>
                    ) : null}
                    <div className="row">
                        {kept ? (
                            <>
                                {node.land ? (
                                    <button
                                        className={`btn sm ${start.site === node.id ? "primary" : ""}`}
                                        disabled={start.site === node.id}
                                        onClick={() => act(() => chooseSite(node.id as never))}
                                    >
                                        {start.site === node.id ? "Begin here" : "Begin here next time"}
                                    </button>
                                ) : (
                                    <span className="note">Remembered</span>
                                )}
                                {node.id === "meadow" ? null : (
                                    <button
                                        className="btn sm ghost"
                                        disabled={!!holdBlock}
                                        onClick={() => act(() => forget(node.id))}
                                    >
                                        {holdBlock ?? `Give up for ${node.cost} embers back`}
                                    </button>
                                )}
                            </>
                        ) : (
                            <button
                                className="btn sm"
                                disabled={!!why}
                                onClick={() => act(() => unlock(node.id))}
                            >
                                {why && why !== "Not enough embers"
                                    ? why
                                    : why
                                      ? `Need ${node.cost} embers`
                                      : `Light it · ${node.cost}`}
                            </button>
                        )}
                    </div>
                </div>

                {seed !== null ? (
                    <div className="row">
                        <button
                            className="btn primary"
                            onClick={() => {
                                playSfx("ui-click");
                                close();
                                onBegin(seed, start);
                            }}
                        >
                            Begin the run
                        </button>
                        <span className="note">
                            {running ? "This replaces the running game. " : ""}
                            {start.boons.length} memories carried to{" "}
                            {LANDS.find((land) => land.id === start.site)!.name.toLowerCase()}.
                        </span>
                    </div>
                ) : null}
            </div>
        </div>
    );
}
