import { ERAS } from "../../game/eras";
import { DISCOVERIES, discoveryOf } from "../../game/research";
import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { useGame } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

/** Everything that can be worked out, age by age. Knowledge buys it. */
export function ResearchPanel({ world }: { world: World }) {
    const era = useGame((state) => state.snapshot?.era ?? 1);
    const knowledge = useGame((state) => Math.floor(state.snapshot?.stock.knowledge ?? 0));
    const research = useGame((state) => state.snapshot?.research);

    if (!research) {
        return null;
    }

    return (
        <div className="panel drop scrolls research-panel">
            <span className="row spread">
                <b>Research</b>
                <span className="num">{knowledge} knowledge</span>
            </span>

            <div className="research-ages">
                {ERAS.map((age) => (
                    <div className="research-age" key={age.id}>
                        <span className="era-title">
                            {age.id > era + 1 ? null : <SpriteCanvas id={age.icon} scale={1} />}
                            {age.numeral} · {age.id > era + 1 ? "???" : age.name}
                        </span>
                        {DISCOVERIES.filter((entry) => entry.era === age.id).map((entry) => {
                            if (age.id > era + 1) {
                                return (
                                    <span className="discovery unimagined" key={entry.id}>
                                        <span className="mystery">?</span>
                                        <span className="dim">Unknown</span>
                                    </span>
                                );
                            }

                            const state = research[entry.id];
                            const known = state === "known";

                            return (
                                <Tip
                                    key={entry.id}
                                    block
                                    content={
                                        <TipText title={entry.name}>
                                            <span>{entry.about}</span>
                                            {entry.after ? (
                                                <span className="dim">
                                                    Follows {discoveryOf(entry.after).name.toLowerCase()}
                                                </span>
                                            ) : null}
                                            {state && !known ? <span className="warn">{state}</span> : null}
                                        </TipText>
                                    }
                                >
                                    <button
                                        className={`discovery ${known ? "known" : state ? "blocked" : "ready"}`}
                                        onClick={() => {
                                            if (!known) {
                                                playSfx(
                                                    world.research(entry.id) ? "place-building" : "ui-error",
                                                );
                                            }
                                        }}
                                    >
                                        <SpriteCanvas id={entry.icon} scale={2} fit={22} />
                                        <span>
                                            {entry.name}
                                            <span className="num dim block">
                                                {known ? "Understood" : `${entry.cost} knowledge`}
                                            </span>
                                        </span>
                                    </button>
                                </Tip>
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
}
