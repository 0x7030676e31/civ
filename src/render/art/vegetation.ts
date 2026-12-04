import { createRng, type Rng } from "../../core/rng";
import type { PaletteKey, Season } from "../../content/palette";
import type { KeyGrid, Remap } from "../pixels";
import { Painter, type Ramp } from "./painter";

export type PlantKind =
    "oak" | "pine" | "palm" | "jungle" | "cactus" | "bush" | "rock" | "reeds" | "flowers" | "tuft";

export const PLANT_VARIANTS = 12;

const LEAVES: Ramp = ["f", "F", "v", "V", "y"];

/** Recolours for deciduous plants. Each variant picks one, so autumn woods are mixed. */
const AUTUMN_TINTS: Remap[] = [
    { f: "r", F: "1", v: "2", V: "3", y: "4" },
    { f: "1", F: "2", v: "3", V: "4", y: "Y" },
    { f: "F", F: "v", v: "V", V: "4", y: "Y" },
    { f: "r", F: "r", v: "1", V: "2", y: "3" },
];

const BLOSSOM_TINT: Remap = { f: "5", F: "5", v: "6", V: "7", y: "8" };

export interface Plant {
    grid: KeyGrid;
    remap?: Remap;
}

/** A canopy made of overlapping leaf clumps, drawn back to front. */
function leafClumps(
    painter: Painter,
    rng: Rng,
    centerX: number,
    centerY: number,
    spreadX: number,
    spreadY: number,
    ramp: Ramp,
) {
    const clumps = Array.from({ length: 9 }, (_, index) => {
        const angle = (index / 9) * Math.PI * 2 + rng.range(-0.3, 0.3);
        const distance = index === 0 ? 0 : rng.range(0.55, 1);

        return {
            x: centerX + Math.cos(angle) * spreadX * distance,
            y: centerY + Math.sin(angle) * spreadY * distance,
            radius: rng.range(3.6, 5),
        };
    });

    painter.ellipse(centerX, centerY, spreadX + 1, spreadY + 1, ramp[1]!);
    clumps.sort((a, b) => a.y - b.y);

    for (const clump of clumps) {
        painter.ball(clump.x, clump.y + 1, clump.radius, clump.radius * 0.85, [ramp[0]!, ramp[1]!, ramp[1]!]);
        painter.ball(clump.x, clump.y, clump.radius - 0.4, clump.radius * 0.8, ramp.slice(1));
    }

    // A few bright leaves on the lit side.
    for (let i = 0; i < 7; i++) {
        const x = Math.round(centerX + rng.range(-spreadX, spreadX * 0.4));
        const y = Math.round(centerY + rng.range(-spreadY - 1, 0));

        if (painter.isFilled(x, y)) {
            painter.set(x, y, ramp[ramp.length - 1]!);
            painter.set(x + 1, y, ramp[ramp.length - 1]!);
        }
    }
}

function trunk(painter: Painter, x: number, top: number, bottom: number) {
    painter.rect(x - 1, top, 4, bottom - top, "B");
    painter.rect(x + 1, top, 2, bottom - top, "b");
    painter.set(x - 2, bottom - 1, "B");
    painter.set(x + 3, bottom - 1, "b");
}

function oak(rng: Rng, season: Season, variant: number): Plant {
    const painter = new Painter(28, 34);

    if (season === "winter") {
        trunk(painter, 13, 17, 31);
        painter.line(14, 17, 14, 8, "B", 2);

        for (const side of [-1, 1]) {
            for (let branch = 0; branch < 2; branch++) {
                const startY = 22 - branch * 6;
                const endX = 14 + side * rng.range(5, 8);
                const endY = startY - rng.range(4, 7);

                painter.line(14, startY, endX, endY, "B");
                painter.ball(endX, endY - 1, rng.range(2.5, 4), 2, ["z", "W", "W"]);
            }
        }

        painter.ball(14, 8, 5, 3, ["z", "W", "W"]);
        painter.outline("K");
        painter.shadow(15, 31, 9, 2.5);

        return { grid: painter.grid };
    }

    trunk(painter, 13, 19, 31);
    leafClumps(painter, rng, 14, 12, rng.range(7, 8.5), rng.range(5.5, 7), LEAVES);
    painter.outline("f");
    painter.shadow(16, 31, 11, 3);

    if (season === "autumn") {
        return { grid: painter.grid, remap: AUTUMN_TINTS[variant % AUTUMN_TINTS.length] };
    }

    if (season === "spring" && variant % 5 === 0) {
        return { grid: painter.grid, remap: BLOSSOM_TINT };
    }

    return { grid: painter.grid };
}

