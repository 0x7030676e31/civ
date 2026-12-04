import { createRng } from "../../core/rng";
import type { PaletteKey } from "../../content/palette";
import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

// ───────────────────────── shared parts ─────────────────────────

/**
 * Buildings are seen from the front and a little from the right: every depth line
 * runs up and to the right by this much, and side faces are in shade.
 */
const DEPTH_X = 12;
const DEPTH_Y = 10;

/** Spare room around building canvases, for smoke, sails and outlines. */
const MARGIN = 3;

interface Colours {
    front: PaletteKey;
    frontLine: PaletteKey;
    side: PaletteKey;
    sideLine: PaletteKey;
}

interface RoofColours {
    dark: PaletteKey;
    mid: PaletteKey;
    light: PaletteKey;
}

const STONE: Colours = { front: "G", frontLine: "g", side: "g", sideLine: "K" };
const PLASTER: Colours = { front: "c", frontLine: "s", side: "N", sideLine: "n" };
const TIMBER: Colours = { front: "n", frontLine: "B", side: "B", sideLine: "b" };
const BRICK: Colours = { front: "R", frontLine: "r", side: "r", sideLine: "b" };

interface Box {
    left: number;
    bottom: number;
    width: number;
    height: number;
    depthX?: number;
    depthY?: number;
}

/** The side face of a box: a parallelogram receding from its front right edge. */
function sideFace(painter: Painter, box: Box, colour: PaletteKey) {
    const { left, bottom, width, height, depthX = DEPTH_X, depthY = DEPTH_Y } = box;
    const edge = left + width;

    painter.polygon(
        [
            [edge, bottom],
            [edge + depthX, bottom - depthY],
            [edge + depthX, bottom - depthY - height],
            [edge, bottom - height],
        ],
        colour,
    );
}

/** A masonry course line along the receding side. */
function sideCourse(painter: Painter, box: Box, rise: number, colour: PaletteKey) {
    const { left, bottom, width, depthX = DEPTH_X, depthY = DEPTH_Y } = box;

    painter.line(left + width, bottom - rise, left + width + depthX - 1, bottom - rise - depthY, colour);
}

/** A front and a side face with courses of stone, brick or boards. */
function walls(painter: Painter, box: Box, colours: Colours, course = 4) {
    const { left, bottom, width, height } = box;

    sideFace(painter, box, colours.side);
    painter.rect(left, bottom - height, width, height, colours.front);

    for (let rise = course; rise < height; rise += course) {
        painter.rect(left, bottom - rise, width, 1, colours.frontLine);
        sideCourse(painter, box, rise, colours.sideLine);

        for (let x = (rise / course) % 2 === 0 ? 3 : 7; x < width - 1; x += 8) {
            painter.rect(left + x, bottom - rise, 1, course, colours.frontLine);
        }
    }

    // The front corner catches the light.
    painter.line(left + width, bottom - 1, left + width, bottom - height, colours.sideLine);
}

/** A flat-topped block, for plinths, steps and chimneys. */
function block(painter: Painter, box: Box, front: PaletteKey, side: PaletteKey, top: PaletteKey) {
    const { left, bottom, width, height, depthX = DEPTH_X, depthY = DEPTH_Y } = box;
    const roof = bottom - height;

    sideFace(painter, box, side);
    painter.rect(left, roof, width, height, front);
    painter.polygon(
        [
            [left, roof],
            [left + depthX, roof - depthY],
            [left + width + depthX, roof - depthY],
            [left + width, roof],
        ],
        top,
    );
}

/**
 * A pitched roof whose eaves face the front, with its gable end showing on the
 * right side. The broad front slope is shingled.
 */
