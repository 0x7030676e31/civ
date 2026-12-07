import type { PaletteKey } from "../../content/palette";
import type { KeyGrid } from "../pixels";
import { taint } from "./chaosArt";
import { Painter } from "./painter";

type Feature = "antlers" | "tusks" | "wool" | "bristles";

/** Body measurements of a four-legged animal, drawn facing right. */
interface Anatomy {
    canvas: [number, number];
    body: { length: number; height: number };
    legLength: number;
    legWidth: number;
    stride: number;
    head: { radius: number; forward: number; rise: number; snout: number };
    coat: { dark: PaletteKey; mid: PaletteKey; light: PaletteKey; belly: PaletteKey };
    tail: { length: number; rise: number };
    features: Feature[];
}

const SPECIES: Record<string, Anatomy> = {
    deer: {
        canvas: [38, 40],
        body: { length: 17, height: 10 },
        legLength: 10,
        legWidth: 2,
        stride: 4,
        head: { radius: 3.6, forward: 5, rise: 8, snout: 3 },
        coat: { dark: "B", mid: "n", light: "N", belly: "c" },
        tail: { length: 3, rise: 2 },
        features: ["antlers"],
    },
    wolf: {
        canvas: [34, 26],
        body: { length: 17, height: 8 },
        legLength: 7,
        legWidth: 2,
        stride: 4,
        head: { radius: 4, forward: 4, rise: 4, snout: 4 },
        coat: { dark: "g", mid: "G", light: "w", belly: "w" },
        tail: { length: 8, rise: 0 },
        features: [],
    },
    boar: {
        canvas: [30, 22],
        body: { length: 16, height: 10 },
        legLength: 4,
        legWidth: 2,
        stride: 2.5,
        head: { radius: 4, forward: 3, rise: -1, snout: 3 },
        coat: { dark: "b", mid: "B", light: "n", belly: "B" },
        tail: { length: 3, rise: 2 },
        features: ["tusks", "bristles"],
    },
    bear: {
        canvas: [46, 38],
        body: { length: 22, height: 15 },
        legLength: 7,
        legWidth: 4,
        stride: 3,
        head: { radius: 5.5, forward: 3, rise: 2, snout: 3 },
        coat: { dark: "b", mid: "B", light: "n", belly: "B" },
        tail: { length: 2, rise: 1 },
        features: [],
    },
    direwolf: {
        canvas: [46, 34],
        body: { length: 23, height: 11 },
        legLength: 9,
        legWidth: 3,
        stride: 5,
        head: { radius: 5, forward: 5, rise: 5, snout: 5 },
        coat: { dark: "K", mid: "g", light: "G", belly: "w" },
        tail: { length: 10, rise: 0 },
        features: ["bristles"],
    },
    reindeer: {
        canvas: [40, 42],
        body: { length: 17, height: 10 },
        legLength: 10,
        legWidth: 2,
        stride: 4,
        head: { radius: 3.6, forward: 5, rise: 8, snout: 3 },
        coat: { dark: "b", mid: "B", light: "n", belly: "c" },
        tail: { length: 2, rise: 2 },
        features: ["antlers"],
    },
    snowfox: {
        canvas: [32, 22],
        body: { length: 12, height: 6 },
        legLength: 5,
        legWidth: 2,
        stride: 3,
        head: { radius: 3, forward: 3, rise: 3, snout: 3 },
        coat: { dark: "N", mid: "s", light: "c", belly: "W" },
        tail: { length: 9, rise: 1 },
        features: [],
    },
    polarbear: {
        canvas: [48, 38],
        body: { length: 24, height: 15 },
        legLength: 7,
        legWidth: 4,
        stride: 3,
        head: { radius: 5.5, forward: 3, rise: 2, snout: 4 },
        coat: { dark: "w", mid: "c", light: "W", belly: "W" },
        tail: { length: 2, rise: 1 },
        features: [],
    },
    sheep: {
        canvas: [28, 24],
        body: { length: 15, height: 11 },
        legLength: 5,
        legWidth: 2,
        stride: 2.5,
        head: { radius: 3.4, forward: 3, rise: 2, snout: 2 },
        coat: { dark: "w", mid: "W", light: "W", belly: "w" },
        tail: { length: 2, rise: 0 },
        features: ["wool"],
    },
    mammoth: {
        canvas: [56, 48],
        body: { length: 28, height: 22 },
        legLength: 10,
        legWidth: 5,
        stride: 4,
        head: { radius: 8, forward: 4, rise: 5, snout: 0 },
        coat: { dark: "b", mid: "B", light: "n", belly: "b" },
        tail: { length: 4, rise: -3 },
        features: ["tusks"],
    },
};

