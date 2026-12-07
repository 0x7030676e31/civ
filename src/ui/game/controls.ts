import type { WorldRenderer } from "../../render/worldRenderer";
import { BUILDING_RULES, rulesFor, surfaceOf } from "../../game/resources";
import { playSfx } from "../audioBridge";
import { settingsStore } from "../settingsStore";
import { entriesOf } from "./buildings";
import { SPEEDS } from "./Hud";
import { actionFor, type ActionId } from "./keys";
import { gameStore, inspect, MODAL, pickTool, togglePanel } from "./gameStore";

const PAN: Partial<Record<ActionId, [number, number]>> = {
    up: [0, -1],
    down: [0, 1],
    left: [-1, 0],
    right: [1, 0],
};

/** How fast the view drifts with a side button held and the pointer at the very edge. */
const GLIDE = 2.6;
/** Mouse buttons, as the browser numbers them. */
const LEFT = 0;
const MIDDLE = 1;
const RIGHT = 2;
const SIDE = [3, 4];

/** A pointer that moves less than this, in pixels, between press and release is a click. */
const CLICK_SLOP = 5;

/** Whether keys pressed here are meant as text. Sliders and drop-down lists do not count. */
function isTyping(target: EventTarget | null) {
    return (
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement && target.type === "text")
    );
}

/**
 * Buttons, sliders and lists would hold on to the keyboard after being used. They
 * give it back at once, so that the game's keys keep working.
 */
function returnFocus(signal: AbortSignal) {
    const release = () => {
        const focused = document.activeElement;

        if (focused instanceof HTMLElement && !isTyping(focused)) {
            focused.blur();
        }
    };

    // A drop-down keeps focus while it is open, and is released once a choice is made.
    document.addEventListener("change", release, { signal });
    document.addEventListener(
        "pointerup",
        (event) => {
            if (!(event.target instanceof HTMLSelectElement)) {
                release();
            }
        },
        { signal },
    );
}

/**
 * Drifting the view towards the pointer for as long as a side button or its key is
 * held: hardly at all near the middle, and quickly at the edges.
 */
class Glide {
    private holders = new Set<"button" | "key">();
    private pointer: { x: number; y: number } | null = null;

    constructor(
        private view: HTMLElement,
        private renderer: WorldRenderer,
    ) {}

    aim(x: number, y: number) {
        this.pointer = { x, y };
        this.steer();
    }

    hold(holder: "button" | "key", x?: number, y?: number) {
        this.holders.add(holder);
        gameStore.getState().set({ follow: false });

        if (x !== undefined && y !== undefined) {
            this.pointer = { x, y };
        }

        this.steer();
    }

    release(holder: "button" | "key") {
        this.holders.delete(holder);
        this.steer();
    }

    stop() {
        this.holders.clear();
        this.steer();
    }

    private steer() {
        if (!this.holders.size || !this.pointer) {
            this.renderer.camera.glide = { x: 0, y: 0 };

            return;
        }

        const half = { x: this.view.clientWidth / 2, y: this.view.clientHeight / 2 };
        const away = { x: (this.pointer.x - half.x) / half.x, y: (this.pointer.y - half.y) / half.y };
        const length = Math.hypot(away.x, away.y) || 1;
        const speed = Math.max(0, Math.min(1, length) - 0.08) * GLIDE;

        this.renderer.camera.glide = { x: (away.x / length) * speed, y: (away.y / length) * speed };
    }
}

/**
 * Browsers that keep the side buttons to themselves would walk out of the game. A
 * spare entry in the history takes the step instead, and is put back each time.
 */
function stayPut(signal: AbortSignal) {
    const guard = () => {
        if (!(history.state as { civ?: boolean } | null)?.civ) {
            history.pushState({ civ: true }, "");
        }
    };

    // Browsers ignore entries added before the player has touched the page.
    window.addEventListener("pointerdown", guard, { signal });
    window.addEventListener("keydown", guard, { signal });
    window.addEventListener("popstate", () => history.pushState({ civ: true }, ""), { signal });
}

