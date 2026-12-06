import { useState } from "react";
import { CALL_FROM } from "../../chaos/finale";
import type { Force } from "../../chaos/pressure";
import type { World } from "../../settlement/world";
import { playSfx } from "../lab/audioBridge";
import { inspect, useGame } from "./gameStore";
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

/** Seconds as minutes and seconds at ordinary speed. */
const clockOf = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Brings the end on before the clock is full. It takes two presses. */
function CallDown({ world }: { world: World }) {
    const finale = useGame((state) => state.snapshot?.finale);
    const [sure, setSure] = useState(false);

    if (!finale || finale.index >= 0) {
        return null;
    }

    return (
        <div className="stack">
            <button
                className={`btn sm ${sure ? "primary" : "flux"}`}
                disabled={!finale.canCall}
                onPointerLeave={() => setSure(false)}
                onClick={() => {
                    if (!sure) {
                        setSure(true);
                        playSfx("ui-click");

                        return;
                    }

                    setSure(false);
                    playSfx(world.finale.call(world) ? "ui-click" : "ui-error");
                }}
            >
                {sure ? "Press again: there is no taking it back" : "Call down the Grand Chaos"}
            </button>
            <span className="dim">
                {finale.canCall
                    ? `Facing it now adds ${finale.callBonus} to the score of a run that comes through.`
                    : `Possible once the clock is ${CALL_FROM}% full and the grace period is over.`}
            </span>
        </div>
    );
}

export function ChaosPanel({ world, onLook }: { world: World; onLook: (id: number) => void }) {
    const chaos = useGame((state) => state.snapshot?.chaos);
    const heat = useGame((state) => state.heat);
    const set = useGame((state) => state.set);
    const paused = useGame((state) => state.speed === 0);
    const surge = useGame((state) => state.snapshot?.surge ?? null);

    if (!chaos) {
        return null;
    }

    return (
        <div className="panel drop scrolls chaos-panel">
            <div className="stack">
                <ChaosBar level={chaos.level} target={chaos.target} />
                <span className="dim">{chaos.summary}</span>
            </div>

            <Tip
                block
                content={
                    <TipText title="The Grand Chaos">
                        <span>The clock runs faster the wilder things are.</span>
                        <span>When it fills, a day of omens begins, then three trials that end the run.</span>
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

            <CallDown world={world} />

            {surge === null ? null : <span className="warn">A surge breaks in {clockOf(surge)}.</span>}

            {chaos.outbreaks.map((outbreak) => (
                <button
                    key={outbreak.id}
                    className="btn sm row spread"
                    onClick={() => {
                        inspect({ outbreak: outbreak.id });
                        onLook(outbreak.id);
                    }}
                >
                    <span>
                        {outbreak.name}
                        {outbreak.anchor?.held ? " · anchored" : ""}
                    </span>
                    <span className="dim">{outbreak.where}</span>
                </button>
            ))}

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
                            disabled={!action.ready || paused}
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
