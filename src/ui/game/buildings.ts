import { BUILDING_SPRITES, PROP_SPRITES } from "../../content/sprites/buildings";

/** The order of the build bar. The first nine have number keys. */
const ORDER = [
    "campfire",
    "storehouse",
    "hide-tent",
    "round-hut",
    "cottage",
    "crop-plot",
    "lantern",
    "temple",
    "flux-altar",
    "well",
    "woodpile",
    "signpost",
    "market-stall",
    "smithy",
    "windmill",
    "workshop",
];

const ALL = [...BUILDING_SPRITES, ...PROP_SPRITES];

export const BUILDABLE = ORDER.map((id) => ALL.find((sprite) => sprite.id === id)!);