function pitchedRoof(painter: Painter, box: Box, rise: number, colours: RoofColours, gable: PaletteKey) {
    const { left, bottom, width, height, depthX = DEPTH_X, depthY = DEPTH_Y } = box;
    const eave = bottom - height + 1;
    const edge = left + width;
    const ridge = eave - rise - depthY / 2;
    const overhang = 2;

    painter.polygon(
        [
            [edge, eave],
            [edge + depthX, eave - depthY],
            [edge + depthX / 2, ridge],
        ],
        gable,
    );

    const ridgeLeft = left - overhang + depthX / 2 + 1;
    const ridgeRight = edge + depthX / 2 + 1;

    for (let y = Math.ceil(ridge); y <= eave; y++) {
        const t = (y - ridge) / (eave - ridge);
        const from = Math.round(ridgeLeft + (left - overhang - ridgeLeft) * t);
        const to = Math.round(ridgeRight + (edge + overhang - ridgeRight) * t);
        const row = Math.floor((y - ridge) / 3);

        for (let x = from; x <= to; x++) {
            const course = (y - Math.ceil(ridge)) % 3;
            const key =
                course === 2 || (x + row * 3) % 6 === 0
                    ? colours.dark
                    : course === 0
                      ? colours.light
                      : colours.mid;

            painter.set(x, y, key);
        }
    }

    painter.line(ridgeLeft, ridge - 1, ridgeRight, ridge - 1, colours.light, 1);
    painter.rect(left - overhang, eave + 1, width + overhang * 2 + 1, 1, "b");
    // Barge boards frame the gable, front and back.
    painter.line(ridgeRight, ridge - 1, edge + overhang, eave, colours.dark, 2);
    painter.line(ridgeRight, ridge - 1, edge + depthX + 1, eave - depthY, colours.dark, 2);
}

/** A window on the receding side, slanted with the wall. */
function sideWindow(painter: Painter, box: Box, along: number, rise: number) {
    const { left, bottom, width, depthX = DEPTH_X, depthY = DEPTH_Y } = box;
    const x = left + width + along;
    const y = bottom - rise - (along * depthY) / depthX;
    const slant = (4 * depthY) / depthX;

    painter.polygon(
        [
            [x, y],
            [x + 4, y - slant],
            [x + 4, y - slant - 5],
            [x, y - 5],
        ],
        "E",
    );
    painter.line(x, y, x + 4, y - slant, "b");
    painter.line(x, y - 5, x + 4, y - slant - 5, "b");
}

/** A round wall seen from slightly above: lit on the left, shaded on the right. */
function drum(
    painter: Painter,
    centerX: number,
    bottom: number,
    radius: number,
    height: number,
    ramp: [PaletteKey, PaletteKey, PaletteKey],
    taper = 0,
) {
    const squash = 0.34;

    for (let x = -radius; x <= radius; x++) {
        const across = x / (radius + 0.5);
        const key = across < -0.35 ? ramp[2] : across < 0.4 ? ramp[1] : ramp[0];
        const bulge = Math.sqrt(1 - across * across) * radius * squash;

        painter.line(centerX + x, bottom + bulge, centerX + x * (1 - taper), bottom - height + bulge, key);
    }
}

/** A cone seen from slightly above, with its rim bulging towards the viewer. */
function cone(
    painter: Painter,
    centerX: number,
    rim: number,
    radius: number,
    height: number,
    ramp: [PaletteKey, PaletteKey, PaletteKey],
) {
    for (let x = -radius; x <= radius; x++) {
        const across = x / (radius + 0.5);
        const bulge = Math.sqrt(1 - across * across) * radius * 0.34;
        const key = across < -0.3 ? ramp[2] : across < 0.35 ? ramp[1] : ramp[0];

        painter.line(centerX, rim - height, centerX + x, rim + bulge, key);

        if ((x + radius) % 4 === 0) {
            painter.line(centerX + x * 0.35, rim - height * 0.65, centerX + x, rim + bulge, ramp[0]);
        }
    }
}

function stoneBase(painter: Painter, x: number, y: number, width: number, height: number) {
    painter.rect(x, y, width, height, "G");

    for (let row = 0; row < height; row += 3) {
        painter.rect(x, y + row + 2, width, 1, "g");

        for (let column = (row / 3) % 2 === 0 ? 3 : 6; column < width; column += 6) {
            painter.rect(x + column, y + row, 1, 2, "g");
        }

        for (let column = 1; column < width; column += 7) {
            painter.rect(x + column, y + row, 2, 1, "w");
        }
    }
}