function pine(rng: Rng, season: Season): Plant {
    const painter = new Painter(24, 38);
    const height = rng.int(28, 34);
    const top = 35 - height;
    const tiers = 5;
    const tierHeight = (height - 5) / tiers;

    trunk(painter, 11, 28, 35);

    for (let tier = tiers - 1; tier >= 0; tier--) {
        const tierTop = top + tier * tierHeight * 0.92;
        const half = 3.2 + tier * 1.55;
        const bottom = tierTop + tierHeight + 3;

        painter.polygon(
            [
                [12, tierTop - 1],
                [12 + half, bottom],
                [12 - half, bottom],
            ],
            "F",
        );
        painter.polygon(
            [
                [12, tierTop - 1],
                [12 - half, bottom],
                [12 - half * 0.25, bottom - 1],
            ],
            "v",
        );
        painter.polygon(
            [
                [12, tierTop + 1],
                [12 + half, bottom],
                [12 + half * 0.4, bottom],
            ],
            "f",
        );

        // Ragged needle tips along the lower edge of each tier.
        for (let x = Math.ceil(12 - half); x < 12 + half; x += 2) {
            painter.set(x, bottom, x < 12 ? "F" : "f");
        }

        if (season === "winter") {
            // Snow settles along the boughs, thicker on the lit side.
            painter.line(12 - half + 1, bottom - 1, 11, bottom - 4, "W", 2);
            painter.line(12 - half + 2, bottom, 10, bottom - 3, "W");
            painter.line(13, bottom - 4, 12 + half - 2, bottom - 1, "z", 2);
        } else {
            painter.line(12 - half + 2, bottom - 2, 10, tierTop + 2, "V");
        }
    }

    painter.outline("k");
    painter.shadow(14, 35, 9, 2.5);

    return { grid: painter.grid };
}

function palm(rng: Rng): Plant {
    const painter = new Painter(32, 36);
    const lean = rng.range(-5, 5);
    const crownX = 16 + lean;
    const crownY = 11;

    for (let y = 32; y >= crownY; y--) {
        const amount = (32 - y) / (32 - crownY);
        const x = 15 + lean * amount * amount;

        painter.rect(x, y, 3, 1, y % 3 === 0 ? "b" : "n");
        painter.set(x + 2, y, "B");
    }

    for (let frond = 0; frond < 7; frond++) {
        const angle = (frond / 7) * Math.PI * 2 + rng.range(-0.2, 0.2);
        const length = rng.range(10, 13);

        for (let step = 0; step <= length; step += 0.5) {
            const x = crownX + Math.cos(angle) * step;
            const y = crownY + Math.sin(angle) * step * 0.55 + (step * step) / 20;
            const width = Math.max(1, 3 - step / 4);

            painter.rect(x, y - 1, 2, 1, step < length * 0.7 ? "y" : "V");
            painter.rect(x, y, 2, width, "v");
            painter.set(x, y + width, "F");
        }
    }

    painter.ball(crownX, crownY + 2, 2.5, 2.5, ["b", "B", "n"]);
    painter.ball(crownX + 3, crownY + 3, 2, 2, ["b", "B", "n"]);
    painter.outline("f");
    painter.shadow(18, 33, 10, 2.5);

    return { grid: painter.grid };
}

function jungleTree(rng: Rng): Plant {
    const painter = new Painter(32, 38);

    trunk(painter, 15, 18, 35);
    leafClumps(painter, rng, 16, 18, 10, 5, ["f", "f", "F", "v", "V"]);
    leafClumps(painter, rng, 16, 10, 9, 5, ["f", "F", "v", "V", "y"]);

    // Hanging vines.
    for (let i = 0; i < 3; i++) {
        const x = rng.int(7, 25);

        painter.line(x, 19, x, 19 + rng.int(5, 11), "F");
    }

    painter.outline("f");
    painter.shadow(18, 35, 12, 3);

    return { grid: painter.grid };
}

function cactus(rng: Rng): Plant {
    const painter = new Painter(20, 24);
    const height = rng.int(13, 18);

    painter.rect(8, 22 - height, 5, height, "v");
    painter.rect(8, 22 - height, 2, height, "V");

    for (const side of [-1, 1]) {
        const armY = rng.int(12, 17);
        const armX = side < 0 ? 3 : 15;

        painter.rect(Math.min(armX, 10), armY, 6, 3, "v");
        painter.rect(armX, armY - rng.int(3, 6), 3, 7, side < 0 ? "V" : "v");
    }

    if (rng.chance(0.4)) {
        painter.rect(9, 21 - height, 3, 2, "7");
    }

    painter.outline("f");
    painter.shadow(11, 22, 7, 2);

    return { grid: painter.grid };
}

function bush(rng: Rng, season: Season, variant: number): Plant {
    const painter = new Painter(18, 14);

    painter.ball(6, 8, 5, 4, LEAVES.slice(0, 4));
    painter.ball(12, 8.5, 4.5, 3.5, LEAVES.slice(0, 4));
    painter.ball(9, 6, 5, 4, LEAVES.slice(1));

    if (season === "winter") {
        painter.ball(8.5, 5, 6, 3.5, ["z", "W", "W"]);
        painter.ball(13, 7, 3.5, 2, ["z", "W", "W"]);
    } else if (variant % 2 === 0) {
        for (let berry = 0; berry < 5; berry++) {
            const x = rng.int(4, 13);
            const y = rng.int(5, 10);

            painter.set(x, y, "R");
            painter.set(x, y - 1, "t");
        }
    }

    painter.outline("f");
    painter.shadow(10, 12, 8, 2);

    const remap = season === "autumn" ? AUTUMN_TINTS[variant % AUTUMN_TINTS.length] : undefined;

    return { grid: painter.grid, remap };
}

