import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { randomSeed } from "../../core/rng";
import { FLOORS, ROADS } from "../../game/resources";
import { DEFAULT_GRAPHICS } from "../../render/detail";
import { takeSnapshot } from "../../game/snapshot";
import { WorldRenderer, type RenderSettings } from "../../render/worldRenderer";
import { randomPostcard, type Look, type Postcard } from "../../settlement/postcard";
import { createShowcase, type Showcase } from "../../settlement/showcase";
import { type World } from "../../settlement/world";
import { type WorldData } from "../../settlement/data";
import { currentWorld, loadWorld, newGame } from "../../settlement/current";
import { playSfx } from "../audioBridge";
import { settingsStore, useSettings } from "../settingsStore";
import { Chronicle } from "./Chronicle";
import { EndingScreen } from "./EndingScreen";
import { Herald } from "./Herald";
import { HomeScreen } from "./HomeScreen";
import { ReturnButton } from "./ReturnButton";
import { BuildPanel, ToolHint } from "./BuildPanel";
import { BuildingCard } from "./BuildingCard";
import { EraDialog } from "./EraDialog";
import { BUILDABLE } from "./buildings";
import { BeastCard } from "./BeastCard";
import { ChaosPanel } from "./ChaosPanel";
import { OutbreakCard } from "./OutbreakCard";
import { StoresPanel } from "./StoresPanel";
import { AgeBanner } from "./AgeBanner";
import { ResearchPanel } from "./ResearchPanel";
import { SiteCard } from "./SiteCard";
import { attachControls } from "./controls";
import { gameStore, MODAL, useGame } from "./gameStore";
import { Hud } from "./Hud";
import { MenuPanel } from "./MenuPanel";
import { PeoplePanel, VillagerCard } from "./People";
import { ShowcaseLabels, ShowcasePanel } from "./Showcase";
import { TooltipLayer } from "./Tooltip";
import { TopBar } from "./TopBar";

const SNAPSHOT_MS = 250;
const TYPES = [...BUILDABLE.map((building) => building.id), ...[...ROADS, ...FLOORS].map(({ id }) => id)];

/** The first picture of the home screen is made once, however often the page asks. */
let firstCard: Postcard | null = null;

function openingCard(): Postcard {
    firstCard ??= randomPostcard();

    return firstCard;
}

function settings(): RenderSettings {
    const { season, chaos, time, weather, quality, graphics, showSigns } = settingsStore.getState();
    const { speed, selected, building, outbreak, beast, site, follow, heat, reach, panel, arrival, home } =
        gameStore.getState();

    return {
        season: home ? home.season : season,
        chaos: home ? 0 : chaos,
        time: home ? home.time : time,
        weather: home ? home.weather : weather,
        quality,
        graphics: { ...DEFAULT_GRAPHICS, ...graphics },
        // On the home screen the villages live on, unless the machine is asked to take it easy.
        speed: home
            ? quality === "low"
                ? 0
                : 1
            : arrival !== null || (panel && MODAL.includes(panel))
              ? 0
              : speed,
        selected,
        building,
        outbreak,
        beast,
        site,
        follow,
        signs: home ? false : showSigns,
        heat: heat || panel === "chaos",
        reach,
    };
}

/**
 * Mounts the imperative renderer for one world. Settings flow from the stores to
 * the renderer directly, and the interface reads a snapshot a few times a second,
 * so React never takes part in drawing a frame.
 */
