/** The ages a settlement passes through. Only the first three can be played so far. */

export interface EraNeeds {
    knowledge: number;
    people: number;
    /** Finished buildings: any of the listed types counts towards the number. */
    buildings: { label: string; types: string[]; count: number }[];
}

export interface Era {
    id: number;
    numeral: string;
    name: string;
    icon: string;
    summary: string;
    /** What it takes to enter this era from the one before. */
    needs?: EraNeeds;
}

export const ERAS: Era[] = [
    {
        id: 1,
        numeral: "I",
        name: "Embers",
        icon: "era-1",
        summary: "A band around a fire: tents, trodden paths and what the land gives",
    },
    {
        id: 2,
        numeral: "II",
        name: "Hearth",
        icon: "era-2",
        summary: "Settled life: huts, wells, shrines, gravel roads and timber floors",
        needs: {
            knowledge: 18,
            people: 10,
            buildings: [
                { label: "homes", types: ["hide-tent"], count: 4 },
                { label: "totem", types: ["totem"], count: 1 },
            ],
        },
    },
    {
        id: 3,
        numeral: "III",
        name: "Bronze",
        icon: "era-3",
        summary: "The first town: smithy, temple, stone roads, and Flux to be drawn",
        needs: {
            knowledge: 50,
            people: 14,
            buildings: [
                { label: "huts", types: ["round-hut"], count: 2 },
                { label: "shrine", types: ["shrine"], count: 1 },
            ],
        },
    },
];

export function eraOf(id: number): Era {
    return ERAS[id - 1] ?? ERAS[0]!;
}

/** How much faster the Grand Chaos comes for each era reached. */
export const CLOCK_PER_ERA = 0.15;
