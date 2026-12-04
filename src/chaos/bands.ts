export type BandId = "stagnation" | "flow" | "turmoil" | "collapse";

export interface Band {
    id: BandId;
    name: string;
    /** The band starts at this level, 0 to 100. */
    from: number;
    /** Knowledge each person comes upon in a day. */
    insight: number;
    /** What a priest gathers from one spell of study. */
    study: number;
    /** Days between troubles, or null when nothing stirs. */
    troubleEvery: number | null;
    summary: string;
}

export const BANDS: Band[] = [
    {
        id: "stagnation",
        name: "Stagnation",
        from: 0,
        insight: 0,
        study: 0,
        troubleEvery: null,
        summary: "Too quiet. Nobody learns anything new",
    },
    {
        id: "flow",
        name: "Flow",
        from: 20,
        insight: 0.6,
        study: 2,
        troubleEvery: 1.3,
        summary: "The sweet spot. Knowledge comes fast, trouble is rare",
    },
    {
        id: "turmoil",
        name: "Turmoil",
        from: 60,
        insight: 0.25,
        study: 1,
        troubleEvery: 0.65,
        summary: "Restless. Trouble comes often and bites harder",
    },
    {
        id: "collapse",
        name: "Collapse",
        from: 85,
        insight: 0,
        study: 1,
        troubleEvery: 0.35,
        summary: "Everything is coming apart",
    },
];

export function bandAt(level: number): Band {
    return [...BANDS].reverse().find((band) => level >= band.from)!;
}
