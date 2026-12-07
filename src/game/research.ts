export type DiscoveryId =
    | "baskets"
    | "axes"
    | "smoking"
    | "wayfinding"
    | "bins"
    | "rotation"
    | "masonry"
    | "customs"
    | "cartography"
    | "smelting"
    | "rites"
    | "cellars"
    | "irrigation"
    | "planning";

export interface Discovery {
    id: DiscoveryId;
    era: number;
    name: string;
    cost: number;
    about: string;
    /** What must be understood first. */
    after?: DiscoveryId;
    /** The picture that stands for it. */
    icon: string;
}

const discovery = (
    id: DiscoveryId,
    era: number,
    cost: number,
    icon: string,
    name: string,
    about: string,
    after?: DiscoveryId,
): Discovery => ({ id, era, cost, icon, name, about, after });

export const DISCOVERIES: Discovery[] = [
    discovery(
        "baskets",
        1,
        7,
        "good-berries",
        "Woven baskets",
        "Foragers and fishers bring in 1 more a trip",
    ),
    discovery("axes", 1, 7, "good-wood", "Hafted axes", "Woodcutters bring in 1 more a trip"),
    discovery("smoking", 1, 8, "good-fish", "Smoke racks", "Food left without room spoils half as fast"),
    discovery(
        "wayfinding",
        1,
        8,
        "icon-explore",
        "Wayfinding",
        "Explorers see farther, and travellers walk faster",
    ),

    discovery("bins", 2, 16, "icon-stores", "Storage bins", "Every storehouse gains a place", "smoking"),
    discovery(
        "rotation",
        2,
        18,
        "good-grain",
        "Crop rotation",
        "Fields take a second crop, and yield one load more",
    ),
    discovery("masonry", 2, 15, "good-stone", "Masonry", "Stonecutters bring in 1 more a trip"),
    discovery("customs", 2, 18, "icon-chaos", "Customs", "Shared ways hold chaos down"),
    discovery(
        "cartography",
        2,
        15,
        "icon-explore",
        "Cartography",
        "Expeditions bring back half as much again",
        "wayfinding",
    ),

    discovery(
        "planning",
        2,
        20,
        "icon-build",
        "Planning",
        "Everything that serves the places about it reaches a fifth farther",
        "customs",
    ),

    discovery("smelting", 3, 30, "era-3", "Smelting", "Builders work a quarter faster", "axes"),
    discovery(
        "rites",
        3,
        28,
        "icon-alert",
        "Rites of binding",
        "Outbreaks are contained much faster",
        "customs",
    ),
    discovery(
        "cellars",
        3,
        32,
        "icon-stores",
        "Cellars",
        "Every place in a storehouse holds half as much again",
        "bins",
    ),
    discovery("irrigation", 3, 30, "good-rice", "Irrigation", "Crops grow a quarter faster", "rotation"),
];

export function discoveryOf(id: DiscoveryId): Discovery {
    return DISCOVERIES.find((entry) => entry.id === id)!;
}
