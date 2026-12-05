import { createRng } from "../../core/rng";
import type { PaletteKey } from "../../content/palette";
import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

// ───────────────────────── shared parts ─────────────────────────

/** Set while a building is painted from behind, where no way in is to be seen. */
let behind = false;

/** Set while a round building is painted a quarter turned, its way in round to the west. */
let aside = false;

/** Paints a round building with its door seen at a slant, on the western curve of its wall. */
export function fromAside(paint: () => KeyGrid[]): KeyGrid[] {
    aside = true;

    try {
        return paint();
    } finally {
        aside = false;
    }
}

/** A door on a curving wall, narrowed by the angle it is seen at. */
function slantDoor(painter: Painter, x: number, bottom: number, height: number) {
    painter.rect(x, bottom - height - 1, 7, height + 2, "k");
    painter.rect(x + 2, bottom - height, 4, height + 1, "B");
    painter.rect(x + 4, bottom - height, 1, height + 1, "b");
    painter.set(x + 5, bottom - Math.floor(height / 2), "Y");
    // A frame to catch the light. The path comes right up to the sill.
    painter.line(x + 7, bottom - height - 1, x + 7, bottom, "s");
}

/** Paints a building turned away from the viewer. */
export function fromBehind(paint: () => KeyGrid[]): KeyGrid[] {
    behind = true;

    try {
        return paint();
    } finally {
        behind = false;
    }
}

/*
 * Buildings face the viewer squarely and are seen from above and in front: a
 * straight front wall, and a deep roof that reaches back over the footprint.
 * Depth comes from the roof, its shading and the shadow under the eaves.
 */

/** Spare room around building canvases, for smoke, sails and outlines. */
const MARGIN = 3;

interface Colours {
    face: PaletteKey;
    line: PaletteKey;
    shade: PaletteKey;
}

const STONE: Colours = { face: "G", line: "g", shade: "g" };
const PLASTER: Colours = { face: "c", line: "s", shade: "s" };

export const TIMBER: Colours = { face: "n", line: "B", shade: "B" };
const BRICK: Colours = { face: "R", line: "r", shade: "r" };

interface RoofColours {
    dark: PaletteKey;
    mid: PaletteKey;
    light: PaletteKey;
}

export const TILES: RoofColours = { dark: "r", mid: "R", light: "t" };
const SLATE: RoofColours = { dark: "k", mid: "g", light: "G" };

/** A front wall with courses of stone, brick or boards, shaded towards the right. */
export function frontWall(
    painter: Painter,
    left: number,
    bottom: number,
    width: number,
    height: number,
    colours: Colours,
    course = 4,
) {
    painter.rect(left, bottom - height, width, height, colours.face);
    painter.rect(left + width - 3, bottom - height, 3, height, colours.shade);

    for (let rise = course; rise < height; rise += course) {
        painter.rect(left, bottom - rise, width, 1, colours.line);

        for (let x = (rise / course) % 2 === 0 ? 3 : 7; x < width - 1; x += 8) {
            painter.rect(left + x, bottom - rise, 1, course, colours.line);
        }
    }
}

/** An upright block seen from above and in front: its face and its top. */
function post(
    painter: Painter,
    left: number,
    bottom: number,
    width: number,
    height: number,
    colours: Colours,
    top: PaletteKey,
    cap = 3,
) {
    frontWall(painter, left, bottom, width, height, colours, 5);
    painter.rect(left, bottom - height - cap, width, cap, top);
    painter.rect(left, bottom - height, width, 1, colours.line);
}

/**
 * A roof whose ridge runs from side to side: a short shaded slope falling away at
 * the back and a long shingled slope coming down to the eaves in front.
 */
export function sideRidgeRoof(
    painter: Painter,
    left: number,
    eave: number,
    width: number,
    depth: number,
    colours: RoofColours,
) {
    const top = eave - depth;
    const ridge = top + Math.round(depth * 0.32);

    for (let y = top; y <= eave; y++) {
        const inset = y === top ? 1 : 0;

        for (let x = left + inset; x < left + width - inset; x++) {
            if (y < ridge) {
                painter.set(x, y, (y - top) % 3 === 2 ? colours.dark : colours.mid);
            } else {
                const row = Math.floor((y - ridge) / 4);
                const course = (y - ridge) % 4;
                const seam = (x + row * 3) % 6 === 0;

                painter.set(
                    x,
                    y,
                    course === 3 || seam ? colours.dark : course === 0 ? colours.light : colours.mid,
                );
            }
        }
    }

    painter.rect(left + 1, ridge - 1, width - 2, 2, colours.light);
    painter.rect(left + 1, ridge + 1, width - 2, 1, colours.dark);
    // Verge boards at both ends, and the shadow the eaves throw on the wall.
    painter.rect(left, top + 1, 2, depth, colours.dark);
    painter.rect(left + width - 2, top + 1, 2, depth, colours.dark);
    painter.rect(left, eave + 1, width, 1, "b");
    painter.rect(left + 2, eave + 2, width - 4, 1, "B");
}