export function GameView() {
    const hostRef = useRef<HTMLDivElement>(null);
    const rendererRef = useRef<WorldRenderer | null>(null);
    const enteredFromHome = useRef(false);
    const [world, setWorld] = useState<World>(() => {
        const card = openingCard();

        gameStore.setState({ home: card.look });

        return card.world;
    });
    const home = useGame((state) => !!state.home);
    /** Dark between one picture and the next. */
    const [veil, setVeil] = useState(false);
    const [fps, setFps] = useState(60);
    /** The gallery of every building, while it is being looked at in place of the game. */
    const [gallery, setGallery] = useState<Showcase | null>(null);
    const showcase = gallery?.world === world ? gallery : null;
    const panel = useGame((state) => state.panel);
    const uiScale = useSettings((state) => state.uiScale);
    const showFps = useSettings((state) => state.showFps);

    useEffect(() => {
        const host = hostRef.current!;
        const renderer = new WorldRenderer(host, world, settings());

        rendererRef.current = renderer;
        void renderer.start();

        // A picture for the home screen is only looked at: it is never saved and cannot be played.
        const look = gameStore.getState().home;

        if (look) {
            renderer.abandon();
            renderer.shot(look.shot.x, look.shot.y, look.shot.zoom, look.shot.dx, look.shot.dy);
        }

        const publish = () => {
            const before = gameStore.getState().snapshot;
            const snapshot = takeSnapshot(
                world,
                TYPES,
                gameStore.getState().building,
                gameStore.getState().beast,
            );
            // A new age is announced the moment it is seen.
            const advanced = before && snapshot.era > before.era;

            const { finale } = snapshot;
            const turned = before && finale.index !== before.finale.index && finale.stage;
            const ended = finale.outcome && !before?.finale.outcome;

            if (turned || ended) {
                playSfx("flux-harvest");
            }

            // The end is written down at once, so that nothing can bring back what came before it.
            if (ended) {
                renderer.save();
            }

            gameStore.getState().set({
                snapshot,
                away: renderer.stray(),
                // The end is not to be missed at speed.
                ...(turned
                    ? {
                          speed: Math.min(1, gameStore.getState().speed),
                          herald: { title: finale.title, text: finale.text, key: finale.index },
                      }
                    : {}),
                ...(ended ? { panel: null, herald: null, endingHidden: false } : {}),
                ...(advanced ? { arrival: snapshot.era, panel: null } : {}),
            });
            setFps(Math.round(renderer.stats.fps));
        };

        publish();

        const timer = window.setInterval(publish, SNAPSHOT_MS);
        const sync = () => renderer.update(settings());
        const unsubscribeLab = settingsStore.subscribe(sync);
        const unsubscribeGame = gameStore.subscribe((state, previous) => {
            sync();

            // A newly clicked building is described at once.
            if (state.building !== previous.building && state.building !== null) {
                publish();
            }

            if (state.speed === 0 && previous.speed !== 0) {
                renderer.save();
            }
        });
        const stopControls = look ? () => {} : attachControls(host, renderer);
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
    const goHome = useCallback(() => rendererRef.current?.goHome(), []);
    const lookAtOutbreak = useCallback((id: number) => rendererRef.current?.lookAtOutbreak(id), []);
    const lookAtSite = useCallback((id: string) => rendererRef.current?.lookAtSite(id), []);

    const project = useCallback((x: number, y: number) => rendererRef.current?.screenOf(x, y) ?? null, []);
    const jumpTo = useCallback((x: number, y: number) => rendererRef.current?.jumpTo(x, y), []);

    /** Replaces the running world. The old renderer must not write its own over the new save. */
    const switchTo = (next: World, look: Look | null = null) => {
        rendererRef.current?.abandon();
        gameStore.getState().set({
            home: look,
            selected: null,
            building: null,
            outbreak: null,
            beast: null,
            site: null,
            arrival: null,
            herald: null,
            endingHidden: false,
            snapshot: null,
            follow: false,
            speed: 1,
            panel: null,
            away: null,
        });
        setWorld(next);
    };

    const load = (data: WorldData) => {
        try {
            switchTo(loadWorld(data));

            return true;
        } catch {
            return false;
        }
    };

    /** Puts the game safely away and opens the gallery. */
    const openShowcase = () => {
        rendererRef.current?.save();
        // Leaving the Codex goes back to wherever it was entered from.
        enteredFromHome.current = !!gameStore.getState().home;

        fade(() => {
            const next = createShowcase();

            setGallery(next);
            switchTo(next.world);
        });
    };

    // Everything changes behind the veil, so no half-changed screen is ever seen.
    const leaveShowcase = () =>
        fade(() => {
            setGallery(null);

            if (enteredFromHome.current) {
                const next = randomPostcard();

                switchTo(next.world, next.look);
            } else {
                switchTo(currentWorld());
            }
        });

    /** Goes dark, does something unseen, and comes back. */
    const fade = (change: () => void) => {
        setVeil(true);
        window.setTimeout(() => {
            change();
            window.setTimeout(() => setVeil(false), 1300);
        }, 800);
    };

    // On the home screen another village replaces this one every so often.
    useEffect(() => {
        if (!home) {
            return;
        }

        const timer = window.setTimeout(
            () =>
                fade(() => {
                    const next = randomPostcard();

                    switchTo(next.world, next.look);
                }),
            28000,
        );

        return () => window.clearTimeout(timer);
    }, [home, world]);

    const toHome = () => {
        rendererRef.current?.save();
        fade(() => {
            const next = randomPostcard();

            switchTo(next.world, next.look);
        });
    };

    const play = () => fade(() => switchTo(currentWorld()));
    const begin = () => gameStore.getState().set({ chronicle: { seed: randomSeed() } });

    return (
        <div className={`game ${home ? "at-home" : ""}`} style={{ "--ui-scale": uiScale } as CSSProperties}>
            {home ? null : <TopBar />}
            <div className="world">
                <div ref={hostRef} className="world-view" />
                {/* Dark between pictures, over the world only: the menu stays readable. */}
                <div className={`home-veil ${veil ? "dark" : ""}`} />
                {showcase ? <ShowcaseLabels showcase={showcase} project={project} /> : null}
                <div className="hud">
                    {home ? (
                        <HomeScreen onContinue={play} onNew={begin} onCodex={openShowcase} />
                    ) : showcase ? (
                        <ShowcasePanel showcase={showcase} onGo={jumpTo} onLeave={leaveShowcase} />
                    ) : (
                        <Hud onLookAtOutbreak={lookAtOutbreak} />
                    )}
                    {panel === "build" && !home ? <BuildPanel /> : null}
                    {panel === "people" ? (
                        <PeoplePanel world={world} onLook={look} onLookAtSite={lookAtSite} />
                    ) : null}
                    {panel === "stores" ? <StoresPanel /> : null}
                    {panel === "research" ? <ResearchPanel world={world} /> : null}
                    {panel === "chaos" ? <ChaosPanel world={world} onLook={lookAtOutbreak} /> : null}
                    <VillagerCard world={world} onLook={look} />
                    <BuildingCard world={world} />
                    <OutbreakCard world={world} />
                    <BeastCard world={world} />
                    <SiteCard world={world} />
                    <ToolHint />
                    {showcase || home ? null : <ReturnButton onReturn={goHome} />}
                    {showFps && !home ? <div className="hud-debug">{fps} fps</div> : null}
                </div>
                {panel === "era" ? <EraDialog world={world} /> : null}
                {panel === "menu" ? (
                    <MenuPanel
                        world={world}
                        onSave={() => rendererRef.current?.save() ?? false}
                        onLoad={load}
                        showcase={!!showcase}
                        onShowcase={showcase ? leaveShowcase : openShowcase}
                        onHome={toHome}
                    />
                ) : null}
            </div>
            <AgeBanner />
            <Herald />
            {showcase ? null : (
                <EndingScreen
                    world={world}
                    onNew={(seed) => gameStore.getState().set({ chronicle: { seed } })}
                />
            )}
            <Chronicle onBegin={(seed, start) => fade(() => switchTo(newGame(seed, start)))} />
            <TooltipLayer />
        </div>
    );
}
