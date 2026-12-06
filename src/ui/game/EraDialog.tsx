import { CLOCK_PER_ERA } from "../../balance/chaos";
import { ERAS } from "../../game/eras";
import { BUILDING_RULES, FLOORS, ROADS } from "../../game/resources";
import { JOB_ERA, JOB_NAMES, type Job } from "../../game/jobs";
import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../audioBridge";
import { BUILDABLE } from "./buildings";
import { useGame } from "./gameStore";
import { Modal } from "./Modal";
import { Tip, TipText } from "./Tooltip";

/** What an era brings with it. */
function Unlocks({ era }: { era: number }) {
    const items = [
        ...BUILDABLE.filter((sprite) => BUILDING_RULES[sprite.id]!.era === era).map((sprite) => ({
            id: sprite.id,
            name: sprite.name,
            use: BUILDING_RULES[sprite.id]!.use,
        })),
        ...[...ROADS, ...FLOORS].filter((surface) => surface.era === era),
    ];
    const jobs = (Object.keys(JOB_ERA) as Job[]).filter((job) => JOB_ERA[job] === era);

    return (
        <>
            <div className="row unlocks">
                {items.map((item) => (
                    <Tip key={item.id} content={<TipText title={item.name}>{item.use}</TipText>}>
                        <span className="unlock">
                            <SpriteCanvas id={item.id} scale={2} fit={48} />
                        </span>
                    </Tip>
                ))}
            </div>
            {jobs.length ? <span>New work: {jobs.map((job) => JOB_NAMES[job]).join(", ")}</span> : null}
        </>
    );
}

export function EraDialog({ world }: { world: World }) {
    const snapshot = useGame((state) => state.snapshot);

    if (!snapshot) {
        return null;
    }

    const current = ERAS[snapshot.era - 1]!;
    const next = ERAS[snapshot.era];

    return (
        <Modal title="The ages" className="era-modal">
            <div className="row era-strip">
                {ERAS.map((era) => {
                    const unimagined = era.id > current.id + 1;

                    return (
                        <div
                            key={era.id}
                            className={`era-step ${era.id === current.id ? "current" : ""} ${era.id > current.id ? "ahead" : ""}`}
                        >
                            {unimagined ? (
                                <span className="mystery">?</span>
                            ) : (
                                <SpriteCanvas id={era.icon} scale={3} />
                            )}
                            <b>
                                {era.numeral} · {unimagined ? "???" : era.name}
                            </b>
                            <span className="dim">
                                {unimagined ? "Too far ahead to imagine" : era.summary}
                            </span>
                        </div>
                    );
                })}
            </div>

            {next ? (
                <>
                    <b>To reach the {next.name} era</b>
                    <div className="needs">
                        {snapshot.requirements.map(({ label, have, need }) => (
                            <span key={label} className={have >= need ? "grace" : "warn"}>
                                {have >= need ? "✓" : "✗"} {Math.min(have, need)} / {need} {label}
                            </span>
                        ))}
                    </div>
                    <span className="dim">
                        The knowledge is spent. A greater age hurries the Grand Chaos by{" "}
                        {Math.round(CLOCK_PER_ERA * 100)}% more.
                    </span>
                    <Unlocks era={next.id} />
                    <button
                        className="btn primary advance"
                        disabled={!snapshot.canAdvance}
                        onClick={() => playSfx(world.advance() ? "place-building" : "ui-error")}
                    >
                        Advance to the {next.name} era
                    </button>
                </>
            ) : (
                <span>You have reached the last age yet written. Later ones are still to come.</span>
            )}
        </Modal>
    );
}
