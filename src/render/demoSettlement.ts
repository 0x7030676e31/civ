import { createRng, type Rng } from "../core/rng";
import type { BiomeId } from "../content/biomes";
import type { Season } from "../content/palette";
import type { Clearing } from "../world/vegetation";
import { TILE, type WorldGen } from "../world/worldgen";
import { paintPaths, type PathLayer, type Segment } from "./art/ground";
import { animationFrames, frameAt } from "./canvasSprites";

/**
 * A scripted showcase village for the style lab: buildings across eras, dirt
 * paths, working citizens and wildlife. It is not the real simulation, only
 * enough motion to judge the art in context.
 */

export type ToScreen = (x: number, y: number) => [number, number];

/** Something to draw this frame, sorted by `footY` so that nearer things overlap farther ones. */
export interface Drawable {
    image: HTMLCanvasElement;
    x: number;
    footY: number;
    flip?: boolean;
    /** Height above the ground, for airborne things. */
    altitude?: number;
}

interface Point {
    x: number;
    y: number;
}

interface Villager extends Point {
    role: string;
    path: Point[];
    node: number;
    speed: number;
    wait: number;
    facing: "down" | "up" | "side";
    flip: boolean;
    phase: number;
}

interface Worker extends Point {
    role: string;
    flip: boolean;
    phase: number;
}

interface Creature extends Point {
    species: string;
    target: Point;
    home: Point;
    roam: number;
    speed: number;
    wait: number;
    flip: boolean;
    phase: number;
}

const BUILDABLE: BiomeId[] = ["grassland", "forest", "savanna", "steppe", "hills", "taiga"];
const WATER: BiomeId[] = ["river", "lake", "shallows", "ocean", "deepOcean"];

// Positions are pixel offsets from the village centre; y is the foot of the sprite.
const BUILDINGS: [string, number, number][] = [
    ["campfire", 0, 12],
    ["cottage", -76, -30],
    ["cottage", -140, 38],
    ["round-hut", -78, 78],
    ["hide-tent", -150, -42],
    ["temple", 0, -70],
    ["flux-altar", -34, -112],
    ["smithy", 82, -32],
    ["workshop", 168, -26],
    ["windmill", 204, 62],
    ["well", 40, 36],
    ["woodpile", 122, -18],
    ["lantern", -22, -14],
    ["lantern", 24, -14],
    ["lantern", -104, 20],
    ["crop-plot", 62, 94],
    ["crop-plot", 134, 100],
];

/** Walkable network: junction points and the links between them. */
const NODES: [number, number][] = [
    [0, 30],
    [0, -52],
    [-76, -8],
    [-146, -14],
    [-78, 52],
    [-140, 60],
    [82, -10],
    [168, -4],
    [176, 68],
    [60, 64],
    [-34, -96],
    [-210, 24],
];
const LINKS: [number, number][] = [
    [0, 1],
    [0, 2],
    [2, 3],
    [0, 4],
    [4, 5],
    [0, 6],
    [6, 7],
    [7, 8],
    [0, 9],
    [9, 8],
    [1, 10],
    [3, 11],
    [5, 11],
];

const VILLAGERS = ["forager", "woodcutter", "hunter", "fisher", "builder", "priest", "smith", "flux-weaver"];

const SPECIES_BY_BIOME: Partial<Record<BiomeId, string[]>> = {
    forest: ["deer", "boar", "hare", "deer"],
    taiga: ["wolf", "deer", "hare"],
    grassland: ["deer", "hare"],
    savanna: ["deer", "boar"],
    steppe: ["hare"],
    hills: ["hare", "boar"],
    tundra: ["mammoth", "wolf"],
};

const SPEEDS: Record<string, number> = {
    deer: 18,
    wolf: 24,
    boar: 13,
    sheep: 7,
    mammoth: 9,
    hare: 28,
    chicken: 10,
};

export class DemoSettlement {
    readonly center: Point;
    readonly clearings: Clearing[];