/**
 * A roof whose ridge runs from front to back, with a gable facing the viewer:
 * a lit slope to the left of the ridge and a shaded one to the right.
 */
export function frontGableRoof(
    painter: Painter,
    left: number,
    eave: number,
    width: number,
    rise: number,
    depth: number,
    colours: RoofColours,
    gable: PaletteKey,
) {
    const middle = left + width / 2;
    const right = left + width;
    const peak = eave - rise;

    painter.polygon(
        [
            [left, eave],
            [middle, peak],
            [middle, peak - depth],
            [left, eave - depth],
        ],
        colours.light,
    );
    painter.polygon(
        [
            [middle, peak],
            [right, eave],
            [right, eave - depth],
            [middle, peak - depth],
        ],
        colours.mid,
    );

    for (let back = 4; back < depth; back += 4) {
        painter.line(left, eave - back, middle - 1, peak - back, colours.mid);
        painter.line(middle, peak - back, right - 1, eave - back, colours.dark);
    }

    painter.polygon(
        [
            [left + 2, eave],
            [middle, peak + 2],
            [right - 2, eave],
        ],
        gable,
    );
    painter.line(left, eave, middle, peak, colours.dark, 2);
    painter.line(middle, peak, right - 1, eave, colours.dark, 2);
    painter.line(middle, peak - depth, middle, peak, colours.light, 1);
}

