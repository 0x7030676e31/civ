import { useEffect, useRef, useState } from "react";
import { WorldRenderer } from "../../render/worldRenderer";
import { labStore, useLab } from "./labStore";
import { Hud } from "./Hud";

/** Drag to pan, wheel to zoom. Returns a function that detaches the listeners. */
function attachCameraControls(canvas: HTMLCanvasElement, renderer: WorldRenderer) {
    const listeners = new AbortController();
    const { signal } = listeners;
    let drag: { x: number; y: number } | null = null;

    canvas.addEventListener(
        "pointerdown",
        (event) => {
            drag = { x: event.clientX, y: event.clientY };
            canvas.setPointerCapture(event.pointerId);
        },
        { signal },
    );

    canvas.addEventListener(
        "pointermove",
        (event) => {
            if (drag) {
                renderer.pan(event.clientX - drag.x, event.clientY - drag.y);
                drag = { x: event.clientX, y: event.clientY };
            }
        },
        { signal },
    );

    canvas.addEventListener(
        "pointerup",
        () => {
            drag = null;
        },
        { signal },
    );

    canvas.addEventListener(
        "wheel",
        (event) => {
            event.preventDefault();
            renderer.zoomBy(event.deltaY < 0 ? 1 : -1);
        },
        { signal, passive: false },
    );

    return () => listeners.abort();
}

/**
 * Mounts the imperative renderer once. Settings flow store → renderer through a
 * direct subscription, so moving the chaos slider never re-renders this tree.
 */
export function WorldView() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rendererRef = useRef<WorldRenderer | null>(null);
    const seed = useLab((state) => state.seed);
    const set = useLab((state) => state.set);
    const [seedDraft, setSeedDraft] = useState(seed);

    useEffect(() => {
        const canvas = canvasRef.current!;
        const { seed, season, chaos } = labStore.getState();
        const renderer = new WorldRenderer(canvas, { seed, season, chaos });

        rendererRef.current = renderer;
        renderer.start();

        const unsubscribe = labStore.subscribe((state) =>
            renderer.update({ seed: state.seed, season: state.season, chaos: state.chaos }),
        );
        const stopControls = attachCameraControls(canvas, renderer);

        return () => {
            unsubscribe();
            stopControls();
            renderer.destroy();
        };
    }, []);

    return (
        <div className="world">
            <canvas ref={canvasRef} />
            <Hud rendererRef={rendererRef} />
            <form
                className="panel"
                style={{
                    position: "absolute",
                    top: 170,
                    right: 12,
                    display: "flex",
                    gap: 8,
                    alignItems: "center",
                }}
                onSubmit={(event) => {
                    event.preventDefault();
                    set({ seed: seedDraft.trim() || "civ" });
                }}
            >
                <span className="dim">Seed</span>
                <input
                    type="text"
                    value={seedDraft}
                    onChange={(event) => setSeedDraft(event.target.value)}
                    style={{ width: 110 }}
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
