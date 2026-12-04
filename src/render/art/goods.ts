import type { Resource } from "../../game/resources";
import { parseGrid, type KeyGrid } from "../pixels";

/** The small bundles people carry, shown above their heads. */
const BUNDLES: Record<Resource, string[]> = {
    wood: [".kkkkkk.", "kNsnnnNk", "kkkkkkkk", "kNsnnnNk", ".kkkkkk."],
    stone: ["..kkkk..", ".kwwGGk.", "kwGGGggk", "kGGgggKk", ".kkkkkk."],
    berries: ["..k..k..", ".kRk.kmk", "kRtRkRRk", "kNNNNNNk", ".knnnnk."],
    grain: [".4.Y.4..", "4Y4Y4Y4.", ".kEEEk..", "..kRk...", ".kEEEk.."],
    fish: ["........", "k..kkk..", "kUkuUUk.", "kUUuikik", "k..kkk.."],
    meat: ["..kkkk..", ".kRRttk.", "kRRtttkW", ".kRRRk.W", "..kkk..."],
    knowledge: ["kkkkkkk.", "kWWkWWk.", "kWWkWWk.", "kWWkWWk.", "kkkkkkk."],
    flux: ["...k....", "..kMk...", ".kMmPk..", "..kPk...", "...k...."],
};

export function bundleGrid(resource: Resource): KeyGrid {
    return parseGrid(BUNDLES[resource], resource);
}
