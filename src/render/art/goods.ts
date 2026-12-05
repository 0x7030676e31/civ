import type { Resource } from "../../game/resources";
import { parseGrid, type KeyGrid } from "../pixels";
import { Painter } from "./painter";

/** The small bundles people carry, shown above their heads. */
const BUNDLES: Record<Resource, string[]> = {
    wood: [".kkkkkk.", "kNsnnnNk", "kkkkkkkk", "kNsnnnNk", ".kkkkkk."],
    stone: ["..kkkk..", ".kwwGGk.", "kwGGGggk", "kGGgggKk", ".kkkkkk."],
    berries: ["..k..k..", ".kRk.kmk", "kRtRkRRk", "kNNNNNNk", ".knnnnk."],
    roots: ["..v..v..", ".kVkkVk.", "k7W77W7k", "kWWkkWWk", ".kk..kk."],
    barley: [".c.s.c..", "csNcsNc.", ".kNNNk..", "..knk...", ".kNNNk.."],
    pumpkin: ["...kv...", ".kkkkkk.", "kE3EE3Ek", "kE3EE3Ek", ".k33333."],
    maize: ["..kkkv..", ".kYqYkv.", ".kqYqkv.", ".kYqYkV.", "..kkkV.."],
    rice: ["........", ".kWcWWk.", "kWWWcWWk", "kNNNNNNk", ".knnnnk."],
    grain: [".4.Y.4..", "4Y4Y4Y4.", ".kEEEk..", "..kRk...", ".kEEEk.."],
    fish: ["........", "k..kkk..", "kUkuUUk.", "kUUuikik", "k..kkk.."],
    meat: ["..kkkk..", ".kRRttk.", "kRRtttkW", ".kRRRk.W", "..kkk..."],
    knowledge: ["kkkkkkk.", "kWWkWWk.", "kWWkWWk.", "kWWkWWk.", "kkkkkkk."],
    flux: ["...k....", "..kMk...", ".kMmPk..", "..kPk...", "...k...."],
};

export function bundleGrid(resource: Resource): KeyGrid {
    return parseGrid(BUNDLES[resource], resource);
}

/** The picture that stands for each of the goods, in lists and on buildings. */
const ICONS: Record<Resource, string[]> = {
    wood: [
        "...........",
        ".kkkkkkkkk.",
        "kNsnnnnnnNk",
        "kNsnBBBBBnk",
        "kkkkkkkkkkk",
        "kNsnnnnnnNk",
        "kNsnBBBBBnk",
        "kkkkkkkkkkk",
        "...........",
    ],
    stone: [
        "...........",
        "....kkkk...",
        "...kWwwGk..",
        ".kkwwGGGgk.",
        "kWwkGGGggk.",
        "kwGGkgggkk.",
        "kGGggkkggk.",
        ".kkkk..kk..",
        "...........",
    ],
    berries: [
        ".....kv....",
        "....kvVk...",
        "..kkkvkkk..",
        ".kRtkkRtRk.",
        "kRRRrkRRRrk",
        ".krrkkkrrk.",
        "..kkRtRkk..",
        "...krrrk...",
        "....kkk....",
    ],
    grain: [
        "..k.kk.k...",
        ".kYkYYkYk..",
        ".kEkEEkEk..",
        ".kYkYYkYk..",
        "..kEkkEk...",
        "...knnk....",
        "..kRRRRk...",
        "...knnk....",
        "...kkkk....",
    ],
    barley: [
        "....kk.....",
        ".k.kcsk.k..",
        "kckkscksck.",
        ".kckcskck..",
        "..kksckk...",
        "...kNNk....",
        "...kNNk....",
        "...kNNk....",
        "...kkkk....",
    ],
    roots: [
        "..kk...kk..",
        ".kVVk.kVvk.",
        "..kkVkVkk..",
        "...kkvkk...",
        "..k77777k..",
        ".kWW77WWWk.",
        ".kWWWWWWwk.",
        "..kWWWWwk..",
        "...kkwkk...",
    ],
    pumpkin: [
        ".....kk....",
        "....kvk....",
        "..kkkvkkk..",
        ".kE3EEE3Ek.",
        "kE3EEEEE3Ek",
        "kE3EEEEE3Ek",
        "k33EEEEE33k",
        ".k3333333k.",
        "..kkkkkkk..",
    ],
    maize: [
        "....kk.....",
        "...kYqk....",
        "..kvqYqk...",
        "..kvYqYvk..",
        ".kvkqYqkvk.",
        ".kvkYqYkvk.",
        ".kVvkkkvVk.",
        "..kVVvVVk..",
        "...kkkkk...",
    ],
    rice: [
        "...........",
        "...kkkk....",
        "..kWWcWk...",
        ".kWcWWWWk..",
        "kWWWWcWWcWk",
        "kkkkkkkkkkk",
        ".kNNNNNNNk.",
        "..knnnnnk..",
        "...kkkkk...",
    ],
    fish: [
        "...........",
        "k....kkk...",
        "kUk.kiiik..",
        "kUUkUUUUkk.",
        "kUUUUUUUUik",
        "kUUkuuuukk.",
        "kuk.kuuk...",
        "k....kk....",
        "...........",
    ],
    meat: [
        "...........",
        "..kkkk.....",
        ".kRRttk....",
        "kRRRtttk...",
        "kRrRRttk...",
        "kRRrRRkkk..",
        ".kRRRk.kWk.",
        "..kkk...kWk",
        ".........k.",
    ],
    knowledge: [
        "...........",
        "kkkk...kkkk",
        "kWWWk.kWWWk",
        "kWgWWkWWgWk",
        "kWWWWkWWWWk",
        "kWgWWkWWgWk",
        "kWWWWkWWWWk",
        "kkkkkBkkkkk",
        "....kkk....",
    ],
    flux: [
        ".....k.....",
        "....kMk....",
        "...kMmPk...",
        "..kMmmPPk..",
        ".kMmmmPPpk.",
        "..kmmPPpk..",
        "...kPPpk...",
        "....kpk....",
        ".....k.....",
    ],
};

export function goodGrid(resource: Resource): KeyGrid {
    return parseGrid(ICONS[resource], resource);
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
