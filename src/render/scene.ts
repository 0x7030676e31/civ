import type { Season } from "../content/palette";
import { isFrozen, LEAP_HEIGHT, RIPPLE_SECONDS, SPLASH_SECONDS, type Fish } from "../settlement/fish";
import type { World } from "../settlement/world";
import { TILE } from "../world/worldgen";
import { animationFrames, frameAt, gridToCanvas } from "./canvasSprites";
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
}

export interface Scene {
    /** Things in or on the water, drawn flat before everything else. */
    water: Drawable[];
    /** Things that stand on the ground. */
    ground: Drawable[];
    air: Drawable[];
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

function addBuildings(scene: Scene, world: World, time: number) {
    for (const building of world.settlement.buildings.values()) {
        const image = frameAt(building.type, time, { phase: building.id * 1.7 });
        const x = (building.tx + building.width / 2) * TILE;
        const footY = (building.ty + building.height) * TILE - 2;

        scene.ground.push({ image, x, footY, flat: building.type === "crop-plot" });

        if (!world.settlement.isConnected(building)) {
            scene.air.push({
                image: noRoadMarker(),
                x,
                footY,
                altitude: image.height - 6 + Math.sin(time * 3 + building.id) * 2,
            });
        }
    }
}

function addPeople(scene: Scene, world: World, time: number) {
    for (const { walker, role, working, phase, indoors } of world.villagers) {
        if (indoors) {
            continue;
        }

        const moving = walker.moving;
        const animation = working ? "work" : `${moving ? "walk" : "idle"}-${walker.facing}`;

        scene.ground.push({
            // Walking frames follow the walker's own gait, which slows among the trees without skipping.
            image: frameAt("citizen", moving ? walker.gait : time, {
                variant: role,
                animation,
                phase,
                speed: moving ? 1 : working ? 0.7 : 0.3,
            }),
            x: walker.x,
            footY: walker.y + 3,
            flip: walker.flip,
        });
    }

    for (const { walker, species, phase } of world.creatures) {
        const moving = walker.moving;

        scene.ground.push({
            image: moving
                ? frameAt(species, walker.gait, { animation: "walk" })
                : frameAt(species, time, { animation: "idle", phase, speed: 0.3 }),
            x: walker.x,
            footY: walker.y + 3,
            flip: walker.flipX,
        });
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

export function buildScene(world: World, time: number, season: Season): Scene {
    const scene: Scene = { water: [], ground: [], air: [] };

    addBuildings(scene, world, time);
    addPeople(scene, world, time);

    for (const fish of world.fish) {
        if (!isFrozen(world.terrain, fish.x, fish.y, season)) {
            addFish(scene, fish, time);
        }
    }

    addFlyers(scene, world, time, season);
    addSleepers(scene, world, time);

    return scene;
}
