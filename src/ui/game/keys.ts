/** Everything a key can be made to do. */
export const ACTIONS = [
    { id: "up", label: "Move up", key: "KeyW" },
    { id: "down", label: "Move down", key: "KeyS" },
    { id: "left", label: "Move left", key: "KeyA" },
    { id: "right", label: "Move right", key: "KeyD" },
    { id: "zoomOut", label: "Zoom out", key: "KeyQ" },
    { id: "zoomIn", label: "Zoom in", key: "KeyE" },
    { id: "pause", label: "Pause and resume", key: "Space" },
    { id: "faster", label: "Change speed", key: "Tab" },
    { id: "home", label: "Return to the village", key: "KeyG" },
    { id: "glide", label: "Glide towards the pointer (hold)", key: "KeyZ" },
    { id: "stores", label: "Stores panel", key: "KeyI" },
    { id: "research", label: "Research panel", key: "KeyU" },
    { id: "build", label: "Build panel", key: "KeyB" },
    { id: "people", label: "People panel", key: "KeyV" },
    { id: "chaos", label: "Chaos panel", key: "KeyC" },
    { id: "menu", label: "Menu", key: "KeyM" },
    { id: "road", label: "Road tool, or turn the building in hand", key: "KeyR" },
    { id: "floor", label: "Floor tool", key: "KeyF" },
    { id: "clear", label: "Clearing tool", key: "KeyT" },
    { id: "remove", label: "Removal tool", key: "KeyX" },
    { id: "heat", label: "Show where chaos gathers", key: "KeyH" },
    { id: "signs", label: "Show or hide building signs", key: "KeyL" },
] as const;

export type ActionId = (typeof ACTIONS)[number]["id"];
export type Bindings = Partial<Record<ActionId, string>>;

/** Keys that always mean what they say, whatever else is bound. */
export const FIXED: Record<string, ActionId> = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    Home: "home",
};

export function keyFor(bindings: Bindings, action: ActionId): string {
    return bindings[action] ?? ACTIONS.find((entry) => entry.id === action)!.key;
}

export function actionFor(bindings: Bindings, code: string): ActionId | null {
    return FIXED[code] ?? ACTIONS.find((entry) => keyFor(bindings, entry.id) === code)?.id ?? null;
}

/** Gives an action a new key. Whatever held that key before takes the old one, so none is lost. */
export function rebind(bindings: Bindings, action: ActionId, code: string): Bindings {
    const old = keyFor(bindings, action);
    const holder = ACTIONS.find((entry) => entry.id !== action && keyFor(bindings, entry.id) === code);

    return { ...bindings, [action]: code, ...(holder ? { [holder.id]: old } : {}) };
}

/** How a key is written on screen. */
export function keyName(code: string): string {
    return code.replace(/^Key|^Digit/, "").replace(/^Arrow/, "Arrow ");
}
