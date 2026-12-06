import type { DiscoveryId } from "./research";
import { readRecords } from "./records";
import type { Outcome } from "./score";

/** The kinds of land a village may be founded on. */
export type SiteKind = "meadow" | "lakeshore" | "woodland" | "highlands";

export interface SiteInfo {
    id: SiteKind;
    /** Where it sits on the map. */
    x: number;
    y: number;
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
        x: 380,
        y: 335,
        name: "The meadow",
        about: "A little of everything within reach. The steady beginning.",
        cost: 0,
        stock: {},
        lean: { water: 2, woods: 1, mountains: 3.5 },
    },
    {
        id: "lakeshore",
        x: 305,
        y: 385,
        name: "The lakeshore",
        about: "Water on most sides: fish are plentiful and the founders bring nets. Stone is a long way off.",
        cost: 350,
        stock: { fish: 25 },
        lean: { water: 5, woods: 0.6, mountains: 0.3 },
    },
    {
        id: "woodland",
        x: 380,
        y: 420,
        name: "The woodland",
        about: "Timber to the horizon and a cleared yard of felled logs. Fields are harder to find.",
        cost: 350,
        stock: { wood: 60 },
        lean: { water: 0.5, woods: 3, mountains: 0.3 },
    },
    {
        id: "highlands",
        x: 455,
        y: 385,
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
    | "granary"
    | "wintering"
    | "customs"
    | "hearth"
    | "hearth2"
    | "riftlore"
    | "spark"
    | "wildfire"
    | "kindled"
    | "edgewalker";

/** The arms of the constellation. */
export type Arm = "heritage" | "lands" | "wardens" | "kindlers";

export const ARMS: Record<Arm, { name: string; about: string }> = {
    heritage: { name: "Heritage", about: "Who and what the first camp is." },
    lands: { name: "Lands", about: "Where it is founded." },
    wardens: { name: "The Wardens", about: "Order: calm, keep, endure." },
    kindlers: { name: "The Kindlers", about: "Chaos is vital: take it, feed on it, ride it." },
};

/** A star of the constellation. */
interface Star {
    arm: Arm;
    /** Where it sits on the map, in a 760 by 500 field. */
    x: number;
    y: number;
}

export interface Boon extends Star {
    id: BoonId;
    name: string;
    about: string;
    cost: number;
    /** What must be owned first: the star it hangs from. */
    after?: BoonId;
    /** Stars that cannot be held together with this one. */
    excludes?: BoonId[];
}

const boon = (
    id: BoonId,
    arm: Arm,
    x: number,
    y: number,
    cost: number,
    name: string,
    about: string,
    extra: { after?: BoonId; excludes?: BoonId[] } = {},
): Boon => ({ id, arm, x, y, cost, name, about, ...extra });

/** What the people remember from the runs before: knowledge that reaches into the later ages. */
export const BOONS: Boon[] = [
    boon("kin", "heritage", 380, 175, 300, "Kin from afar", "Two more people join the first camp"),
    boon("kin2", "heritage", 380, 95, 900, "A second wave", "Two more again, so ten start out together", {
        after: "kin",
    }),
    boon(
        "crafts",
        "heritage",
        300,
        120,
        250,
        "Remembered crafts",
        "Begin knowing baskets, axes and smoke racks",
    ),
    boon(
        "sight",
        "heritage",
        460,
        120,
        200,
        "Far sight",
        "The first camp sees much farther, and travellers know the way",
    ),

    boon(
        "granary",
        "wardens",
        285,
        255,
        500,
        "Granary lore",
        "Stored food spoils a third slower, in every age",
    ),
    boon(
        "wintering",
        "wardens",
        195,
        240,
        500,
        "Wintering",
        "Winters burn a third less firewood, in every age",
        {
            after: "granary",
        },
    ),
    boon(
        "customs",
        "wardens",
        105,
        215,
        800,
        "Elder customs",
        "Shared ways hold chaos down from the first day",
        {
            after: "wintering",
            excludes: ["wildfire"],
        },
    ),
    boon(
        "hearth",
        "wardens",
        270,
        185,
        700,
        "Hearth-song",
        "In the Grand Chaos the hearth takes a fifth less harm",
    ),
    boon(
        "hearth2",
        "wardens",
        175,
        140,
        1800,
        "The unquenched",
        "A further sixth less: a third less in all",
        {
            after: "hearth",
            excludes: ["kindled"],
        },
    ),

    boon("riftlore", "kindlers", 475, 255, 600, "Rift lore", "Closing a rift yields a quarter more Flux"),
    boon("spark", "kindlers", 540, 345, 350, "Spark-kin", "Begin with 15 Flux in the store"),
    boon(
        "wildfire",
        "kindlers",
        575,
        215,
        700,
        "Wildfire hands",
        "Tending a ripe rift is far less dangerous",
        {
            after: "riftlore",
            excludes: ["customs"],
        },
    ),
    boon(
        "edgewalker",
        "kindlers",
        675,
        175,
        1200,
        "Edge-walkers",
        "Flow is worth 60% more score, and The Edge asks 8% less of it",
        {
            after: "wildfire",
        },
    ),
    boon(
        "kindled",
        "kindlers",
        600,
        290,
        900,
        "The kindled hearth",
        "Feeding the hearth costs 10 Flux and mends 30",
        {
            after: "riftlore",
            excludes: ["hearth2"],
        },
    ),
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

    const clash = boon?.excludes?.find((other) => ledger.owned.includes(other));

    if (clash) {
        return `Closed by ${boonOf(clash as BoonId).name}`;
    }

    if (boon?.after && !ledger.owned.includes(boon.after)) {
        return `Needs ${boonOf(boon.after).name}`;
    }

    return embersOf(ledger) < cost ? "Not enough embers" : null;
}

/** Whether a star can be given up: nothing held hangs from it, and it is not the land in use. */
export function forgetBlock(ledger: Ledger, id: string): string | null {
    if (id === "meadow") {
        return "Always yours";
    }

    const holder = BOONS.find((entry) => entry.after === id && ledger.owned.includes(entry.id));

    return holder ? `${holder.name} hangs from it` : null;
}

/** Gives a star up and takes its embers back, so that a path can be tried and changed. */
export function forget(id: string): Ledger {
    const ledger = readLedger();

    if (!ledger.owned.includes(id) || forgetBlock(ledger, id)) {
        return ledger;
    }

    return write({
        ...ledger,
        owned: ledger.owned.filter((entry) => entry !== id),
        site: ledger.site === id ? "meadow" : ledger.site,
    });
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
