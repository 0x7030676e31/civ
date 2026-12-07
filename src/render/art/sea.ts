import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

const WATER = 30;
const WIDTH = 76;

/** What is under the water fades: dithered for a few rows below the line, then gone, so there is no hard edge. */
function clipBelow(painter: Painter, line: number) {
    const { grid } = painter;
    const margin = (grid.width - WIDTH) / 2;

    for (let y = 0; y < grid.height; y++) {
        const depth = y - margin - line;

        if (depth <= 0) {
            continue;
        }

        for (let x = 0; x < grid.width; x++) {
            const keep = depth <= 2 && (x + y) % (depth + 1) === 0;

            if (!keep) {
                grid.pixels[y * grid.width + x] = 0;
            }
        }
    }
}

/** A point along the whale's arched back, from the tail (0) to the snout (1). */
function along(t: number, arch: number, dive: number, sink = 0): { x: number; y: number; radius: number } {
    const x = 10 + t * 52;
    // The back rises out of the water and comes down again; a dive lifts the tail end first.
    const hump = Math.sin(Math.min(1, t * 1.05) * Math.PI) * arch;
    const tail = (1 - t) ** 2 * dive;
    const radius = t < 0.3 ? 2.2 + t * 10 : t < 0.75 ? 5.2 + (t - 0.3) * 6.2 : 8 - (t - 0.75) * 6;

    return { x, y: WATER - hump - tail + 2 + sink * (0.4 + 0.6 * t), radius };
}

/** The whole whale, drawn as a body of balls along an arch, with its head, eye, jaw, flipper and grooves. */
function whale(painter: Painter, arch: number, dive: number, sink = 0) {
    const steps = 40;

    // The body, light from above.
    for (let i = 0; i <= steps; i++) {
        const point = along(i / steps, arch, dive, sink);

        painter.ball(point.x, point.y, point.radius, point.radius * 0.92, ["o", "o", "O", "O"]);
    }

    // The pale underside and its grooves, following the curve of the belly.
    for (let i = 8; i <= steps; i++) {
        const point = along(i / steps, arch, dive, sink);

        if (i / steps > 0.42) {
            painter.set(point.x, point.y + point.radius * 0.55, "i");
            painter.set(point.x, point.y + point.radius * 0.8, "u");

            if (i % 3 === 0) {
                painter.set(point.x, point.y + point.radius * 0.3, "u");
            }
        }
    }

    const head = along(1, arch, dive, sink);
    const neck = along(0.82, arch, dive, sink);

    // The jaw, a long line back from the snout to under the eye.
    painter.line(head.x - 1, head.y + 2.5, neck.x - 2, neck.y + 3.2, "k");
    painter.set(neck.x + 2, neck.y - 1.6, "k");
    painter.set(neck.x + 3, neck.y - 1.6, "k");
    // The flipper, long, trailing back and down.
    const flank = along(0.7, arch, dive, sink);

    painter.polygon(
        [
            [flank.x + 2, flank.y + flank.radius * 0.7],
            [flank.x - 7, flank.y + flank.radius + 5],
            [flank.x - 9, flank.y + flank.radius + 4],
            [flank.x - 3, flank.y + flank.radius * 0.5],
        ],
        "O",
    );
    // A dorsal knob, scars, and barnacles on the head and back.
    const back = along(0.34, arch, dive, sink);

    painter.polygon(
        [
            [back.x - 2, back.y - back.radius + 1],
            [back.x, back.y - back.radius - 3],
            [back.x + 3, back.y - back.radius + 1],
        ],
        "o",
    );

    for (const t of [0.52, 0.64, 0.9, 0.97]) {
        const point = along(t, arch, dive, sink);

        painter.set(point.x, point.y - point.radius * 0.7, "w");
    }

    // The flukes at the end of the tail, two broad lobes that lift as it dives.
    const root = along(0, arch, dive, sink);
    const spread = 6 + dive * 0.15;

    painter.polygon(
        [
            [root.x + 1, root.y],
            [root.x - 3, root.y - 5 - dive * 0.2],
            [root.x - spread, root.y - 3 - dive * 0.15],
            [root.x - 3, root.y + 0.5],
            [root.x - spread, root.y + 4 + dive * 0.1],
            [root.x - 3, root.y + 5],
        ],
        "o",
    );
    painter.line(root.x - 1, root.y, root.x - spread + 1, root.y - 2, "O");
}

