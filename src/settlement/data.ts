import type { ChaosData } from "../chaos/chaos";
import type { FinaleData } from "../chaos/finale";
import type { CropKind, CropKnowledge } from "../game/crops";
import type { Start } from "../game/chronicle";
import type { Growth } from "../game/greatBeasts";
import type { Job } from "../game/jobs";
import type { DiscoveryId } from "../game/research";
import type { Stock } from "../game/resources";
import type { Load } from "./people";
import type { SettlementData } from "./settlement";
import type { Tile } from "./tiles";
import type { Errand } from "./travel";
import type { BeastData, Remains } from "./wildlife";

/** What a settlement and its people are shown and saved as. */

export interface Shore {
    land: Tile;
    water: Tile;
}

export interface Requirement {
    label: string;
    have: number;
    need: number;
}

export interface Message {
    id: number;
    text: string;
    tone: "good" | "bad" | "plain";
    /** Seconds since the founding. */
    at: number;
    /** The outbreak it tells of, which clicking it shows. */
    outbreak?: number;
}

export interface VillagerData {
    id: number;
    name: string;
    job: Job;
    x: number;
    y: number;
    phase: number;
    load: Load | null;
    errand?: Errand | null;
    /** Seconds worked at the present trade, which is what their level is made of. */
    experience?: number;
}

export interface WorldData {
    seed: string;
    elapsed: number;
    stock: Stock;
    hunger: number;
    settlement: SettlementData;
    villagers: VillagerData[];
    view: { x: number; y: number; zoom: number } | null;
    chaos?: ChaosData;
    era?: number;
    beasts?: BeastData[];
    beastDue?: number;
    growths?: Growth[];
    remains?: Remains[];
    crops?: Record<CropKind, CropKnowledge>;
    discovered?: DiscoveryId[];
    artifacts?: number;
    fog?: string[];
    looted?: string[];
    razedSites?: string[];
    clearingSites?: [string, number][];
    patches?: Partial<Record<CropKind, Tile>>;
    beastSeen?: boolean;
    finale?: FinaleData;
    start?: Start;
}
