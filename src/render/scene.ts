import { boundsOf } from "./silhouette";
import { driftGrid } from "./art/chaosArt";
import type { Creature } from "../settlement/wildlife";
import { BREEDS, type BreedId } from "../game/greatBeasts";
import { growthGrid } from "./art/greatBeasts";
import { LIES } from "../settlement/wildlife";
import { tileOf } from "../settlement/tiles";
import { reachOf, within, type Outbreak } from "../chaos/outbreaks";
import { CROPS, type CropKind } from "../game/crops";
import { rulesFor } from "../game/resources";
import { placeGrid } from "./art/places";
import { inUse } from "../settlement/settlement";
import type { Tile } from "../settlement/tiles";
import { wildFrames } from "./art/crops";
import { pulseOf } from "./pulse";
import type { Season } from "../content/palette";
import { hash01 } from "../core/rng";
import type { Resource } from "../game/resources";
import type { Building } from "../settlement/settlement";
import { isFrozen, LEAP_HEIGHT, RIPPLE_SECONDS, SPLASH_SECONDS, type Fish } from "../settlement/fish";
import type { World } from "../settlement/world";
import { TILE } from "../world/worldgen";
import { beastFrame } from "./beastEyes";
import { animationFrames, frameAt, gridToCanvas } from "./canvasSprites";
import { heartFrames, sproutGrid } from "./art/chaosArt";
import { scaffold } from "./art/buildings";
import { blazeFrames, bundleGrid, goodGrid } from "./art/goods";
import { FLUX_ROOM } from "../game/flux";
import { fluxHeld } from "../settlement/flux";
import type { Effect } from "./canvasSprites";
import { parseGrid } from "./pixels";

/** Something to draw this frame. */
export interface Drawable {
    image: HTMLCanvasElement;
    x: number;
    /** Where it touches the ground, in world pixels. Nearer things overlap farther ones. */
    footY: number;
    flip?: boolean;
    /** Height above the ground, for airborne things. */
    altitude?: number;
    opacity?: number;
    /** Lies on the ground and so casts no shadow. */
    flat?: boolean;
    /** Size against the picture's own, grown about its foot. */
    scale?: number;
}

export interface Scene {
    /** Things in or on the water, drawn flat before everything else. */
    water: Drawable[];
    /** Things that stand on the ground. */
    ground: Drawable[];
    air: Drawable[];
    /** Plaques and signs, drawn over the rims about whatever is pointed at, so none is washed out. */
    signs: Drawable[];
}

/** A small bobbing sign over a building that no road reaches. */
let noRoad: HTMLCanvasElement | null = null;

function noRoadMarker() {
    noRoad ??= gridToCanvas(
        parseGrid([
            ".kkkkkkk.",
            "kYYYYYYYk",
            "kYYYkYYYk",
            "kYYYkYYYk",
            "kYYYkYYYk",
            "kYYYYYYYk",
            "kEEEkEEEk",
            ".kEEEEEk.",
            "..kkkkk..",
            "....k....",
        ]),
    );

    return noRoad;
}

const scaffolds = new Map<number, HTMLCanvasElement>();
const bundles = new Map<Resource, HTMLCanvasElement>();

function scaffoldImage(tiles: number) {
    let image = scaffolds.get(tiles);

    if (!image) {
        image = gridToCanvas(scaffold(tiles));
        scaffolds.set(tiles, image);
    }

    return image;
}

function bundleImage(resource: Resource) {
    let image = bundles.get(resource);

    if (!image) {
        image = gridToCanvas(bundleGrid(resource));
        bundles.set(resource, image);
    }

    return image;
}

/** A pointer that hangs over the person being looked at. */
let pointer: HTMLCanvasElement | null = null;

function pointerImage() {
    pointer ??= gridToCanvas(parseGrid(["kkkkkkk", "kYYYYYk", ".kYYYk.", "..kYk..", "...k..."]));

    return pointer;
}

function cropAnimation(building: Building): string {
    const { kind = "wheat", growth, loads } = building.crop!;
    const stage = loads > 0 ? "ripe" : growth < 0.35 ? "sown" : "growing";

    if (kind !== "wheat") {
        return `${kind}-${stage}`;
    }

    return stage === "ripe" ? "idle" : stage;
}

/** The picture a thing shows for the state it is in, where it has more than one. */
function pictureOf(building: Building, held: Map<number, number>): string {
    if (building.look) {
        return building.look;
    }

    if (building.type === "ward-stone") {
        return building.dark ? "dark" : "idle";
    }

    const room = FLUX_ROOM[building.type];

    if (room) {
        const share = (held.get(building.id) ?? 0) / room;

        return share > 0.95 ? "full" : share > 0.2 ? "half" : "idle";
    }

    return building.crop && !building.site ? cropAnimation(building) : "idle";
}

const dots = new Map<string, HTMLCanvasElement>();

/** A speck of one colour, for motes and flakes. */
function dot(colour: string, height = 2) {
    const key = `${colour}:${height}`;
    let image = dots.get(key);

    if (!image) {
        image = document.createElement("canvas");
        image.width = 1;
        image.height = height;

        const context = image.getContext("2d")!;

        context.fillStyle = colour;
        context.fillRect(0, 0, 1, height);
        dots.set(key, image);
    }

    return image;
}

/** Violet motes rising off what has been fed with Flux. */
function addMotes(scene: Scene, building: Building, time: number) {
    const count = (building.woken ? 12 : 6) + building.width;

    for (let i = 0; i < count; i++) {
        const rise = (time * (0.22 + hash01(building.id, i, 21) * 0.2) + hash01(building.id, i, 22)) % 1;

        scene.air.push({
            image: dot(i % 3 ? "#ff91d9" : "#df499d"),
            x: (building.tx + hash01(building.id, i, 23) * building.width) * TILE,
            footY: (building.ty + building.height) * TILE - 1,
            altitude: 4 + rise * 34,
            opacity: 1 - rise,
        });
    }
}

