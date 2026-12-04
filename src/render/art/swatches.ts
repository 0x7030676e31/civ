import type { PaletteKey } from "../../content/palette";
import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

const WIDTH = 22;
const HEIGHT = 18;

/** The fill of a surface sample at a pixel. */
function grain(kind: "road" | "floor", tier: number, x: number, y: number): PaletteKey {
    const speck = (x * 7 + y * 13) % 11;

    if (tier === 1) {
        return speck === 0 ? "s" : speck === 5 ? "n" : "N";
    }

    if (kind === "road" && tier === 2) {
        return speck < 2 ? "c" : speck < 5 ? "G" : "w";
    }

    if (kind === "road") {
        const across = x + (Math.floor(y / 4) % 2) * 3;

        return y % 4 === 0 || across % 6 === 0 ? "g" : y % 4 === 1 ? "w" : "G";
    }

    if (tier === 2) {
        return y % 4 === 0 || (x + Math.floor(y / 4) * 7) % 13 === 0 ? "B" : y % 4 === 1 ? "N" : "n";
    }

    const across = x + (Math.floor(y / 7) % 2) * 4;

    return y % 7 === 0 || across % 9 === 0 ? "g" : y % 7 === 1 ? "W" : "w";
}

/** A small picture of a road winding over grass, or of a patch of floor. */
export function surfaceSwatch(kind: "road" | "floor", tier: number): KeyGrid {
    const painter = new Painter(WIDTH, HEIGHT, 1);

    for (let y = 0; y < HEIGHT - 1; y++) {
        for (let x = 0; x < WIDTH; x++) {
            const middle = WIDTH / 2 + Math.sin(y / 3.2) * 3.5;
            const inside =
                kind === "road"
                    ? Math.abs(x - middle) < 6
                    : x > 2 && x < WIDTH - 3 && y > 2 && y < HEIGHT - 4;

            painter.set(x, y, inside ? grain(kind, tier, x, y) : (x * 5 + y * 3) % 7 === 0 ? "v" : "V");
        }
    }

    painter.outline("k");

    return painter.grid;
}