/** A spout of water, by how far through the blow it is (0 to 1): a thin column that opens into a crown of spray and falls as drops. */
function spout(painter: Painter, progress: number, at: { x: number; y: number; radius: number }) {
    if (progress <= 0 || progress >= 1) {
        return;
    }

    const height = Math.round(18 * Math.sin(progress * Math.PI) ** 0.8);
    const x = at.x - 8;
    const base = at.y - at.radius;

    for (let y = 0; y < height; y++) {
        painter.set(x, base - y, y > height - 3 ? "i" : "W");

        if (y < height - 4 && y % 2 === 0) {
            painter.set(x + 1, base - y, "i");
        }
    }

    // The crown: arms of spray bending outwards, with drops falling from them.
    const crown = Math.min(5, Math.floor(height / 3));

    for (let k = 1; k <= crown; k++) {
        painter.set(x - k, base - height + 1 + Math.floor(k * 0.6), "W");
        painter.set(x + k, base - height + 1 + Math.floor(k * 0.6), "W");
        painter.set(x - k - 1, base - height + 2 + k, "i");
        painter.set(x + k + 1, base - height + 2 + k, "i");
    }

    if (progress > 0.5) {
        for (const dx of [-6, -4, 4, 6]) {
            painter.set(x + dx, base - height + 4 + Math.abs(dx) + Math.floor((progress - 0.5) * 8), "i");
        }
    }
}

/** Foam along the waterline where the body goes in, and spray thrown up where the head and the tail break the surface. */
function foam(painter: Painter, ends: { x: number }[], size: number) {
    for (let x = 10; x < 66; x += 2) {
        const wave = Math.sin(x / 3 + size) > 0 ? 0 : 1;

        painter.set(x, WATER + 2 + wave, x % 4 === 0 ? "W" : "i");
        painter.set(x + 1, WATER + 3 + wave, "i");
    }

    for (const { x } of ends) {
        painter.ellipse(x, WATER + 3, 6 + size, 2, "i");
        painter.ellipse(x, WATER + 3, 4 + size * 0.6, 1, "W");

        // Drops thrown up and falling back.
        for (const [dx, dy] of [
            [-4, 2],
            [-2, 5],
            [2, 4],
            [4, 2],
            [0, 7],
        ] as const) {
            painter.set(x + dx - size, WATER - dy + 1, "W");
        }
    }
}

/**
 * The shape of a creature under the water, seen from above or the side and swimming to the right: a
 * body whose spine bends in a wave that runs from the head to the tail, with a darker core and a lighter
 * rim so that it fades into the water instead of ending in an edge.
 */
function undersea(
    painter: Painter,
    spec: { length: number; half: number; sway: number; fork: number; waves: number },
    phase: number,
    left: number,
    middle: number,
) {
    const { length, half, sway, fork, waves } = spec;
    const centre = (u: number) => middle + sway * (1 - u) ** 1.3 * Math.sin(u * waves * Math.PI * 2 - phase);

    for (let column = 0; column <= length; column++) {
        const u = column / length;
        const width =
            u < 0.78
                ? half * (0.22 + 0.78 * Math.sin((u / 0.78) * Math.PI * 0.5) ** 1.1)
                : half * Math.sqrt(Math.max(0, 1 - ((u - 0.78) / 0.22) ** 2));
        const y = centre(u);

        for (let dy = -Math.ceil(width); dy <= Math.ceil(width); dy++) {
            if (Math.abs(dy) <= width) {
                painter.set(left + column, y + dy, Math.abs(dy) <= width * 0.55 ? "o" : "O");
            }
        }
    }

    // The tail: two lobes that swing with the wave.
    const root = centre(0.02);
    const swing = Math.cos(phase) * fork * 0.35;

    for (let i = 0; i <= fork; i++) {
        painter.set(left - i * 0.6, root - i * 0.7 + swing, i < fork * 0.6 ? "o" : "O");
        painter.set(left - i * 0.6, root + i * 0.7 + swing, i < fork * 0.6 ? "o" : "O");
    }
}