/** The picture of a building as it shows right now, and where its foot goes. */
export function buildingPicture(building: Building, time: number, held: Map<number, number>) {
    const animation = pictureOf(building, held);
    const effect: Effect | undefined = building.stilled
        ? building.stilled.by === "moss"
            ? "mossed"
            : "hushed"
        : building.woken
          ? "woken"
          : building.infused
            ? "infused"
            : undefined;
    const { stage, site: work } = building;
    // A great work shows how far it has come; a turned building shows the side that faces us.
    const shown =
        stage !== undefined && work
            ? `stage${stage}`
            : work && rulesFor(building.type).stages
              ? "stage0"
              : animation;
    const image = frameAt(building.type, time, {
        phase: building.id * 1.7,
        animation: shown,
        variant: building.facing,
        effect,
    });

    return {
        image,
        effect,
        x: (building.tx + building.width / 2) * TILE,
        footY: (building.ty + building.height) * TILE - 2,
    };
}

/** Which buildings are to show their signs just now. */
export interface Signs {
    /** Every plaque and sign, as the player asked. */
    all: boolean;
    /** While placing things, it matters which have no road. */
    roads: boolean;
    /** Those being pointed at or looked at. */
    lit: (number | null)[];
}

function addBuildings(scene: Scene, world: World, time: number, signs: Signs) {
    const held = fluxHeld(world);

    for (const building of world.settlement.buildings.values()) {
        const { image, effect, x, footY } = buildingPicture(building, time, held);
        const flat = building.type === "crop-plot";
        const { site } = building;

        if (site && rulesFor(building.type).stages) {
            // The picture of a great work shows its own progress.
            scene.ground.push({ image, x, footY, flat: true });
        } else if (site?.upgrade) {
            // An enlargement goes on around a building that is still in use.
            scene.ground.push({ image, x, footY, flat });
            scene.ground.push({ image: scaffoldImage(building.width), x, footY: footY + 0.5, flat: true });
        } else if (site) {
            // The building shows faintly through its scaffolding, clearer as it nears completion.
            scene.ground.push({ image, x, footY, flat: true, opacity: 0.18 + site.progress * 0.6 });
            scene.ground.push({ image: scaffoldImage(building.width), x, footY: footY + 0.5, flat: true });

            (["wood", "stone"] as const).forEach((material, index) => {
                if (site.delivered[material] > 0) {
                    scene.ground.push({
                        image: bundleImage(material),
                        x: x - 8 + index * 14,
                        footY: footY + 1,
                        flat: true,
                    });
                }
            });
        } else if (building.razing) {
            // The building thins out behind its scaffolding as it is taken apart.
            scene.ground.push({
                image,
                x,
                footY,
                flat: true,
                opacity: 0.95 - building.razing.progress * 0.6,
            });
            scene.ground.push({ image: scaffoldImage(building.width), x, footY: footY + 0.5, flat: true });
            scene.air.push({
                image: frameAt("tool-remove", 0),
                x,
                footY,
                altitude: image.height - boundsOf(image).top + 2 + Math.sin(time * 3 + building.id) * 2,
            });
        } else {
            // Without a path a street item dims and leans towards collapse.
            scene.ground.push({
                image,
                x,
                footY,
                flat,
                opacity: building.decay ? 0.8 - building.decay * 0.45 : 1,
            });
        }

        if (effect) {
            addMotes(scene, building, time);
        }

        // Signs hang just over the roof, wherever in its canvas that is.
        const roof = image.height - boundsOf(image).top;
        const bob = Math.sin(time * 3 + building.id) * 2;

        if (building.woken) {
            scene.signs.push({
                image: frameAt("icon-alert", 0),
                x,
                footY,
                altitude: roof + 3 + bob,
            });
        }

        const asked = signs.all || signs.roads || signs.lit.includes(building.id);

        // A street item on the way to collapse is a warning, and is always shown.
        if (building.decay || (asked && !world.settlement.isConnected(building))) {
            scene.signs.push({
                image: noRoadMarker(),
                x,
                footY,
                altitude: roof + 1 + bob,
            });
        }
    }
}

let blaze: HTMLCanvasElement[] | null = null;

/** Where on a footprint flames break out: shares of its width, and heights. */
const FLAMES: [number, number][] = [
    [0.3, 8],
    [0.72, 14],
    [0.5, 26],
    [0.15, 22],
    [0.88, 4],
];

function addFires(scene: Scene, world: World, time: number) {
    blaze ??= blazeFrames().map((grid) => gridToCanvas(grid));

    for (const building of world.chaos.burning) {
        const { fire } = building;

        if (!fire) {
            continue;
        }

        const count = 1 + Math.round(fire.strength * (FLAMES.length - 1));

        for (let i = 0; i < count; i++) {
            const [across, up] = FLAMES[i]!;

            scene.air.push({
                image: blaze[Math.floor(time * 9 + i * 2) % blaze.length]!,
                x: (building.tx + across * building.width) * TILE,
                footY: (building.ty + building.height) * TILE - 2,
                altitude: up,
            });
        }
    }
}

const gauges = new Map<number, HTMLCanvasElement>();
const GAUGE = 30;

/** A bar of health, `filled` pixels of it still good. */
function gauge(filled: number): HTMLCanvasElement {
    let canvas = gauges.get(filled);

    if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.width = GAUGE + 2;
        canvas.height = 5;

        const paint = canvas.getContext("2d")!;

        paint.fillStyle = "#2a2036";
        paint.fillRect(0, 0, GAUGE + 2, 5);
        paint.fillStyle = filled > GAUGE * 0.5 ? "#fbd975" : filled > GAUGE * 0.25 ? "#f0913f" : "#d6455a";
        paint.fillRect(1, 1, filled, 3);
        gauges.set(filled, canvas);
    }

    return canvas;
}

