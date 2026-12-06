import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import type { Season } from "../../content/palette";
import type { TimeMode, WeatherMode } from "../../atmosphere/sky";
import { DEFAULT_GRAPHICS, type Graphics, type Quality } from "../../render/detail";
import type { Bindings } from "../game/keys";

export interface LabState {
    /** The season shown, or "auto" to follow the calendar. */
    season: Season | "auto";
    /** Overrides how chaotic things look, 0 to 1; null follows the game. */
    chaos: number | null;
    /** The game itself, or the gallery of art and sound. */
    view: "game" | "lab";
    era: number;
    time: TimeMode;
    weather: WeatherMode;
    quality: Quality;
    musicOn: boolean;
    ambienceOn: boolean;
    /** Volumes from 0 to 1. */
    sfxVolume: number;
    musicVolume: number;
    ambienceVolume: number;
    /** How large the interface is drawn. */
    uiScale: number;
    /** Whether the day panel is folded down to a line. */
    dayCollapsed: boolean;
    graphics: Graphics;
    showFps: boolean;
    /** Whether buildings always wear their plaques and signs. */
    showSigns: boolean;
    /** Keys the player has changed. */
    bindings: Bindings;
    set: (patch: Partial<Omit<LabState, "set">>) => void;
}

export const UI_SCALES = [0.9, 1, 1.15, 1.3];

/** The choices that are the player's own, kept between visits. */
const KEPT = [
    "quality",
    "musicOn",
    "ambienceOn",
    "sfxVolume",
    "musicVolume",
    "ambienceVolume",
    "uiScale",
    "dayCollapsed",
    "graphics",
    "showFps",
    "showSigns",
    "bindings",
] as const;

const SETTINGS_KEY = "civ.settings.v1";

function storedSettings(): Partial<LabState> {
    try {
        return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<LabState>;
    } catch {
        return {};
    }
}

/**
 * Vanilla store: React components subscribe with selectors, while the canvas
 * renderer and audio subscribe directly without causing React renders.
 */
export const labStore = createStore<LabState>((set) => ({
    season: "auto",
    chaos: null,
    view: "game",
    era: 1,
    time: "cycle",
    weather: "auto",
    quality: "auto",
    musicOn: false,
    ambienceOn: false,
    sfxVolume: 1,
    musicVolume: 0.7,
    ambienceVolume: 0.6,
    uiScale: 1,
    dayCollapsed: false,
    graphics: DEFAULT_GRAPHICS,
    showFps: true,
    showSigns: false,
    bindings: {},
    ...storedSettings(),
    set: (patch) => set(patch),
}));

labStore.subscribe((state) => {
    try {
        localStorage.setItem(
            SETTINGS_KEY,
            JSON.stringify(Object.fromEntries(KEPT.map((name) => [name, state[name]]))),
        );
    } catch {
        // Settings that cannot be stored simply last as long as the page.
    }
});

export const useLab = <T>(selector: (state: LabState) => T) => useStore(labStore, selector);

export function chaosBand(chaos: number): {
    id: "stagnation" | "flow" | "turmoil" | "collapse";
    label: string;
} {
    if (chaos < 0.2) {
        return { id: "stagnation", label: "Stagnation" };
    }

    if (chaos < 0.6) {
        return { id: "flow", label: "Flow" };
    }

    if (chaos < 0.85) {
        return { id: "turmoil", label: "Turmoil" };
    }

    return { id: "collapse", label: "Collapse" };
}

export const ERAS = [
    { era: 1, roman: "I", name: "Embers" },
    { era: 3, roman: "III", name: "Bronze" },
    { era: 5, roman: "V", name: "Crown" },
    { era: 7, roman: "VII", name: "Steam" },
    { era: 9, roman: "IX", name: "Signal" },
];
