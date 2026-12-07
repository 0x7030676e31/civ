/** What each building that serves a place does, and how far, in tiles. */
export type Service = "calm" | "reach" | "grain" | "building" | "tools" | "trade";

export interface Serving {
    service: Service;
    radius: number;
    /** The tint of its coverage on the map. */
    color: number;
    /** What is served, in words for the card. */
    serves: string;
}

export const SERVING: Record<string, Serving> = {
    lantern: { service: "calm", radius: 14, color: 0xf3aa51, serves: "buildings nearby" },
    shrine: { service: "calm", radius: 12, color: 0xc7ece4, serves: "buildings nearby" },
    temple: { service: "calm", radius: 20, color: 0xc7ece4, serves: "buildings nearby" },
    signpost: { service: "reach", radius: 16, color: 0x9fc4de, serves: "gatherers working nearby" },
    windmill: { service: "grain", radius: 12, color: 0xe9cb8f, serves: "fields nearby" },
    workshop: { service: "building", radius: 14, color: 0xcc985e, serves: "building sites nearby" },
    smithy: { service: "tools", radius: 16, color: 0xe27c40, serves: "woodcutters and stonecutters nearby" },
    "market-stall": { service: "trade", radius: 12, color: 0xdf499d, serves: "homes nearby" },
};

export const DISTRICTS = {
    /** Each level past the first adds this much of the first radius. */
    perLevel: 0.4,
    /** Flux feeding one adds this much. */
    infused: 0.3,
    /** The most levels a building has, and what each past the first asks in materials, as a multiple of its cost. */
    levels: 3,
    /** A calming building serves at least this much of its worth wherever it stands. */
    floor: 0.25,
    /** The research that widens every building's reach, and by how much. */
    planning: 0.2,
};
