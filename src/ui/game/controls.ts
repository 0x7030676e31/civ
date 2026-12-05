import type { WorldRenderer } from "../../render/worldRenderer";
import { playSfx } from "../lab/audioBridge";
import { entriesOf } from "./buildings";
import { gameStore, inspect, MODAL, pickTool, togglePanel } from "./gameStore";

const PAN_KEYS: Record<string, [number, number]> = {
    KeyW: [0, -1],
    ArrowUp: [0, -1],
    KeyS: [0, 1],
    ArrowDown: [0, 1],
    KeyA: [-1, 0],
    ArrowLeft: [-1, 0],
    KeyD: [1, 0],
    ArrowRight: [1, 0],
};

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

/** Mouse: drag to pan, wheel to zoom, click a person, or use the selected tool on the grid. */
function attachPointer(view: HTMLElement, renderer: WorldRenderer, signal: AbortSignal) {
    let panning: { x: number; y: number; moved: number } | null = null;

    view.addEventListener(
        "pointerdown",
        (event) => {
            view.setPointerCapture(event.pointerId);

            // Clicking the world also leaves the seed box.
            if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
            }

            // The right button puts the tool away; the middle button always pans.
            if (event.button === 2 && renderer.tool.active) {
                pickTool({ kind: "select" });
            } else if (event.button === 0 && renderer.tool.active) {
                renderer.tool.press(renderer.tileAt(event.offsetX, event.offsetY));
            } else {
                panning = { x: event.clientX, y: event.clientY, moved: 0 };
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

            renderer.pointer = { x: event.offsetX, y: event.offsetY };
        },
        { signal },
    );

    const finish = (event: PointerEvent) => {
        if (panning && panning.moved <= CLICK_SLOP && event.button === 0 && !renderer.tool.active) {
            // People come first: they are small and often stand in front of things.
            const id = renderer.villagerAt(event.offsetX, event.offsetY);
            const outbreak = id === null ? renderer.outbreakAt(event.offsetX, event.offsetY) : null;
            const building =
                id === null && outbreak === null ? renderer.buildingAt(event.offsetX, event.offsetY) : null;

            inspect({ selected: id, building, outbreak });

            if (id !== null || building !== null || outbreak !== null) {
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

/** What each single key does, beyond panning and picking buildings. */
function commandFor(code: string): (() => void) | null {
    const state = gameStore.getState();
    const { set } = state;

    switch (code) {
        case "KeyR":
            return () => pickTool({ kind: "road", tier: state.roadTier });
        case "KeyF":
            return () => pickTool({ kind: "foundation", tier: state.floorTier });
        case "KeyC":
            return () => set({ tool: { kind: "clear" } });
        case "KeyX":
            return () => set({ tool: { kind: "demolish" } });
        case "KeyB":
            return () => togglePanel("build");
        case "KeyV":
            return () => togglePanel("people");
        case "KeyK":
            return () => togglePanel("chaos");
        case "KeyM":
            return () => togglePanel("menu");
        case "KeyH":
            return () => set({ heat: !state.heat });
        case "Space":
            return () => set({ speed: state.speed ? 0 : 1 });

        case "Escape":
            // Puts away one thing at a time: the tool, then the panel, then whoever is selected.
            return () => {
                if (state.panel && MODAL.includes(state.panel)) {
                    set({ panel: null });
                } else if (state.tool.kind !== "select") {
                    set({ tool: { kind: "select" } });
                } else if (state.panel) {
                    set({ panel: null });
                } else {
                    set({ selected: null, building: null, outbreak: null, follow: false });
                }
            };

        default: {
            // Number keys pick from the page of the build panel last looked at.
            const entry = /^Digit[1-9]$/.test(code)
                ? entriesOf(state.category)[Number(code.slice(5)) - 1]
                : undefined;
            const known = entry && entry.era <= (state.snapshot?.era ?? 1);

            return known ? () => pickTool(entry.tool) : null;
        }
    }
}

function attachKeyboard(renderer: WorldRenderer, signal: AbortSignal) {
    const held = new Set<string>();

    const steer = () => {
        let x = 0;
        let y = 0;

        for (const code of held) {
            x += PAN_KEYS[code]![0];
            y += PAN_KEYS[code]![1];
        }

        renderer.camera.steer = { x: Math.sign(x), y: Math.sign(y) };
    };

    window.addEventListener(
        "keydown",
        (event) => {
            if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }

            const { panel } = gameStore.getState();

            // While a box covers the screen only closing it is of any use.
            if (panel && MODAL.includes(panel) && event.code !== "Escape" && event.code !== "KeyM") {
                return;
            }

            const command =
                event.code === "Home" || event.code === "KeyG"
                    ? () => {
                          gameStore.getState().set({ follow: false });
                          renderer.goHome();
                      }
                    : commandFor(event.code);

            if (!command && !PAN_KEYS[event.code]) {
                return;
            }

            // Stops a focused list, slider or button from reacting to the same key.
            event.preventDefault();

            if (event.target instanceof HTMLElement) {
                event.target.blur();
            }

            if (PAN_KEYS[event.code]) {
                held.add(event.code);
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
            steer();
        },
        { signal },
    );
}

/** Connects input to the renderer. Returns a function that disconnects it again. */
export function attachControls(view: HTMLElement, renderer: WorldRenderer) {
    const listeners = new AbortController();

    attachPointer(view, renderer, listeners.signal);
    attachKeyboard(renderer, listeners.signal);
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