function litWindow(painter: Painter, x: number, y: number, width = 5, height = 5) {
    painter.rect(x - 1, y - 1, width + 2, height + 2, "b");
    painter.rect(x, y, width, height, "E");
    painter.rect(x, y, width, 2, "Y");
    painter.set(x + 1, y + 1, "q");
    painter.rect(x + Math.floor(width / 2), y, 1, height, "B");
    painter.rect(x - 1, y + height + 1, width + 2, 1, "n");
}

function door(painter: Painter, x: number, bottom: number, width = 7, height = 10) {
    painter.rect(x - 1, bottom - height, width + 2, height, "b");
    painter.ellipse(x + width / 2, bottom - height, width / 2 + 1, 2.5, "b");
    painter.rect(x, bottom - height, width, height, "n");
    painter.ellipse(x + width / 2, bottom - height, width / 2, 1.8, "n");

    for (let plank = 2; plank < width; plank += 3) {
        painter.rect(x + plank, bottom - height, 1, height, "B");
    }

    painter.set(x + width - 2, bottom - Math.floor(height / 2), "Y");
}

function flowerBox(painter: Painter, x: number, y: number, width: number) {
    painter.rect(x, y + 1, width, 2, "B");

    for (let i = 0; i < width; i++) {
        painter.set(x + i, y, i % 2 === 0 ? "v" : "V");

        if (i % 3 === 1) {
            painter.set(x + i, y - 1, i % 2 === 0 ? "7" : "t");
        }
    }
}

/** Adds drifting smoke puffs above a finished building, producing animation frames. */
function withSmoke(base: KeyGrid, chimneyX: number, chimneyY: number, frames = 8): KeyGrid[] {
    return Array.from({ length: frames }, (_, frame) => {
        // The base already includes its margin, so coordinates here are shifted to match.
        const painter = new Painter(base.width - MARGIN * 2, base.height - MARGIN, MARGIN);

        painter.grid.pixels.set(base.pixels);

        for (let puff = 0; puff < 3; puff++) {
            const age = (((frame / frames + puff / 3) % 1) + 1) % 1;
            const x = chimneyX + Math.sin(age * 5 + puff) * 1.5 + age * 5;
            const y = chimneyY - age * (chimneyY - 3);
            const radius = 1.2 + age * 2;

            painter.ball(x, y, radius, radius * 0.85, age < 0.6 ? ["w", "w", "W"] : ["G", "w", "w"]);
        }

        return painter.grid;
    });
}

function flame(painter: Painter, x: number, base: number, size: number, phase: number) {
    const sway = Math.sin(phase) * 1.2;
    const lift = Math.cos(phase * 2) * 1;

    painter.polygon(
        [
            [x - size, base],
            [x - size * 0.5 + sway * 0.3, base - size],
            [x + sway, base - size * 2.2 - lift],
            [x + size * 0.6 + sway * 0.3, base - size],
            [x + size, base],
        ],
        "e",
    );
    painter.polygon(
        [
            [x - size * 0.6, base],
            [x + sway * 0.5, base - size * 1.5 - lift],
            [x + size * 0.6, base],
        ],
        "E",
    );
    painter.ellipse(x, base - 1, size * 0.35, size * 0.5, "q");
}

// ───────────────────────── buildings ─────────────────────────

export function campfire(): KeyGrid[] {
    return Array.from({ length: 6 }, (_, frame) => {
        const painter = new Painter(28, 30);
        const phase = (frame / 6) * Math.PI * 2;

        painter.line(7, 22, 20, 26, "B", 3);
        painter.line(20, 22, 7, 26, "n", 3);
        flame(painter, 14, 23, 5, phase);
        flame(painter, 10, 24, 2.5, phase + 2);
        flame(painter, 18, 24, 2.5, phase + 4);

        for (let stone = 0; stone < 9; stone++) {
            const angle = (stone / 9) * Math.PI;

            painter.ball(14 + Math.cos(angle) * 10, 23 + Math.sin(angle) * 4, 2.3, 1.8, ["g", "G", "w"]);
        }

        painter.outline("k");

        // Sparks rise after outlining so they stay bright.
        painter.set(11 + Math.sin(phase) * 3, 9 - (frame % 3) * 2, "Y");
        painter.set(18 - Math.cos(phase) * 2, 11 - ((frame + 1) % 4), "E");
        painter.shadow(15, 25, 13, 4);

        return painter.grid;
    });
}

