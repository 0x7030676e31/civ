import type { ReachInfo } from "../../game/buildingInfo";
import type { World } from "../../settlement/world";
import { playSfx } from "../audioBridge";
import { costText } from "./BuildPanel";
import { Tip, TipText } from "./Tooltip";

/** How far a building reaches, what it covers now, and the way to make it reach farther. */
export function ReachSection({ world, id, reach }: { world: World; id: number; reach: ReachInfo }) {
    return (
        <>
            <div className="row spread">
                <b>Reach</b>
                <span className="num">
                    {reach.radius} tiles · level {reach.level} of {reach.levels}
                </span>
            </div>
            <span className="dim">
                Serves {reach.serves}: {reach.covers}.
            </span>

            {reach.widen && !reach.widening ? (
                <Tip
                    content={
                        <TipText title="Reach farther">
                            <span>Out to {reach.widen.radius} tiles</span>
                            <span>Costs {costText(reach.widen.cost)}</span>
                            {reach.widen.block ? <span className="warn">{reach.widen.block}</span> : null}
                        </TipText>
                    }
                >
                    <button
                        className="btn sm"
                        disabled={!!reach.widen.block}
                        onClick={() => playSfx(world.upgrade(id) ? "place-building" : "ui-error")}
                    >
                        Widen · {costText(reach.widen.cost)}
                    </button>
                </Tip>
            ) : null}
            {reach.widening ? <span className="note">Being widened</span> : null}
        </>
    );
}