function rock(rng: Rng, season: Season, variant: number): Plant {
    const painter = new Painter(20, 16);
    const large = variant % 3 === 0;
    const radius = large ? 7 : rng.range(3.5, 5);

    painter.ball(9, 13 - radius * 0.65, radius, radius * 0.7, ["g", "G", "G", "w"]);

    if (large) {
        painter.ball(15, 11, 3.5, 3, ["g", "g", "G", "w"]);
        painter.line(8, 6, 10, 11, "g");
    }

    if (season === "winter") {
        painter.ellipse(8.5, 14 - radius * 1.2, radius * 0.7, 1.4, "W");
    } else if (variant % 2 === 0) {
        painter.ellipse(7, 13 - radius * 1.1, radius * 0.5, 1, "V");
    }

    painter.outline("K");
    painter.shadow(11, 13, radius + 2, 2.2);

    return { grid: painter.grid };
}

function reeds(rng: Rng, season: Season): Plant {
    const painter = new Painter(18, 18);
    const stem: PaletteKey = season === "autumn" || season === "winter" ? "N" : "v";

    for (let i = 0; i < 7; i++) {
        const x = rng.int(3, 14);
        const height = rng.int(6, 12);
        const bend = rng.int(-2, 2);

        painter.line(x, 16, x + bend, 16 - height, stem);

        if (i % 2 === 0) {
            painter.rect(x + bend, 15 - height, 2, 3, "B");
        }
    }

    painter.shadow(9, 16, 7, 1.5);

    return { grid: painter.grid };
}

function flowers(rng: Rng, season: Season, variant: number): Plant {
    const painter = new Painter(14, 9);
    const colours: PaletteKey[] = ["W", "Y", "7", "t", "U"];
    const petal = colours[variant % colours.length]!;

    for (let i = 0; i < 4; i++) {
        const x = rng.int(2, 11);
        const y = rng.int(2, 6);

        painter.set(x, y + 1, "v");
        painter.set(x, y + 2, "F");

        if (season !== "winter") {
            painter.set(x - 1, y, petal);
            painter.set(x + 1, y, petal);
            painter.set(x, y - 1, petal);
            painter.set(x, y, "E");
        }
    }

    return { grid: painter.grid };
}

/** A low clump of grass: curved blades fanning out of a dark base. */
function tuft(rng: Rng, season: Season): Plant {
    const painter = new Painter(11, 7);
    const dry = season === "autumn";
    const frosted = season === "winter";
    const stem: PaletteKey = frosted ? "G" : dry ? "n" : "F";
    const blade: PaletteKey = frosted ? "z" : dry ? "N" : "v";
    const tip: PaletteKey = frosted ? "W" : dry ? "s" : "y";

    for (let index = -2; index <= 2; index++) {
        const lean = index + rng.range(-0.4, 0.4);
        const height = 4 - Math.abs(index) + rng.int(0, 1);
        const base = 5 + index * 0.6;

        painter.line(base, 5, base + lean * 0.9, 5 - height, blade);
        painter.set(base + lean * 0.9, 5 - height, tip);
    }

    painter.rect(3, 5, 5, 1, stem);
    painter.shadow(5.5, 6, 4.5, 1);

    return { grid: painter.grid };
}

/** What is left where a tree has been felled. */
export function paintStump(variant: number): KeyGrid {
    const painter = new Painter(12, 9);
    const width = variant % 2 === 0 ? 6 : 5;
    const left = Math.floor(6 - width / 2);

    painter.rect(left, 4, width, 3, "b");
    painter.rect(left, 4, 2, 3, "B");
    painter.ellipse(left + width / 2, 4, width / 2, 1.6, "n");
    painter.set(left + width / 2, 3.5, "B");
    painter.set(left - 1, 6, "b");
    painter.set(left + width, 6, "b");
    painter.outline("k");
    painter.shadow(6.5, 7, 5, 1.4);

    return painter.grid;
}

/** Draws one variant of a plant. The same arguments always give the same picture. */
export function paintPlant(kind: PlantKind, variant: number, season: Season): Plant {
    const rng = createRng(variant * 7919 + kind.length * 131 + 17);

    switch (kind) {
        case "oak":
            return oak(rng, season, variant);
        case "pine":
            return pine(rng, season);
        case "palm":
            return palm(rng);
        case "jungle":
            return jungleTree(rng);
        case "cactus":
            return cactus(rng);
        case "bush":
            return bush(rng, season, variant);
        case "rock":
            return rock(rng, season, variant);
        case "reeds":
            return reeds(rng, season);
        case "flowers":
            return flowers(rng, season, variant);
        case "tuft":
            return tuft(rng, season);
    }
}