    private rng: Rng;
    private paths: PathLayer;
    private villagers: Villager[] = [];
    private workers: Worker[] = [];
    private creatures: Creature[] = [];
    private fish: (Point & { period: number; offset: number })[] = [];
    private biomeCache = new Map<string, BiomeId>();

    constructor(private gen: WorldGen) {
        this.rng = createRng(gen.seed ^ 0x5e77);

        const site = this.findSite();

        this.center = { x: site.x * TILE, y: site.y * TILE };
        this.clearings = [{ x: this.center.x + 8, y: this.center.y + 14, radiusX: 270, radiusY: 165 }];

        const segments: Segment[] = LINKS.map(([from, to]) => ({
            from: this.offset(...NODES[from]!),
            to: this.offset(...NODES[to]!),
        }));

        this.paths = paintPaths(segments, {
            x: this.center.x,
            y: this.center.y + 10,
            radiusX: 44,
            radiusY: 28,
        });
        this.spawnPeople();
        this.spawnVillageAnimals();
        this.spawnWildlife();
        this.spawnFish();
    }

    private offset(x: number, y: number): [number, number] {
        return [this.center.x + x, this.center.y + y];
    }

    private point(x: number, y: number): Point {
        return { x: this.center.x + x, y: this.center.y + y };
    }

    private biomeAt(x: number, y: number): BiomeId {
        const tileX = Math.floor(x / TILE);
        const tileY = Math.floor(y / TILE);
        const key = `${tileX},${tileY}`;
        let biome = this.biomeCache.get(key);

        if (!biome) {
            biome = this.gen.biomeAt(tileX, tileY);
            this.biomeCache.set(key, biome);
        }

        return biome;
    }

    /** Looks outward from the origin for open land with water, woods and mountains nearby. */
    private findSite(): { x: number; y: number } {
        let best = { x: 0, y: 0, score: -Infinity };

        for (let radius = 0; radius < 260; radius += 6) {
            const steps = Math.max(1, Math.floor((2 * Math.PI * radius) / 10));

            for (let step = 0; step < steps; step++) {
                const angle = (step / steps) * Math.PI * 2;
                const x = Math.round(Math.cos(angle) * radius);
                const y = Math.round(Math.sin(angle) * radius);
                const score = this.rateSite(x, y) - radius * 0.02;

                if (score > best.score) {
                    best = { x, y, score };
                }
            }
        }

        return best;
    }

    private rateSite(x: number, y: number): number {
        for (let dy = -7; dy <= 7; dy += 7) {
            for (let dx = -14; dx <= 14; dx += 7) {
                if (!BUILDABLE.includes(this.gen.biomeAt(x + dx, y + dy))) {
                    return -Infinity;
                }
            }
        }

        let water = 0;
        let woods = 0;
        let mountains = 0;

        for (let i = 0; i < 16; i++) {
            const angle = (i / 16) * Math.PI * 2;
            const near = this.gen.biomeAt(
                x + Math.round(Math.cos(angle) * 22),
                y + Math.round(Math.sin(angle) * 15),
            );
            const far = this.gen.biomeAt(
                x + Math.round(Math.cos(angle) * 34),
                y + Math.round(Math.sin(angle) * 24),
            );

            water += WATER.includes(near) ? 1 : 0;
            woods += near === "forest" || near === "taiga" ? 1 : 0;
            mountains += far === "mountain" || near === "mountain" ? 1 : 0;
        }

        return Math.min(water, 3) * 2 + Math.min(woods, 8) + Math.min(mountains, 6) * 3.5;
    }

    private spawnPeople() {
        VILLAGERS.forEach((role, index) => {
            const node = index % NODES.length;

            this.villagers.push({
                ...this.point(...NODES[node]!),
                role,
                node,
                path: [],
                speed: this.rng.range(17, 25),
                wait: this.rng.range(0, 3),
                facing: "down",
                flip: false,
                phase: this.rng.range(0, 6),
            });
        });

        this.workers = [
            { ...this.point(-196, -36), role: "woodcutter", flip: true, phase: 0 },
            { ...this.point(106, -14), role: "builder", flip: false, phase: 1.5 },
            { ...this.point(64, -22), role: "smith", flip: false, phase: 2.5 },
            { ...this.point(26, 100), role: "forager", flip: false, phase: 3 },
        ];
    }

