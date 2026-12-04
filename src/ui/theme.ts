import { PALETTE, type PaletteKey } from "../content/palette";

/** Semantic CSS names for palette keys — the palette stays the single source of truth. */
export const CSS_NAMES: Record<PaletteKey, string> = {
    k: "ink",
    K: "shadow",
    g: "stone-dark",
    G: "stone",
    w: "stone-pale",
    W: "bone",
    z: "frost",
    b: "bark",
    B: "wood",
    n: "wood-light",
    N: "straw",
    s: "sand",
    c: "plaster",
    f: "forest-deep",
    F: "forest",
    v: "grass",
    V: "meadow",
    y: "leaf",
    l: "leaf-light",
    o: "ocean-deep",
    O: "ocean",
    u: "water",
    U: "shallows",
    i: "foam",
    r: "blood",
    R: "brick",
    t: "terracotta",
    e: "ember",
    E: "amber",
    Y: "flame",
    q: "glow",
    p: "void",
    P: "flux",
    m: "rift",
    M: "rift-glow",
    h: "skin",
    H: "skin-shade",
    j: "skin-dark",
    "1": "rust",
    "2": "autumn-red",
    "3": "autumn-orange",
    "4": "autumn-gold",
    "5": "plum",
    "6": "blossom-dark",
    "7": "blossom",
    "8": "blossom-pale",
};

export function injectTheme() {
    const root = document.documentElement.style;

    for (const [key, hex] of Object.entries(PALETTE)) {
        root.setProperty(`--${CSS_NAMES[key as PaletteKey]}`, hex);
    }
}
