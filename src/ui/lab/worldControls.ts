import type { WorldRenderer } from "../../render/worldRenderer";
import { BUILDING_SPRITES, PROP_SPRITES } from "../../content/sprites/buildings";
import { labStore } from "./labStore";
import { playSfx } from "./audioBridge";

export const BUILDABLE = [...BUILDING_SPRITES, ...PROP_SPRITES];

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

/** Mouse: drag to pan, wheel to zoom, and use the selected tool on the grid. */
function attachPointer(canvas: HTMLElement, renderer: WorldRenderer, signal: AbortSignal) {
    let panning: { x: number; y: number } | null = null;

    canvas.addEventListener(
        "pointerdown",
        (event) => {
            canvas.setPointerCapture(event.pointerId);

            // Clicking the world also leaves the seed box.
            if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
            }

            // The right button puts the tool away; the middle button always pans.
            if (event.button === 2 && renderer.tool.active) {
                labStore.getState().set({ tool: { kind: "select" } });
            } else if (event.button === 0 && renderer.tool.active) {
                renderer.tool.press(renderer.tileAt(event.offsetX, event.offsetY));
            } else {
                panning = { x: event.clientX, y: event.clientY };
            }
        },
        { signal },
    );

    canvas.addEventListener(
        "pointermove",
        (event) => {
            if (panning) {
                renderer.camera.drag(event.clientX - panning.x, event.clientY - panning.y);
                panning = { x: event.clientX, y: event.clientY };
            }

            renderer.pointer = { x: event.offsetX, y: event.offsetY };
        },
        { signal },
    );

    const finish = () => {
        panning = null;
        renderer.tool.release();
    };

    canvas.addEventListener("pointerup", finish, { signal });
    canvas.addEventListener("pointercancel", finish, { signal });
    canvas.addEventListener(
        "pointerleave",
        () => {
            renderer.pointer = null;
            renderer.tool.leave();
        },
        { signal },
    );
    canvas.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });

    canvas.addEventListener(
        "wheel",
        (event) => {
            event.preventDefault();
            renderer.camera.zoomAt(
                event.deltaY < 0 ? 1 : -1,
                event.offsetX - canvas.clientWidth / 2,
                event.offsetY - canvas.clientHeight / 2,
            );
        },
        { signal, passive: false },
    );
}

/** Keyboard: WASD or arrows pan, numbers pick a building, R, F, C and X pick a tool. */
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

    const choose = (event: KeyboardEvent) => {
        const { era, set } = labStore.getState();
        const building = /^Digit[1-9]$/.test(event.code) ? BUILDABLE[Number(event.code.slice(5)) - 1] : null;

        if (building && (building.era ?? 1) <= era) {
            set({ tool: { kind: "build", type: building.id } });
        } else if (event.code === "KeyR") {
            set({ tool: { kind: "road" } });
        } else if (event.code === "KeyF") {
            set({ tool: { kind: "foundation" } });
        } else if (event.code === "KeyC") {
            set({ tool: { kind: "clear" } });
        } else if (event.code === "KeyX") {
            set({ tool: { kind: "demolish" } });
        } else if (event.code === "Escape") {
            set({ tool: { kind: "select" } });
        } else {
            return;
        }

        playSfx("ui-click");
    };

    window.addEventListener(
        "keydown",
        (event) => {
            if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }

            if (PAN_KEYS[event.code]) {
                // Stops a focused list or slider from reacting to the same key.
                event.preventDefault();

                if (event.target instanceof HTMLElement) {
                    event.target.blur();
                }

                held.add(event.code);
                steer();
            } else if (!event.repeat) {
                choose(event);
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
export function attachWorldControls(canvas: HTMLElement, renderer: WorldRenderer) {
    const listeners = new AbortController();

    attachPointer(canvas, renderer, listeners.signal);
    attachKeyboard(renderer, listeners.signal);
    returnFocus(listeners.signal);

    renderer.tool.onEffect = playSfx;
    renderer.tool.select(labStore.getState().tool);
    canvas.dataset.tool = labStore.getState().tool.kind;

    const unsubscribe = labStore.subscribe((state, previous) => {
        if (state.tool !== previous.tool) {
            renderer.tool.select(state.tool);
            canvas.dataset.tool = state.tool.kind;
        }
    });

    return () => {
        unsubscribe();
        listeners.abort();
    };
}