    private spawnCreature(species: string, home: Point, roam: number) {
        this.creatures.push({
            ...home,
            species,
            home,
            roam,
            target: home,
            speed: SPEEDS[species]!,
            wait: this.rng.range(0, 4),
            flip: this.rng.chance(0.5),
            phase: this.rng.range(0, 8),
        });
    }

    private spawnVillageAnimals() {
        for (let i = 0; i < 4; i++) {
            this.spawnCreature("chicken", this.point(-110 + i * 9, 96), 30);
        }

        for (let i = 0; i < 4; i++) {
            this.spawnCreature("sheep", this.point(-196 + i * 20, 92 + (i % 2) * 18), 36);
        }
    }

    private spawnWildlife() {
        for (let attempt = 0; attempt < 900 && this.creatures.length < 34; attempt++) {
            const x = this.center.x + this.rng.range(-640, 640);
            const y = this.center.y + this.rng.range(-420, 420);

            if (Math.hypot((x - this.center.x) / 290, (y - this.center.y) / 185) < 1) {
                continue;
            }

            const options = SPECIES_BY_BIOME[this.biomeAt(x, y)];

            if (options) {
                this.spawnCreature(this.rng.pick(options), { x, y }, 60);
            }
        }
    }

    private spawnFish() {
        for (let attempt = 0; attempt < 900 && this.fish.length < 14; attempt++) {
            const x = this.center.x + this.rng.range(-600, 600);
            const y = this.center.y + this.rng.range(-400, 400);

            if (WATER.includes(this.biomeAt(x, y)) && WATER.includes(this.biomeAt(x, y - 14))) {
                this.fish.push({ x, y, period: this.rng.range(4, 9), offset: this.rng.range(0, 9) });
            }
        }
    }

    /** A random walk of a few links through the path network. */
    private planRoute(villager: Villager) {
        let node = villager.node;
        let previous = -1;

        for (let hop = this.rng.int(1, 4); hop > 0; hop--) {
            const neighbours = LINKS.filter((link) => link.includes(node)).map((link) =>
                link[0] === node ? link[1] : link[0],
            );
            const onward = neighbours.filter((neighbour) => neighbour !== previous);
            const next = this.rng.pick(onward.length ? onward : neighbours);

            villager.path.push(this.point(NODES[next]![0] + this.rng.range(-3, 3), NODES[next]![1]));
            previous = node;
            node = next;
        }

        villager.node = node;
    }

    private updateVillager(villager: Villager, delta: number) {
        if (villager.wait > 0) {
            villager.wait -= delta;

            return;
        }

        const target = villager.path[0];

        if (!target) {
            this.planRoute(villager);

            return;
        }

        const dx = target.x - villager.x;
        const dy = target.y - villager.y;
        const distance = Math.hypot(dx, dy);

        if (distance < 1) {
            villager.path.shift();

            if (!villager.path.length) {
                villager.wait = this.rng.range(1, 4);
                villager.facing = "down";
            }

            return;
        }

        const step = Math.min(distance, villager.speed * delta);

        villager.x += (dx / distance) * step;
        villager.y += (dy / distance) * step;

        if (Math.abs(dx) > Math.abs(dy) * 0.8) {
            villager.facing = "side";
            villager.flip = dx < 0;
        } else {
            villager.facing = dy < 0 ? "up" : "down";
            villager.flip = false;
        }
    }