/** A round wall seen from slightly above: lit on the left, shaded on the right. */
export function drum(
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

export function stoneBase(painter: Painter, x: number, y: number, width: number, height: number) {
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

export function litWindow(painter: Painter, x: number, y: number, width = 5, height = 5) {
    painter.rect(x - 1, y - 1, width + 2, height + 2, "b");
    painter.rect(x, y, width, height, "E");
    painter.rect(x, y, width, 2, "Y");
    painter.set(x + 1, y + 1, "q");
    painter.rect(x + Math.floor(width / 2), y, 1, height, "B");
    painter.rect(x - 1, y + height + 1, width + 2, 1, "n");
}

function door(painter: Painter, x: number, bottom: number, width = 7, height = 10) {
    if (behind) {
        return;
    }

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
    if (behind) {
        return;
    }

    painter.rect(x, y + 1, width, 2, "B");

    for (let i = 0; i < width; i++) {
        painter.set(x + i, y, i % 2 === 0 ? "v" : "V");

        if (i % 3 === 1) {
            painter.set(x + i, y - 1, i % 2 === 0 ? "7" : "t");
        }
    }
}

/** Adds drifting smoke puffs above a finished building, producing animation frames. */
export function withSmoke(base: KeyGrid, chimneyX: number, chimneyY: number, frames = 8): KeyGrid[] {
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

export function flame(painter: Painter, x: number, base: number, size: number, phase: number) {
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

    frontGableRoof(painter, 5, 38, 38, 22, 13, { dark: "B", mid: "n", light: "N" }, "s");

    if (!behind) {
        painter.polygon(
            [
                [24, 21],
                [31, 38],
                [17, 38],
            ],
            "b",
        );
        painter.polygon(
            [
                [24, 23],
                [20, 38],
                [17, 38],
            ],
            "c",
        );
        painter.ellipse(24, 35, 3, 2.5, "e");
    }

    for (let x = 14; x < 35; x += 4) {
        painter.rect(x, 32 - Math.max(0, 10 - Math.abs(x - 23)), 2, 2, "R");
    }

    painter.line(24, 16, 19, 9, "B", 2);
    painter.line(24, 16, 28, 9, "B", 2);
    painter.line(24, 5, 22, -1, "b");
    painter.line(24, 5, 27, -1, "b");
    painter.outline("k");
    painter.shadow(27, 38, 21, 3);

    return [painter.grid];
}

export function roundHut(): KeyGrid[] {
    const painter = new Painter(48, 44, MARGIN);

    // Turned, it stands on a narrower plot and is built to match.
    const radius = aside ? 12 : 15;

    drum(painter, 24, 34, radius, 13, ["B", "n", "N"]);

    for (let x = 24 - radius + 3; x < 24 + radius; x += 5) {
        painter.line(x, 25, x, 36, "B");
    }

    if (aside) {
        slantDoor(painter, 13, 37, 12);
    } else {
        door(painter, 17, 39, 8, 11);
    }

    cone(painter, 23, 21, radius + 6, 20, ["B", "n", "s"]);
    cone(painter, 23, 18, radius + 4, 17, ["n", "N", "s"]);
    painter.rect(22, -1, 2, 5, "B");
    painter.rect(26, 1, 1, 4, "b");
    painter.outline("k");
    painter.shadow(28, 39, radius + 4, 3.5);

    return [painter.grid];
}

export function cottage(): KeyGrid[] {
    const painter = new Painter(48, 56, MARGIN);

    frontWall(painter, 4, 52, 40, 17, PLASTER, 20);

    for (const x of [4, 15, 31, 42]) {
        painter.rect(x, 35, 2, 17, "B");
    }

    stoneBase(painter, 4, 49, 40, 3);
    door(painter, 20, 51, 8, 12);
    litWindow(painter, 8, 39, 5, 5);
    litWindow(painter, 35, 39, 5, 5);
    flowerBox(painter, 7, 46, 7);
    flowerBox(painter, 34, 46, 7);
    sideRidgeRoof(painter, 2, 35, 44, 25, TILES);
    post(painter, 31, 18, 7, 9, STONE, "w");
    painter.ball(15, 27, 3.2, 3.2, ["b", "B", "n"]);
    painter.ellipse(15, 27, 1.7, 1.7, "Y");
    painter.outline("k");
    painter.ball(3, 50, 3, 3, ["F", "v", "V"]);
    painter.shadow(26, 52, 23, 3);

    return withSmoke(painter.grid, 34, 5);
}

export function smithy(): KeyGrid[] {
    const base = new Painter(64, 56, MARGIN);

    frontWall(base, 19, 52, 41, 18, TIMBER);
    base.rect(24, 38, 23, 14, "b");
    base.rect(28, 46, 10, 2, "G");
    base.rect(30, 48, 6, 4, "g");
    base.rect(27, 45, 4, 1, "w");
    base.ellipse(43, 50, 2.5, 2, "e");
    litWindow(base, 51, 40, 5, 5);
    base.rect(23, 35, 2, 17, "B");
    base.rect(46, 35, 2, 17, "B");
    sideRidgeRoof(base, 17, 34, 45, 23, SLATE);

    // The great forge chimney stands to the left, in front of the roof.
    post(base, 3, 52, 15, 36, STONE, "w", 4);
    base.rect(2, 13, 17, 3, "w");
    base.ellipse(10.5, 44, 4.5, 6, "b");
    base.ellipse(10.5, 46, 3.5, 3.5, "e");
    base.ellipse(10.5, 47, 2, 2, "Y");
    base.outline("k");
    base.shadow(36, 53, 28, 3);

    return withSmoke(base.grid, 10, 9);
}

export function temple(): KeyGrid[] {
    const painter = new Painter(64, 62, MARGIN);

    // Steps: each tier shows its riser and the tread above it.
    for (const [left, bottom, width] of [
        [2, 60, 60],
        [5, 55, 54],
    ] as const) {
        painter.rect(left, bottom - 3, width, 3, "G");
        painter.rect(left, bottom - 5, width, 2, "w");
    }

    painter.rect(9, 33, 46, 17, "K");

    if (!behind) {
        painter.rect(27, 37, 10, 13, "b");
        painter.ellipse(32, 45, 3.6, 4, "E");
        painter.ellipse(32, 47, 1.8, 2, "q");
    }

    for (const x of [9, 18, 41, 50]) {
        painter.rect(x, 33, 5, 17, "W");
        painter.rect(x + 3, 33, 2, 17, "w");
        painter.rect(x - 1, 33, 7, 2, "c");
        painter.rect(x - 1, 48, 7, 2, "c");
    }

    painter.rect(6, 28, 52, 5, "c");
    painter.rect(6, 32, 52, 1, "s");
    frontGableRoof(painter, 5, 28, 54, 14, 13, TILES, "c");
    painter.ball(32, 22, 3.4, 3.4, ["e", "E", "Y", "q"]);
    painter.rect(31, -1, 3, 4, "Y");
    painter.outline("k");
    painter.ball(3, 52, 3, 5, ["f", "F", "v"]);
    painter.ball(61, 52, 3, 5, ["f", "F", "v"]);
    painter.shadow(35, 60, 30, 3);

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
            [7, 35],
            [41, 35],
            [13, 27],
            [35, 27],
        ] as const) {
            post(painter, x - 2, y + 3, 5, 12, STONE, "w", 2);
            painter.set(x, y - 5, frame < 4 ? "M" : "m");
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

        painter.shadow(27, 43, 20, 4);

        return painter.grid;
    });
}

