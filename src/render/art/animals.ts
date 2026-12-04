import type { PaletteKey } from "../../content/palette";
import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

type Feature = "antlers" | "tusks" | "wool" | "longEars" | "bristles";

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
    hare: {
        canvas: [20, 22],
        body: { length: 8, height: 6 },
        legLength: 2,
        legWidth: 2,
        stride: 2,
        head: { radius: 2.8, forward: 2, rise: 3, snout: 1 },
        coat: { dark: "n", mid: "N", light: "s", belly: "c" },
        tail: { length: 1, rise: 2 },
        features: ["longEars"],
    },
};

interface Pose {
    /** Position within the walk cycle, 0 to 1. Null while standing. */
    step: number | null;
    /** How far the head is lowered to graze, 0 to 1. */
    graze: number;
}

function drawQuadruped(anatomy: Anatomy, pose: Pose): KeyGrid {
    const [width, height] = anatomy.canvas;
    const painter = new Painter(width, height);
    const { body, coat, head, legLength } = anatomy;
    const ground = height - 4;
    const moving = pose.step !== null;
    // Long-eared animals hop; the others only bob gently.
    const bounce = anatomy.features.includes("longEars") ? 4 : 1;
    const bob = moving ? Math.round(Math.abs(Math.sin(pose.step! * Math.PI * 2)) * bounce) : 0;
    const centerX = width / 2 - head.forward / 2 - 1;
    const centerY = ground - legLength - body.height / 2 + 1 - bob;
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

    legs.filter((leg) => leg.far).forEach(drawLeg);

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

    legs.filter((leg) => !leg.far).forEach(drawLeg);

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
    const headY = raisedY + (ground - head.radius - 1 - raisedY) * pose.graze;
    const headKey: PaletteKey = anatomy.features.includes("wool") ? "K" : coat.mid;

    painter.line(centerX + body.length / 2 - 4, centerY - 1, headX - 2, headY + 1, coat.mid, 4);
    painter.ball(headX, headY, head.radius, head.radius * 0.9, [headKey, headKey, headKey, headKey]);

    if (head.snout) {
        painter.rect(headX + head.radius - 1, headY, head.snout, 3, headKey);
        painter.set(headX + head.radius + head.snout - 2, headY, "k");
    }

    painter.set(headX + 1, headY - 1, "k");

    if (anatomy.features.includes("longEars")) {
        painter.line(headX - 1, headY - 2, headX - 3, headY - 7, coat.mid, 2);
        painter.line(headX + 1, headY - 2, headX + 1, headY - 7, coat.light, 2);
    } else {
        painter.polygon(
            [
                [headX - 3, headY - 1],
                [headX - 2, headY - head.radius - 3],
                [headX + 1, headY - head.radius + 1],
            ],
            anatomy.features.includes("wool") ? "K" : coat.dark,
        );
    }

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

    painter.outline("k");
    painter.shadow(centerX + 3, ground + 1, body.length * 0.7, 2.6);

    return painter.grid;
}

const WALK_FRAMES = 8;

/** Walk and graze cycles for a species. Frames face right; mirror them to face left. */
export function animalAnimations(species: string): Record<string, KeyGrid[]> {
    const anatomy = SPECIES[species]!;
    const grazeCycle = [0, 0, 0.5, 1, 0.9, 1, 0.5, 0];

    return {
        walk: Array.from({ length: WALK_FRAMES }, (_, frame) =>
            drawQuadruped(anatomy, { step: frame / WALK_FRAMES, graze: 0 }),
        ),
        idle: grazeCycle.map((graze) => drawQuadruped(anatomy, { step: null, graze })),
    };
}

export function chickenAnimations(): Record<string, KeyGrid[]> {
    const draw = (stepping: number, peck: number): KeyGrid => {
        const painter = new Painter(16, 16);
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

    return {
        walk: [draw(1, 0), draw(0, 0), draw(-1, 0), draw(0, 0)],
        idle: [draw(0, 0), draw(0, 0), draw(0, 1), draw(0, 0.4), draw(0, 1), draw(0, 0)],
    };
}

export function birdAnimations(): Record<string, KeyGrid[]> {
    const wingHeights = [-4, -2, 1, 3, 1, -2];

    return {
        walk: wingHeights.map((wing) => {
            const painter = new Painter(16, 12);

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
            const painter = new Painter(9, 7);

            for (const side of [-1, 1]) {
                painter.ellipse(4.5 + side * (spread / 2 + 0.5), 2.5, spread / 2 + 0.4, 2, "E");
                painter.ellipse(4.5 + side * (spread / 2), 4.5, spread / 3 + 0.4, 1.2, "Y");
            }

            painter.rect(4, 2, 1, 4, "k");

            return painter.grid;
        }),
    };
}

export function fishAnimations(): Record<string, KeyGrid[]> {
    return {
        walk: [-1, 0, 1, 0].map((flick) => {
            const painter = new Painter(18, 12);

            painter.polygon(
                [
                    [6, 6],
                    [1, 2 + flick],
                    [1, 10 + flick],
                ],
                "u",
            );
            painter.ball(10, 6, 5.5, 3.2, ["O", "u", "U", "i"]);
            painter.set(13, 5, "k");
            painter.line(8, 3, 11, 1, "u");
            painter.outline("o");

            return painter.grid;
        }),
    };
}