/** A great whale: it swims as a soft dim shape with a flexing spine, and now and then arches up, blows and dives with its flukes raised. */
export function whaleAnimations(): Record<string, KeyGrid[]> {
    const swim = Array.from({ length: 16 }, (_, frame) => {
        const painter = new Painter(WIDTH, 40, 4);

        undersea(
            painter,
            { length: 62, half: 7.5, sway: 3, fork: 7, waves: 0.9 },
            (frame / 16) * Math.PI * 2,
            8,
            20,
        );

        return painter.grid;
    });

    const frames = 22;
    const surface = Array.from({ length: frames }, (_, frame) => {
        const t = frame / (frames - 1);
        const painter = new Painter(WIDTH, 52, 4);
        // The back comes up and over; the tail lifts after the blow, and the whole goes under.
        const arch = 12 * Math.sin(Math.min(1, t * 1.02) * Math.PI) ** 0.75;
        const dive = t < 0.5 ? 0 : 22 * ((t - 0.5) / 0.5) ** 1.4;
        // At the end it slides under, head first, the tail going in last.
        const sink = t < 0.78 ? 0 : 26 * ((t - 0.78) / 0.22) ** 1.2;

        whale(painter, arch, dive, sink);
        painter.outline("k");
        clipBelow(painter, WATER + 4);

        const head = along(1, arch, dive, sink);
        const tail = along(0, arch, dive, sink);

        foam(painter, [{ x: head.x - 3 }, { x: tail.x - 2 }], Math.round(arch / 4) + (t > 0.78 ? 2 : 0));
        // The spout is water, not a body, so it carries no outline.
        spout(painter, (t - 0.12) / 0.42, along(0.82, arch, dive, sink));

        return painter.grid;
    });

    return { swim, surface };
}

/** A shark: a soft dim shape under the water, and a fin that cuts the surface. */
export function sharkAnimations(): Record<string, KeyGrid[]> {
    const swim = Array.from({ length: 16 }, (_, frame) => {
        const painter = new Painter(40, 20, 3);

        undersea(
            painter,
            { length: 34, half: 4.2, sway: 2.2, fork: 5, waves: 1.1 },
            (frame / 16) * Math.PI * 2,
            4,
            10,
        );

        return painter.grid;
    });

    const fin = Array.from({ length: 8 }, (_, step) => {
        const painter = new Painter(26, 22, 2);
        const lean = Math.sin((step / 8) * Math.PI * 2) * 0.8;

        painter.polygon(
            [
                [8, 16],
                [13 + lean, 3],
                [18, 16],
            ],
            "K",
        );
        painter.polygon(
            [
                [13 + lean, 3],
                [18, 16],
                [14, 16],
            ],
            "g",
        );
        painter.outline("k");
        // The wake, right at the foot of the fin: foam on both sides and a V trailing behind.
        const spread = Math.sin((step / 8) * Math.PI * 2) * 1.2;

        painter.ellipse(13, 16, 6 + spread, 1.6, "i");
        painter.ellipse(13, 16, 3.5, 0.8, "W");
        painter.line(8, 17, 2 - spread, 19, "i");
        painter.line(18, 17, 24 + spread, 19, "i");

        return painter.grid;
    });

    return { swim, fin };
}

/** A giant crab, seen from the front and a little above, scuttling sideways. */
export function crabAnimations(): Record<string, KeyGrid[]> {
    const crab = (step: number, claws: number, dead = false): KeyGrid => {
        const painter = new Painter(34, 24, 3);
        const shift = [-1, 0, 1, 0][step % 4]!;

        // Legs, three a side.
        for (const side of [-1, 1]) {
            for (let leg = 0; leg < 3; leg++) {
                const x = 17 + side * (6 + leg * 2);
                const move = dead ? 0 : (leg + step) % 2 === 0 ? shift : -shift;

                painter.line(x - side * 3, 15, x + side * 4, dead ? 14 : 20 + move, "R");
            }
        }

        painter.ball(17, 14, 10, 6.5, ["r", "R", "t", "e"]);
        painter.ellipse(17, 17, 6, 2, "E");

        // Claws raised, opening and closing.
        for (const side of [-1, 1]) {
            const x = 17 + side * 11;
            const open = dead ? 0 : (step + (side > 0 ? 0 : 2)) % 4 < 2 ? claws : -claws;

            painter.line(17 + side * 7, 13, x, 8, "R", 2);
            painter.ball(x + side * 2, 5 + open * 0.2, 4.2, 3.4, ["r", "R", "t", "t"]);
            painter.rect(x + side * 2 - 1, 2 + open * 0.4, 1, 2, "k");
        }

        painter.rect(13, 8, 2, 3, "k");
        painter.rect(19, 8, 2, 3, "k");
        painter.set(13, 8, "W");
        painter.set(19, 8, "W");
        painter.outline("k");
        painter.shadow(17, 21, 12, 2.4);

        return painter.grid;
    };

    return {
        walk: [0, 1, 2, 3].map((step) => crab(step, 2)),
        idle: [0, 1].map((step) => crab(step * 2, 1)),
        dead: [crab(0, 0, true)],
    };
}
