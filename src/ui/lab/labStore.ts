import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import type { Season } from "../../content/palette";
import type { TimeMode, WeatherMode } from "../../atmosphere/sky";
import type { Tool } from "../../render/buildTool";
import type { Quality } from "../../render/detail";

export interface LabState {
    seed: string;
    season: Season;
    /** 0 … 1 */
    chaos: number;
    era: number;
    time: TimeMode;
    weather: WeatherMode;
    quality: Quality;
    /** The selected building tool. */
    tool: Tool;
    musicOn: boolean;
    ambienceOn: boolean;
    set: (patch: Partial<Omit<LabState, "set">>) => void;
}

/**
 * Vanilla store: React components subscribe with selectors, while the canvas
 * renderer and audio subscribe directly without causing React renders.
 */
export const labStore = createStore<LabState>((set) => ({
    seed: "civ",
    season: "summer",
    chaos: 0.1,
    era: 3,
    time: "cycle",
    weather: "auto",
    quality: "auto",
    tool: { kind: "select" },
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
