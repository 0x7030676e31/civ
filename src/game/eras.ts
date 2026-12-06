/** The ages a settlement passes through. Only the first three can be played so far. */

export interface EraNeeds {
    knowledge: number;
    /** Flux offered to the new age: chaos is what ages are built from. */
    flux: number;
    people: number;
    /** Finished buildings: any of the listed types counts towards the number. */
    buildings: { label: string; types: string[]; count: number }[];
    /** Discoveries of the age being left. */
    discoveries: number;
    /** Old things found in the ruins out in the wild. They are kept, not spent. */
    artifacts: number;
    /** The great work that closes the age being left. */
    monument: string;
    /** Kinds of food in store, to feed a greater age on. */
    foods: number;
}

export interface Era {
    id: number;
    numeral: string;
    name: string;
    icon: string;
    summary: string;
    /** What it takes to enter this era from the one before. */
    needs?: EraNeeds;
    /** What life in it asks for from then on. */
    demands?: string[];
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
            knowledge: 16,
            flux: 8,
            people: 10,
            buildings: [
                { label: "homes", types: ["hide-tent"], count: 4 },
                { label: "totem", types: ["totem"], count: 1 },
            ],
            discoveries: 2,
            artifacts: 1,
            monument: "cairn",
            foods: 2,
        },
        demands: ["Hearths burn wood through the winter"],
    },
    {
        id: 3,
        numeral: "III",
        name: "Bronze",
        icon: "era-3",
        summary: "The first town: smithy, temple, stone roads, and Flux to be drawn",
        needs: {
            knowledge: 30,
            flux: 24,
            people: 14,
            buildings: [
                { label: "huts", types: ["round-hut"], count: 2 },
                { label: "shrine", types: ["shrine"], count: 1 },
            ],
            discoveries: 2,
            artifacts: 3,
            monument: "great-hall",
            foods: 3,
        },
        demands: ["Three kinds of food in store", "A shrine or temple for every dozen people"],
    },
];

export function eraOf(id: number): Era {
    return ERAS[id - 1] ?? ERAS[0]!;
}

/** How much faster the Grand Chaos comes for each era reached. */
export const CLOCK_PER_ERA = 0.15;

/** How much of a food must be in store for it to count as being on the table. */
export const PLENTY = 8;