/** While the end is on, the hearth shows how it is holding. */
function addHearth(scene: Scene, world: World) {
    const hearth = world.finale.stage && world.finale.hearthOf(world);

    if (hearth) {
        scene.air.push({
            image: gauge(Math.ceil((world.finale.data.hearth / 100) * GAUGE)),
            x: (hearth.tx + hearth.width / 2) * TILE,
            footY: (hearth.ty + hearth.height) * TILE,
            altitude: 40,
        });
    }
}

function addPeople(scene: Scene, world: World, time: number, selected: number | null) {
    for (const villager of world.villagers) {
        const { walker, working, phase, load, indoors } = villager;
        const footY = walker.y + 3;

        if (villager.id === selected) {
            // Somebody indoors is marked over the building they are in, not over the door they went in by.
            const hover = indoors ? indoors.height * TILE + 26 : 30;

            scene.air.push({
                image: pointerImage(),
                x: indoors ? (indoors.tx + indoors.width / 2) * TILE : walker.x,
                footY: indoors ? (indoors.ty + indoors.height) * TILE : footY,
                altitude: hover + Math.sin(time * 4) * 2,
            });
        }

        if (indoors) {
            continue;
        }

        // In a fight somebody steps up to what they are striking, facing it.
        const stance = world.stanceOf(villager.id);
        const moving = stance ? stance.moving : walker.moving;
        const facing = stance ? "side" : walker.facing;
        const animation = `${villager.sitting ? "sit" : working ? "work" : moving ? "walk" : "idle"}-${facing}`;

        // Somebody sat on a log is sorted in front of it, and lifted back to where they sit.
        const sorted = villager.sitting ? Math.max(footY, villager.seatOver) : footY;

        scene.ground.push({
            // Walking frames follow the walker's own gait, which slows among the trees without skipping.
            image: frameAt("citizen", moving ? (stance ? stance.gait : walker.gait) : time, {
                variant: villager.look,
                animation,
                phase,
                speed: moving ? 1 : working ? (stance ? 1.8 : 0.7) : 0.3,
            }),
            x: walker.x + (stance?.dx ?? 0),
            footY: sorted + (stance?.dy ?? 0),
            flip: stance ? stance.flip : walker.flip,
            altitude: villager.sitting ? villager.seatLift + sorted - footY : 0,
        });

        if (stance?.fighting) {
            scene.air.push({
                image: healthBar(stance.health / stance.max, false),
                x: walker.x + stance.dx,
                footY: footY + stance.dy,
                altitude: 26,
            });
        } else if (villager.hurt > 0) {
            scene.air.push({ image: frameAt("icon-hurt", 0), x: walker.x, footY, altitude: 24 });
        } else if (load && !villager.sitting) {
            scene.air.push({
                image: bundleImage(load.resource),
                x: walker.x,
                footY,
                altitude: 23 + (moving ? Math.abs(Math.sin((walker.gait + phase) * 9)) : 0),
            });
        }
    }
}

/** What hangs in the air about a great beast: sparks, drifting lights, fireflies. */
function addBeastAir(scene: Scene, beast: Creature, breed: BreedId, world: World, time: number) {
    const night = world.conditions.night;
    const colour = {
        mossback: "#cbdd80",
        pineridge: "#cbdd80",
        oldoak: "#cbdd80",
        burntip: "#f3aa51",
        wisp: "#c7ece4",
        lanternfruit: "#fbd975",
    }[breed];

    if (BREEDS[breed].species === "mammoth" && !night) {
        return;
    }

    const count = breed === "burntip" || breed === "wisp" ? 12 : 8;

    for (let i = 0; i < count; i++) {
        const rise = (time * (0.12 + hash01(beast.id, i, 31) * 0.16) + hash01(beast.id, i, 32)) % 1;
        const across = (hash01(beast.id, i, 33) - 0.5) * 46 + Math.sin(time * 1.3 + i) * 4;

        scene.air.push({
            image: dot(colour, 1),
            x: beast.walker.x + across,
            footY: beast.walker.y + 3,
            altitude: breed === "burntip" ? rise * 38 : 8 + hash01(beast.id, i, 34) * 34 + rise * 8,
            opacity: Math.sin(rise * Math.PI),
        });
    }
}

const growths = new Map<string, HTMLCanvasElement>();

/** What the great beasts leave lying and growing. */
function addGrowths(scene: Scene, world: World) {
    for (const { kind, tx, ty } of world.beasts.growths) {
        if (!world.fog.knows(tx, ty)) {
            continue;
        }

        const variant = Math.floor(hash01(tx, ty, 61) * 6);
        const key = `${kind}:${variant}`;
        let image = growths.get(key);

        if (!image) {
            image = gridToCanvas(growthGrid(kind, variant));
            growths.set(key, image);
        }

        scene.ground.push({ image, x: (tx + 0.5) * TILE, footY: (ty + 1) * TILE - 2, flat: kind !== "pine" });
    }
}

/** The bodies of slain beasts: whole at first, then bones that fade into the ground. */
function addRemains(scene: Scene, world: World) {
    for (const { species, breed, x, y, flip, at } of world.wildlife.remains) {
        const tile = tileOf(x, y);

        if (!world.fog.knows(tile.tx, tile.ty)) {
            continue;
        }

        const age = world.elapsed - at;
        const animation = age < LIES.body ? "dead" : "bones";
        const left = LIES.body + LIES.bones - age;

        scene.ground.push({
            image: animationFrames(species, animation, breed ?? "marked")[0]!,
            x,
            footY: y + 3,
            flip,
            flat: true,
            opacity: Math.max(0, Math.min(1, left / (LIES.bones * 0.4))),
        });
    }
}

const bars = new Map<string, HTMLCanvasElement>();