export function hideTent(): KeyGrid[] {
    const painter = new Painter(48, 42, MARGIN);

    // The long side of the tent runs back from the right edge of its door face.
    painter.polygon(
        [
            [19, 8],
            [31, 1],
            [46, 29],
            [34, 38],
        ],
        "n",
    );
    painter.line(25, 5, 40, 33, "B");
    painter.line(31, 1, 46, 29, "b");
    painter.polygon(
        [
            [19, 8],
            [34, 38],
            [3, 38],
        ],
        "N",
    );
    painter.polygon(
        [
            [19, 8],
            [10, 38],
            [3, 38],
        ],
        "s",
    );
    painter.polygon(
        [
            [19, 20],
            [25, 38],
            [13, 38],
        ],
        "b",
    );
    painter.polygon(
        [
            [19, 22],
            [15, 38],
            [13, 38],
        ],
        "c",
    );
    painter.ellipse(19, 35, 2.5, 2.5, "e");

    for (let x = 12; x < 28; x += 3) {
        painter.rect(x, 18, 2, 2, "R");
    }

    painter.line(19, 8, 15, 0, "B", 2);
    painter.line(19, 8, 24, 0, "B", 2);
    painter.line(31, 2, 34, -2, "B");
    painter.outline("k");
    painter.shadow(27, 38, 21, 3);

    return [painter.grid];
}

export function roundHut(): KeyGrid[] {
    const painter = new Painter(48, 44, MARGIN);

    drum(painter, 24, 34, 15, 13, ["B", "n", "N"]);

    for (let x = 12; x < 39; x += 5) {
        painter.line(x, 25, x, 36, "B");
    }

    door(painter, 17, 39, 8, 11);
    cone(painter, 23, 21, 21, 20, ["B", "n", "s"]);
    cone(painter, 23, 18, 19, 17, ["n", "N", "s"]);
    painter.rect(22, -1, 2, 5, "B");
    painter.rect(26, 1, 1, 4, "b");
    painter.outline("k");
    painter.shadow(28, 39, 19, 3.5);

    return [painter.grid];
}

export function cottage(): KeyGrid[] {
    const painter = new Painter(48, 54, MARGIN);
    const house: Box = { left: 2, bottom: 51, width: 31, height: 18 };

    // Chimney, rising behind the roof.
    block(painter, { left: 31, bottom: 24, width: 5, height: 15, depthX: 4, depthY: 3 }, "G", "g", "w");
    walls(painter, house, PLASTER, 20);

    for (const x of [2, 12, 31]) {
        painter.rect(x, 33, 2, 18, "B");
    }

    painter.rect(2, 41, 11, 1, "B");
    painter.line(33, 42, 44, 33, "B");
    stoneBase(painter, 2, 48, 31, 3);
    sideWindow(painter, house, 4, 7);
    door(painter, 20, 50, 8, 12);
    litWindow(painter, 6, 36, 5, 5);
    flowerBox(painter, 5, 43, 7);
    pitchedRoof(painter, house, 13, { dark: "r", mid: "R", light: "t" }, "N");
    painter.ball(18, 22, 3, 3, ["b", "B", "n"]);
    painter.ellipse(18, 22, 1.6, 1.6, "Y");
    painter.outline("k");
    painter.ball(4, 49, 4, 3, ["F", "v", "V"]);
    painter.shadow(27, 51, 22, 3);

    return withSmoke(painter.grid, 36, 7);
}

