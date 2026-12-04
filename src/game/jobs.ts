export const JOBS = [
    "woodcutter",
    "stonecutter",
    "forager",
    "farmer",
    "fisher",
    "hunter",
    "builder",
    "warden",
    "priest",
    "flux-weaver",
    "idle",
] as const;

export type Job = (typeof JOBS)[number];

export const JOB_NAMES: Record<Job, string> = {
    woodcutter: "Woodcutter",
    stonecutter: "Stonecutter",
    forager: "Forager",
    farmer: "Farmer",
    fisher: "Fisher",
    hunter: "Hunter",
    builder: "Builder",
    warden: "Warden",
    priest: "Priest",
    "flux-weaver": "Flux-weaver",
    idle: "Unassigned",
};

export const JOB_HINTS: Record<Job, string> = {
    woodcutter: "Fells nearby trees. They grow back in time",
    stonecutter: "Breaks boulders and quarries rock faces",
    forager: "Picks berries from bushes, except in winter",
    farmer: "Tends wheat plots and brings in the grain",
    fisher: "Fishes from the shore while the water is open",
    hunter: "Stalks wild animals for meat",
    builder: "Carries materials to building sites and builds",
    warden: "Keeps order where chaos gathers, fights fires and drives off beasts",
    priest: "Studies at a temple. Learns most while chaos is in Flow",
    "flux-weaver": "Draws Flux at an altar, more when chaos runs high. Works through the night",
    idle: "Strolls about until given work",
};