/** A bar of health, in tenths of its length, cached because the same few are drawn all the time. */
function healthBar(share: number, hostile: boolean): HTMLCanvasElement {
    const filled = Math.max(0, Math.min(12, Math.ceil(share * 12)));
    const key = `${filled}${hostile ? "f" : "p"}`;
    let bar = bars.get(key);

    if (!bar) {
        bar = document.createElement("canvas");
        bar.width = 16;
        bar.height = 4;

        const context = bar.getContext("2d")!;

        context.fillStyle = "#2e1f2e";
        context.fillRect(0, 0, 16, 4);
        context.fillStyle = "#4a364a";
        context.fillRect(1, 1, 14, 2);
        context.fillStyle = hostile ? "#b04c43" : filled > 6 ? "#73a554" : filled > 3 ? "#f3aa51" : "#b04c43";
        context.fillRect(2, 1, Math.min(12, filled), 2);
        bars.set(key, bar);
    }

    return bar;
}

/** The things that have come for a party at an old place, while they come, fight and go. */
function addFoes(scene: Scene, world: World, time: number) {
    for (const skirmish of world.skirmishes.values()) {
        for (const foe of skirmish.foes) {
            if (foe.opacity <= 0.02 || foe.hidden) {
                continue;
            }

            if (foe.fallen) {
                scene.ground.push({
                    image: animationFrames(foe.species, "dead")[0]!,
                    x: foe.x,
                    footY: foe.y + 3,
                    flip: foe.flip,
                    flat: true,
                    opacity: foe.opacity,
                });
                continue;
            }

            const image = foe.moving
                ? frameAt(foe.species, foe.gait, { animation: "walk" })
                : frameAt(foe.species, time, { animation: "idle", phase: foe.phase, speed: 0.6 });

            scene.ground.push({
                image,
                x: foe.x + (foe.flip ? -foe.lunge : foe.lunge),
                footY: foe.y + 3,
                flip: foe.flip,
                opacity: foe.opacity,
            });

            // A mark over each, so that nobody has to look for them among the trees, and its health once the blows fall.
            if (skirmish.stage !== "after") {
                scene.air.push({
                    image: frameAt("icon-foe", 0),
                    x: foe.x,
                    footY: foe.y + 3,
                    altitude: 30 + Math.sin(time * 6 + foe.phase) * 2,
                    opacity: foe.opacity,
                });
            }

            if (skirmish.stage === "fighting") {
                scene.air.push({
                    image: healthBar(foe.health / foe.max, true),
                    x: foe.x,
                    footY: foe.y + 3,
                    altitude: 24,
                    opacity: foe.opacity,
                });
            }
        }

        for (const clash of skirmish.clashes) {
            scene.air.push({ image: frameAt("icon-clash", 0), x: clash.x, footY: clash.y + 3, altitude: 8 });
        }
    }
}

function addCreatures(scene: Scene, world: World, time: number) {
    for (const creature of world.creatures) {
        const { walker, species, phase, marked, resting, breed } = creature;

        if (creature.deadUntil || !world.fog.knows(walker.tile.tx, walker.tile.ty)) {
            continue;
        }

        const variant = breed ?? (marked ? "marked" : undefined);

        if (creature.carcass) {
            const { meat, full } = creature.carcass;

            scene.ground.push({
                image: animationFrames(species, meat > full * 0.35 ? "dead" : "bones", variant)[0]!,
                x: walker.x,
                footY: walker.y + 3,
                flip: walker.flipX,
                flat: true,
            });
            continue;
        }

        const asleep = resting && !walker.moving;
        let image: HTMLCanvasElement;

        if (marked) {
            // Utterly still when not striding: no breathing, no grazing.
            const { animation, index } = beastFrame(creature);

            image = animationFrames(species, animation, variant)[index]!;
        } else if (walker.moving) {
            image = frameAt(species, walker.gait, { animation: "walk" });
        } else {
            image = frameAt(species, time, {
                animation: asleep ? "sleep" : "idle",
                phase,
                speed: asleep ? 0.15 : 0.3,
            });
        }

        scene.ground.push({ image, x: walker.x, footY: walker.y + 3, flip: walker.flipX });

        if (breed) {
            addBeastAir(scene, creature, breed, world, time);
        }

        // Only now and then does a sleeper give itself away.
        if (asleep && !world.conditions.storm) {
            const drift = (time * 0.3 + phase) % 3;

            if (drift < 1) {
                scene.air.push({
                    image: snoreMarker(),
                    x: walker.x + 5 + drift * 7,
                    footY: walker.y + 3,
                    altitude: 14 + drift * 14,
                    opacity: Math.sin(drift * Math.PI) * 0.8,
                });
            }
        }
    }
}

const STAIN_COLOURS: Record<string, [number, number, number]> = {
    leak: [123, 52, 148],
    blight: [74, 66, 70],
    embers: [150, 62, 36],
    whispers: [70, 96, 130],
    timepocket: [214, 230, 244],
    bloom: [128, 168, 74],
    hollow: [58, 36, 52],
    echo: [96, 170, 168],
    silence: [104, 102, 116],
};

/** Soft drifts: noise that is the same wherever it is asked, smoothed between its points. */
function drift(x: number, y: number, size: number, seed: number): number {
    const column = Math.floor(x / size);
    const row = Math.floor(y / size);
    const ease = (t: number) => t * t * (3 - 2 * t);
    const across = ease(x / size - column);
    const down = ease(y / size - row);
    const at = (i: number, j: number) => hash01(i, j, seed);

    return (
        (at(column, row) * (1 - across) + at(column + 1, row) * across) * (1 - down) +
        (at(column, row + 1) * (1 - across) + at(column + 1, row + 1) * across) * down
    );
}

