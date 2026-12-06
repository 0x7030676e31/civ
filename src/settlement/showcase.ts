import { isKnown } from "../game/codex";
import { BREED_IDS, BREEDS, type BreedId } from "../game/greatBeasts";
import { flammable } from "../chaos/events";
import { OUTBREAKS, type OutbreakKind } from "../chaos/outbreaks";
import { FLUX_ROOM, INFUSABLE } from "../game/flux";
import { CROP_KINDS, CROPS } from "../game/crops";
import { BUILDING_RULES, FLOORS, ROADS, rulesFor, type Category } from "../game/resources";
import { getSpriteDef } from "../render/sprites";
import { SHOWCASE_SEED, TILE } from "../world/worldgen";
import {
    doorOf,
    footprintOf,
    placementOf,
    type Building,
    type Facing4,
    type Settlement,
    type Site,
} from "./settlement";
import { tileCenter, type Tile, type TileArea } from "./tiles";
import { World } from "./world";

/** Words standing in the gallery, at a spot on the ground in world pixels. */
export interface Label {
    x: number;
    y: number;
    text: string;
    heading?: boolean;
    /** The Codex entry it names, if it names one. */
    key?: string;
}

/** A patch of the gallery that is blacked out until its Codex entry has been found. */
export interface Cover {
    key: string;
    /** In world pixels. */
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface Section {
    id: string;
    name: string;
    /** Where to look to see its beginning, in world pixels. */
    x: number;
    y: number;
}

export interface Showcase {
    world: World;
    sections: Section[];
    labels: Label[];
    covers: Cover[];
}

/** One thing on show: what to build, and what to make of it once built. */
interface Exhibit {
    label: string;
    type: string;
    facing?: Facing4;
    /** Still a building site, this far along. */
    site?: number;
    /** Built without a path to its door. */
    cutOff?: boolean;
    then?: (building: Building) => void;
}

const CATEGORY_NAMES: Record<Category, string> = {
    homes: "Homes",
    food: "Food",
    craft: "Works",
    order: "Order",
    decor: "Street",
};

const FACINGS: [Facing4, string][] = [
    ["s", "Faces south"],
    ["w", "Faces west"],
    ["n", "Faces north"],
    ["e", "Faces east"],
];

/** Tiles between one exhibit and the next, and around the tallest picture in a row. */
const GAP = 3;
const NARROWEST = 4;
const HEADROOM = 6;

function siteOf(type: string, progress: number): Site {
    const { cost } = rulesFor(type);
    const delivered = progress ? { ...cost } : { wood: 0, stone: 0 };

    return { need: { ...cost }, delivered, coming: { wood: 0, stone: 0 }, progress };
}

const burning = (building: Building) => {
    building.fire = { strength: 0.8, damage: 0.4 };
};

const removing = (building: Building) => {
    building.razing = { progress: 0.5 };
};

/** Every state an ordinary building can be seen in. */
function statesOf(type: string): Exhibit[] {
    const placement = placementOf(type);
    const states: Exhibit[] = [
        ...FACINGS.map(([facing, label]) => ({ type, facing, label })),
        { type, label: "Awaiting materials", site: 0 },
        { type, label: "Half built", site: 0.55 },
        { type, label: "Being removed", then: removing },
    ];

    if (flammable({ type } as Building)) {
        states.push({ type, label: "On fire", then: burning });
    }

    if (placement === "foundation") {
        states.push({ type, label: "No path to it", cutOff: true });
    }

    if (INFUSABLE[type]) {
        states.push(
            {
                type,
                label: "Overgrown",
                then: (building) => {
                    building.stilled = { until: Infinity, by: "moss" };
                },
            },
            {
                type,
                label: "Hushed",
                then: (building) => {
                    building.stilled = { until: Infinity, by: "silence" };
                },
            },
        );
        states.push(
            {
                type,
                label: "Infused",
                then: (building) => {
                    building.infused = true;
                },
            },
            {
                type,
                label: "Woken",
                then: (building) => {
                    building.woken = true;
                },
            },
        );
    }

    if (FLUX_ROOM[type]) {
        states.push(
            ...(["half", "full"] as const).map((look) => ({
                type,
                label: look === "half" ? "Half full" : "Brimming",
                then: (building: Building) => {
                    building.look = look;
                },
            })),
        );
    }

    if (type === "ward-stone") {
        states.push({
            type,
            label: "Out of Flux",
            then: (building) => {
                building.dark = true;
            },
        });
    }

    if (placement === "street") {
        states.push({
            type,
            label: "In disrepair",
            then: (building) => {
                building.decay = 0.7;
            },
        });
    }

    return states;
}

/** The stages of a great work, then the finished thing from every side. */
function stagesOf(type: string): Exhibit[] {
    return [
        { type, label: "Marked out", site: 0 },
        ...[1, 2].map((stage) => ({
            type,
            label: `Stage ${stage} raised`,
            site: 0.4,
            then: (building: Building) => {
                building.stage = stage;
            },
        })),
        ...FACINGS.map(([facing, label]) => ({ type, facing, label })),
        { type, label: "Being removed", then: removing },
        { type, label: "On fire", then: burning },
    ];
}

function storehouses(): Exhibit[] {
    const type = "storehouse";

    const holding =
        (level: number, goods: NonNullable<Building["store"]>["goods"]) => (building: Building) => {
            building.store = { level, goods };
        };

    return [
        { type, label: "Level 1", then: holding(1, ["grain"]) },
        { type, label: "Level 2", then: holding(2, ["wood", null]) },
        { type, label: "Level 3", then: holding(3, ["stone", "fish", null]) },
        {
            type,
            label: "Being enlarged",
            then: (building) => {
                holding(1, ["grain"])(building);
                building.site = { ...siteOf(type, 0.5), upgrade: true };
            },
        },
    ];
}

/** A row of fields for each crop, at every stage of its growth. */
function fields(): [string, Exhibit[]][] {
    const type = "crop-plot";

    return CROP_KINDS.map((kind) => {
        const grown = (growth: number, loads: number) => (building: Building) => {
            building.crop = { kind, growth, loads };
        };

        return [
            CROPS[kind].name,
            [
                { type, label: "Sown", then: grown(0.1, 0) },
                { type, label: "Growing", then: grown(0.6, 0) },
                { type, label: "Ripe", then: grown(1, 4) },
                ...FACINGS.slice(1).map(([facing, label]) => ({
                    type,
                    facing,
                    label,
                    then: grown(1, 4),
                })),
            ],
        ];
    });
}

/** The rows of the gallery, by section. */
function catalogue(): { name: string; rows: [string, Exhibit[]][] }[] {
    const types = Object.keys(BUILDING_RULES);
    const row = (type: string, states: Exhibit[]): [string, Exhibit[]] => [getSpriteDef(type).name, states];
    const ordinary = (type: string) => !BUILDING_RULES[type]!.stages && type !== "crop-plot";
    const categories = (Object.keys(CATEGORY_NAMES) as Category[]).map((category) => ({
        name: CATEGORY_NAMES[category],
        rows: types
            .filter((type) => ordinary(type) && BUILDING_RULES[type]!.category === category)
            .flatMap((type) =>
                type === "storehouse"
                    ? [row(type, statesOf(type)), ["Storehouse levels", storehouses()] as [string, Exhibit[]]]
                    : [row(type, statesOf(type))],
            ),
    }));

    return [
        ...categories,
        {
            name: "Great works",
            rows: types
                .filter((type) => BUILDING_RULES[type]!.stages)
                .map((type) => row(type, stagesOf(type))),
        },
        { name: "Fields", rows: [row("crop-plot", statesOf("crop-plot").slice(4)), ...fields()] },
    ];
}

function place(settlement: Settlement, exhibit: Exhibit, area: TileArea) {
    const { type, facing = "s" } = exhibit;

    // Street items will only stand with paving beside each tile, so theirs goes down first.
    if (placementOf(type) === "street") {
        const beside = Array.from({ length: area.height + 1 }, (_, dy) => ({
            tx: area.tx - 1,
            ty: area.ty + dy,
        }));
        const below = Array.from({ length: area.width }, (_, dx) => ({
            tx: area.tx + dx,
            ty: area.ty + area.height,
        }));

        settlement.pave([...beside, ...below]);
    }

    const site = exhibit.site === undefined ? undefined : siteOf(type, exhibit.site);
    const building = settlement.build(type, area, site, facing);

    if (!building) {
        return;
    }

    if (placementOf(type) === "foundation" && !exhibit.cutOff) {
        const door = doorOf(building);
        const [dx, dy] = { s: [0, 1], n: [0, -1], w: [-1, 0], e: [1, 0] }[facing] as [number, number];

        settlement.pave([door, { tx: door.tx + dx, ty: door.ty + dy }]);
    }

    exhibit.then?.(building);
    settlement.touch(building);
}

/** Short stretches of every road and floor, and of work ordered but not done. */
function surfaces(settlement: Settlement, top: number, labels: Label[], covers: Cover[]): number {
    const strip = (column: number, row: number): Tile[] =>
        [0, 1, 2, 3].flatMap((dx) => [0, 1].map((dy) => ({ tx: column * 7 + dx, ty: top + row * 5 + dy })));

    const name = (column: number, row: number, text: string, key?: string) => {
        labels.push({ x: (column * 7 + 2) * TILE, y: (top + row * 5 + 2.4) * TILE, text, key });

        if (key) {
            covers.push({
                key,
                x: (column * 7 - 0.5) * TILE,
                y: (top + row * 5 - 0.5) * TILE,
                width: 5 * TILE,
                height: 3.7 * TILE,
            });
        }
    };

    ROADS.forEach((road, column) => {
        if (isKnown(`surface:${road.id}`)) {
            settlement.pave(strip(column, 0), road.tier);
        }

        name(column, 0, road.name, `surface:${road.id}`);
    });
    FLOORS.forEach((floor, column) => {
        if (isKnown(`surface:${floor.id}`)) {
            settlement.lay(strip(column, 1), floor.tier);
        }

        name(column, 1, floor.name, `surface:${floor.id}`);
    });
    settlement.plan("road", strip(0, 2), 1);
    name(0, 2, "Road ordered");
    settlement.plan("floor", strip(1, 2), 1);
    name(1, 2, "Floor ordered");
    settlement.pave(strip(2, 2));
    strip(2, 2).forEach(({ tx, ty }) => settlement.planRemoval(tx, ty));
    name(2, 2, "To be taken up");

    return top + 15;
}

/** Each of the great beasts, and what they leave behind them. */
function greatBeasts(world: World, top: number, labels: Label[], covers: Cover[]): number {
    BREED_IDS.forEach((breed, index) => {
        const tx = 5 + (index % 3) * 14;
        const ty = top + 6 + Math.floor(index / 3) * 10;

        const key = `beast:${breed}`;

        if (isKnown(key)) {
            world.wildlife.summon(BREEDS[breed].species, { tx, ty }, breed);
        }

        labels.push({ x: (tx + 0.5) * TILE, y: (ty + 2.4) * TILE, text: BREEDS[breed].name, key });
        covers.push({ key, x: (tx - 5) * TILE, y: (ty - 6) * TILE, width: 11 * TILE, height: 9.6 * TILE });
    });

    (
        [
            ["moss", "Moss left behind"],
            ["pine", "Sprung pines"],
            ["fruit", "Lantern fruit"],
        ] as const
    ).forEach(([kind, text], index) => {
        const tx = 5 + index * 14;
        const ty = top + 24;

        for (const step of [-1, 0, 1]) {
            world.beasts.growths.push({ kind, tx: tx + step * 2, ty, left: 1, until: Infinity });
        }

        labels.push({ x: (tx + 0.5) * TILE, y: (ty + 2.4) * TILE, text });
    });

    const slain: [string, BreedId | undefined, string][] = [
        ...BREED_IDS.map((breed): [string, BreedId, string] => [
            BREEDS[breed].species,
            breed,
            BREEDS[breed].name,
        ]),
        ["deer", undefined, "Marked deer"],
        ["boar", undefined, "Marked boar"],
        ["wolf", undefined, "Marked wolf"],
    ];

    slain.forEach(([species, breed, name], index) => {
        const tx = 5 + (index % 3) * 14;
        const ty = top + 33 + Math.floor(index / 3) * 8;
        const { x, y } = tileCenter(tx, ty);

        const key = breed ? `beast:${breed}` : undefined;

        if (!key || isKnown(key)) {
            world.wildlife.remains.push({ species, breed, x, y, flip: false, at: world.elapsed });
        }

        labels.push({ x: (tx + 0.5) * TILE, y: (ty + 2.4) * TILE, text: `${name}, slain`, key });

        if (key) {
            covers.push({ key, x: (tx - 4) * TILE, y: (ty - 2) * TILE, width: 9 * TILE, height: 5.6 * TILE });
        }
    });

    return top + 58;
}

/** Every kind of rift, half grown, and those that can be anchored once held. */
function rifts(world: World, top: number, labels: Label[], covers: Cover[]): number {
    const kinds = Object.keys(OUTBREAKS) as OutbreakKind[];
    const shown: [OutbreakKind, boolean][] = [
        ...kinds.map((kind): [OutbreakKind, boolean] => [kind, false]),
        ...kinds
            .filter((kind) => OUTBREAKS[kind].anchor)
            .map((kind): [OutbreakKind, boolean] => [kind, true]),
    ];
    const across = 4;

    shown.forEach(([kind, anchored], index) => {
        const tx = 5 + (index % across) * 14;
        const ty = top + 5 + Math.floor(index / across) * 12;
        const rift = isKnown(`rift:${kind}`) ? world.chaos.outbreaks.start(world, kind, { tx, ty }) : null;

        if (rift) {
            rift.strength = 0.65;
            rift.anchored = anchored || undefined;
        }

        labels.push({
            x: (tx + 0.5) * TILE,
            y: (ty + 5.4) * TILE,
            text: anchored ? `${OUTBREAKS[kind].name}, anchored` : OUTBREAKS[kind].name,
            key: `rift:${kind}`,
        });
        covers.push({
            key: `rift:${kind}`,
            x: (tx - 5) * TILE,
            y: (ty - 5) * TILE,
            width: 11 * TILE,
            height: 11 * TILE,
        });
    });
    world.messages = [];

    return top + 6 + Math.ceil(shown.length / across) * 12;
}

/**
 * A world apart, for looking things over: a bare meadow with every building set
 * out in each of its states. Nothing happens there and nothing of it is saved.
 */
export function createShowcase(): Showcase {
    const world = new World(SHOWCASE_SEED);
    const { settlement } = world;
    const sections: Section[] = [];
    const labels: Label[] = [];
    const covers: Cover[] = [];
    let top = 0;
    let widest = 0;

    const open = (name: string) => {
        sections.push({ id: name, name, x: 6 * TILE, y: (top + 13) * TILE });
        labels.push({ x: -4 * TILE, y: (top + 1) * TILE, text: name, heading: true });
        top += 3;
    };

    for (const section of catalogue()) {
        open(section.name);

        for (const [title, exhibits] of section.rows) {
            const sizes = exhibits.map(({ type, facing }) => footprintOf(type, facing));
            const deepest = Math.max(...sizes.map(([, depth]) => depth));
            const bottom = top + HEADROOM + deepest;
            let left = 0;

            labels.push({
                x: -4 * TILE,
                y: (bottom - 1) * TILE,
                text: title,
                heading: true,
                key: `building:${exhibits[0]!.type}`,
            });

            exhibits.forEach((exhibit, index) => {
                const { type } = exhibit;
                const [width, height] = sizes[index]!;
                const room = Math.max(width, NARROWEST);
                const tx = left + Math.floor((room - width) / 2);

                const key = `building:${type}`;

                // What has not been found is not built at all, path and all: only its cover stands there.
                if (isKnown(key)) {
                    place(settlement, exhibit, { tx, ty: bottom - height, width, height });
                }

                labels.push({
                    x: (tx + width / 2) * TILE,
                    y: (bottom + 1.4) * TILE,
                    text: exhibit.label,
                    key,
                });
                covers.push({
                    key,
                    x: (tx - 1) * TILE,
                    y: (bottom - height - 5) * TILE,
                    width: (width + 2) * TILE,
                    height: (height + 7.6) * TILE,
                });
                left += room + GAP;
            });

            widest = Math.max(widest, left);
            top = bottom + 3;
        }

        top += 3;
    }

    open("Great beasts");
    top = greatBeasts(world, top, labels, covers);

    open("Rifts");
    top = rifts(world, top, labels, covers);

    open("Ground");
    top = surfaces(settlement, top + 1, labels, covers);

    world.era = 3;
    world.chaos.burning = [...settlement.buildings.values()].filter((building) => building.fire);

    for (let ty = -20; ty <= top + 20; ty += 16) {
        for (let tx = -30; tx <= widest + 30; tx += 16) {
            world.fog.reveal(tx, ty, 24);
        }
    }

    const first = sections[0]!;

    world.view = { x: first.x, y: first.y, zoom: 2 };

    return { world, sections, labels, covers };
}
