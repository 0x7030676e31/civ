import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import type { Look } from "../../settlement/postcard";
import type { Snapshot } from "../../game/snapshot";
import type { Tool } from "../../render/buildTool";
import type { BuildCategory } from "./buildings";

export type PanelId = "build" | "people" | "stores" | "research" | "chaos" | "menu" | "era";

/** Panels that cover the middle of the screen and hold time still. */
export const MODAL: PanelId[] = ["menu", "era"];

export interface GameState {
    /** The panel that is open. */
    panel: PanelId | null;
    /** The selected building tool. */
    tool: Tool;
    /** The page of the build panel, and the grades of road and floor last picked. */
    category: BuildCategory;
    roadTier: number;
    floorTier: number;
    speed: number;
    /** The villager, or else the building, being looked at. */
    selected: number | null;
    building: number | null;
    outbreak: number | null;
    beast: number | null;
    site: string | null;
    /** The age just entered, while it is being announced. */
    arrival: number | null;
    /** A new stage of the Grand Chaos, while its name is shown. */
    herald: { title: string; text: string; key: number } | null;
    /** Whether the ending has been put aside to look at what is left. */
    endingHidden: boolean;
    /** How the home screen is lit and framed, while it is what is showing. */
    home: Look | null;
    /** The Chronicle, open: with the seed of the run it is about to begin, or without one to browse. */
    chronicle: { seed: string | null } | null;
    follow: boolean;
    /** Whether the districts are tinted by how much chaos gathers in them. */
    heat: boolean;
    /** Whether the reach of every building that serves the places about it is shown. */
    reach: boolean;
    /** Tiles to the nearest building, while none is in sight; otherwise null. */
    away: number | null;
    /** The latest copy of the game, or null before the first one is taken. */
    snapshot: Snapshot | null;
    set: (patch: Partial<Omit<GameState, "set">>) => void;
}

export const gameStore = createStore<GameState>((set) => ({
    panel: null,
    tool: { kind: "select" },
    category: "homes",
    roadTier: 1,
    floorTier: 1,
    speed: 1,
    selected: null,
    building: null,
    outbreak: null,
    beast: null,
    site: null,
    arrival: null,
    herald: null,
    endingHidden: false,
    home: null,
    chronicle: null,
    follow: false,
    heat: false,
    reach: false,
    away: null,
    snapshot: null,
    set: (patch) => set(patch),
}));

export const useGame = <T>(selector: (state: GameState) => T) => useStore(gameStore, selector);

/** Looks at one thing, putting away whatever else was being looked at. */
export function inspect({
    selected = null,
    building = null,
    outbreak = null,
    beast = null,
    site = null,
}: Partial<Pick<GameState, "selected" | "building" | "outbreak" | "beast" | "site">>) {
    gameStore.getState().set({ selected, building, outbreak, beast, site, follow: false });
}

/** Said where something cannot be done while time stands still. */
export const FROZEN = "Let time run to act on this";

/** Opens a panel, or closes it if it is already open. */
export function togglePanel(panel: PanelId) {
    const state = gameStore.getState();

    state.set({ panel: state.panel === panel ? null : panel });
}

/** Takes a tool in hand, remembering which grade of surface it was. */
export function pickTool(tool: Tool) {
    gameStore.getState().set({
        tool,
        ...(tool.kind === "road" ? { roadTier: tool.tier } : {}),
        ...(tool.kind === "foundation" ? { floorTier: tool.tier } : {}),
    });
}