/** Takes up whatever is under the pointer as the thing to build, like an eyedropper. */
function pickUp(renderer: WorldRenderer, viewX: number, viewY: number) {
    const { settlement } = renderer.world;
    const id = renderer.buildingAt(viewX, viewY);
    const building = id === null ? undefined : settlement.buildings.get(id);
    const { tx, ty } = renderer.tileAt(viewX, viewY);
    const known = (era: number) => era <= renderer.world.era;
    const road = settlement.roadTier(tx, ty);
    const floor = settlement.floorTier(tx, ty);

    // The build panel comes up whatever was clicked, turned to its page if it is something buildable.
    gameStore.getState().set({ panel: "build" });

    if (building && BUILDING_RULES[building.type] && known(rulesFor(building.type).era)) {
        gameStore.getState().set({ category: rulesFor(building.type).category });
        pickTool({ kind: "build", type: building.type });
    } else if (road && known(surfaceOf("road", road).era)) {
        gameStore.getState().set({ category: "paths" });
        pickTool({ kind: "road", tier: road });
    } else if (floor && known(surfaceOf("floor", floor).era)) {
        gameStore.getState().set({ category: "floors" });
        pickTool({ kind: "foundation", tier: floor });
    }

    playSfx("ui-click");
}

/**
 * Mouse: the left button uses the tool or looks at things, and drags the view when
 * empty handed; the right button drags always and a click of it puts the tool away;
 * the middle button picks up what it points at; a side button held glides towards
 * the pointer.
 */
function attachPointer(view: HTMLElement, renderer: WorldRenderer, glide: Glide, signal: AbortSignal) {
    let panning: { x: number; y: number; moved: number; button: number } | null = null;
    // A right-handed stroke with the clearing or removing tool, which calls marks off.
    let calling = false;

    view.addEventListener(
        "pointerdown",
        (event) => {
            view.setPointerCapture(event.pointerId);

            // Clicking the world also leaves the seed box.
            if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
            }

            if (SIDE.includes(event.button)) {
                event.preventDefault();
                glide.hold("button", event.offsetX, event.offsetY);
            } else if (event.button === MIDDLE) {
                event.preventDefault();
                pickUp(renderer, event.offsetX, event.offsetY);
            } else if (event.button === LEFT && renderer.tool.active) {
                renderer.tool.press(renderer.tileAt(event.offsetX, event.offsetY));
            } else if (event.button === RIGHT && renderer.tool.marking) {
                calling = true;
                renderer.tool.press(renderer.tileAt(event.offsetX, event.offsetY), true);
            } else {
                panning = { x: event.clientX, y: event.clientY, moved: 0, button: event.button };
            }
        },
        { signal },
    );

    view.addEventListener(
        "pointermove",
        (event) => {
            if (panning) {
                const dx = event.clientX - panning.x;
                const dy = event.clientY - panning.y;

                panning = {
                    ...panning,
                    x: event.clientX,
                    y: event.clientY,
                    moved: panning.moved + Math.abs(dx) + Math.abs(dy),
                };

                if (panning.moved > CLICK_SLOP) {
                    // Taking hold of the view lets go of whoever it was following.
                    gameStore.getState().set({ follow: false });
                    renderer.camera.drag(dx, dy);
                }
            }

            glide.aim(event.offsetX, event.offsetY);
            renderer.pointer = { x: event.offsetX, y: event.offsetY };
        },
        { signal },
    );

    const finish = (event: PointerEvent) => {
        if (SIDE.includes(event.button)) {
            glide.release("button");

            return;
        }

        const clicked = panning && panning.moved <= CLICK_SLOP ? panning.button : null;

        // A right stroke that called nothing off was only a click: it puts the tool away.
        if (calling && !renderer.tool.changed) {
            pickTool({ kind: "select" });
        }

        calling = false;

        if (clicked === RIGHT) {
            pickTool({ kind: "select" });
        } else if (clicked === LEFT && !renderer.tool.active) {
            // People come first: they are small and often stand in front of things.
            const id = renderer.villagerAt(event.offsetX, event.offsetY);
            const outbreak = id === null ? renderer.outbreakAt(event.offsetX, event.offsetY) : null;
            const beast =
                id === null && outbreak === null ? renderer.beastAt(event.offsetX, event.offsetY) : null;
            const clear = id === null && outbreak === null && beast === null;
            const site = clear ? renderer.siteAt(event.offsetX, event.offsetY) : null;
            const building =
                clear && site === null ? renderer.buildingAt(event.offsetX, event.offsetY) : null;

            inspect({ selected: id, building, outbreak, beast, site });

            if ([id, building, outbreak, beast, site].some((found) => found !== null)) {
                playSfx("ui-click");
            }
        }

        panning = null;
        renderer.tool.release();
    };

    view.addEventListener("pointerup", finish, { signal });
    view.addEventListener("pointercancel", finish, { signal });
    view.addEventListener(
        "pointerleave",
        () => {
            renderer.pointer = null;
            renderer.tool.leave();
        },
        { signal },
    );
    view.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });

    // Left alone, the side buttons would take the browser back or forward a page.
    for (const type of ["mousedown", "mouseup", "auxclick"] as const) {
        window.addEventListener(
            type,
            (event) => {
                if (SIDE.includes(event.button)) {
                    event.preventDefault();

                    if (type === "mouseup") {
                        glide.release("button");
                    }
                }
            },
            { signal, capture: true },
        );
    }

    window.addEventListener("blur", () => glide.stop(), { signal });
    view.addEventListener(
        "wheel",
        (event) => {
            event.preventDefault();
            renderer.camera.zoomAt(
                event.deltaY < 0 ? 1 : -1,
                event.offsetX - view.clientWidth / 2,
                event.offsetY - view.clientHeight / 2,
            );
        },
        { signal, passive: false },
    );
}