/** Snow lying where winter has been shut in: thick to a clean edge, unlike the stains of other rifts. */
function snowImage(radius: number) {
    const size = Math.max(1, Math.round(radius * 2));
    const key = `snow:${size}`;
    let image = stains.get(key);

    if (!image) {
        const width = size * TILE;
        const height = Math.round(width * 0.8);

        image = document.createElement("canvas");
        image.width = width;
        image.height = height;

        const context = image.getContext("2d")!;

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const away = Math.hypot((x - width / 2) / (width / 2), (y - height / 2) / (height / 2));
                const ragged = away + (drift(x, y, 7, 31) - 0.5) * 0.16;

                if (ragged > 1) {
                    continue;
                }

                const lie = drift(x, y, 13, 17) * 0.7 + drift(x, y, 5, 19) * 0.3;
                const shade = lie < 0.36 ? "196,214,236" : lie < 0.52 ? "222,234,246" : "246,249,252";

                // A rim of hard blue ice, then drifts that thin towards it.
                context.fillStyle =
                    ragged > 0.93
                        ? "rgba(168,214,232,0.95)"
                        : hash01(x, y, 23) > 0.992
                          ? "#ffffff"
                          : `rgba(${shade},${ragged > 0.82 && lie < 0.5 ? 0.7 : 0.96})`;
                context.fillRect(x, y, 1, 1);
            }
        }

        stains.set(key, image);
    }

    return image;
}

let peg: HTMLCanvasElement | null = null;

/** One of the stakes that hold an anchored rift where it is. */
function pegImage() {
    peg ??= gridToCanvas(
        parseGrid([
            "....k....",
            "...kMk...",
            "..kMWmk..",
            "..kMmPk..",
            "...kmk...",
            "..kkPkk..",
            "..knNBk..",
            "..kgggk..",
            "..knNBk..",
            "..knNBk..",
            "..knNBk..",
            ".kkkkkkk.",
            "kwGGGGGgk",
            ".kkkkkkk.",
        ]),
    );

    return peg;
}

const stains = new Map<string, HTMLCanvasElement>();

/** A ragged, dithered patch of discoloured ground, roughly `radius` tiles out. */
function stainImage(kind: string, radius: number) {
    const size = Math.max(1, Math.round(radius * 2));
    const key = `${kind}:${size}`;
    let image = stains.get(key);

    if (!image) {
        const width = size * (TILE / 2) * 2;
        const height = Math.round(width * 0.8);
        const [r, g, b] = STAIN_COLOURS[kind]!;

        image = document.createElement("canvas");
        image.width = width;
        image.height = height;

        const context = image.getContext("2d")!;

        for (let y = 0; y < height; y += 2) {
            for (let x = 0; x < width; x += 2) {
                const away = Math.hypot((x - width / 2) / (width / 2), (y - height / 2) / (height / 2));
                const ragged = away + (hash01(x >> 3, y >> 3, size) - 0.5) * 0.45;

                if (ragged < 1 && hash01(x, y, 5) > ragged * 0.75) {
                    context.fillStyle = `rgba(${r},${g},${b},${(1 - ragged) * 0.75})`;
                    context.fillRect(x, y, 2, 2);
                }
            }
        }

        stains.set(key, image);
    }

    return image;
}

const hearts = new Map<string, HTMLCanvasElement[]>();
const sprouts = new Map<string, HTMLCanvasElement>();

function addStain(scene: Scene, kind: string, tx: number, ty: number, radius: number, opacity: number) {
    const image = stainImage(kind, radius);

    scene.water.push({
        image,
        x: (tx + 0.5) * TILE,
        footY: (ty + 0.5) * TILE + image.height / 2 - 3,
        opacity,
    });
}

/** Stones, and whatever else was not tied down, hanging over a hollow. */
function addDrifting(scene: Scene, id: number, x: number, y: number, radius: number, time: number) {
    for (let i = 0; i < 9; i++) {
        const angle = hash01(id, i, 41) * Math.PI * 2 + time * 0.12;
        const away = (0.2 + hash01(id, i, 42) * 0.45) * radius * TILE;
        const size = Math.floor(hash01(id, i, 43) * 3);

        scene.air.push({
            image: driftStone(size),
            x: x + Math.cos(angle) * away,
            footY: y + Math.sin(angle) * away * 0.6,
            altitude: 14 + hash01(id, i, 44) * 26 + Math.sin(time * 1.4 + i) * 3,
        });
    }
}

const driftStones: HTMLCanvasElement[] = [];

function driftStone(size: number): HTMLCanvasElement {
    driftStones[size] ??= gridToCanvas(driftGrid(size));

    return driftStones[size]!;
}

/** Thin copies walking a little beside and behind whoever comes near an echo. */
function addDoubles(scene: Scene, world: World, outbreak: Outbreak, time: number) {
    for (const villager of world.villagers) {
        const { walker, job, indoors } = villager;

        if (indoors || !within(outbreak, walker.tile.tx, walker.tile.ty)) {
            continue;
        }

        for (const [step, opacity] of [
            [1, 0.45],
            [2, 0.22],
        ] as const) {
            const sway = Math.sin(time * 1.7 + villager.id + step) * 3;

            scene.ground.push({
                image: frameAt("citizen", time + step * 0.6, {
                    variant: job,
                    animation: walker.moving ? "walk-side" : "idle-down",
                    phase: villager.id + step,
                }),
                x: walker.x + (walker.flipX ? 1 : -1) * step * 8 + sway,
                footY: walker.y + 3 + step * 3,
                flip: walker.flipX,
                opacity,
                flat: true,
            });
        }
    }
}

