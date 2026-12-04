import { useEffect, useRef, useState } from "react";
import { WorldRenderer } from "../../render/worldRenderer";
import { labStore, useLab } from "./labStore";
import { Hud } from "./Hud";
import { attachWorldControls } from "./worldControls";

/**
 * Mounts the imperative renderer once. Settings flow store → renderer through a
 * direct subscription, so moving the chaos slider never re-renders this tree.
 */
export function WorldView() {
    const hostRef = useRef<HTMLDivElement>(null);
    const rendererRef = useRef<WorldRenderer | null>(null);
    const seed = useLab((state) => state.seed);
    const set = useLab((state) => state.set);
    const [seedDraft, setSeedDraft] = useState(seed);

    useEffect(() => {
        const host = hostRef.current!;

        const settings = () => {
            const { seed, season, chaos, time, weather, quality } = labStore.getState();

            return { seed, season, chaos, time, weather, quality };
        };

        const renderer = new WorldRenderer(host, settings());

        rendererRef.current = renderer;
        void renderer.start();

        const unsubscribe = labStore.subscribe(() => renderer.update(settings()));
        const stopControls = attachWorldControls(host, renderer);

        return () => {
            unsubscribe();
            stopControls();
            renderer.destroy();
        };
    }, []);

    return (
        <div className="world">
            <div ref={hostRef} className="world-view" />
            <Hud rendererRef={rendererRef} />
            <form
                className="panel"
                style={{
                    position: "absolute",
                    top: 170,
                    right: 12,
                    display: "flex",
                    gap: 6,
                    alignItems: "center",
                }}
                onSubmit={(event) => {
                    event.preventDefault();
                    set({ seed: seedDraft.trim() || "civ" });
                    (document.activeElement as HTMLElement | null)?.blur();
                }}
            >
                <span className="dim">Seed</span>
                <input
                    type="text"
                    value={seedDraft}
                    onChange={(event) => setSeedDraft(event.target.value)}
                    style={{ width: 64 }}
                />
                <button className="btn sm" type="submit">
                    Generate
                </button>
                <button
                    className="btn sm ghost"
                    type="button"
                    onClick={() => {
                        const random = Math.random().toString(36).slice(2, 8);

                        setSeedDraft(random);
                        set({ seed: random });
                    }}
                >
                    Random
                </button>
            </form>
        </div>
    );
}
