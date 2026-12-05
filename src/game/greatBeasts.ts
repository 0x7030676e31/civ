/*
 * The marked beasts that are more than turned animals. Each does something of its
 * own to the village, and may be hunted for its Flux or let alone.
 */

export type BreedId = "mossback" | "pineridge" | "oldoak" | "burntip" | "wisp" | "lanternfruit";

export interface Breed {
    name: string;
    species: "mammoth" | "deer";
    /** What can be seen of it, and what it does. */
    text: string;
    ways: string;
    /** Flux taken from its body, and the chance that whoever brings it down is hurt. */
    flux: number;
    risk: number;
    /** Left alone by hunters and wardens until told otherwise. */
    spared: boolean;
    /** Days it stays before wandering off. */
    stays: number;
}

export const BREEDS: Record<BreedId, Breed> = {
    mossback: {
        name: "Mossback",
        species: "mammoth",
        text: "A mammoth gone green, ferns and toadstools riding on its back.",
        ways: "What it brushes against is overgrown and stands idle for a while. Rich picking is left where it walks.",
        flux: 8,
        risk: 0.22,
        spared: true,
        stays: 3,
    },
    pineridge: {
        name: "Pine ridge",
        species: "mammoth",
        text: "Young pines stand rooted all along its spine.",
        ways: "Where it rests pines spring up, over paths and fields too. They are good wood close to home.",
        flux: 8,
        risk: 0.22,
        spared: true,
        stays: 3,
    },
    oldoak: {
        name: "Old oak",
        species: "mammoth",
        text: "An old tree grows out of its hump, roots gripping its flanks.",
        ways: "While it lives nearby the village is calmer. Nobody who comes close keeps their nerve.",
        flux: 14,
        risk: 0.35,
        spared: true,
        stays: 4,
    },
    burntip: {
        name: "Burning stag",
        species: "deer",
        text: "Every tip of its antlers carries a bud of flame.",
        ways: "After dark it sets alight what it passes.",
        flux: 6,
        risk: 0.16,
        spared: false,
        stays: 3,
    },
    wisp: {
        name: "Wisp stag",
        species: "deer",
        text: "Cold loose lights drift about its antlers.",
        ways: "After dark someone may follow the lights until morning. Some come back having seen an old place.",
        flux: 6,
        risk: 0.14,
        spared: false,
        stays: 3,
    },
    lanternfruit: {
        name: "Lantern stag",
        species: "deer",
        text: "Ribbed pods hang from its antlers, glowing from inside.",
        ways: "It drops fruit that feeds and holds a little Flux. Now and then whoever eats it hears voices.",
        flux: 6,
        risk: 0.14,
        spared: true,
        stays: 3,
    },
};

export const BREED_IDS = Object.keys(BREEDS) as BreedId[];

/** Things left lying or growing where the great beasts have been. */
export type GrowthKind = "moss" | "pine" | "fruit";

export interface Growth {
    kind: GrowthKind;
    tx: number;
    ty: number;
    /** Gatherings left in it. */
    left: number;
    until: number;
    /** A sprung pine that has been asked to come down. */
    ordered?: boolean;
}