/** What chaos has broken out where: stained ground, things sprouting from it and its heart. */
function addOutbreaks(scene: Scene, world: World, time: number) {
    for (const stain of world.chaos.outbreaks.stains) {
        const left = (stain.until - world.elapsed) / (stain.until - stain.from);

        addStain(scene, stain.kind, stain.tx, stain.ty, stain.radius, Math.max(0, left) * 0.8);
    }

    for (const outbreak of world.chaos.outbreaks.list) {
        const { kind, tx, ty, strength, id } = outbreak;
        const x = (tx + 0.5) * TILE;
        const y = (ty + 0.5) * TILE;
        const alert = {
            image: frameAt("icon-alert", 0),
            x,
            footY: y + 6,
            altitude: 36 + Math.sin(time * 3 + id) * 2,
        };

        if (!outbreak.anchored) {
            scene.air.push(alert);
        }

        if (kind === "strangers") {
            for (const side of [-1, 1]) {
                scene.ground.push({
                    image: frameAt("citizen", time, {
                        variant: side < 0 ? "idle" : "hunter",
                        animation: "idle-down",
                        phase: side + 2,
                        speed: 0.3,
                    }),
                    x: x + side * 7,
                    footY: y + 5 + side,
                });
            }

            continue;
        }

        const radius = reachOf(outbreak);
        const { intensity, beat } = pulseOf(world, outbreak);

        if (kind === "timepocket") {
            const image = snowImage(radius);

            scene.water.push({ image, x, footY: y + image.height / 2 - 3 });

            for (let i = 0; i < 34; i++) {
                const fall = (time * (0.16 + hash01(id, i, 11) * 0.12) + hash01(id, i, 12)) % 1;
                const angle = hash01(id, i, 13) * Math.PI * 2;
                const away = Math.sqrt(hash01(id, i, 14)) * radius * TILE * 0.95;

                scene.air.push({
                    image: dot("#f8f2e6", 1),
                    x: x + Math.cos(angle) * away + Math.sin(time * 2 + i) * 2,
                    footY: y + Math.sin(angle) * away * 0.8,
                    altitude: (1 - fall) * 36,
                    opacity: Math.min(1, fall * 5),
                });
            }
        } else {
            addStain(
                scene,
                kind,
                tx,
                ty,
                radius,
                Math.min(1, (0.45 + strength * 0.35) * (0.92 + beat * 0.1)),
            );
        }

        if (kind === "hollow") {
            addDrifting(scene, id, x, y, radius, time);
        } else if (kind === "echo") {
            addDoubles(scene, world, outbreak, time);
        } else if (kind === "silence") {
            // A second, deeper stain: colour drains most near the middle.
            addStain(scene, kind, tx, ty, radius * 0.65, 1);
        }

        if (outbreak.anchored) {
            for (let i = 0; i < 8; i++) {
                const angle = (i / 8) * Math.PI * 2 + 0.2;

                scene.ground.push({
                    image: pegImage(),
                    x: x + Math.cos(angle) * radius * TILE * 0.92,
                    footY: y + Math.sin(angle) * radius * TILE * 0.74,
                });
            }
        }

        let frames = hearts.get(kind);

        if (!frames) {
            frames = heartFrames(kind).map((grid) => gridToCanvas(grid));
            hearts.set(kind, frames);
        }

        scene.ground.push({
            image: frames[Math.floor(time * 6 + id) % frames.length]!,
            x,
            footY: y + 8,
            flat: true,
            // A bloom stands up out of the woods about it.
            scale: (kind === "bloom" ? 1.7 : 1) * (0.96 + intensity * 0.07 + beat * 0.04 * intensity),
        });

        const count = Math.floor(strength * (kind === "bloom" ? 30 : 18));

        for (let i = 0; i < count; i++) {
            const angle = hash01(id, i, 3) * Math.PI * 2;
            const away = (0.25 + hash01(id, i, 4) * 0.75) * radius * TILE;
            const variant = Math.floor(hash01(id, i, 5) * 6);
            const key = `${kind}:${variant}`;
            let image = sprouts.get(key);

            if (!image) {
                image = gridToCanvas(sproutGrid(kind, variant));
                sprouts.set(key, image);
            }

            scene.ground.push({
                image,
                x: x + Math.cos(angle) * away,
                footY: y + Math.sin(angle) * away * 0.8,
                flat: true,
            });
        }
    }
}

/** A frame of a one-off animation, by how far through it is. */
function progressFrame(animation: string, progress: number): HTMLCanvasElement {
    const frames = animationFrames("fish", animation);

    return frames[Math.min(frames.length - 1, Math.floor(progress * frames.length))]!;
}

function addFish(scene: Scene, fish: Fish, time: number) {
    const beat = Math.floor(time * 7 + fish.phase) % 4;

    for (const { x, y, age } of fish.disturbances) {
        scene.water.push({
            image: progressFrame("ripple", age / RIPPLE_SECONDS),
            x,
            footY: y + 5,
            opacity: 0.6 * (1 - age / RIPPLE_SECONDS),
        });

        if (age < SPLASH_SECONDS) {
            scene.air.push({ image: progressFrame("splash", age / SPLASH_SECONDS), x, footY: y });
        }
    }

    if (fish.leap !== null) {
        const pose = fish.leap < 0.35 ? "rise" : fish.leap > 0.65 ? "fall" : "walk";
        const height = Math.sin(fish.leap * Math.PI) * LEAP_HEIGHT;

        scene.air.push({
            image: animationFrames("fish", pose)[beat]!,
            x: fish.x,
            footY: fish.y + 4,
            altitude: height,
            flip: fish.leapDirection < 0,
        });

        return;
    }

    const { x, y } = fish.velocity;
    const side = Math.abs(x) > Math.abs(y) * 0.8;

    scene.water.push({
        image: animationFrames("fish", side ? "swim-side" : y > 0 ? "swim-down" : "swim-up")[beat]!,
        x: fish.x,
        footY: fish.y + 8,
        flip: side && x < 0,
        opacity: 0.34 + Math.sin(time * 1.3 + fish.phase) * 0.08,
    });
}

