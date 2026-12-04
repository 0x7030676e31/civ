import { parseGrid } from "../../render/pixels";
import type { SpriteDef } from "./types";

function icon(id: string, name: string, rows: string[]): SpriteDef {
    return { id, name, kind: "icon", fps: 1, build: () => ({ idle: [parseGrid(rows, id)] }) };
}

/** 8×8 resource icons for the HUD, authored by hand. */
export const ICON_SPRITES: SpriteDef[] = [
    icon("icon-wood", "Wood", [
        "........",
        ".kkkkkk.",
        "kNnnnnBk",
        "kkkkkkkk",
        "kNnnnnBk",
        "kkkkkkkk",
        "kNnnnnBk",
        ".kkkkkk.",
    ]),
    icon("icon-stone", "Stone", [
        "........",
        "...kkk..",
        "..kwGGk.",
        ".kwGGGgk",
        ".kGGGggk",
        "kGGgggk.",
        "kgggkk..",
        ".kkk....",
    ]),
    icon("icon-food", "Food", [
        "....kv..",
        "...kvk..",
        "..kRRk..",
        ".kRWRRk.",
        "kRRRRrRk",
        "kRRrRRrk",
        ".krRRrk.",
        "..kkkk..",
    ]),
    icon("icon-fish", "Fish", [
        "........",
        "..kkk...",
        ".kUiUk.k",
        "kUkUUUkU",
        "kUUUUUUk",
        ".kuuuk.k",
        "..kkk...",
        "........",
    ]),
    icon("icon-people", "Population", [
        "..kk....",
        ".khhk.kk",
        ".khhkkhh",
        "kRRRkkhh",
        "kRRRkuuk",
        "kRRRkuuk",
        ".kkk.kk.",
        "........",
    ]),
    icon("icon-flux", "Flux", [
        "...kk...",
        "..kMmk..",
        ".kMmPPk.",
        ".kmMPpk.",
        ".kmmPpk.",
        "..kPpk..",
        "...kk...",
        "........",
    ]),
    icon("icon-knowledge", "Knowledge", [
        "........",
        "kkk..kkk",
        "kWwkkwWk",
        "kWwkkwWk",
        "kWwkkwWk",
        "kWwkkwWk",
        "kkkBBkkk",
        "...kk...",
    ]),
];