    private updateCreature(creature: Creature, delta: number) {
        if (creature.wait > 0) {
            creature.wait -= delta;

            return;
        }

        const dx = creature.target.x - creature.x;
        const dy = creature.target.y - creature.y;
        const distance = Math.hypot(dx, dy);

        if (distance < 1) {
            creature.wait = this.rng.range(2, 6);

            for (let attempt = 0; attempt < 5; attempt++) {
                const x = creature.home.x + this.rng.range(-creature.roam, creature.roam);
                const y = creature.home.y + this.rng.range(-creature.roam, creature.roam) * 0.6;
                const biome = this.biomeAt(x, y);

                if (!WATER.includes(biome) && biome !== "mountain") {
                    creature.target = { x, y };
                    break;
                }
            }

            return;
        }

        const step = Math.min(distance, creature.speed * delta);

        creature.x += (dx / distance) * step;
        creature.y += (dy / distance) * step;

        if (Math.abs(dx) > 1) {
            creature.flip = dx < 0;
        }
    }

    update(delta: number) {
        for (const villager of this.villagers) {
            this.updateVillager(villager, delta);
        }

        for (const creature of this.creatures) {
            this.updateCreature(creature, delta);
        }
    }

    /** Flat layer drawn beneath every sprite. */
    drawGround(context: CanvasRenderingContext2D, toScreen: ToScreen, zoom: number) {
        const [x, y] = toScreen(this.paths.x, this.paths.y);

        context.drawImage(
            this.paths.canvas,
            x,
            y,
            this.paths.canvas.width * zoom,
            this.paths.canvas.height * zoom,
        );
    }

    drawables(time: number, season: Season): Drawable[] {
        const list: Drawable[] = [];

        BUILDINGS.forEach(([id, x, y], index) => {
            list.push({
                image: frameAt(id, time, { phase: index * 1.7 }),
                x: this.center.x + x,
                footY: this.center.y + y,
            });
        });

        for (const villager of this.villagers) {
            const moving = villager.wait <= 0 && villager.path.length > 0;

            list.push({
                image: frameAt("citizen", time, {
                    variant: villager.role,
                    animation: `${moving ? "walk" : "idle"}-${villager.facing}`,
                    phase: villager.phase,
                    speed: moving ? 1.1 : 0.3,
                }),
                x: villager.x,
                footY: villager.y,
                flip: villager.flip,
            });
        }

        for (const worker of this.workers) {
            list.push({
                image: frameAt("citizen", time, {
                    variant: worker.role,
                    animation: "work",
                    phase: worker.phase,
                    speed: 0.7,
                }),
                x: worker.x,
                footY: worker.y,
                flip: worker.flip,
            });
        }

        for (const creature of this.creatures) {
            const moving = creature.wait <= 0;

            list.push({
                image: frameAt(creature.species, time, {
                    animation: moving ? "walk" : "idle",
                    phase: creature.phase,
                    speed: moving ? 1 : 0.3,
                }),
                x: creature.x,
                footY: creature.y,
                flip: creature.flip,
            });
        }

        this.addFlyers(list, time, season);

        return list;
    }

    private addFlyers(list: Drawable[], time: number, season: Season) {
        for (const fish of this.fish) {
            const jump = ((time + fish.offset) % fish.period) / 0.8;

            if (jump <= 1) {
                list.push({
                    image: animationFrames("fish", "walk")[Math.floor(time * 8) % 4]!,
                    x: fish.x + (jump - 0.5) * 18,
                    footY: fish.y,
                    altitude: Math.sin(jump * Math.PI) * 14,
                });
            }
        }

        for (let i = 0; i < 5; i++) {
            const travel = ((time * (14 + i * 2) + i * 260) % 1100) - 550;

            list.push({
                image: frameAt("bird", time, { animation: "walk", phase: i * 2 }),
                x: this.center.x + travel + (i % 2) * 24,
                footY: this.center.y - 150 + i * 62 + Math.sin(time + i) * 8,
                altitude: 46,
            });
        }

        const butterflies = season === "winter" ? 0 : 6;

        for (let i = 0; i < butterflies; i++) {
            list.push({
                image: frameAt("butterfly", time, { animation: "walk", phase: i }),
                x: this.center.x - 120 + i * 52 + Math.sin(time * 0.7 + i * 2) * 22,
                footY: this.center.y + 70 + Math.cos(time * 0.9 + i) * 20 - (i % 3) * 60,
                altitude: 8 + Math.sin(time * 3 + i) * 4,
            });
        }
    }
}
