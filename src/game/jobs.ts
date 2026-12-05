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
    "explorer",
    "idle",
] as const;

export type Job = (typeof JOBS)[number];

/** Jobs that only make sense from a later era. */
export const JOB_ERA: Partial<Record<Job, number>> = { priest: 2, "flux-weaver": 3 };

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
    explorer: "Explorer",
    idle: "Unassigned",
};

export const JOB_HINTS: Record<Job, string> = {
    woodcutter: "Fells trees marked for building first, then others nearby, which grow back in time",
    stonecutter: "Breaks boulders and quarries rock faces",
    forager: "Picks berries from bushes, except in winter",
    farmer: "Tends wheat plots and brings in the grain",
    fisher: "Fishes from the shore while the water is open",
    hunter: "Stalks wild animals for meat",
    builder: "Carries materials to sites, builds, and lays roads and foundations",
    warden: "Keeps order where chaos gathers, fights fires and drives off beasts",
    priest: "Studies at a temple, or half as well at a shrine. Learns most while chaos is in Flow",
    "flux-weaver": "Draws Flux at an altar, more when chaos runs high. Works through the night",
    explorer: "Walks into the unknown, lifting the cloud and finding what lies under it",
    idle: "Strolls about until given work",
};
