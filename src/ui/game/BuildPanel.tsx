import { FOUNDATION_STONE, rulesFor, type Cost } from "../../game/resources";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { BUILDABLE, GROUPS } from "./buildings";
import { useGame } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

export const TOOLS = [
    { kind: "select", label: "Look", key: "Esc", hint: "Drag to pan. Click a person to look at them" },
    {
        kind: "road",
        label: "Road",
        key: "R",
        hint: "Drag from start to end. Roads are free and fell what is in the way",
    },
    {
        kind: "foundation",
        label: "Foundation",
        key: "F",
        hint: `Drag to lay foundation, ${FOUNDATION_STONE} stone a tile`,
    },
    { kind: "clear", label: "Clear", key: "C", hint: "Drag to fell trees and clear undergrowth" },
    {
        kind: "demolish",
        label: "Remove",
        key: "X",
        hint: "Drag to remove. Half of a building's materials come back",
    },
] as const;

export function costText({ wood, stone }: Cost): string {
    return [wood ? `${wood} wood` : "", stone ? `${stone} stone` : ""].filter(Boolean).join(", ") || "free";
}

function BuildingTip({
    id,
    name,
    footprint,
    street,
}: {
    id: string;
    name: string;
    footprint: string;
    street: boolean;
}) {
    const affordable = useGame((state) => state.snapshot?.affordable[id]);
    const rules = rulesFor(id);

    return (
        <TipText title={name}>
            <span>{rules.use}</span>
            <span className={affordable === false ? "warn" : ""}>
                Costs {costText(rules.cost)}
                {affordable === false ? ": not enough in store" : ""}
            </span>
            <span className="dim">
                {footprint} tiles{street ? ", on a road or foundation" : ""}
            </span>
        </TipText>
    );
}

export function BuildPanel() {
    const tool = useGame((state) => state.tool);
    const affordable = useGame((state) => state.snapshot?.affordable);
    const set = useGame((state) => state.set);

    return (
        <div className="panel drop build-panel">
            <div className="row">
                {TOOLS.map((entry) => (
                    <Tip
                        key={entry.kind}
                        content={<TipText title={`${entry.label} (${entry.key})`}>{entry.hint}</TipText>}
                    >
                        <button
                            className={`btn sm ${tool.kind === entry.kind ? "active" : ""}`}
                            onClick={() => {
                                set({ tool: { kind: entry.kind } });
                                playSfx("ui-click");
                            }}
                        >
                            {entry.label}
                        </button>
                    </Tip>
                ))}
            </div>

            <div className="groups">
                {GROUPS.map((group) => (
                    <div className="group" key={group.name}>
                        <span className="dim">{group.name}</span>
                        <div className="row">
                            {group.ids.map((id) => {
                                const building = BUILDABLE.find((entry) => entry.id === id)!;
                                const number = BUILDABLE.indexOf(building) + 1;
                                const selected = tool.kind === "build" && tool.type === id;

                                return (
                                    <Tip
                                        key={id}
                                        content={
                                            <BuildingTip
                                                id={id}
                                                name={building.name}
                                                footprint={building.footprint!.join(" × ")}
                                                street={building.placement === "street"}
                                            />
                                        }
                                    >
                                        <button
                                            className={`btn build-btn ${selected ? "active" : ""} ${affordable?.[id] === false ? "poor" : ""}`}
                                            aria-label={building.name}
                                            onClick={() => {
                                                set({ tool: { kind: "build", type: id } });
                                                playSfx("ui-click");
                                            }}
                                        >
                                            {number <= 9 ? <span className="key">{number}</span> : null}
                                            <SpriteCanvas id={id} scale={2} fit={42} />
                                        </button>
                                    </Tip>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

/** A line at the foot of the screen saying what the tool in hand does. */
export function ToolHint() {
    const tool = useGame((state) => state.tool);

    if (tool.kind === "select") {
        return null;
    }

    const building = tool.kind === "build" ? BUILDABLE.find((entry) => entry.id === tool.type) : undefined;
    const text = building
        ? `Placing: ${building.name} (${costText(rulesFor(building.id).cost)}). Right click or Esc to stop`
        : `${TOOLS.find((entry) => entry.kind === tool.kind)!.hint}. Right click or Esc to stop`;

    return <div className="hud-hint">{text}</div>;
}
