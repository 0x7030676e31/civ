import { FOUNDATION_STONE, rulesFor, type Cost } from "../../game/resources";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { BUILDABLE } from "./buildings";
import { useGame } from "./gameStore";

const TOOLS = [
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

export function BuildBar() {
    const tool = useGame((state) => state.tool);
    const affordable = useGame((state) => state.snapshot?.affordable);
    const set = useGame((state) => state.set);
    const current = BUILDABLE.find((building) => tool.kind === "build" && building.id === tool.type);
    const rules = current ? rulesFor(current.id) : null;
    const where = current?.placement === "street" ? " Goes on a road or foundation." : "";
    const hint = current
        ? `${current.name} (${costText(rules!.cost)}). ${rules!.use}.${where}`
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
                {BUILDABLE.map((building, index) => (
                    <button
                        key={building.id}
                        className={`btn build-btn ${current?.id === building.id ? "active" : ""} ${affordable?.[building.id] === false ? "poor" : ""}`}
                        title={`${building.name}: ${costText(rulesFor(building.id).cost)}`}
                        onClick={() => {
                            set({ tool: { kind: "build", type: building.id } });
                            playSfx("ui-click");
                        }}
                    >
                        {index < 9 ? <span className="key">{index + 1}</span> : null}
                        <SpriteCanvas id={building.id} scale={2} fit={42} />
                    </button>
                ))}
            </div>
        </div>
    );
}
