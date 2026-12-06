import type { DiscoveryId } from "./research";
import { readRecords } from "./records";
import type { Outcome } from "./score";

/** The kinds of land a village may be founded on. */
export type SiteKind = "meadow" | "lakeshore" | "woodland" | "highlands";

export interface SiteInfo {
    id: SiteKind;
    name: string;
    about: string;
    cost: number;
    /** What the founders carry in addition to the usual. */
    stock: Partial<Record<"wood" | "stone" | "berries" | "grain" | "fish", number>>;
    /** How the search for the land weighs water, woods and mountains. */
    lean: { water: number; woods: number; mountains: number };
}

export const LANDS: SiteInfo[] = [
    {
        id: "meadow",
        name: "The meadow",
        about: "A little of everything within reach. The steady beginning.",
        cost: 0,
        stock: {},
        lean: { water: 2, woods: 1, mountains: 3.5 },
    },
    {
        id: "lakeshore",
        name: "The lakeshore",
        about: "Water on most sides: fish are plentiful and the founders bring nets. Stone is a long way off.",
        cost: 350,
        stock: { fish: 25 },
        lean: { water: 5, woods: 0.6, mountains: 0.3 },
    },
    {
        id: "woodland",
        name: "The woodland",
        about: "Timber to the horizon and a cleared yard of felled logs. Fields are harder to find.",
        cost: 350,
        stock: { wood: 60 },
        lean: { water: 0.5, woods: 3, mountains: 0.3 },
    },
    {
        id: "highlands",
        name: "The highlands",
        about: "Under the mountains: stone and ore close by, a cold wind, and little soft food.",
        cost: 450,
        stock: { stone: 50 },
        lean: { water: 0.3, woods: 0.3, mountains: 7 },
    },
];

export type BoonId =
    | "kin"
    | "kin2"
    | "crafts"
    | "sight"
    | "customs"
    | "granary"
    | "wintering"
    | "riftlore"
    | "hearth"
    | "hearth2";

export interface Boon {
    id: BoonId;
    name: string;
    about: string;
    cost: number;
    /** What must be owned first. */
    after?: BoonId;
}

/** What the people remember from the runs before: knowledge that reaches into the later ages. */
export const BOONS: Boon[] = [
    { id: "kin", name: "Kin from afar", about: "Two more people join the first camp", cost: 300 },
    {
        id: "kin2",
        name: "A second wave",
        about: "Two more again, so ten start out together",
        cost: 900,
        after: "kin",
    },
    {
        id: "crafts",
        name: "Remembered crafts",
        about: "Begin knowing baskets, hafted axes and smoke racks",
        cost: 250,
    },
    {
        id: "sight",
        name: "Far sight",
        about: "The first camp sees much farther, and travellers know the way",
        cost: 200,
    },
    {
        id: "granary",
        name: "Granary lore",
        about: "Stored food spoils a third slower, in every age",
        cost: 500,
    },
    {
        id: "wintering",
        name: "Wintering",
        about: "Winters burn a third less firewood, in every age",
        cost: 500,
    },
    {
        id: "customs",
        name: "Elder customs",
        about: "Shared ways hold chaos down from the first day",
        cost: 800,
    },
    {
        id: "riftlore",
        name: "Rift lore",
        about: "Closing a rift yields a quarter more Flux",
        cost: 600,
    },
    {
        id: "hearth",
        name: "Hearth-song",
        about: "In the Grand Chaos the hearth takes a fifth less harm",
        cost: 700,
    },
    {
        id: "hearth2",
        name: "The unquenched",
        about: "And a further sixth less: a third less in all",
        cost: 1800,
        after: "hearth",
    },
];

export const boonOf = (id: BoonId): Boon => BOONS.find((boon) => boon.id === id)!;
export const siteOf = (id: SiteKind): SiteInfo => LANDS.find((site) => site.id === id) ?? LANDS[0]!;

/** What a run begins with. */
export interface Start {
    site: SiteKind;
    boons: BoonId[];
}

