import { hexToRgb, PALETTE, type PaletteKey } from "../../content/palette";
import type { KeyGrid } from "../pixels";
import { earthColor, floorColor, roadColor } from "./ground";
import { Painter } from "./painter";

const WIDTH = 24;
const HEIGHT = 20;

/** Only earth, stone, timber and leaf colours: a path is never fire, water or chaos. */
const GROUND_KEYS = [..."kKgGwWbBnNscfFvVyl"] as PaletteKey[];

const KEYS = GROUND_KEYS.map((key) => ({ key, rgb: hexToRgb(PALETTE[key]) }));

/** The palette key whose colour lies closest to a colour of the ground. */
function nearest(rgb: readonly number[]): PaletteKey {
    let best = KEYS[0]!;
    let distance = Infinity;

    for (const entry of KEYS) {
        const off =
            (entry.rgb[0]! - rgb[0]!) ** 2 + (entry.rgb[1]! - rgb[1]!) ** 2 + (entry.rgb[2]! - rgb[2]!) ** 2;

        if (off < distance) {
            best = entry;
            distance = off;
        }
    }

    return best.key;
}

/**
 * A small picture of a road winding over grass, or of a patch of floor. It is cut from the very
 * same texture that is laid on the ground, so the icon never promises something else.
 */
export function surfaceSwatch(kind: "road" | "floor", tier: number): KeyGrid {
    const painter = new Painter(WIDTH, HEIGHT, 1);
    // Somewhere out in the texture, so that its pattern does not start at a seam.
    const at = 400;

    for (let y = 0; y < HEIGHT - 1; y++) {
        for (let x = 0; x < WIDTH; x++) {
            const middle = WIDTH / 2 + Math.sin(y / 3.4) * 3.5;
            const edge =
                kind === "road"
                    ? Math.abs(x - middle) - 6.5
                    : Math.max(
                          Math.abs(x - WIDTH / 2 + 0.5) - 9.5,
                          Math.abs(y - (HEIGHT - 1) / 2 + 0.5) - 6.5,
                      );

            if (edge > 0.5) {
                painter.set(x, y, (x * 5 + y * 3) % 7 === 0 ? "v" : "V");
                continue;
            }

            const rgb =
                kind === "road"
                    ? roadColor(tier, x + at, y + at, edge - 0.5)
                    : tier > 1
                      ? floorColor(tier, x + at, y + at, edge - 1.4)
                      : earthColor(x + at, y + at, edge - 1.4);

            painter.set(x, y, nearest(rgb));
        }
    }

    painter.outline("k");

    return painter.grid;
}
