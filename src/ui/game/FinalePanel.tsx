import { FEWEST } from "../../chaos/finale";
import { currentWorld } from "../../settlement/world";
import { playSfx } from "../lab/audioBridge";
import { FROZEN, gameStore, useGame } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

const minutes = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function Gauge({ share, tone }: { share: number; tone: string }) {
    return (
        <span className={`gauge ${tone}`}>
            <i style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} />
        </span>
    );
}

/** The Grand Chaos as it stands: the stage, the hearth, and what can be done. */
export function FinalePanel() {
    const finale = useGame((state) => state.snapshot?.finale);
    const wood = useGame((state) => Math.floor(state.snapshot?.stock.wood ?? 0));
    const people = useGame((state) => state.snapshot?.villagers.length ?? 0);
    const hidden = useGame((state) => state.endingHidden);
    const paused = useGame((state) => state.speed === 0);

    if (finale?.outcome) {
        return hidden ? (
            <div className="panel finale">
                <b className="title">The story has ended</b>
                <button className="btn sm" onClick={() => gameStore.getState().set({ endingHidden: false })}>
                    See the ending
                </button>
            </div>
        ) : null;
    }

    if (!finale?.stage) {
        return null;
    }

    const { hearth, fuel, unrest } = finale;

    return (
        <div className={`panel finale ${finale.stage}`}>
            <div className="row spread">
                <b className="title">{finale.title}</b>
                <span className="num">{minutes(finale.left)}</span>
            </div>
            <Gauge share={finale.share} tone="time" />

            <div className="trials">
                {finale.trials.map((trial) => (
                    <Tip key={trial.id} content={<TipText title={trial.name}>{trial.counsel}</TipText>}>
                        <span className={`trial ${trial.state}`}>{trial.name.replace(/^The /, "")}</span>
                    </Tip>
                ))}
            </div>

            <span>{finale.text}</span>
            <span className="dim">{finale.counsel}</span>

            <div className="row spread">
                <b>The hearth</b>
                <span className="num">{Math.ceil(hearth)}%</span>
            </div>
            <Gauge share={hearth / 100} tone={hearth > 50 ? "good" : hearth > 25 ? "worn" : "dire"} />
            {hearth < 100 ? (
                <span className="dim">Builders and idle hands mend it while there is wood.</span>
            ) : null}
            {people < FEWEST + 3 ? (
                <span className="warn">With fewer than {FEWEST} people all is lost.</span>
            ) : null}

            {fuel === null ? null : (
                <span className={wood < fuel ? "warn" : ""}>
                    The hearth needs {Math.ceil(fuel)} more wood to see this through. In store: {wood}
                </span>
            )}

            {unrest ? (
                <>
                    <div className="row spread">
                        <b>Unrest</b>
                        <span className="num">
                            {Math.round(unrest.level)} {unrest.rate > 0 ? "▲" : "▼"}
                        </span>
                    </div>
                    <Gauge share={unrest.level / 100} tone="unrest" />
                    <span className="dim">Past 55 they strike at the hearth. At 100 some walk out.</span>
                </>
            ) : null}

            <span className="dim">
                Chaos feeds the end: it strikes at {Math.round(finale.menace * 100)}% strength.
            </span>

            {finale.shield > 0 ? (
                <span className="note">A Flux shield holds for {finale.shield}s.</span>
            ) : null}

            {paused && finale.deeds.length ? <span className="warn">{FROZEN}.</span> : null}

            {finale.deeds.map((deed) => (
                <Tip key={deed.id} block content={<TipText title={deed.name}>{deed.detail}</TipText>}>
                    <button
                        className="btn sm row spread deed"
                        disabled={!deed.ready || paused}
                        onClick={() => {
                            const world = currentWorld();

                            playSfx(world.finale.perform(world, deed.id) ? "ui-click" : "ui-error");
                        }}
                    >
                        <span>{deed.name}</span>
                        <span className="num">
                            {deed.done ? "done" : deed.food ? `${deed.food} food` : `${deed.flux} Flux`}
                        </span>
                    </button>
                </Tip>
            ))}
        </div>
    );
}