interface Pose {
    /** Position within the walk cycle, 0 to 1. Null while standing. */
    step: number | null;
    /** How far the head is lowered to graze, 0 to 1. */
    graze: number;
    /** Lying down asleep; the number is the breath, 0 or 1. */
    asleep?: number;
    /** Lying where it fell: legs stretched out stiff, the eye crossed. */
    dead?: boolean;
    /** Where to put a glowing eye, for those chaos has touched. */
    marked?: boolean;
    /** Marked by the eye alone, with the coat left as it was. */
    natural?: boolean;
}

function drawQuadruped(anatomy: Anatomy, pose: Pose): KeyGrid {
    const [width, height] = anatomy.canvas;
    const painter = new Painter(width, height, 6);
    const { body, coat, head, legLength } = anatomy;
    const ground = height - 4;
    const moving = pose.step !== null;
    const lying = pose.asleep !== undefined || !!pose.dead;
    const bob = moving ? Math.round(Math.abs(Math.sin(pose.step! * Math.PI * 2))) : (pose.asleep ?? 0);
    const centerX = width / 2 - head.forward / 2 - 1;
    // A sleeper's belly rests on the ground.
    const centerY = ground - (lying ? 0 : legLength) - body.height / 2 + 1 - bob;
    const front = centerX + body.length / 2 - anatomy.legWidth - 1;
    const back = centerX - body.length / 2 + 2;

    // Diagonal gait: each leg is offset within the cycle. Far legs are drawn first.
    const legs = [
        { hip: back + 2, offset: 0.5, far: true },
        { hip: front - 2, offset: 0, far: true },
        { hip: back, offset: 0, far: false },
        { hip: front, offset: 0.5, far: false },
    ];

    const drawLeg = (leg: (typeof legs)[number]) => {
        const angle = moving ? (pose.step! + leg.offset) * Math.PI * 2 : 0;
        const reach = moving ? Math.sin(angle) * anatomy.stride : 0;
        const lift = moving ? Math.max(0, Math.cos(angle)) * 2 : 0;
        const footX = leg.hip + reach;
        const footY = ground - Math.round(lift);
        const key = leg.far ? coat.dark : coat.mid;

        painter.line(leg.hip, centerY + 1, footX, footY, key, anatomy.legWidth);
        painter.rect(footX, footY, anatomy.legWidth, 1, "k");
    };

    if (!lying) {
        legs.filter((leg) => leg.far).forEach(drawLeg);
    }

    const tailX = centerX - body.length / 2 + 1;
    const wag = moving ? Math.sin(pose.step! * Math.PI * 2) : 0;

    painter.line(
        tailX,
        centerY - 1,
        tailX - anatomy.tail.length,
        centerY - anatomy.tail.rise + wag + (anatomy.tail.length > 5 ? 2 : 0),
        coat.mid,
        2,
    );

    if (!lying) {
        legs.filter((leg) => !leg.far).forEach(drawLeg);
    }

    // Lying asleep, the legs are folded: the forelegs tucked forward along the ground, the hind ones under the haunch.
    if (pose.asleep !== undefined && !pose.dead) {
        const width = Math.max(2, anatomy.legWidth);
        const reach = Math.max(3, Math.round(legLength * 0.55));

        painter.line(front - 1, ground - 1, front + reach, ground - 1, coat.mid, width);
        painter.rect(front + reach, ground - 1, 1, width, "k");
        painter.line(front - 3, ground - 2, front + reach - 2, ground - 2, coat.dark, 1);
        painter.line(back, ground - 1, back + reach, ground - 1, coat.dark, width);
        painter.rect(back + reach, ground - 1, 1, width, "k");
    }

    painter.ball(centerX, centerY, body.length / 2, body.height / 2, [
        coat.dark,
        coat.mid,
        coat.mid,
        coat.light,
    ]);
    painter.ellipse(
        centerX + 1,
        centerY + body.height * 0.3,
        body.length * 0.3,
        body.height * 0.17,
        coat.belly,
    );

    if (anatomy.features.includes("wool")) {
        for (let curl = 0; curl < 11; curl++) {
            const angle = (curl / 11) * Math.PI * 2;

            painter.ball(
                centerX + Math.cos(angle) * body.length * 0.38,
                centerY + Math.sin(angle) * body.height * 0.34,
                2.8,
                2.6,
                ["w", "W", "W"],
            );
        }
    }

    if (width > 50) {
        painter.ball(centerX + 5, centerY - 6, 10, 8, ["b", "B", "B", "n"]);

        for (let x = centerX - 12; x < centerX + 12; x += 3) {
            painter.line(x, centerY + 7, x, centerY + 11 + (x % 2), "B");
        }
    }

    if (anatomy.features.includes("bristles")) {
        for (let x = centerX - 5; x < centerX + 6; x += 2) {
            painter.line(x, centerY - body.height / 2 + 1, x - 1, centerY - body.height / 2 - 2, "b");
        }
    }

    // Head and neck, lowered while grazing.
    const headX = centerX + body.length / 2 + head.forward - 1;
    const raisedY = centerY - head.rise;
    const lowest = ground - head.radius - 1;
    const headY = Math.min(lowest, raisedY + (lowest - raisedY) * pose.graze);
    const headKey: PaletteKey = anatomy.features.includes("wool") ? "K" : coat.mid;

    painter.line(centerX + body.length / 2 - 4, centerY - 1, headX - 2, headY + 1, coat.mid, 4);
    painter.ball(headX, headY, head.radius, head.radius * 0.9, [headKey, headKey, headKey, headKey]);

    if (head.snout) {
        painter.rect(headX + head.radius - 1, headY, head.snout, 3, headKey);
        painter.set(headX + head.radius + head.snout - 2, headY, "k");
    }

    if (pose.dead) {
        for (const [dx, dy] of [
            [0, -2],
            [2, -2],
            [1, -1],
            [0, 0],
            [2, 0],
        ] as const) {
            painter.set(headX + dx, headY + dy, "k");
        }
    } else if (lying) {
        painter.rect(headX, headY - 1, 2, 1, "b");
    } else {
        painter.set(headX + 1, headY - 1, "k");
    }

    painter.polygon(
        [
            [headX - 3, headY - 1],
            [headX - 2, headY - head.radius - 3],
            [headX + 1, headY - head.radius + 1],
        ],
        anatomy.features.includes("wool") ? "K" : coat.dark,
    );

    if (anatomy.features.includes("antlers")) {
        painter.line(headX, headY - 3, headX - 2, headY - 11, "s");
        painter.line(headX - 1, headY - 7, headX - 5, headY - 9, "s");
        painter.line(headX - 2, headY - 10, headX + 2, headY - 12, "s");
        painter.line(headX + 1, headY - 3, headX + 4, headY - 9, "N");
    }

    if (width > 50) {
        // Trunk and curved tusks
        const sway = moving ? Math.sin(pose.step! * Math.PI * 2) * 1.5 : 0;

        painter.line(headX + 5, headY, headX + 8, headY + 12, "B", 4);
        painter.line(headX + 8, headY + 12, headX + 7 + sway, headY + 19, "B", 3);
        painter.line(headX + 3, headY + 5, headX + 7, headY + 12, "c", 2);
        painter.line(headX + 7, headY + 12, headX + 12, headY + 10, "W", 2);
        painter.ball(headX - 4, headY + 1, 3.5, 5, ["b", "b", "B"]);
    } else if (anatomy.features.includes("tusks")) {
        painter.line(headX + head.radius, headY + 3, headX + head.radius + 2, headY, "W");
    }

    if (pose.dead) {
        // The legs lie out along the ground in front of the belly.
        for (const leg of legs) {
            const hipY = centerY + body.height * (leg.far ? 0.1 : 0.3);
            const footX = leg.hip + legLength * 0.85;
            const footY = ground - (leg.far ? 2 : 0);

            painter.line(leg.hip, hipY, footX, footY, leg.far ? coat.dark : coat.mid, anatomy.legWidth);
            painter.rect(footX, footY, anatomy.legWidth, 1, "k");
        }
    }

    painter.outline("k");
    painter.shadow(centerX + 3, ground + 1, body.length * 0.7, 2.6);

    if (pose.marked) {
        const tainted = pose.natural ? painter.grid : taint(painter.grid, width);

        // The light goes out of one that has died.
        if (pose.dead && !pose.natural) {
            return tainted;
        }

        const eye = new Painter(width, height, 6);

        eye.grid.pixels.set(tainted.pixels);
        eye.rect(headX + 1, headY - 1, 2, 1, "M");
        eye.set(headX, headY - 1, "m");

        return eye.grid;
    }

    return painter.grid;
}

