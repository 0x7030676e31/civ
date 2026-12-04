import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import type { Snapshot } from "../../game/snapshot";
import type { Tool } from "../../render/buildTool";

export type PanelId = "build" | "people" | "chaos" | "menu";

export interface GameState {
    /** The panel open under the top bar. */
    panel: PanelId | null;
    /** The selected building tool. */
    tool: Tool;
    speed: number;
    selected: number | null;
    follow: boolean;
    /** Whether the districts are tinted by how much chaos gathers in them. */
    heat: boolean;
    /** The latest copy of the game, or null before the first one is taken. */
    snapshot: Snapshot | null;
    set: (patch: Partial<Omit<GameState, "set">>) => void;
}

export const gameStore = createStore<GameState>((set) => ({
    panel: null,
    tool: { kind: "select" },
    speed: 1,
    selected: null,
    follow: false,
    heat: false,
    snapshot: null,
    set: (patch) => set(patch),
}));

export const useGame = <T>(selector: (state: GameState) => T) => useStore(gameStore, selector);

/** Opens a panel, or closes it if it is already open. */
export function togglePanel(panel: PanelId) {
    const state = gameStore.getState();

    state.set({ panel: state.panel === panel ? null : panel });
}