export function smithy(): KeyGrid[] {
    const base = new Painter(64, 56, MARGIN);
    const house: Box = { left: 17, bottom: 53, width: 32, height: 18 };

    // The great forge chimney stands to the left.
    walls(base, { left: 3, bottom: 53, width: 11, height: 36, depthX: 7, depthY: 6 }, STONE);
    block(base, { left: 2, bottom: 18, width: 13, height: 3, depthX: 8, depthY: 6 }, "w", "G", "w");
    base.ellipse(8.5, 46, 4, 5.5, "b");
    base.ellipse(8.5, 48, 3, 3.5, "e");
    base.ellipse(8.5, 49, 1.8, 2, "Y");

    walls(base, house, TIMBER, 4);
    base.rect(21, 38, 18, 15, "b");
    base.rect(24, 47, 9, 2, "G");
    base.rect(26, 49, 5, 4, "g");
    base.rect(23, 46, 4, 1, "w");
    base.ellipse(35, 51, 2, 2, "e");
    litWindow(base, 42, 40, 4, 5);
    base.rect(21, 36, 2, 17, "B");
    base.rect(39, 36, 2, 17, "B");
    sideWindow(base, house, 4, 7);
    pitchedRoof(base, house, 12, { dark: "k", mid: "g", light: "G" }, "B");
    base.outline("k");
    base.ball(52, 49, 4, 4.5, ["b", "B", "n"]);
    base.ellipse(52, 45, 3.4, 1.4, "u");
    base.shadow(37, 53, 26, 3.5);

    return withSmoke(base.grid, 12, 10).map((grid, frame) => {
        const painter = new Painter(grid.width, grid.height);

        painter.grid.pixels.set(grid.pixels);
        painter.set(11 + MARGIN + (frame % 3), 49 + MARGIN - (frame % 2), "q");
        painter.set(30 + MARGIN + (frame % 4), 45 + MARGIN - (frame % 3), frame % 2 === 0 ? "Y" : "E");

        return painter.grid;
    });
}

export function temple(): KeyGrid[] {
    const painter = new Painter(64, 60, MARGIN);

    // Two broad steps up to the platform.
    block(painter, { left: 1, bottom: 59, width: 49, height: 3, depthX: 13, depthY: 11 }, "G", "g", "w");
    block(painter, { left: 4, bottom: 55, width: 43, height: 3, depthX: 12, depthY: 10 }, "G", "g", "w");

    const hall: Box = { left: 8, bottom: 50, width: 35, height: 18, depthX: 11, depthY: 9 };

    sideFace(painter, hall, "g");
    painter.rect(8, 32, 35, 18, "K");
    painter.rect(21, 37, 9, 13, "b");
    painter.ellipse(25.5, 45, 3.2, 4, "E");
    painter.ellipse(25.5, 47, 1.6, 2, "q");

    for (const x of [8, 15, 31, 38]) {
        painter.rect(x, 32, 5, 18, "W");
        painter.rect(x + 3, 32, 2, 18, "w");
        painter.rect(x - 1, 32, 7, 2, "c");
        painter.rect(x - 1, 48, 7, 2, "c");
    }

    // Columns along the side.
    for (const along of [4, 9]) {
        const x = 43 + along;
        const y = 50 - along * 0.8;

        painter.rect(x, y - 18, 2, 18, "w");
        painter.rect(x + 1, y - 18, 1, 18, "G");
    }

    block(painter, { left: 6, bottom: 32, width: 39, height: 4, depthX: 11, depthY: 9 }, "c", "s", "c");

    // The roof runs back from the pediment.
    painter.polygon(
        [
            [25, 12],
            [36, 3],
            [57, 18],
            [46, 28],
        ],
        "R",
    );
    painter.polygon(
        [
            [25, 12],
            [36, 3],
            [18, 18],
            [6, 28],
        ],
        "t",
    );

    for (let step = 1; step < 4; step++) {
        painter.line(25 + step * 5, 12 + step * 3.8, 36 + step * 5, 3 + step * 3.7, "r");
    }

    painter.line(25, 12, 36, 3, "s", 2);
    painter.polygon(
        [
            [25, 12],
            [47, 29],
            [4, 29],
        ],
        "t",
    );
    painter.polygon(
        [
            [25, 16],
            [40, 27],
            [11, 27],
        ],
        "c",
    );
    painter.ball(25, 23, 3, 3, ["e", "E", "Y", "q"]);
    painter.rect(24, 8, 3, 4, "Y");
    painter.outline("k");
    painter.ball(2, 52, 3, 5, ["f", "F", "v"]);
    painter.shadow(36, 57, 28, 3.5);

    return [painter.grid];
}