interface Hop {
    /** Height above the ground. */
    lift: number;
    /** 0 gathered into a ball, 1 stretched out in mid-leap. */
    stretch: number;
    /** Head and chest raised (negative) or dipped (positive). */
    tilt: number;
}

/** One bound: gather, push off, fly stretched out, land on the forepaws, gather again. */
const BOUND: Hop[] = [
    { lift: 0, stretch: 0, tilt: 0 },
    { lift: 0, stretch: 0.35, tilt: -1 },
    { lift: 2, stretch: 0.8, tilt: -2 },
    { lift: 4, stretch: 1, tilt: -1 },
    { lift: 4, stretch: 1, tilt: 0 },
    { lift: 2, stretch: 0.7, tilt: 2 },
    { lift: 0, stretch: 0.3, tilt: 1 },
    { lift: 0, stretch: 0, tilt: 0 },
];

/** A hare, long and low, drawn facing right. */
function drawHare({ lift, stretch, tilt }: Hop, nibble = 0, asleep = false, marked = false): KeyGrid {
    const painter = new Painter(24, 20, 5);
    const ground = 17;
    const x = 10;
    const y = ground - 5 - lift;
    const headX = x + 6 + stretch * 1.5;
    const headY = y - 3 + tilt + nibble * 3;
    const flying = stretch > 0.5;

    // Far legs
    if (flying) {
        painter.line(x - 4, y + 1, x - 8 - stretch * 2, y + 2, "B", 2);
        painter.line(x + 4, y + 1, x + 8, y + 4, "B", 2);
    }

    // Ears lie back in flight and stand up at rest.
    painter.line(headX - 1, headY - 1, headX - 3 - stretch * 4, headY - 7 + stretch * 4, "n", 2);
    painter.line(headX, headY - 1, headX - 1 - stretch * 4, headY - 7 + stretch * 3.5, "N", 2);

    painter.ball(x - 7 - stretch, y - 0.5, 1.8, 1.8, ["c", "W", "W"]);
    painter.ball(x + 1, y + 0.5, 5.5 + stretch * 1.2, 3.4 - stretch * 0.5, ["n", "N", "N", "s"]);
    painter.ball(x - 3 - stretch, y, 4.2 - stretch * 0.6, 3.8 - stretch * 0.9, ["n", "N", "N", "s"]);
    painter.ellipse(x + 2, y + 2.4, 3.6, 1.1, "c");

    // Near legs: long hind feet flat on the ground, or reaching in flight.
    if (flying) {
        painter.line(x - 4, y + 2, x - 8 - stretch, y + 4, "n", 2);
        painter.line(x + 4, y + 2, x + 7, y + 5, "N", 2);
    } else {
        painter.ball(x - 3, y + 2, 2.8, 2.4, ["B", "n", "N"]);
        painter.rect(x - 4 - stretch * 4, ground - lift, 6, 1, "n");
        painter.line(x + 4, y + 2, x + 4 + stretch * 3, ground - lift, "N", 2);
    }

    painter.ball(headX, headY, 3, 2.7, ["n", "N", "N", "s"]);

    if (asleep) {
        painter.rect(headX, headY - 1, 2, 1, "B");
    } else {
        painter.set(headX + 1, headY - 1, "k");
    }

    painter.set(headX + 3, headY, "R");
    painter.outline("k");
    painter.shadow(x + 1, ground + 1, 7.5 - lift * 0.6, 1.8);

    if (marked) {
        const eye = new Painter(24, 20, 5);

        eye.grid.pixels.set(taint(painter.grid, 24).pixels);
        eye.rect(headX + 1, headY - 1, 2, 1, "M");

        return eye.grid;
    }

    return painter.grid;
}

