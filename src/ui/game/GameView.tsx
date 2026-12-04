import { useCallback, useEffect, useRef, useState } from "react";
import { takeSnapshot } from "../../game/snapshot";
import { WorldRenderer, type RenderSettings } from "../../render/worldRenderer";
import { currentWorld, newGame, type World } from "../../settlement/world";
import { labStore } from "../lab/labStore";
import { BuildBar } from "./BuildBar";
import { BUILDABLE } from "./buildings";
import { attachControls } from "./controls";
import { gameStore } from "./gameStore";
import { GameMenu, Hud } from "./Hud";
import { JobsPanel, VillagerCard, VillagerPanel } from "./People";

const SNAPSHOT_MS = 250;
const TYPES = BUILDABLE.map((building) => building.id);

function settings(): RenderSettings {
    const { season, chaos, time, weather, quality } = labStore.getState();
    const { speed, selected, follow } = gameStore.getState();

    return { season, chaos, time, weather, quality, speed, selected, follow };
}

/**
 * Mounts the imperative renderer for one world. Settings flow from the stores to
 * the renderer directly, and the interface reads a snapshot a few times a second,
 * so React never takes part in drawing a frame.
 */
export function GameView() {
    const hostRef = useRef<HTMLDivElement>(null);
    const rendererRef = useRef<WorldRenderer | null>(null);
    const [world, setWorld] = useState<World>(currentWorld);
    const [fps, setFps] = useState(60);

    useEffect(() => {
        const host = hostRef.current!;
        const renderer = new WorldRenderer(host, world, settings());

        rendererRef.current = renderer;
        void renderer.start();

        const publish = () => {
            gameStore.getState().set({ snapshot: takeSnapshot(world, TYPES) });
            setFps(Math.round(renderer.stats.fps));
        };

        publish();

        const timer = window.setInterval(publish, SNAPSHOT_MS);
        const sync = () => renderer.update(settings());
        const unsubscribeLab = labStore.subscribe(sync);
        const unsubscribeGame = gameStore.subscribe((state, previous) => {
            sync();

            if (state.speed === 0 && previous.speed !== 0) {
                renderer.save();
            }
        });
        const stopControls = attachControls(host, renderer);
        const saveNow = () => void renderer.save();

        // Leaving or hiding the page is the last reliable chance to keep what has happened.
        const saveIfHidden = () => {
            if (document.visibilityState === "hidden") {
                saveNow();
            }
        };

        saveNow();
        window.addEventListener("pagehide", saveNow);
        window.addEventListener("beforeunload", saveNow);
        document.addEventListener("visibilitychange", saveIfHidden);

        return () => {
            window.removeEventListener("pagehide", saveNow);
            window.removeEventListener("beforeunload", saveNow);
            document.removeEventListener("visibilitychange", saveIfHidden);
            window.clearInterval(timer);
            unsubscribeLab();
            unsubscribeGame();
            stopControls();
            renderer.save();
            renderer.destroy();
        };
    }, [world]);

    const look = useCallback((id: number) => rendererRef.current?.lookAt(id), []);

    return (
        <div className="world">
            <div ref={hostRef} className="world-view" />
            <div className="hud">
                <Hud />
                <JobsPanel world={world} />
                <VillagerPanel onLook={look} />
                <VillagerCard world={world} onLook={look} />
                <BuildBar />
                <GameMenu
                    key={world.seed}
                    seed={world.seed}
                    onSave={() => rendererRef.current?.save() ?? false}
                    onNew={(seed) => {
                        // The old renderer must not write its world over the new save on the way out.
                        rendererRef.current?.abandon();
                        gameStore.getState().set({ selected: null, follow: false, speed: 1 });
                        setWorld(newGame(seed));
                    }}
                />
                <div className="hud-debug">{fps} fps</div>
            </div>
        </div>
    );
}
