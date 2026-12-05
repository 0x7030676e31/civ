import type { Resource } from "../../game/resources";
import { parseGrid, type KeyGrid } from "../pixels";
import { Painter } from "./painter";

/** The small bundles people carry, shown above their heads. */
const BUNDLES: Record<Resource, string[]> = {
    wood: [".kkkkkk.", "kNsnnnNk", "kkkkkkkk", "kNsnnnNk", ".kkkkkk."],
    stone: ["..kkkk..", ".kwwGGk.", "kwGGGggk", "kGGgggKk", ".kkkkkk."],
    berries: ["..k..k..", ".kRk.kmk", "kRtRkRRk", "kNNNNNNk", ".knnnnk."],
    roots: ["..v..v..", ".kVkkVk.", "k7W77W7k", "kWWkkWWk", ".kk..kk."],
    grain: [".4.Y.4..", "4Y4Y4Y4.", ".kEEEk..", "..kRk...", ".kEEEk.."],
    fish: ["........", "k..kkk..", "kUkuUUk.", "kUUuikik", "k..kkk.."],
    meat: ["..kkkk..", ".kRRttk.", "kRRtttkW", ".kRRRk.W", "..kkk..."],
    knowledge: ["kkkkkkk.", "kWWkWWk.", "kWWkWWk.", "kWWkWWk.", "kkkkkkk."],
    flux: ["...k....", "..kMk...", ".kMmPk..", "..kPk...", "...k...."],
};

export function bundleGrid(resource: Resource): KeyGrid {
    return parseGrid(BUNDLES[resource], resource);
}

/** Flames licking over a burning building, as animation frames. */
export function blazeFrames(): KeyGrid[] {
    return Array.from({ length: 6 }, (_, frame) => {
        const painter = new Painter(14, 20);
        const phase = (frame / 6) * Math.PI * 2;
        const sway = Math.sin(phase) * 2;
        const lift = Math.cos(phase * 2) * 1.5;

        painter.polygon(
            [
                [2, 18],
                [3, 11],
                [7 + sway, 3 - lift],
                [11, 11],
                [12, 18],
            ],
            "e",
        );
        painter.polygon(
            [
                [4, 18],
                [7 + sway * 0.6, 8 - lift],
                [10, 18],
            ],
            "E",
        );
        painter.ellipse(7, 15, 2.2, 3, "q");
        painter.set(4 + ((frame * 5) % 7), 2 + (frame % 3), "Y");
        painter.outline("r");

        return painter.grid;
    });
}
