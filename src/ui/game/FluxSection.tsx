import type { FluxInfo } from "../../game/buildingInfo";
import { CALM_COST, INFUSE_COST, INFUSE_UPKEEP } from "../../game/flux";
import { calm, infuse, starve } from "../../settlement/flux";
import type { World } from "../../settlement/world";
import { playSfx } from "../lab/audioBridge";
import { Tip, TipText } from "./Tooltip";

const sound = (done: boolean) => playSfx(done ? "ui-click" : "ui-error");

/** Feeding a building with Flux: what it would do, how stained it is and what can be done. */
export function FluxSection({ world, id, flux }: { world: World; id: number; flux: FluxInfo }) {
    return (
        <div className="stack" style={{ gap: 6 }}>
            <b>Flux</b>
            <span className="dim">Fed with it: {flux.boon.toLowerCase()}.</span>
            {flux.taint > 0 ? (
                <>
                    <span className="row spread">
                        <span>{flux.woken ? "Settling" : "Taint"}</span>
                        <span className="num">{Math.round(flux.taint * 100)}%</span>
                    </span>
                    <div className="meter">
                        <i style={{ width: `${flux.taint * 100}%`, background: "var(--rift)" }} />
                    </div>
                </>
            ) : null}
            <div className="row">
                {flux.woken ? (
                    <button
                        className="btn sm flux"
                        disabled={!flux.canCalm}
                        onClick={() => sound(calm(world, id))}
                    >
                        Calm it · {CALM_COST} Flux
                    </button>
                ) : flux.infused ? (
                    <button className="btn sm active" onClick={() => sound(starve(world, id))}>
                        Stop feeding it
                    </button>
                ) : (
                    <Tip
                        content={
                            <TipText title="Infuse">
                                <span>
                                    {INFUSE_COST} Flux now, then {INFUSE_UPKEEP} a day. Its taint rises while
                                    fed: stained through, it wakes
                                </span>
                                {flux.block ? <span className="warn">{flux.block}</span> : null}
                            </TipText>
                        }
                    >
                        <button
                            className="btn sm flux"
                            disabled={!!flux.block}
                            onClick={() => sound(infuse(world, id))}
                        >
                            Infuse · {INFUSE_COST} Flux
                        </button>
                    </Tip>
                )}
            </div>
        </div>
    );
}