/** Whales and sharks: soft shapes under the water that flex as they swim, and now and then a spout or a fin. */
function addSeaBeasts(scene: Scene, world: World, time: number) {
    for (const beast of world.sea) {
        for (const { x, y, age } of beast.disturbances) {
            scene.water.push({
                image: progressFrame("ripple", age / 1.4),
                x,
                footY: y + 5,
                opacity: 0.55 * (1 - age / 1.4),
                scale: beast.kind === "whale" ? 1.6 : 1,
            });
        }

        if (!world.fog.knows(Math.floor(beast.x / TILE), Math.floor(beast.y / TILE))) {
            continue;
        }

        const flip = beast.velocity.x < 0;
        // The body flexes in step with the ground it covers, so that it never seems to swim on the spot.
        const stroke = Math.floor(beast.travelled * (beast.kind === "whale" ? 0.8 : 0.75) + beast.phase * 2);

        if (beast.kind === "whale") {
            if (beast.surfacing !== null) {
                const frames = animationFrames("whale", "surface");

                scene.water.push({
                    image: frames[Math.min(frames.length - 1, Math.floor(beast.surfacing * frames.length))]!,
                    x: beast.x,
                    footY: beast.y + 12,
                    flip,
                });
            } else {
                const frames = animationFrames("whale", "swim");

                scene.water.push({
                    image: frames[stroke % frames.length]!,
                    x: beast.x,
                    footY: beast.y + 12,
                    flip,
                    opacity: 0.34 + Math.sin(time * 0.7 + beast.phase) * 0.05,
                });
            }

            continue;
        }

        if (beast.finned) {
            const frames = animationFrames("shark", "fin");

            scene.water.push({
                image: frames[stroke % frames.length]!,
                x: beast.x,
                footY: beast.y + 8,
                flip,
            });
        } else {
            const frames = animationFrames("shark", "swim");

            scene.water.push({
                image: frames[stroke % frames.length]!,
                x: beast.x,
                footY: beast.y + 8,
                flip,
                opacity: 0.36 + Math.sin(time * 0.9 + beast.phase) * 0.05,
            });
        }
    }
}

function addFlyers(scene: Scene, world: World, time: number, season: Season) {
    const centerX = world.site.tx * TILE;
    const centerY = world.site.ty * TILE;
    const birds = world.conditions.birds ? 5 : 0;

    for (let i = 0; i < birds; i++) {
        const travel = ((time * (14 + i * 2) + i * 260) % 1100) - 550;

        scene.air.push({
            image: frameAt("bird", time, { animation: "walk", phase: i * 2 }),
            x: centerX + travel + (i % 2) * 24,
            footY: centerY - 150 + i * 62 + Math.sin(time + i) * 8,
            altitude: 46,
        });
    }

    const butterflies = season === "winter" || !world.conditions.butterflies ? 0 : 6;

    for (let i = 0; i < butterflies; i++) {
        scene.air.push({
            image: frameAt("butterfly", time, { animation: "walk", phase: i }),
            x: centerX - 120 + i * 52 + Math.sin(time * 0.7 + i * 2) * 22,
            footY: centerY + 90 + Math.cos(time * 0.9 + i) * 20 - (i % 3) * 60,
            altitude: 8 + Math.sin(time * 3 + i) * 4,
        });
    }
}

/** A letter z drifting up from a house with someone asleep in it. */
let snore: HTMLCanvasElement | null = null;

function snoreMarker() {
    snore ??= gridToCanvas(parseGrid(["WWWWW", "kkkWk", "..Wk.", ".Wk..", "WWWWW", "kkkkk"]));

    return snore;
}

function addSleepers(scene: Scene, world: World, time: number) {
    if (!world.conditions.night) {
        return;
    }

    const homes = new Set(
        world.villagers.map((villager) => villager.indoors).filter((home) => home !== null),
    );

    for (const home of homes) {
        const drift = (time * 0.35 + home.id * 0.37) % 1;

        scene.air.push({
            image: snoreMarker(),
            x: (home.tx + home.width / 2) * TILE + 6 + drift * 9,
            footY: (home.ty + home.height) * TILE - 2,
            altitude: 36 + drift * 18,
            opacity: Math.sin(drift * Math.PI),
        });
    }
}

/** A notch hanging by each tree or boulder somebody has been asked to take down. */
function addOrders(scene: Scene, world: World, time: number) {
    for (const [key, order] of world.settlement.orders) {
        const bob = Math.sin(time * 3 + key.length + order.x) * 1.5;

        scene.air.push({
            image: frameAt(order.tree ? "icon-fell" : "icon-break", 0),
            x: order.x,
            footY: order.y,
            altitude: (order.tree ? 14 : 8) + bob,
        });
    }
}

const badges = new Map<string, HTMLCanvasElement>();
const PLAQUE = { width: 13, height: 12 };

/** A little plaque showing one of the goods, rimmed by how its room stands. */
function badge(resource: Resource | null, state: "fine" | "full" | "over") {
    const key = `${resource}:${state}`;
    let image = badges.get(key);

    if (!image) {
        image = document.createElement("canvas");
        image.width = PLAQUE.width;
        image.height = PLAQUE.height;

        const context = image.getContext("2d")!;

        context.fillStyle = { fine: "#2e1f2e", full: "#f3aa51", over: "#dc5046" }[state];
        context.fillRect(0, 0, 13, 12);
        context.fillStyle = "#c6bdbb";
        context.fillRect(1, 1, 11, 10);

        if (resource) {
            context.drawImage(gridToCanvas(goodGrid(resource)), 1, 2);
        } else {
            context.fillStyle = "#655b69";
            context.fillRect(4, 5, 5, 2);
        }

        badges.set(key, image);
    }

    return image;
}

function roomState(world: World, resource: Resource) {
    const over = world.stock[resource] - world.capacity(resource);

    return over > 1 ? "over" : over > -5 ? "full" : "fine";
}

/** What is solidly drawn of each standing building, in world pixels. */
function outlines(world: World, held: Map<number, number>, time: number) {
    return [...world.settlement.buildings.values()]
        .filter((building) => building.type !== "crop-plot" && !building.site)
        .map((building) => {
            const { image, x, footY } = buildingPicture(building, time, held);
            const bounds = boundsOf(image);
            const head = footY - image.height + 3;
            const side = x - image.width / 2;

            return {
                id: building.id,
                footY,
                left: side + bounds.left,
                right: side + bounds.right,
                top: head + bounds.top,
                bottom: head + bounds.bottom,
            };
        });
}