export function fluxAltar(): KeyGrid[] {
    return Array.from({ length: 8 }, (_, frame) => {
        const painter = new Painter(48, 50, MARGIN);
        const phase = (frame / 8) * Math.PI * 2;
        const hover = Math.round(Math.sin(phase) * 2);

        drum(painter, 24, 40, 19, 4, ["g", "G", "w"]);
        painter.ellipse(24, 36, 19.5, 6.8, "w");
        painter.ellipse(24, 36, 14, 4.6, "G");
        painter.ellipse(24, 36, 10, 3.2, "P");
        drum(painter, 24, 34, 6, 6, ["g", "G", "w"]);
        painter.ellipse(24, 28, 6.5, 2.4, "w");

        for (const [x, y] of [
            [8, 33],
            [40, 33],
            [34, 28],
        ] as const) {
            block(
                painter,
                { left: x - 2, bottom: y + 3, width: 4, height: 13, depthX: 3, depthY: 2 },
                "G",
                "g",
                "w",
            );
            painter.set(x, y - 5, frame % 4 < 2 ? "M" : "m");
        }

        painter.polygon(
            [
                [24, 2 + hover],
                [32, 12 + hover],
                [24, 24 + hover],
                [16, 12 + hover],
            ],
            "P",
        );
        painter.polygon(
            [
                [24, 2 + hover],
                [16, 12 + hover],
                [24, 24 + hover],
                [22, 12 + hover],
            ],
            "m",
        );
        painter.polygon(
            [
                [24, 4 + hover],
                [18, 11 + hover],
                [22, 12 + hover],
            ],
            "M",
        );
        painter.set(21, 8 + hover, "W");
        painter.outline("k");

        for (let shard = 0; shard < 3; shard++) {
            const angle = phase + (shard * Math.PI * 2) / 3;

            painter.rect(24 + Math.cos(angle) * 15, 14 + Math.sin(angle) * 7, 2, 3, shard === 0 ? "M" : "m");
        }

        painter.shadow(30, 44, 19, 4);

        return painter.grid;
    });
}

export function windmill(): KeyGrid[] {
    return Array.from({ length: 8 }, (_, frame) => {
        const painter = new Painter(64, 70, MARGIN);

        drum(painter, 32, 62, 15, 31, ["N", "s", "c"], 0.35);
        drum(painter, 32, 62, 15, 5, ["g", "G", "w"], 0.05);
        door(painter, 26, 66, 8, 11);
        litWindow(painter, 29, 43, 5, 4);
        cone(painter, 32, 29, 13, 14, ["r", "R", "t"]);
        painter.outline("k");

        const hubX = 30;
        const hubY = 31;
        const rotation = (frame / 8) * (Math.PI / 2) + 0.2;
        const sails = new Painter(64, 70, MARGIN);

        for (let blade = 0; blade < 4; blade++) {
            const angle = rotation + (blade * Math.PI) / 2;
            const along = { x: Math.cos(angle), y: Math.sin(angle) };
            const across = { x: -along.y, y: along.x };
            const corner = (distance: number, offset: number): [number, number] => [
                hubX + along.x * distance + across.x * offset,
                hubY + along.y * distance + across.y * offset,
            ];

            sails.polygon([corner(7, 0), corner(27, 0), corner(27, 7), corner(7, 7)], "W");

            for (let slat = 10; slat < 27; slat += 5) {
                sails.line(...corner(slat, 0), ...corner(slat, 6), "N");
            }

            sails.line(...corner(0, 0), ...corner(28, 0), "B", 2);
        }

        sails.outline("b");

        for (let index = 0; index < sails.grid.pixels.length; index++) {
            if (sails.grid.pixels[index]) {
                painter.grid.pixels[index] = sails.grid.pixels[index]!;
            }
        }

        painter.ball(hubX, hubY, 3, 3, ["b", "B", "N"]);
        painter.shadow(39, 65, 20, 4);

        return painter.grid;
    });
}

