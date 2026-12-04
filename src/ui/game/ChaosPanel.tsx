import type { Force } from "../../chaos/pressure";
import type { World } from "../../settlement/world";
import { playSfx } from "../lab/audioBridge";
import { useGame } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

/** The chaos meter: its four bands, where it stands and where it is heading. */
export function ChaosBar({ level, target }: { level: number; target: number }) {
    return (
        <span className="band">
            <i />
            <i />
            <i />
            <i />
            <span className="heading" style={{ left: `${target}%` }} />
            <span className="marker" style={{ left: `${level}%` }} />
        </span>
    );
}

function Forces({ title, forces, sign }: { title: string; forces: Force[]; sign: string }) {
    return (
        <div className="forces">
            <b>{title}</b>
            {forces.length ? null : <span className="dim">Nothing yet</span>}
            {forces.map((force) => (
                <Tip key={force.label} block content={<TipText title={force.label}>{force.hint}</TipText>}>
                    <span className="row spread">
                        <span>{force.label}</span>
                        <span className="num">
                            {sign}
                            {force.value.toFixed(1)}
                        </span>
                    </span>
                </Tip>
            ))}
        </div>
    );
}

export function ChaosPanel({ world }: { world: World }) {
    const chaos = useGame((state) => state.snapshot?.chaos);
    const heat = useGame((state) => state.heat);
    const set = useGame((state) => state.set);

    if (!chaos) {
        return null;
    }

    return (
        <div className="panel drop chaos-panel">
            <div className="stack">
                <ChaosBar level={chaos.level} target={chaos.target} />
                <span className="dim">{chaos.summary}</span>
            </div>

            <Tip
                block
                content={
                    <TipText title="The Grand Chaos">
                        <span>The clock runs faster the wilder things are.</span>
                        <span>When it fills, the final trials will come. They arrive in a later update.</span>
                    </TipText>
                }
            >
                <span className="row spread">
                    <span>Grand Chaos</span>
                    <span className="num">{chaos.clock.toFixed(1)}%</span>
                </span>
                <span className="clock">
                    <i style={{ width: `${chaos.clock}%` }} />
                </span>
            </Tip>

            <div className="columns">
                <Forces title="Stirring it" forces={chaos.sources} sign="+" />
                <Forces title="Calming it" forces={chaos.sinks} sign="−" />
            </div>

            <div className="row">
                {chaos.actions.map((action) => (
                    <Tip
                        key={action.id}
                        content={
                            <TipText title={action.name}>
                                <span>{action.detail}</span>
                                <span>
                                    Costs {action.food} food. Chaos {action.effect > 0 ? "+" : "−"}
                                    {Math.abs(action.effect)}
                                    {action.flux ? `, Flux +${action.flux}` : ""}
                                </span>
                                <span className="dim">Once a day</span>
                            </TipText>
                        }
                    >
                        <button
                            className={`btn sm ${action.effect > 0 ? "flux" : ""}`}
                            disabled={!action.ready}
                            onClick={() =>
                                playSfx(world.chaos.perform(world, action.id) ? "ui-click" : "ui-error")
                            }
                        >
                            {action.name}
                            {action.wait ? <span className="num">{action.wait}</span> : null}
                        </button>
                    </Tip>
                ))}

                <Tip
                    content={
                        <TipText title="Heat overlay (H)">
                            Where chaos gathers. Troubles strike hot districts.
                        </TipText>
                    }
                >
                    <button
                        className={`btn sm ${heat ? "active" : "ghost"}`}
                        onClick={() => set({ heat: !heat })}
                    >
                        Show heat
                    </button>
                </Tip>
            </div>

            {chaos.grace ? (
                <span className="grace">No harm can come until the grace period ends.</span>
            ) : null}
        </div>
    );
}

/** A big event: the game waits until the player answers. */
export function DilemmaDialog({ world }: { world: World }) {
    const dilemma = useGame((state) => state.snapshot?.chaos.dilemma);

    if (!dilemma) {
        return null;
    }

    return (
        <div className="veil">
            <div className="panel dilemma">
                <h2 className="title">{dilemma.title}</h2>
                <p>{dilemma.text}</p>

                {dilemma.options.map((option, index) => (
                    <button
                        key={option.label}
                        className="btn choice"
                        disabled={!option.available}
                        onClick={() => playSfx(world.chaos.answer(world, index) ? "ui-click" : "ui-error")}
                    >
                        <b>{option.label}</b>
                        <span className="dim">
                            {option.detail}
                            {option.cost ? ` · costs ${option.cost}` : ""}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}
