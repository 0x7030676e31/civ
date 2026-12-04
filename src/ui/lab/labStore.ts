import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import type { Season } from "../../content/palette";
import type { TimeMode, WeatherMode } from "../../atmosphere/sky";
import type { Quality } from "../../render/detail";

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
    set: (patch: Partial<Omit<LabState, "set">>) => void;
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
    set: (patch) => set(patch),
}));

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