/**
 * How low a row of plaques can hang on a building without lying across one that stands in
 * front of it: at the foot of its own wall if that shows, else up on what does show of it.
 */
export function plaqueFoot(
    own: { id: number; footY: number; top: number },
    all: ReturnType<typeof outlines>,
    centre: number,
    width: number,
): number {
    const inFront = all
        .filter(
            (other) =>
                other.id !== own.id &&
                other.footY > own.footY &&
                other.left < centre + width / 2 &&
                other.right > centre - width / 2,
        )
        .sort((a, b) => b.footY - a.footY);
    let foot = own.footY + 3;

    for (const other of inFront) {
        if (other.top < foot && other.bottom > foot - PLAQUE.height) {
            foot = other.top - 1;
        }
    }

    // Never above the building's own roof.
    return Math.max(foot, Math.min(own.footY + 3, own.top + PLAQUE.height + 2));
}

/** Marks on buildings showing what they hold and whether they are full, kept within their walls. */
function addBadges(scene: Scene, world: World, time: number, signs: Signs) {
    const all = outlines(world, fluxHeld(world), time);

    for (const building of world.settlement.buildings.values()) {
        if (!inUse(building) || !(signs.all || signs.lit.includes(building.id))) {
            continue;
        }

        let shown: [Resource | null, "fine" | "full" | "over"][] = [];

        if (building.store) {
            shown = building.store.goods.map((good) => [good, good ? roomState(world, good) : "fine"]);
        } else if (building.type === "woodpile") {
            shown = [["wood", roomState(world, "wood")]];
        } else if (building.crop) {
            const crop = CROPS[building.crop.kind ?? "wheat"];

            shown = [[crop.resource, building.crop.loads ? "full" : "fine"]];
        }

        if (!shown.length) {
            continue;
        }

        const centre = (building.tx + building.width / 2) * TILE;
        const ground = (building.ty + building.height) * TILE - 1;
        const own = all.find((entry) => entry.id === building.id);
        const across = (shown.length - 1) * 12 + PLAQUE.width;
        // A field lies flat and keeps its plaque on the soil. A woodpile is low, so its plaque hangs
        // below the logs rather than across them.
        const rest = building.crop ? 0 : building.type === "woodpile" ? -3 : 1;
        const lift = building.crop || !own ? 0 : own.footY + 3 - plaqueFoot(own, all, centre, across);

        shown.forEach(([resource, state], index) => {
            scene.signs.push({
                image: badge(resource, state),
                x: centre + (index - (shown.length - 1) / 2) * 12,
                footY: ground,
                altitude: rest + lift,
            });
        });
    }
}

const wild = new Map<CropKind, HTMLCanvasElement[]>();

/** The wild patches of crops that have been heard of. */
function addPatches(scene: Scene, world: World, time: number) {
    for (const [kind, tile] of Object.entries(world.patches) as [CropKind, Tile][]) {
        let frames = wild.get(kind);

        if (!frames) {
            frames = wildFrames(kind).map((grid) => gridToCanvas(grid));
            wild.set(kind, frames);
        }

        const x = (tile.tx + 0.5) * TILE;
        const footY = (tile.ty + 1) * TILE;

        scene.ground.push({ image: frames[Math.floor(time * 3) % frames.length]!, x, footY, flat: true });
        scene.air.push({
            image: badge(CROPS[kind].resource, "full"),
            x,
            footY,
            altitude: 20 + Math.sin(time * 3) * 2,
        });
    }
}

const places = new Map<string, HTMLCanvasElement>();

/** The old places out in the wild, once the cloud is off them. */
function addSites(scene: Scene, world: World, time: number) {
    for (const place of world.sites) {
        if (!world.fog.knows(place.tx, place.ty)) {
            continue;
        }

        const look = world.lookOf(place);
        const kept = `${place.kind}:${look}`;
        let image = places.get(kept);

        if (!image) {
            image = gridToCanvas(placeGrid(place.kind, look));
            places.set(kept, image);
        }

        const x = (place.tx + 0.5) * TILE;
        const footY = (place.ty + 1) * TILE + 2;
        const emptied = world.looted.has(place.id);

        scene.ground.push({ image, x, footY, flat: true, opacity: emptied ? 0.6 : 1 });

        if (world.clearingSites.has(place.id)) {
            scene.air.push({
                image: frameAt("tool-remove", 0),
                x,
                footY,
                altitude: image.height - 2 + Math.sin(time * 3 + place.tx) * 2,
            });
        }

        if (!emptied) {
            scene.air.push({
                image: frameAt("icon-explore", 0),
                x,
                footY,
                altitude: image.height - 2 + Math.sin(time * 2.5 + place.tx) * 2,
            });
        }
    }
}

export function buildScene(world: World, time: number, selected: number | null, signs: Signs): Scene {
    const scene: Scene = { water: [], ground: [], air: [], signs: [] };

    addOrders(scene, world, time);
    addBuildings(scene, world, time, signs);
    addPeople(scene, world, time, selected);
    addCreatures(scene, world, time);
    addFoes(scene, world, time);
    addGrowths(scene, world);
    addRemains(scene, world);
    addOutbreaks(scene, world, time);
    addPatches(scene, world, time);
    addSites(scene, world, time);
    addBadges(scene, world, time, signs);

    for (const fish of world.fish) {
        if (!isFrozen(world.terrain, fish.x, fish.y, world.season)) {
            addFish(scene, fish, time);
        }
    }

    addSeaBeasts(scene, world, time);
    addFlyers(scene, world, time, world.season);
    addSleepers(scene, world, time);
    addFires(scene, world, time);
    addHearth(scene, world);

    return scene;
}
