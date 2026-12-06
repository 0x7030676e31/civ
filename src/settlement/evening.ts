import { TILE } from "../world/worldgen";
import type { Walker } from "./walker";
import type { World } from "./world";

/** A place to sit by the fire. */
export interface Seat {
    x: number;
    y: number;
    facing: Walker["facing"];
    flip: boolean;
    /** How high off the ground one sits there, in pixels. */
    lift: number;
    /** The foot of the log sat on, which whoever sits there must be drawn in front of. */
    over?: number;
}

/** Everywhere there is to sit about the campfire: on the seats first, then on the ground. */
export function seatsAbout(world: World): Seat[] {
    const [fire] = world.settlement.finished("campfire");

    if (!fire) {
        return [];
    }

    const cx = (fire.tx + fire.width / 2) * TILE;
    const cy = (fire.ty + fire.height / 2) * TILE;
    const towards = (x: number, y: number): Pick<Seat, "facing" | "flip"> =>
        Math.abs(x - cx) > Math.abs(y - cy) * 1.2
            ? { facing: "side", flip: x > cx }
            : { facing: y > cy ? "up" : "down", flip: false };
    const seats: Seat[] = [];

    for (const log of world.settlement.finished("log-seat")) {
        if (Math.hypot(log.tx - fire.tx, log.ty - fire.ty) > 10) {
            continue;
        }

        const upright = log.height > log.width;

        for (const half of [0, 1]) {
            const x = upright ? (log.tx + 0.5) * TILE : log.tx * TILE + 8 + half * 15;
            const y = upright ? log.ty * TILE + 13 + half * 14 : (log.ty + 1) * TILE - 3;

            // The one nearer us is drawn over the one behind.
            const over = (log.ty + log.height) * TILE - 2 + 0.2 * (half + 1);

            seats.push({ x, y, lift: upright ? 3 : 4, over, ...towards(x, y) });
        }
    }

    for (let i = 0; i < 14; i++) {
        const angle = (((i * 5) % 14) / 14) * Math.PI * 2 + 0.3;
        const x = cx + Math.cos(angle) * 40;
        const y = cy + Math.sin(angle) * 29 + 2;

        if (seats.every((seat) => Math.hypot(seat.x - x, seat.y - y) > 15)) {
            seats.push({ x, y, lift: 0, ...towards(x, y) });
        }
    }

    return seats;
}
