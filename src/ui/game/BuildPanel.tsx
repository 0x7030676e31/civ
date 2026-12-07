import { ERAS } from "../../game/eras";
import { rulesFor, surfaceOf, type Cost } from "../../game/resources";
import type { Tool } from "../../render/buildTool";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../audioBridge";
import { BUILDABLE, CATEGORIES, entriesOf, isTool, type Entry } from "./buildings";
import { pickTool, useGame } from "./gameStore";
import { keyFor, keyName } from "./keys";
import { useSettings } from "../settingsStore";
import { Tip, TipText } from "./Tooltip";

const TOOLS = [
    {
        kind: "clear",
        label: "Clear",
        action: "clear",
        icon: "tool-fell",
        hint: "Drag to mark trees and boulders for taking down. Right-drag over marked ones to call them off",
    },
    {
        kind: "demolish",
        label: "Remove",
        action: "remove",
        icon: "tool-remove",
        hint: "Drag to mark buildings and roads for builders to take away; unstarted orders are just called off. Right-drag over marked ones to keep them",
    },
] as const;

export function costText({ wood, stone }: Cost, flux = 0): string {
    return (
        [wood ? `${wood} wood` : "", stone ? `${stone} stone` : "", flux ? `${flux} Flux` : ""]
            .filter(Boolean)
            .join(", ") || "free"
    );
}

function EntryTip({ entry }: { entry: Entry }) {
    const era = useGame((state) => state.snapshot?.era ?? 1);
    const affordable = useGame((state) => state.snapshot?.affordable[entry.id]);
    const rules = entry.surface ?? rulesFor(entry.id);
    const sprite = BUILDABLE.find((building) => building.id === entry.id);

    return (
        <TipText title={entry.name}>
            <span>{rules.use}</span>
            <span className={affordable === false ? "warn" : ""}>
                Costs {costText(rules.cost, "flux" in rules ? rules.flux : 0)}
                {entry.surface ? " a tile" : ""}
                {affordable === false ? ": not enough in store" : ""}
            </span>
            {sprite ? (
                <span className="dim">
                    {sprite.footprint!.join(" × ")} tiles
                    {sprite.placement === "street" ? ", on or beside a path" : ""}
                </span>
            ) : null}
            {entry.era > era ? (
                <span className="warn">
                    Unlocks in era {ERAS[entry.era - 1]!.numeral}: {ERAS[entry.era - 1]!.name}
                </span>
            ) : null}
        </TipText>
    );
}

function Card({ entry }: { entry: Entry }) {
    const tool = useGame((state) => state.tool);
    const era = useGame((state) => state.snapshot?.era ?? 1);
    const affordable = useGame((state) => state.snapshot?.affordable[entry.id]);
    const locked = entry.era > era;
    const { cost } = entry.surface ?? rulesFor(entry.id);
    const flux = entry.surface ? 0 : rulesFor(entry.id).flux;

    // What lies more than an age ahead is not yet imagined.
    if (entry.era > era + 1) {
        return (
            <span className="btn card-btn locked unimagined">
                <span className="mystery">?</span>
                <span className="name">Unknown</span>
            </span>
        );
    }

    return (
        <Tip content={<EntryTip entry={entry} />}>
            <button
                className={`btn card-btn ${isTool(tool, entry.tool) ? "active" : ""} ${locked ? "locked" : ""} ${affordable === false ? "poor" : ""}`}
                onClick={() => {
                    if (locked) {
                        playSfx("ui-error");

                        return;
                    }

                    pickTool(entry.tool);
                    playSfx("ui-click");
                }}
            >
                <span className="art">
                    <SpriteCanvas id={entry.id} scale={2} fit={56} />
                    {locked ? (
                        <span className="lock">
                            <SpriteCanvas id="icon-lock" scale={2} />
                        </span>
                    ) : null}
                </span>
                <span className="name">{entry.name}</span>
                <span className="cost">
                    {cost.wood ? (
                        <>
                            <SpriteCanvas id="icon-wood" scale={1} />
                            {cost.wood}
                        </>
                    ) : null}
                    {cost.stone ? (
                        <>
                            <SpriteCanvas id="icon-stone" scale={1} />
                            {cost.stone}
                        </>
                    ) : null}
                    {flux ? (
                        <>
                            <SpriteCanvas id="icon-flux" scale={1} />
                            {flux}
                        </>
                    ) : null}
                    {!cost.wood && !cost.stone && !flux ? "free" : null}
                </span>
            </button>
        </Tip>
    );
}