export function workshop(): KeyGrid[] {
    const painter = new Painter(80, 64, MARGIN);
    const hall: Box = { left: 3, bottom: 61, width: 63, height: 21 };

    for (const left of [20, 32]) {
        walls(painter, { left, bottom: 34, width: 6, height: 25, depthX: 4, depthY: 3 }, BRICK, 5);
        block(
            painter,
            { left: left - 1, bottom: 12, width: 8, height: 3, depthX: 5, depthY: 3 },
            "g",
            "K",
            "G",
        );
    }

    walls(painter, hall, BRICK, 3);

    // Saw-tooth roof: each tooth has a lit window face and a slate slope running back.
    for (let bay = 0; bay < 3; bay++) {
        const x = 3 + bay * 21;
        const back: [number, number] = [7, -11];

        painter.polygon(
            [
                [x, 40],
                [x + 21, 29],
                [x + 21 + back[0], 29 + back[1]],
                [x + back[0], 40 + back[1]],
            ],
            "G",
        );
        painter.line(x + 2, 37, x + 21 + 2, 26, "g");
        painter.line(x + 5, 33, x + 21 + 5, 22, "g");
        painter.line(x + back[0], 40 + back[1], x + 21 + back[0], 29 + back[1], "w");
        painter.polygon(
            [
                [x, 40],
                [x + 21, 29],
                [x + 21, 40],
            ],
            "r",
        );
        painter.rect(x + 16, 33, 3, 6, "Y");
        painter.line(x, 40, x + 21, 29, "w");
    }

    stoneBase(painter, 3, 57, 63, 4);
    litWindow(painter, 9, 46, 7, 7);
    litWindow(painter, 21, 46, 7, 7);
    litWindow(painter, 54, 46, 7, 7);
    sideWindow(painter, hall, 4, 8);
    door(painter, 36, 60, 10, 14);
    painter.outline("k");
    painter.ball(72, 53, 4, 4, ["b", "B", "n"]);
    painter.shadow(45, 61, 34, 3.5);

    return withSmoke(painter.grid, 24, 8);
}

export function well(): KeyGrid[] {
    const painter = new Painter(32, 38, MARGIN);

    painter.rect(21, 7, 2, 21, "b");
    drum(painter, 15, 29, 11, 6, ["g", "G", "w"]);
    painter.ellipse(15, 23, 11.5, 4.4, "w");
    painter.ellipse(15, 23, 8.5, 2.8, "o");
    painter.line(15, 12, 15, 21, "s");
    painter.rect(13, 19, 5, 4, "n");
    painter.rect(7, 10, 2, 20, "B");
    pitchedRoof(
        painter,
        { left: 4, bottom: 23, width: 18, height: 12, depthX: 8, depthY: 6 },
        7,
        { dark: "r", mid: "R", light: "t" },
        "B",
    );
    painter.outline("k");
    painter.shadow(19, 33, 13, 3);

    return [painter.grid];
}

export function woodpile(): KeyGrid[] {
    const painter = new Painter(32, 28, MARGIN);

    for (const [x, y] of [
        [6, 22],
        [14, 22],
        [22, 22],
        [10, 16],
        [18, 16],
        [14, 10],
    ] as const) {
        // The length of each log runs back from the cut end.
        for (let offset = -3; offset <= 3; offset++) {
            painter.line(x + offset, y - 2, x + offset + 7, y - 8, offset < 0 ? "n" : "B");
        }

        painter.ball(x, y, 4, 3.6, ["b", "B", "n"]);
        painter.ellipse(x - 0.5, y, 2.4, 2.2, "N");
        painter.set(x - 1, y, "n");
    }

    painter.outline("k");
    painter.shadow(18, 25, 15, 2.5);

    return [painter.grid];
}

