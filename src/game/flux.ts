/*
 * Flux is caught from chaos, kept in jars and vaults, spent on wards, on feeding
 * buildings and on holding rifts open, and leaves its stain behind. All rates are
 * by the day.
 */

/** How much each vessel keeps quiet. Whatever there is beyond that stirs chaos. */
export const FLUX_ROOM: Record<string, number> = { "flux-vault": 60, "flux-jar": 10 };

/** Chaos stirred by each unit of Flux left loose. */
export const LOOSE_CHAOS = 0.45;

/** The first age in which anyone knows what to do with it. */
export const FLUX_ERA = 2;

/** How far a ward stone holds rifts off, in tiles, and what it drinks. */
export const WARD_REACH = 8;
export const WARD_UPKEEP = 1;

export const INFUSE_COST = 10;
export const INFUSE_UPKEEP = 2;
/** Share of a full stain gained while infused, shed while left alone, and shed once woken. */
export const TAINT_RISE = 0.12;
export const TAINT_FADE = 0.2;
export const WOKEN_FADE = 0.4;
/** What it costs to settle a woken building at once. */
export const CALM_COST = 8;

export const ANCHOR_COST = 8;
export const ANCHOR_UPKEEP = 1;

/** The chance that a brimming vessel bursts, calm and at the height of chaos. */
export const BURST = { calm: 0.04, wild: 0.1 };

/** What can be fed with Flux, and what twice the work means for each. */
export const INFUSABLE: Record<string, string> = {
    "hide-tent": "Sleeps twice as many",
    "round-hut": "Sleeps twice as many",
    cottage: "Sleeps twice as many",
    "crop-plot": "The crop grows twice as fast",
    storehouse: "Each place holds twice as much",
    woodpile: "Holds twice as much wood",
    granary: "Twice the room and twice the saving",
    windmill: "Adds twice as much to each load of grain",
    smithy: "Tools add twice as much to each load",
    workshop: "Hastens builders twice as much",
    shrine: "Calms twice as much",
    temple: "Calms twice as much",
    totem: "Calms twice as much",
    well: "Calms and fights fire twice as well",
    lantern: "Calms and wards off wolves twice as well",
    "market-stall": "Twice the trade and talk",
    signpost: "Sends gatherers twice as much farther",
};