function hareAnimations(marked: boolean): Record<string, KeyGrid[]> {
    const sit: Hop = { lift: 0, stretch: 0, tilt: -1 };
    const curled: Hop = { lift: 0, stretch: 0, tilt: 2 };

    return {
        walk: BOUND.map((hop) => drawHare(hop, 0, false, marked)),
        idle: [0, 0, 0, 0.5, 1, 0.7, 1, 0].map((nibble) => drawHare(sit, nibble, false, marked)),
        sleep: [0.8, 0.8, 0.8, 1, 1, 1].map((nibble) => drawHare(curled, nibble, true, marked)),
    };
}

/** What is left once the meat is gone: a spine, curved ribs, a skull and a few strays. */
function bones(standing: KeyGrid): KeyGrid {
    const { width, height } = standing;
    const painter = new Painter(width, height);
    const ground = height - 4;
    const span = Math.max(8, Math.round(width * 0.42));
    const left = Math.round((width - span) / 2) - 1;
    const tall = Math.max(3, Math.round(span * 0.32));

    painter.line(left, ground - tall, left + span - 2, ground - tall + 1, "w");

    for (let x = left + 2; x < left + span - 3; x += 3) {
        painter.line(x, ground - tall, x - 1, ground - tall / 2, "c");
        painter.line(x - 1, ground - tall / 2, x + 1, ground, "w");
    }

    // The hips, and a leg bone that has rolled away.
    painter.ball(left, ground - tall + 1, 1.8, 1.8, ["w", "c", "c"]);
    painter.line(left - 3, ground + 1, left + 1, ground - 1, "c");
    painter.ball(left + span + 1, ground - 2, 2.8, 2.3, ["w", "c", "W"]);
    painter.rect(left + span + 3, ground - 1, 2, 2, "c");
    painter.set(left + span + 1, ground - 2, "k");
    painter.outline("g");

    return painter.grid;
}