export const PLAIN_START: Start = { site: "meadow", boons: [] };

/** Starting knowledge that arrives as research already done. */
export const REMEMBERED: Record<string, DiscoveryId[]> = {
    crafts: ["baskets", "axes", "smoking"],
    sight: ["wayfinding"],
    customs: ["customs"],
};

/** The part of the hearth's harm that still lands. */
export function shelterOf(boons: BoonId[]): number {
    return 1 - (boons.includes("hearth") ? 0.2 : 0) - (boons.includes("hearth2") ? 0.133 : 0);
}

export interface Ledger {
    /** Embers ever earned. */
    earned: number;
    /** Everything spent on, sites and boons alike. */
    owned: string[];
    /** Runs already paid out. */
    counted: string[];
    /** The land chosen last. */
    site: SiteKind;
}

const KEY = "civ.chronicle.v1";

function blank(): Ledger {
    // Runs from before the Chronicle existed still count.
    const past = readRecords();

    return {
        earned: past.reduce((sum, run) => sum + run.total, 0),
        owned: ["meadow"],
        counted: past.map((run) => run.id),
        site: "meadow",
    };
}

export function readLedger(): Ledger {
    try {
        const text = localStorage.getItem(KEY);

        if (text) {
            const data = JSON.parse(text) as Partial<Ledger>;

            return {
                earned: Number(data.earned) || 0,
                owned: Array.isArray(data.owned) ? data.owned : ["meadow"],
                counted: Array.isArray(data.counted) ? data.counted : [],
                site: data.site && LANDS.some((site) => site.id === data.site) ? data.site : "meadow",
            };
        }
    } catch {
        // Falls through to a fresh page.
    }

    return blank();
}

function write(ledger: Ledger): Ledger {
    try {
        localStorage.setItem(KEY, JSON.stringify({ ...ledger, counted: ledger.counted.slice(-200) }));
    } catch {
        // Kept for this visit only.
    }

    return ledger;
}

export const spentOf = (ledger: Ledger): number =>
    ledger.owned.reduce(
        (sum, id) =>
            sum +
            (LANDS.find((site) => site.id === id)?.cost ?? BOONS.find((boon) => boon.id === id)?.cost ?? 0),
        0,
    );

export const embersOf = (ledger: Ledger): number => ledger.earned - spentOf(ledger);

/** Pays out a finished run, once. */
export function earn(outcome: Outcome): Ledger {
    const ledger = readLedger();

    if (ledger.counted.includes(outcome.id)) {
        return ledger;
    }

    return write({
        ...ledger,
        earned: ledger.earned + outcome.total,
        counted: [...ledger.counted, outcome.id],
    });
}

/** Why a thing cannot be had yet, or null when it can. */
export function lockedFor(ledger: Ledger, id: string): string | null {
    const site = LANDS.find((entry) => entry.id === id);
    const boon = BOONS.find((entry) => entry.id === id);
    const cost = site?.cost ?? boon?.cost ?? 0;

    if (ledger.owned.includes(id)) {
        return "Already yours";
    }

    if (boon?.after && !ledger.owned.includes(boon.after)) {
        return `Needs ${boonOf(boon.after).name}`;
    }

    return embersOf(ledger) < cost ? "Not enough embers" : null;
}

export function unlock(id: string): Ledger {
    const ledger = readLedger();

    return lockedFor(ledger, id) ? ledger : write({ ...ledger, owned: [...ledger.owned, id] });
}

export function chooseSite(site: SiteKind): Ledger {
    const ledger = readLedger();

    return ledger.owned.includes(site) ? write({ ...ledger, site }) : ledger;
}

/** What the next run will begin with. */
export function startOf(ledger: Ledger): Start {
    return {
        site: ledger.owned.includes(ledger.site) ? ledger.site : "meadow",
        boons: BOONS.filter((boon) => ledger.owned.includes(boon.id)).map((boon) => boon.id),
    };
}