/** What an action does, beyond moving the view. */
function commandFor(action: ActionId, renderer: WorldRenderer): () => void {
    const state = gameStore.getState();
    const { set } = state;

    switch (action) {
        case "road":
            // With a building in hand the key turns it instead.
            return () => {
                if (!renderer.tool.turn()) {
                    pickTool({ kind: "road", tier: state.roadTier });
                }
            };

        case "floor":
            return () => pickTool({ kind: "foundation", tier: state.floorTier });
        case "clear":
            return () => set({ tool: { kind: "clear" } });
        case "remove":
            return () => set({ tool: { kind: "demolish" } });
        case "build":
        case "people":
        case "stores":
        case "research":
        case "chaos":
        case "menu":
            return () => togglePanel(action);
        case "signs":
            return () => settingsStore.getState().set({ showSigns: !settingsStore.getState().showSigns });
        case "heat":
            return () => set({ heat: !state.heat });
        case "pause":
            return () => set({ speed: state.speed ? 0 : 1 });

        case "faster": {
            const next = SPEEDS[(SPEEDS.indexOf(state.speed) + 1) % SPEEDS.length]!;

            return () => set({ speed: next || 1 });
        }

        case "zoomIn":
            return () => renderer.camera.zoomAt(1, 0, 0);
        case "zoomOut":
            return () => renderer.camera.zoomAt(-1, 0, 0);

        case "home":
            return () => {
                set({ follow: false });
                renderer.goHome();
            };

        default:
            return () => {};
    }
}