/** Adds the frames of a body to an animal's animations. */
function withRemains(animations: Record<string, KeyGrid[]>, dead: KeyGrid): Record<string, KeyGrid[]> {
    return { ...animations, dead: [dead], bones: [bones(animations.idle![0]!)] };
}

const WALK_FRAMES = 8;

/** Walk and graze cycles for a species. Frames face right; mirror them to face left. */
export function animalAnimations(
    species: string,
    marked = false,
    natural = false,
): Record<string, KeyGrid[]> {
    if (species === "hare") {
        const body = fallenHare();

        return withRemains(hareAnimations(marked), marked ? taint(body, body.width) : body);
    }

    return withRemains(
        quadrupedAnimations(species, marked, natural),
        drawQuadruped(SPECIES[species]!, { step: null, graze: 1, dead: true, marked, natural }),
    );
}

/** An animal in its own coat but with the lit eye: what the great beasts are grown on. */
export function naturalAnimations(species: string): Record<string, KeyGrid[]> {
    return animalAnimations(species, true, true);
}

/** A hare stretched on its side. */
function fallenHare(): KeyGrid {
    const painter = new Painter(24, 20, 5);

    painter.line(4, 14, 1, 17, "n", 2);
    painter.line(13, 15, 19, 17, "N", 2);
    painter.line(7, 15, 12, 17, "N", 2);
    painter.ball(9, 14, 6.5, 3, ["n", "N", "N", "s"]);
    painter.ellipse(10, 15, 3.5, 1, "c");
    painter.ball(3, 13, 1.6, 1.6, ["c", "W", "W"]);
    painter.line(17, 13, 22, 11, "n", 2);
    painter.line(17, 14, 22, 13, "N", 2);
    painter.ball(16, 14, 3, 2.6, ["n", "N", "N", "s"]);
    painter.set(16, 13, "k");
    painter.set(18, 13, "k");
    painter.set(17, 14, "k");
    painter.outline("k");
    painter.shadow(11, 17.5, 9, 1.8);

    return painter.grid;
}

function quadrupedAnimations(species: string, marked: boolean, natural: boolean): Record<string, KeyGrid[]> {
    const anatomy = SPECIES[species]!;
    const grazeCycle = [0, 0, 0.5, 1, 0.9, 1, 0.5, 0];

    return {
        walk: Array.from({ length: WALK_FRAMES }, (_, frame) =>
            drawQuadruped(anatomy, { step: frame / WALK_FRAMES, graze: 0, marked, natural }),
        ),
        idle: grazeCycle.map((graze) => drawQuadruped(anatomy, { step: null, graze, marked, natural })),
        sleep: [0, 0, 0, 1, 1, 1].map((asleep) =>
            drawQuadruped(anatomy, { step: null, graze: 0.85, asleep, marked, natural }),
        ),
    };
}

