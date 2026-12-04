import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import type { Snapshot } from "../../game/snapshot";
import type { Tool } from "../../render/buildTool";

export interface GameState {
    /** The selected building tool. */
    tool: Tool;
    speed: number;
    selected: number | null;
    follow: boolean;
    showVillagers: boolean;
    /** The latest copy of the game, or null before the first one is taken. */
    snapshot: Snapshot | null;
    set: (patch: Partial<Omit<GameState, "set">>) => void;
}

export const gameStore = createStore<GameState>((set) => ({
    tool: { kind: "select" },
    speed: 1,
    selected: null,
    follow: false,
    showVillagers: false,
    snapshot: null,
    set: (patch) => set(patch),
}));

export const useGame = <T>(selector: (state: GameState) => T) => useStore(gameStore, selector);
