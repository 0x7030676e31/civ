/**
 * The CiV sprite palette. Every sprite pixel maps to one of these keys, which
 * keeps the art consistent and makes seasonal recolouring a simple lookup.
 *
 * Keys are single characters. "." is transparent and "_" is a soft ground shadow.
 */
export const PALETTE = {
    // Neutrals. The outline is a warm plum rather than black.
    k: "#2e1f2e",
    K: "#4a364a",
    g: "#655b69",
    G: "#8d838c",
    w: "#c6bdbb",
    W: "#f8f2e6",
    z: "#a9c1d4",

    // Wood, straw and plaster
    b: "#4c2d28",
    B: "#764733",
    n: "#a56c44",
    N: "#cc985e",
    s: "#e9cb8f",
    c: "#f6e6bd",

    // Foliage, dark to light
    f: "#24473d",
    F: "#31624a",
    v: "#4b824b",
    V: "#73a554",
    y: "#a3c564",
    l: "#cbdd80",

    // Autumn foliage
    "1": "#8b3b2d",
    "2": "#bf5b2f",
    "3": "#df8b37",
    "4": "#f2bc4c",

    // Spring blossom
    "5": "#a8536f",
    "6": "#d78196",
    "7": "#f1b4bd",
    "8": "#fcdfe1",

    // Water
    o: "#2a4668",
    O: "#35638b",
    u: "#468ca9",
    U: "#72bac3",
    i: "#c7ece4",

    // Fire and clay
    r: "#7d3038",
    R: "#b04c43",
    t: "#d2704f",
    e: "#e27c40",
    E: "#f3aa51",
    Y: "#fbd975",
    q: "#fff2bd",

    // Chaos
    p: "#3d2154",
    P: "#7d3390",
    m: "#df499d",
    M: "#ff91d9",

    // Skin
    h: "#f2c29c",
    H: "#cc8d6a",
    j: "#8c5b46",
} as const;

export type PaletteKey = keyof typeof PALETTE;

export const SHADOW_KEY = "_";

export const SHADOW_RGBA: [number, number, number, number] = [38, 24, 48, 72];

/** Swatch groups shown in the style lab. */
export const PALETTE_GROUPS: { name: string; keys: PaletteKey[] }[] = [
    { name: "Neutrals", keys: ["k", "K", "g", "G", "w", "W", "z"] },
    { name: "Wood & straw", keys: ["b", "B", "n", "N", "s", "c"] },
    { name: "Foliage", keys: ["f", "F", "v", "V", "y", "l"] },
    { name: "Autumn", keys: ["1", "2", "3", "4"] },
    { name: "Blossom", keys: ["5", "6", "7", "8"] },
    { name: "Water", keys: ["o", "O", "u", "U", "i"] },
    { name: "Fire & clay", keys: ["r", "R", "t", "e", "E", "Y", "q"] },
    { name: "Chaos", keys: ["p", "P", "m", "M"] },
    { name: "Skin", keys: ["h", "H", "j"] },
];

export type Season = "spring" | "summer" | "autumn" | "winter";

export const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];

export function hexToRgb(hex: string): [number, number, number] {
    const value = parseInt(hex.slice(1), 16);

    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