export function marketStall(): KeyGrid[] {
    const painter = new Painter(32, 34, MARGIN);
    const counter: Box = { left: 2, bottom: 31, width: 21, height: 8, depthX: 8, depthY: 6 };

    painter.rect(9, 7, 1, 16, "b");
    painter.rect(30, 7, 1, 16, "b");
    walls(painter, counter, TIMBER, 4);
    block(painter, { ...counter, bottom: 23, height: 2 }, "N", "n", "s");

    for (const [x, y, key] of [
        [7, 19, "R"],
        [11, 19, "R"],
        [15, 18, "E"],
        [19, 19, "V"],
        [22, 17, "4"],
        [13, 16, "u"],
    ] as const) {
        painter.ball(x, y, 2.2, 2, [key, key, "c"]);
    }

    painter.rect(3, 11, 1, 20, "B");
    painter.rect(23, 11, 1, 20, "B");

    // Striped awning.
    for (let x = 0; x < 24; x++) {
        const key: PaletteKey = Math.floor(x / 4) % 2 === 0 ? "R" : "c";

        painter.line(x + 1, 11, x + 9, 4, key);
        painter.rect(x + 1, 11, 1, 3 - (x % 4 === 3 ? 1 : 0), key);
    }

    painter.outline("k");
    painter.shadow(19, 31, 15, 2.5);

    return [painter.grid];
}

export function signpost(): KeyGrid[] {
    const painter = new Painter(16, 26, MARGIN);

    painter.rect(7, 8, 2, 17, "B");

    for (const [y, from, tip] of [
        [6, 2, 14],
        [12, 14, 1],
    ] as const) {
        painter.rect(Math.min(from, tip) + (tip < from ? 3 : 0), y, 10, 4, "N");
        painter.polygon(
            [
                [tip + (tip > from ? -3 : 4), y],
                [tip + (tip > from ? 1 : 0), y + 2],
                [tip + (tip > from ? -3 : 4), y + 4],
            ],
            "N",
        );
        painter.rect(5, y + 2, 6, 1, "B");
    }

    painter.outline("k");
    painter.shadow(9, 24, 5, 1.5);

    return [painter.grid];
}

export function lantern(): KeyGrid[] {
    return Array.from({ length: 4 }, (_, frame) => {
        const painter = new Painter(14, 28);

        painter.rect(6, 10, 2, 16, "b");
        painter.rect(4, 25, 6, 2, "g");
        painter.rect(4, 4, 6, 6, "E");
        painter.rect(5, 5, 4, 4, "Y");
        painter.set(6, frame % 2 === 0 ? 6 : 7, "q");
        painter.rect(3, 2, 8, 2, "K");
        painter.rect(4, 10, 6, 1, "K");
        painter.outline("k");
        painter.shadow(8, 26, 5, 1.5);

        return painter.grid;
    });
}

export function cropPlot(): KeyGrid[] {
    return Array.from({ length: 4 }, (_, frame) => {
        const painter = new Painter(66, 40);
        const rng = createRng(77);

        painter.ellipse(33, 22, 31, 16, "B");
        painter.rect(5, 9, 56, 26, "B");

        // Rows of wheat, back to front, swaying in the wind.
        for (let row = 0; row < 5; row++) {
            const y = 12 + row * 6;

            painter.rect(6, y + 1, 54, 1, "b");

            for (let x = 7; x < 59; x += 3) {
                const sway = Math.round(Math.sin((frame / 4) * Math.PI * 2 + x * 0.25 + row) * 0.8);
                const height = rng.int(4, 6);
                const baseX = x + rng.int(0, 1);

                painter.line(baseX, y, baseX + sway, y - height + 2, "N");
                painter.rect(baseX + sway - 1, y - height, 2, 3, rng.chance(0.3) ? "4" : "E");
                painter.set(baseX + sway - 1, y - height, "Y");
            }
        }

        painter.outline("b");

        for (const x of [3, 61]) {
            painter.rect(x, 30, 2, 7, "n");
            painter.rect(x, 30, 2, 1, "s");
        }

        return painter.grid;
    });
}
