import { ANCHOR_COST, ANCHOR_UPKEEP } from "../../game/flux";
import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { useGame, FROZEN } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

/** An outbreak, and the ways of dealing with it. */
export function OutbreakCard({ world }: { world: World }) {
    const outbreak = useGame((state) =>
        state.snapshot?.chaos.outbreaks.find((entry) => entry.id === state.outbreak),
    );
    const paused = useGame((state) => state.speed === 0);
    const set = useGame((state) => state.set);

    if (!outbreak) {
        return null;
    }

    const sound = (done: boolean) => playSfx(done ? "ui-click" : "ui-error");

    return (
        <div className="panel hud-card scrolls">
            <div className="row spread">
                <div className="row" style={{ gap: 8 }}>
                    <SpriteCanvas id="icon-alert" scale={3} />
                    <div>
                        <b>{outbreak.name}</b>
                        <span className="dim block">{outbreak.where}</span>
                    </div>
                </div>
                <button className="btn sm ghost" onClick={() => set({ outbreak: null })}>
                    Close
                </button>
            </div>

            <span>{outbreak.text}</span>
            {paused ? <span className="warn">{FROZEN}.</span> : null}
            {outbreak.anchor?.held ? null : <span className="warn">{outbreak.threat}</span>}

            {outbreak.anchor?.held ? (
                <>
                    <b>Anchored</b>
                    <span className="grace">{outbreak.anchor.boon}.</span>
                    <span className="dim">
                        {outbreak.anchor.warded
                            ? "A ward stone holds it for nothing."
                            : `It costs ${ANCHOR_UPKEEP} Flux a day, and breaks loose without it.`}
                    </span>
                    <div className="row">
                        <button
                            className="btn sm ghost"
                            onClick={() => sound(world.chaos.outbreaks.close(world, outbreak.id))}
                        >
                            Let it close
                        </button>
                    </div>
                </>
            ) : null}

            {outbreak.visit || outbreak.anchor?.held ? null : (
                <>
                    <div className="stack" style={{ gap: 4 }}>
                        <span className="row spread">
                            <span>Strength</span>
                            <span className="num">{Math.round(outbreak.strength * 100)}%</span>
                        </span>
                        <div className="meter">
                            <i style={{ width: `${outbreak.strength * 100}%`, background: "var(--rift)" }} />
                        </div>
                        <span className="row spread">
                            <span>Contained</span>
                            <span className="num">{Math.round(outbreak.contained * 100)}%</span>
                        </span>
                        <div className="meter">
                            <i style={{ width: `${outbreak.contained * 100}%` }} />
                        </div>
                    </div>

                    <b>Send people</b>
                    <span className="dim">
                        Slower, but contained by hand it gives {outbreak.reward}. Wardens, priests and
                        flux-weavers do it best.
                    </span>
                    <span>{outbreak.helpers.join(", ") || "Nobody has been sent"}</span>
                    <div className="row">
                        <button
                            className="btn sm primary"
                            disabled={!outbreak.canSend || paused}
                            onClick={() => sound(world.dispatch(outbreak.id))}
                        >
                            Send one
                        </button>
                        <button
                            className="btn sm ghost"
                            disabled={!outbreak.helpers.length || paused}
                            onClick={() => sound(world.recall(outbreak.id))}
                        >
                            Call one back
                        </button>
                    </div>
                    {outbreak.canSend || outbreak.helpers.length ? null : (
                        <span className="warn">No warden, priest, flux-weaver or idle hand is free.</span>
                    )}
                </>
            )}

            {outbreak.anchor && !outbreak.anchor.held ? (
                <div className="stack" style={{ gap: 4 }}>
                    <b>Or keep it</b>
                    <span className="dim">
                        {outbreak.anchor.boon}. Held by a ward, or by {ANCHOR_UPKEEP} Flux a day.
                    </span>
                    <div className="row">
                        <button
                            className="btn sm flux"
                            disabled={!outbreak.anchor.affordable || paused}
                            onClick={() => sound(world.chaos.outbreaks.anchor(world, outbreak.id))}
                        >
                            Anchor it · {ANCHOR_COST} Flux
                        </button>
                    </div>
                </div>
            ) : null}

            <div className="row" style={{ display: outbreak.anchor?.held ? "none" : undefined }}>
                <Tip
                    content={
                        <TipText title={outbreak.pay.label}>
                            {outbreak.visit
                                ? "Two newcomers, with their troubles"
                                : "Ends it at once, but nothing is gained from it"}
                        </TipText>
                    }
                >
                    <button
                        className="btn sm"
                        disabled={!outbreak.pay.affordable || paused}
                        onClick={() => sound(world.chaos.outbreaks.pay(world, outbreak.id))}
                    >
                        {outbreak.pay.label} · {outbreak.pay.cost}
                    </button>
                </Tip>
                {outbreak.visit ? (
                    <button
                        className="btn sm ghost"
                        onClick={() => sound(world.chaos.outbreaks.dismiss(world, outbreak.id))}
                    >
                        Send them on
                    </button>
                ) : null}
            </div>
        </div>
    );
}
