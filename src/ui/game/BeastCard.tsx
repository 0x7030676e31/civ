import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { useGame } from "./gameStore";

/** An animal that is not right, and whether anyone should go after it. */
export function BeastCard({ world }: { world: World }) {
    const info = useGame((state) => state.snapshot?.beast);
    const selected = useGame((state) => state.beast);
    const set = useGame((state) => state.set);

    // The snapshot may still describe the beast looked at a moment ago.
    if (selected === null || info?.id !== selected) {
        return null;
    }

    const choose = (spared: boolean) => playSfx(world.spare(info.id, spared) ? "ui-click" : "ui-error");

    return (
        <div className="panel hud-card scrolls">
            <div className="row spread">
                <div className="row" style={{ gap: 8 }}>
                    <SpriteCanvas id={info.species} variant={info.variant} scale={2} fit={64} />
                    <b>{info.name}</b>
                </div>
                <button className="btn sm ghost" onClick={() => set({ beast: null })}>
                    Close
                </button>
            </div>

            <span>{info.text}</span>
            <span className="dim">{info.ways}</span>

            <dl className="kv">
                <dt>Flux in it</dt>
                <dd>{info.flux}</dd>
                <dt>Danger to hunters</dt>
                <dd>{info.risk}</dd>
            </dl>

            <b>{info.spared ? "Left alone" : "To be hunted"}</b>
            <span className="dim">
                {info.spared
                    ? "Hunters and wardens keep away from it."
                    : "Hunters and wardens go after it when it comes near enough."}
            </span>
            <div className="row">
                <button
                    className={`btn sm ${info.spared ? "primary" : "ghost"}`}
                    onClick={() => choose(true)}
                >
                    Leave it be
                </button>
                <button
                    className={`btn sm ${info.spared ? "ghost" : "primary"}`}
                    onClick={() => choose(false)}
                >
                    Hunt it
                </button>
            </div>
        </div>
    );
}