function ToolButton({ tool }: { tool: (typeof TOOLS)[number] }) {
    const current = useGame((state) => state.tool.kind);
    const bindings = useSettings((state) => state.bindings);

    return (
        <Tip
            content={
                <TipText title={`${tool.label} (${keyName(keyFor(bindings, tool.action))})`}>
                    {tool.hint}
                </TipText>
            }
        >
            <button
                className={`btn tab ${current === tool.kind ? "active" : ""}`}
                onClick={() => {
                    pickTool({ kind: tool.kind });
                    playSfx("ui-click");
                }}
            >
                <SpriteCanvas id={tool.icon} scale={2} />
                {tool.label}
            </button>
        </Tip>
    );
}

/** How much ordered work is still waiting. */
function Waiting() {
    const pending = useGame((state) => state.snapshot?.pending);

    if (!pending || (!pending.trees && !pending.boulders && !pending.tiles)) {
        return null;
    }

    const parts = [
        pending.trees ? `${pending.trees} trees to fell` : "",
        pending.boulders ? `${pending.boulders} boulders to break` : "",
        pending.tiles ? `${pending.tiles} tiles to lay` : "",
    ];

    return <span className="dim">Waiting: {parts.filter(Boolean).join(" · ")}</span>;
}

export function BuildPanel() {
    const category = useGame((state) => state.category);
    const era = useGame((state) => state.snapshot?.era ?? 1);
    const set = useGame((state) => state.set);
    const reach = useGame((state) => state.reach);
    const entries = entriesOf(category);

    return (
        <div className="panel drop scrolls build-panel">
            <div className="row spread build-head">
                <div className="row categories">
                    {CATEGORIES.map((entry) => (
                        <button
                            key={entry.id}
                            className={`btn category ${category === entry.id ? "active" : ""}`}
                            onClick={() => {
                                set({ category: entry.id });
                                playSfx("ui-click");
                            }}
                        >
                            <SpriteCanvas id={`cat-${entry.id}`} scale={2} />
                            {entry.label}
                        </button>
                    ))}
                </div>
                <div className="row">
                    {TOOLS.map((tool) => (
                        <ToolButton key={tool.kind} tool={tool} />
                    ))}
                    <button
                        className={`btn ${reach ? "active" : ""}`}
                        onClick={() => {
                            set({ reach: !reach });
                            playSfx("ui-click");
                        }}
                    >
                        Show reach
                    </button>
                </div>
            </div>

            <div className="era-columns">
                {ERAS.map((age) => {
                    const own = entries.filter((entry) => entry.era === age.id);

                    return own.length ? (
                        <div className={`era-column ${age.id > era ? "locked" : ""}`} key={age.id}>
                            <span className="era-title">
                                {age.id > era + 1 ? null : <SpriteCanvas id={age.icon} scale={1} />}
                                {age.numeral} · {age.id > era + 1 ? "???" : age.name}
                            </span>
                            <div className="row cards-row">
                                {own.map((entry) => (
                                    <Card key={entry.id} entry={entry} />
                                ))}
                            </div>
                        </div>
                    ) : null;
                })}
            </div>

            <Waiting />
        </div>
    );
}

function hintFor(tool: Exclude<Tool, { kind: "select" }>, turnKey: string): string {
    switch (tool.kind) {
        case "build": {
            const sprite = BUILDABLE.find((entry) => entry.id === tool.type)!;
            const cost = costText(rulesFor(tool.type).cost, rulesFor(tool.type).flux);

            return `Placing: ${sprite.name} (${cost}). ${turnKey} turns it`;
        }

        case "road":

        case "foundation": {
            const surface = surfaceOf(tool.kind === "road" ? "road" : "floor", tool.tier);

            return `${surface.name} (${costText(surface.cost)} a tile). Drag to order it`;
        }

        default:
            return TOOLS.find((entry) => entry.kind === tool.kind)!.hint;
    }
}

/** A line at the foot of the screen saying what the tool in hand does. */
export function ToolHint() {
    const tool = useGame((state) => state.tool);
    const bindings = useSettings((state) => state.bindings);

    return tool.kind === "select" ? null : (
        <div className="hud-hint">
            {hintFor(tool, keyName(keyFor(bindings, "road")))}. Right click or Esc to stop
        </div>
    );
}