/** Puts away one thing at a time: the tool, the panel, whoever is selected; with nothing left, the menu opens. */
function back() {
    const state = gameStore.getState();
    const { set } = state;

    if (state.panel && MODAL.includes(state.panel)) {
        set({ panel: null });
    } else if (state.tool.kind !== "select") {
        set({ tool: { kind: "select" } });
    } else if (state.panel) {
        set({ panel: null });
    } else if (
        state.selected !== null ||
        state.building !== null ||
        state.outbreak !== null ||
        state.beast !== null ||
        state.site !== null
    ) {
        inspect({});
    } else {
        set({ panel: "menu" });
    }
}

/** While building, number keys pick from the page of the build panel last looked at. */
function pickNumbered(code: string): (() => void) | null {
    const state = gameStore.getState();
    const building = state.panel === "build" || ["build", "road", "foundation"].includes(state.tool.kind);

    if (!building) {
        return null;
    }

    const entry = /^Digit[1-9]$/.test(code)
        ? entriesOf(state.category)[Number(code.slice(5)) - 1]
        : undefined;

    return entry && entry.era <= (state.snapshot?.era ?? 1) ? () => pickTool(entry.tool) : null;
}

function attachKeyboard(renderer: WorldRenderer, glide: Glide, signal: AbortSignal) {
    const held = new Map<string, [number, number]>();

    const steer = () => {
        let x = 0;
        let y = 0;

        for (const [dx, dy] of held.values()) {
            x += dx;
            y += dy;
        }

        renderer.camera.steer = { x: Math.sign(x), y: Math.sign(y) };
    };

    window.addEventListener(
        "keydown",
        (event) => {
            renderer.camera.boost = event.shiftKey ? 2.2 : 1;

            if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }

            const { panel } = gameStore.getState();
            const action = actionFor(settingsStore.getState().bindings, event.code);

            // While a box covers the screen only closing it is of any use.
            if (panel && MODAL.includes(panel) && event.code !== "Escape" && action !== "menu") {
                return;
            }

            if (action === "glide") {
                event.preventDefault();
                glide.hold("key");

                return;
            }

            const pan = action ? PAN[action] : undefined;
            const command =
                event.code === "Escape"
                    ? back
                    : action && !pan
                      ? commandFor(action, renderer)
                      : pickNumbered(event.code);

            if (!command && !pan) {
                return;
            }

            // Stops a focused list, slider or button from reacting to the same key.
            event.preventDefault();

            if (event.target instanceof HTMLElement) {
                event.target.blur();
            }

            if (pan) {
                held.set(event.code, pan);
                gameStore.getState().set({ follow: false });
                steer();
            } else if (!event.repeat) {
                command!();
                playSfx("ui-click");
            }
        },
        { signal },
    );

    window.addEventListener(
        "keyup",
        (event) => {
            renderer.camera.boost = event.shiftKey ? 2.2 : 1;

            if (actionFor(settingsStore.getState().bindings, event.code) === "glide") {
                glide.release("key");
            }

            if (held.delete(event.code)) {
                steer();
            }
        },
        { signal },
    );

    window.addEventListener(
        "blur",
        () => {
            held.clear();
            renderer.camera.boost = 1;
            steer();
        },
        { signal },
    );
}

/** Connects input to the renderer. Returns a function that disconnects it again. */
export function attachControls(view: HTMLElement, renderer: WorldRenderer) {
    const listeners = new AbortController();

    const glide = new Glide(view, renderer);

    attachPointer(view, renderer, glide, listeners.signal);
    attachKeyboard(renderer, glide, listeners.signal);
    stayPut(listeners.signal);
    returnFocus(listeners.signal);

    renderer.tool.onEffect = playSfx;
    renderer.tool.select(gameStore.getState().tool);
    view.dataset.tool = gameStore.getState().tool.kind;

    const unsubscribe = gameStore.subscribe((state, previous) => {
        if (state.tool !== previous.tool) {
            renderer.tool.select(state.tool);
            view.dataset.tool = state.tool.kind;
        }
    });

    return () => {
        unsubscribe();
        listeners.abort();
    };
}