export function windmill(): KeyGrid[] {
    return Array.from({ length: 8 }, (_, frame) => {
        const painter = new Painter(64, 70, MARGIN);

        drum(painter, 32, 62, 15, 31, ["N", "s", "c"], 0.35);
        drum(painter, 32, 62, 15, 5, ["g", "G", "w"], 0.05);

        if (aside) {
            slantDoor(painter, 18, 64, 13);
        } else {
            door(painter, 26, 66, 8, 11);
        }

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
    const painter = new Painter(80, 62, MARGIN);

    frontWall(painter, 4, 58, 72, 21, BRICK, 3);

    // A broad flat roof seen from above, with a parapet and long skylights.
    painter.rect(4, 14, 72, 23, "g");
    painter.rect(6, 16, 68, 19, "G");

    for (const x of [28, 44, 60]) {
        painter.rect(x, 19, 10, 13, "K");
        painter.rect(x + 1, 20, 8, 11, "O");
        painter.line(x + 2, 28, x + 7, 21, "U");
        painter.rect(x + 1, 25, 8, 1, "K");
    }

    painter.rect(3, 12, 74, 2, "t");
    painter.rect(3, 36, 74, 2, "t");
    painter.rect(3, 38, 74, 1, "b");
    painter.rect(3, 12, 2, 26, "R");
    painter.rect(75, 12, 2, 26, "r");

    for (const x of [8, 18]) {
        post(painter, x, 27, 7, 23, BRICK, "g", 2);
        painter.rect(x - 1, 4, 9, 3, "g");
    }

    stoneBase(painter, 4, 54, 72, 4);
    litWindow(painter, 11, 43, 8, 8);
    litWindow(painter, 24, 43, 8, 8);
    litWindow(painter, 52, 43, 8, 8);
    litWindow(painter, 65, 43, 8, 8);
    door(painter, 36, 57, 11, 15);
    painter.outline("k");
    painter.shadow(43, 58, 38, 3);

    return withSmoke(painter.grid, 11, 4);
}

export function well(): KeyGrid[] {
    const painter = new Painter(32, 38, MARGIN);

    painter.rect(7, 12, 2, 19, "B");
    painter.rect(23, 12, 2, 19, "b");
    drum(painter, 16, 29, 11, 6, ["g", "G", "w"]);
    painter.ellipse(16, 23, 11.5, 4.4, "w");
    painter.ellipse(16, 23, 8.5, 2.8, "o");
    painter.line(16, 12, 16, 21, "s");
    painter.rect(14, 19, 5, 4, "n");
    frontGableRoof(painter, 3, 14, 26, 7, 7, TILES, "B");
    painter.outline("k");
    painter.shadow(19, 33, 13, 3);

    return [painter.grid];
}

export function woodpile(): KeyGrid[] {
    const painter = new Painter(32, 28, MARGIN);

    for (const [x, y] of [
        [8, 22],
        [16, 22],
        [24, 22],
        [12, 17],
        [20, 17],
        [16, 12],
    ] as const) {
        // The length of each log runs straight back from the cut end.
        painter.rect(x - 4, y - 7, 8, 7, "B");
        painter.rect(x - 4, y - 7, 3, 7, "n");
        painter.rect(x - 4, y - 7, 8, 1, "N");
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

    painter.rect(4, 9, 1, 20, "b");
    painter.rect(27, 9, 1, 20, "b");
    frontWall(painter, 4, 31, 24, 8, TIMBER, 4);
    painter.rect(3, 18, 26, 5, "s");
    painter.rect(3, 22, 26, 1, "n");

    for (const [x, key] of [
        [8, "R"],
        [12, "R"],
        [17, "E"],
        [21, "V"],
        [25, "u"],
    ] as const) {
        painter.ball(x, 19, 2.2, 2, [key, key, "c"]);
    }

    painter.rect(2, 22, 1, 9, "B");
    painter.rect(29, 22, 1, 9, "B");

    // A striped awning, seen from above, with a scalloped front edge.
    for (let x = 0; x < 28; x++) {
        const red = Math.floor(x / 4) % 2 === 0;

        painter.rect(2 + x, 3, 1, 7, red ? "R" : "c");
        painter.rect(2 + x, 3, 1, 2, red ? "r" : "s");
        painter.rect(2 + x, 10, 1, x % 4 === 0 || x % 4 === 3 ? 1 : 2, red ? "r" : "s");
    }

    painter.outline("k");
    painter.shadow(18, 31, 15, 2.5);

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

export function storehouse(): KeyGrid[] {
    const painter = new Painter(48, 52, MARGIN);

    frontWall(painter, 4, 48, 40, 16, TIMBER, 4);

    for (const x of [4, 14, 32, 42]) {
        painter.rect(x, 32, 2, 16, "b");
    }

    // Wide open doors, with goods stacked inside.
    if (!behind) {
        painter.rect(16, 36, 16, 12, "k");
        painter.rect(14, 36, 2, 12, "N");
        painter.rect(32, 36, 2, 12, "N");
        painter.ball(20, 45, 3.5, 3, ["b", "B", "n"]);
        painter.ball(27, 45, 3.5, 3, ["n", "N", "s"]);
        painter.rect(21, 39, 6, 4, "N");
        painter.rect(21, 41, 6, 1, "B");
    }

    frontGableRoof(painter, 2, 32, 44, 13, 17, { dark: "b", mid: "B", light: "n" }, "N");
    painter.rect(21, 23, 7, 6, "b");
    painter.rect(22, 24, 5, 4, "E");
    painter.outline("k");
    painter.shadow(27, 48, 23, 3);

    return [painter.grid];
}

/** A small standing stone under a roof, with an offering flame. */
export function shrine(): KeyGrid[] {
    return Array.from({ length: 4 }, (_, frame) => {
        const painter = new Painter(32, 36, MARGIN);

        painter.rect(4, 30, 24, 3, "G");
        painter.rect(5, 28, 22, 2, "w");
        painter.rect(6, 12, 2, 18, "B");
        painter.rect(24, 12, 2, 18, "b");
        painter.ball(16, 21, 6, 9, ["g", "G", "G", "w"]);
        painter.rect(15, 16, 2, 5, "P");
        painter.rect(13, 18, 6, 1, "P");
        painter.set(16, 18, frame < 2 ? "M" : "m");
        painter.rect(13, 27, 6, 2, "n");
        painter.rect(15, 25, 2, 2, "E");
        painter.set(15, frame % 2 === 0 ? 24 : 23, "Y");
        frontGableRoof(painter, 3, 12, 26, 7, 6, TILES, "B");
        painter.outline("k");
        painter.shadow(18, 32, 14, 3);

        return painter.grid;
    });
}

/** A carved post with a watching face, ringed with stones and offerings. */
export function totem(): KeyGrid[] {
    return Array.from({ length: 4 }, (_, frame) => {
        const painter = new Painter(32, 44, MARGIN);

        painter.rect(12, 8, 8, 31, "B");
        painter.rect(12, 8, 3, 31, "n");
        // Wings, then three carved faces down the post.
        painter.polygon(
            [
                [12, 14],
                [3, 9],
                [4, 16],
                [12, 19],
            ],
            "R",
        );
        painter.polygon(
            [
                [20, 14],
                [29, 9],
                [28, 16],
                [20, 19],
            ],
            "r",
        );
        painter.rect(11, 6, 10, 4, "N");
        painter.rect(13, 3, 6, 3, "n");

        for (const [y, key] of [
            [12, "c"],
            [22, "E"],
            [31, "c"],
        ] as const) {
            painter.rect(12, y, 8, 7, "N");
            painter.set(13, y + 2, "k");
            painter.set(18, y + 2, "k");
            painter.set(13, y + 1, key);
            painter.set(18, y + 1, key);
            painter.rect(14, y + 4, 4, 2, "b");
            painter.rect(12, y + 6, 8, 1, "b");
        }

        painter.set(13, 13, frame < 2 ? "Y" : "E");
        painter.set(18, 13, frame < 2 ? "Y" : "E");

        for (const [x, y] of [
            [8, 39],
            [13, 41],
            [19, 41],
            [24, 39],
        ] as const) {
            painter.ball(x, y, 3, 2.2, ["g", "G", "w"]);
        }

        painter.outline("k");
        painter.shadow(18, 40, 13, 3);

        return painter.grid;
    });
}

/** A grain store raised on stones, clear of damp and mice. */
export function granary(): KeyGrid[] {
    const painter = new Painter(48, 50, MARGIN);

    for (const x of [8, 22, 36]) {
        painter.rect(x + 1, 40, 3, 7, "B");
        painter.ball(x + 2, 46, 4, 2.4, ["g", "G", "w"]);
    }

    frontWall(painter, 5, 41, 38, 15, { face: "N", line: "n", shade: "n" }, 3);

    for (const x of [5, 15, 31, 41]) {
        painter.rect(x, 26, 2, 15, "B");
    }

    painter.rect(4, 39, 40, 3, "b");
    door(painter, 20, 39, 8, 10);
    frontGableRoof(painter, 2, 26, 44, 10, 16, { dark: "n", mid: "N", light: "s" }, "n");
    painter.rect(21, 18, 6, 4, "b");
    painter.rect(22, 19, 4, 2, "Y");
    painter.outline("k");
    painter.shadow(27, 48, 22, 2.5);

    return [painter.grid];
}

// ───────────────────────── seen from the side ─────────────────────────

/*
 * A quarter turn swings the ridge of a roof across. A building whose gable faced
 * us now shows the long slope of its roof; one whose long slope faced us now
 * shows a gable end. The way in is at the western end, under a small awning.
 */

interface Side {
    /** Which the turned building shows. */
    shows: "slope" | "gable";
    wall: Colours;
    roof: RoofColours;
    gable: PaletteKey;
    /** Height of the wall under the eaves. */
    height: number;
    /** What marks the building out, drawn over its near wall. */
    extra?: (painter: Painter, width: number, bottom: number, eave: number) => void;
}

export const THATCH: RoofColours = { dark: "n", mid: "N", light: "s" };
const DARK_THATCH: RoofColours = { dark: "b", mid: "B", light: "n" };

const SIDES: Record<string, Side> = {
    storehouse: {
        shows: "slope",
        wall: TIMBER,
        roof: DARK_THATCH,
        gable: "N",
        height: 15,
        extra: (painter, width, bottom) => {
            for (const x of [3, width / 2 - 1, width - 5]) {
                painter.rect(x, bottom - 15, 2, 15, "b");
            }

            litWindow(painter, width / 2 + 5, bottom - 11, 5, 4);
        },
    },
    temple: {
        shows: "slope",
        wall: { face: "K", line: "g", shade: "g" },
        roof: TILES,
        gable: "c",
        height: 17,
        extra: (painter, width, bottom) => {
            painter.rect(0, bottom - 3, width, 3, "G");
            painter.rect(0, bottom - 4, width, 1, "w");

            for (let x = 3; x < width - 6; x += (width - 11) / 2) {
                painter.rect(x, bottom - 16, 5, 13, "W");
                painter.rect(x + 3, bottom - 16, 2, 13, "w");
                painter.rect(x - 1, bottom - 16, 7, 2, "c");
            }

            painter.rect(1, bottom - 20, width - 2, 4, "c");
        },
    },
    granary: {
        shows: "slope",
        wall: { face: "N", line: "n", shade: "n" },
        roof: THATCH,
        gable: "n",
        height: 18,
        extra: (painter, width, bottom) => {
            painter.rect(2, bottom - 5, width - 4, 3, "b");

            for (const x of [4, width - 9]) {
                painter.rect(x + 1, bottom - 3, 3, 3, "B");
                painter.ball(x + 2, bottom, 4, 2.4, ["g", "G", "w"]);
            }

            litWindow(painter, width / 2 - 3, bottom - 14, 5, 4);
        },
    },
    cottage: {
        shows: "gable",
        wall: PLASTER,
        roof: TILES,
        gable: "c",
        height: 17,
        extra: (painter, width, bottom) => {
            for (const x of [3, width - 5]) {
                painter.rect(x, bottom - 17, 2, 17, "B");
            }

            litWindow(painter, width / 2 - 3, bottom - 12, 6, 6);
            flowerBox(painter, width / 2 - 4, bottom - 4, 8);
            stoneBase(painter, 3, bottom - 3, width - 6, 3);
            post(painter, width - 11, bottom - 34, 6, 8, STONE, "w");
        },
    },
    smithy: {
        shows: "gable",
        wall: TIMBER,
        roof: SLATE,
        gable: "n",
        height: 18,
        extra: (painter, width, bottom) => {
            // The forge opens in the end wall, under its great chimney.
            painter.rect(7, bottom - 12, 11, 12, "b");
            painter.ellipse(12.5, bottom - 3, 4, 3, "e");
            painter.ellipse(12.5, bottom - 2, 2, 1.8, "Y");
            post(painter, width - 11, bottom, 9, 36, STONE, "w", 4);
        },
    },
};

/**
 * A way in through a western wall, which can only be seen edge on: the dark of
 * the opening at the corner, an awning reaching out over it and a step below.
 */
export function awning(painter: Painter, roof: RoofColours, left: number, foot: number) {
    // The doorway, seen edge on. It has no step: the path runs straight in.
    painter.rect(left, foot - 10, 3, 11, "b");
    painter.rect(left, foot - 10, 1, 11, "k");
    painter.rect(left + 3, foot - 10, 1, 11, "N");
    painter.polygon(
        [
            [left - 7, foot - 10],
            [left + 4, foot - 16],
            [left + 4, foot - 12],
            [left - 7, foot - 7],
        ],
        roof.mid,
    );
    painter.line(left - 7, foot - 11, left + 4, foot - 17, roof.light);
    painter.line(left - 7, foot - 7, left + 3, foot - 12, roof.dark);
    painter.rect(left - 6, foot - 7, 1, 7, "B");
}

/** A building turned side on, its way in to the west: `tiles` wide and `deep` back to front. */
export function sideOn(id: string, tiles: number, deep: number): KeyGrid[] {
    if (id === "hide-tent") {
        return tentSide(tiles);
    }

    const side = SIDES[id]!;
    const width = tiles * 16;
    const height = deep * 16 + 34;
    const painter = new Painter(width, height, 10);
    const bottom = height - 4;
    const eave = bottom - side.height;

    frontWall(painter, 2, bottom, width - 4, side.height, side.wall, 4);

    if (side.shows === "slope") {
        const depth = deep * 16 - side.height + 8;

        sideRidgeRoof(painter, -1, eave, width + 2, depth, side.roof);
        // The end of the roof shows its thickness along both sides.
        painter.line(-2, eave - depth + 2, -2, eave, side.roof.light);
        painter.line(width + 1, eave - depth + 2, width + 1, eave, side.roof.dark);
    } else {
        const rise = Math.min(14, Math.round(width * 0.34));

        const depth = Math.max(14, deep * 16 - side.height - 6);

        frontGableRoof(painter, 0, eave, width, rise, depth, side.roof, side.gable);
    }

    side.extra?.(painter, width, bottom, eave);
    awning(painter, side.roof, 2, bottom - 1);
    painter.outline("k");
    painter.shadow(width / 2 + 4, bottom + 1, width / 2 + 3, 3);

    return [painter.grid];
}

/**
 * A hide tent from the side: one long skin falling from a ridge pole, the poles
 * crossing at both ends and the flap drawn back at the western one.
 */
function tentSide(tiles: number): KeyGrid[] {
    const width = tiles * 16;
    const painter = new Painter(width, 44, 10);
    const bottom = 40;
    const ridge = 14;

    painter.polygon(
        [
            [0, bottom],
            [7, ridge],
            [width - 7, ridge],
            [width, bottom],
        ],
        "N",
    );
    // The far slope just shows over the ridge, and the ends turn away from the light.
    painter.polygon(
        [
            [7, ridge],
            [10, ridge - 4],
            [width - 10, ridge - 4],
            [width - 7, ridge],
        ],
        "n",
    );
    painter.polygon(
        [
            [width - 7, ridge],
            [width, bottom],
            [width - 9, bottom],
        ],
        "n",
    );

    // Where one hide is stitched to the next.
    for (let x = 15; x < width - 9; x += 11) {
        painter.line(x, ridge + 1, x + Math.round((x - width / 2) / 8), bottom - 1, "n");

        for (let y = ridge + 4; y < bottom - 2; y += 5) {
            painter.set(x + Math.round(((x - width / 2) / 8) * ((y - ridge) / 26)) + 1, y, "s");
        }
    }

    for (let x = 12; x < width - 10; x += 5) {
        painter.rect(x, bottom - 8 + (x % 10 === 2 ? 0 : 2), 2, 2, "R");
    }

    painter.rect(2, bottom - 3, width - 4, 1, "s");
    painter.line(5, ridge, width - 6, ridge, "B", 2);

    for (const [x, lean] of [
        [8, 1],
        [width - 9, -1],
    ] as const) {
        painter.line(x, ridge, x - 4 * lean, ridge - 8, "b");
        painter.line(x, ridge - 1, x + 3 * lean, ridge - 8, "b");
    }

    // The flap, seen edge on.
    painter.polygon(
        [
            [5, ridge + 8],
            [8, bottom],
            [0, bottom],
        ],
        "b",
    );
    painter.polygon(
        [
            [5, ridge + 8],
            [-5, bottom],
            [0, bottom],
        ],
        "c",
    );
    painter.line(5, ridge + 8, -5, bottom, "s");
    painter.outline("k");
    painter.shadow(width / 2 + 4, bottom + 1, width / 2 + 3, 3);

    return [painter.grid];
}

/**
 * The workshop end on: its flat roof reaching far back, the skylights and the
 * chimneys on it, and two windows left in the short wall.
 */
export function workshopSide(): KeyGrid[] {
    const painter = new Painter(44, 80, MARGIN);
    const bottom = 76;
    const eave = bottom - 21;
    const top = eave - 32;

    frontWall(painter, 8, bottom, 28, 21, BRICK, 3);
    painter.rect(8, top, 28, 34, "g");
    painter.rect(10, top + 2, 24, 30, "G");

    for (const x of [11, 23]) {
        painter.rect(x, top + 14, 10, 16, "K");
        painter.rect(x + 1, top + 15, 8, 14, "O");
        painter.line(x + 2, top + 24, x + 7, top + 17, "U");
        painter.rect(x + 1, top + 21, 8, 1, "K");
    }

    painter.rect(7, top - 2, 30, 2, "t");
    painter.rect(7, eave - 1, 30, 2, "t");
    painter.rect(7, eave + 1, 30, 1, "b");
    painter.rect(7, top - 2, 2, 34, "R");
    painter.rect(35, top - 2, 2, 34, "r");

    for (const x of [12, 22]) {
        post(painter, x, top + 10, 7, 17, BRICK, "g", 2);
        painter.rect(x - 1, top - 10, 9, 3, "g");
    }

    stoneBase(painter, 8, bottom - 4, 28, 4);
    litWindow(painter, 18, bottom - 14, 6, 7);
    litWindow(painter, 28, bottom - 14, 6, 7);
    awning(painter, SLATE, 8, bottom - 1);
    painter.outline("k");
    painter.shadow(25, bottom, 17, 3);

    return withSmoke(painter.grid, 15, top - 11);
}

/** The shrine turned, small enough for its single tile of width. */
export function shrineSide(): KeyGrid[] {
    return Array.from({ length: 4 }, (_, frame) => {
        const painter = new Painter(24, 36, MARGIN);

        painter.rect(4, 30, 16, 3, "G");
        painter.rect(5, 28, 14, 2, "w");
        painter.ball(14, 21, 4, 8, ["g", "G", "G", "w"]);
        painter.rect(14, 17, 1, 5, "P");
        painter.set(14, 19, frame < 2 ? "M" : "m");
        painter.rect(5, 12, 2, 18, "B");
        painter.rect(17, 12, 2, 18, "b");
        painter.rect(8, 27, 4, 2, "n");
        painter.rect(9, 25, 2, 2, "E");
        painter.set(9, frame % 2 === 0 ? 24 : 23, "Y");
        sideRidgeRoof(painter, 2, 13, 20, 11, TILES);
        painter.outline("k");
        painter.shadow(14, 32, 10, 3);

        return painter.grid;
    });
}

/** The posts and beams around a building that is going up, sized to its footprint. */
export function scaffold(tiles: number): KeyGrid {
    const width = tiles * 16;
    const painter = new Painter(width, 30, MARGIN);
    const posts = Math.max(2, Math.round(tiles * 0.8) + 1);

    for (let i = 0; i < posts; i++) {
        const x = 1 + (i * (width - 4)) / (posts - 1);

        painter.rect(x, 4, 2, 24, "n");
        painter.rect(x, 4, 1, 24, "N");
    }

    painter.rect(1, 8, width - 2, 2, "N");
    painter.rect(1, 18, width - 2, 2, "B");

    for (let i = 0; i < posts - 1; i++) {
        const from = 2 + (i * (width - 4)) / (posts - 1);
        const to = 2 + ((i + 1) * (width - 4)) / (posts - 1);

        painter.line(from, 18, to, 9, "B");
    }

    painter.outline("k");

    return painter.grid;
}

/** How far along a wheat plot is. */
export type CropStage = "sown" | "growing" | "ripe";

/** How a field lies: furrows across with the stakes to the front or back, or furrows running away. */
export type FieldLie = "s" | "n" | "w";

/** The tilled earth of a field and the measure of its furrows. */
export function tilled(lie: FieldLie, margin = 0) {
    const turned = lie === "w";
    const [width, height] = turned ? [34, 72] : [66, 40];
    const painter = new Painter(width, height, margin);

    painter.ellipse(width / 2, height / 2 + 2, width / 2 - 2, height / 2 - 4, "B");
    painter.rect(5, 9, width - 10, height - 14, "B");

    return {
        painter,
        /** How long each furrow is. */
        length: turned ? height - 18 : width - 12,
        /** A line along a furrow, `across` of the way over the field and `off` pixels aside. */
        furrow(across: number, off: number, key: "b" | "n") {
            if (turned) {
                painter.rect(Math.round(8 + across * 18) + off, 10, 1, height - 18, key);
            } else {
                painter.rect(6, Math.round(12 + across * 24) + off, width - 12, 1, key);
            }
        },
        /** Where a plant stands that is `along` pixels down the furrow lying `across` the field. */
        spot(across: number, along: number): [number, number] {
            return turned
                ? [Math.round(8 + across * 18), 11 + along]
                : [6 + along, Math.round(12 + across * 24)];
        },
        /** Closes the picture off with its edge and the two corner stakes. */
        finish() {
            painter.outline("b");

            for (const x of [3, width - 5]) {
                const y = lie === "n" ? 6 : height - 10;

                painter.rect(x, y, 2, 7, "n");
                painter.rect(x, y, 2, 1, "s");
            }

            return painter.grid;
        },
    };
}

export function cropStage(stage: CropStage, lie: FieldLie = "s"): KeyGrid[] {
    if (stage === "ripe") {
        return cropPlot(lie);
    }

    return Array.from({ length: 4 }, (_, frame) => {
        const field = tilled(lie);
        const { painter } = field;
        const rng = createRng(77);

        for (let row = 0; row < 5; row++) {
            const across = row / 4;

            field.furrow(across, 1, "b");
            field.furrow(across, -1, "n");

            for (let along = 2; along < field.length - 1; along += 4) {
                const [x, y] = field.spot(across, along + rng.int(0, 1));

                if (stage === "growing") {
                    const sway = Math.round(
                        Math.sin((frame / 4) * Math.PI * 2 + (along + 6) * 0.25 + row) * 0.6,
                    );

                    painter.line(x, y, x + sway, y - 3, "V");
                    painter.set(x + sway - 1, y - 2, "v");
                    painter.set(x + sway + 1, y - 3, "y");
                } else if (rng.chance(0.6)) {
                    painter.set(x, y, "y");
                }
            }
        }

        return field.finish();
    });
}

export function cropPlot(lie: FieldLie = "s"): KeyGrid[] {
    return Array.from({ length: 4 }, (_, frame) => {
        const field = tilled(lie);
        const { painter } = field;
        const rng = createRng(77);

        // Rows of wheat, back to front, swaying in the wind. Turned, each furrow runs away from us.
        const rows = Array.from({ length: 5 }, (_, row) => row);
        const stalks: [number, number, number][] = rows.flatMap((row) =>
            Array.from({ length: Math.ceil((field.length - 2) / 3) }, (_, i): [number, number, number] => [
                ...field.spot(row / 4, 1 + i * 3),
                row,
            ]),
        );

        for (const row of rows) {
            field.furrow(row / 4, 1, "b");
        }

        // The further stalks are drawn first, so that nearer ones stand before them.
        for (const [at, y, row] of stalks.sort((a, b) => a[1] - b[1])) {
            const sway = Math.round(Math.sin((frame / 4) * Math.PI * 2 + at * 0.25 + row) * 0.8);
            const height = rng.int(4, 6);
            const x = at + rng.int(0, 1);

            painter.line(x, y, x + sway, y - height + 2, "N");
            painter.rect(x + sway - 1, y - height, 2, 3, rng.chance(0.3) ? "4" : "E");
            painter.set(x + sway - 1, y - height, "Y");
        }

        return field.finish();
    });
}
