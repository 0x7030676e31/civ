import { BUILDING_SPRITES, PROP_SPRITES } from "../../content/sprites/buildings";

/** The build panel, by purpose. */
export const GROUPS = [
    { name: "Camp", ids: ["campfire", "storehouse", "hide-tent", "round-hut", "cottage"] },
    { name: "Work", ids: ["crop-plot", "temple", "flux-altar"] },
    { name: "Calm and safety", ids: ["lantern", "shrine", "well"] },
    { name: "Trimmings", ids: ["woodpile", "signpost", "market-stall", "smithy", "windmill", "workshop"] },
];

const ALL = [...BUILDING_SPRITES, ...PROP_SPRITES];

/** In panel order. The first nine have number keys. */
export const BUILDABLE = GROUPS.flatMap((group) => group.ids).map((id) =>
    ALL.find((sprite) => sprite.id === id)!,
);