export function chickenAnimations(): Record<string, KeyGrid[]> {
    const draw = (stepping: number, peck: number): KeyGrid => {
        const painter = new Painter(16, 16, 3);
        const headY = 5 + peck * 5;
        const headX = 10 + peck;

        painter.line(6 - stepping, 11, 6 + stepping, 13, "E");
        painter.line(9 + stepping, 11, 9 - stepping, 13, "e");
        painter.ball(7, 9, 4.6, 3.6, ["w", "W", "W"]);
        painter.polygon(
            [
                [3, 9],
                [1, 4],
                [6, 7],
            ],
            "W",
        );
        painter.ball(headX, headY, 2.6, 2.6, ["w", "W", "W"]);
        painter.rect(headX - 1, headY - 4, 3, 2, "R");
        painter.rect(headX + 2, headY, 2, 1, "E");
        painter.set(headX, headY - 1, "k");
        painter.outline("k");
        painter.shadow(8, 13.5, 6, 1.6);

        return painter.grid;
    };

    // Roosting: settled low with the head drawn in.
    const roost = (breath: number): KeyGrid => {
        const painter = new Painter(16, 16, 3);

        painter.ball(7, 10.5 - breath * 0.4, 4.8, 3.4 + breath * 0.3, ["w", "W", "W"]);
        painter.polygon(
            [
                [3, 10],
                [1, 7],
                [6, 9],
            ],
            "W",
        );
        painter.ball(10, 9 - breath, 2.4, 2.4, ["w", "W", "W"]);
        painter.rect(9, 6 - breath, 3, 1, "R");
        painter.rect(12, 9 - breath, 1, 1, "E");
        painter.rect(10, 8 - breath, 2, 1, "g");
        painter.outline("k");
        painter.shadow(8, 13.5, 6, 1.6);

        return painter.grid;
    };

    const fallen = (() => {
        const painter = new Painter(16, 16, 3);

        painter.line(5, 12, 2, 14, "E");
        painter.line(7, 12, 5, 14, "e");
        painter.ball(8, 11, 4.8, 3, ["w", "W", "W"]);
        painter.polygon(
            [
                [4, 11],
                [0, 9],
                [5, 9],
            ],
            "w",
        );
        painter.ball(13, 12, 2.3, 2.2, ["w", "W", "W"]);
        painter.rect(14, 9, 2, 2, "R");
        painter.set(12, 11, "k");
        painter.set(13, 12, "k");
        painter.outline("k");
        painter.shadow(9, 14, 7, 1.5);

        return painter.grid;
    })();

    const alive = {
        sleep: [roost(0), roost(0), roost(0), roost(1), roost(1), roost(1)],
        walk: [draw(1, 0), draw(0, 0), draw(-1, 0), draw(0, 0)],
        idle: [draw(0, 0), draw(0, 0), draw(0, 1), draw(0, 0.4), draw(0, 1), draw(0, 0)],
    };

    return withRemains(alive, fallen);
}

export function birdAnimations(): Record<string, KeyGrid[]> {
    const wingHeights = [-4, -2, 1, 3, 1, -2];

    return {
        walk: wingHeights.map((wing) => {
            const painter = new Painter(16, 12, 3);

            painter.ball(8, 6, 3.6, 2, ["K", "g", "G"]);
            painter.ball(11, 5, 1.8, 1.8, ["K", "g", "G"]);
            painter.set(13, 5, "E");
            painter.polygon(
                [
                    [5, 6],
                    [10, 6],
                    [5, 6 + wing],
                ],
                "w",
            );
            painter.line(5, 6, 1, 7, "g");

            return painter.grid;
        }),
    };
}

export function butterflyAnimations(): Record<string, KeyGrid[]> {
    const spreads = [3, 2, 1, 2];

    return {
        walk: spreads.map((spread) => {
            const painter = new Painter(9, 7, 2);

            for (const side of [-1, 1]) {
                painter.ellipse(4.5 + side * (spread / 2 + 0.5), 2.5, spread / 2 + 0.4, 2, "E");
                painter.ellipse(4.5 + side * (spread / 2), 4.5, spread / 3 + 0.4, 1.2, "Y");
            }

            painter.rect(4, 2, 1, 4, "k");

            return painter.grid;
        }),
    };
}

/** The body of a fish seen from the side, nose raised or lowered by `pitch` pixels. */
function leapingFish(pitch: number, flick: number): KeyGrid {
    const painter = new Painter(20, 18, 3);
    const slope = pitch / 8;
    const at = (x: number, y: number): [number, number] => [x, y - (x - 10) * slope];

    painter.polygon([at(6, 9), at(1, 5 + flick), at(3, 9 + flick), at(1, 13 + flick)], "u");

    for (let x = 5; x <= 15; x++) {
        const half = 3.4 * Math.sqrt(Math.max(0, 1 - ((x - 10.5) / 6) ** 2));
        const [, middle] = at(x, 9);

        for (let y = Math.round(middle - half); y < middle + half; y++) {
            const depth = (y - middle) / half;

            painter.set(x, y, depth < -0.35 ? "O" : depth < 0.25 ? "u" : "i");
        }
    }

    painter.line(...at(8, 6), ...at(11, 4), "O");
    painter.set(...at(14, 8), "k");
    painter.outline("o");

    return painter.grid;
}

/** The dim shape of a fish under the surface, drawn translucent. */
function swimmingShadow(direction: "side" | "down" | "up", flick: number): KeyGrid {
    const painter = new Painter(16, 16);
    const sway = flick * 1.4;

    // The shape is described heading right, then turned to face the other ways.
    const turn = (along: number, across: number): [number, number] => {
        if (direction === "side") {
            return [8 + along, 8 + across];
        }

        return [8 + across, 8 + (direction === "down" ? along : -along)];
    };

    painter.polygon(
        [
            turn(7, 0),
            turn(4, -2.4),
            turn(0, -2.6),
            turn(-3, -0.8),
            turn(-7, -3 + sway),
            turn(-5.5, sway * 0.6),
            turn(-7, 3 + sway),
            turn(-3, 0.8),
            turn(0, 2.6),
            turn(4, 2.4),
        ],
        "o",
    );

    // Side fins.
    painter.polygon([turn(2, -2), turn(-1, -4.5), turn(-0.5, -2)], "o");
    painter.polygon([turn(2, 2), turn(-1, 4.5), turn(-0.5, 2)], "o");

    return painter.grid;
}

/** Water thrown up where a fish breaks the surface. */
function splash(step: number): KeyGrid {
    const painter = new Painter(24, 14);
    const spread = 2 + step * 2.4;
    const height = [6, 8, 6, 2][step]!;

    for (let drop = -2; drop <= 2; drop++) {
        const x = 12 + drop * spread * 0.75;
        const y = 10 - height * (1 - Math.abs(drop) * 0.28);

        painter.rect(x, y, step < 2 ? 2 : 1, step < 2 ? 2 : 1, drop % 2 === 0 ? "W" : "i");
    }

    if (step < 3) {
        painter.ellipse(12, 11, 2 + step * 1.6, 1.2, "i");
        painter.ellipse(12, 11, 0.5 + step, 0.6, "U");
    }

    return painter.grid;
}

/** A ring spreading over the water. */
function ripple(step: number): KeyGrid {
    const painter = new Painter(34, 20);
    const radius = 5 + step * 3.2;

    for (let angle = 0; angle < 96; angle++) {
        // The ring is broken into arcs, which thin out as it fades.
        if ((angle + 6) % 24 < 3 + step * 4) {
            continue;
        }

        const turn = (angle / 96) * Math.PI * 2;

        painter.set(17 + Math.cos(turn) * radius, 10 + Math.sin(turn) * radius * 0.55, step < 2 ? "i" : "U");
    }

    return painter.grid;
}

export function fishAnimations(): Record<string, KeyGrid[]> {
    const beat = [-1, 0, 1, 0];

    return {
        walk: beat.map((flick) => leapingFish(0, flick)),
        rise: beat.map((flick) => leapingFish(5, flick)),
        fall: beat.map((flick) => leapingFish(-5, flick)),
        "swim-side": beat.map((flick) => swimmingShadow("side", flick)),
        "swim-down": beat.map((flick) => swimmingShadow("down", flick)),
        "swim-up": beat.map((flick) => swimmingShadow("up", flick)),
        splash: [0, 1, 2, 3].map(splash),
        ripple: [0, 1, 2, 3].map(ripple),
    };
}
