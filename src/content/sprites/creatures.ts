import { BREEDS, type BreedId } from "../../game/greatBeasts";
import * as animals from "../../render/art/animals";
import { citizenAnimations } from "../../render/art/citizens";
import { breedAnimations } from "../../render/art/greatBeasts";
import { crabAnimations, serpentAnimations, sharkAnimations, whaleAnimations } from "../../render/art/sea";
import { shadeAnimations } from "../../render/art/shade";
import type { SpriteDef } from "./types";

export const UNIT_SPRITES: SpriteDef[] = [
    {
        id: "citizen",
        name: "Citizen",
        kind: "unit",
        fps: 9,
        build: (role = "forager") => citizenAnimations(role),
    },
];

function quadruped(id: string, name: string, fps = 10): SpriteDef {
    return {
        id,
        name,
        kind: "animal",
        fps,
        build: (variant) =>
            variant && variant in BREEDS
                ? breedAnimations(variant as BreedId)
                : animals.animalAnimations(id, variant === "marked"),
    };
}

export const ANIMAL_SPRITES: SpriteDef[] = [
    quadruped("deer", "Deer"),
    quadruped("wolf", "Wolf", 12),
    quadruped("boar", "Boar"),
    quadruped("direwolf", "Dire wolf", 12),
    quadruped("bear", "Bear", 8),
    quadruped("reindeer", "Reindeer"),
    quadruped("snowfox", "Snow fox", 12),
    quadruped("polarbear", "Polar bear", 8),
    quadruped("sheep", "Sheep", 8),
    quadruped("mammoth", "Mammoth", 7),
    quadruped("hare", "Hare", 12),
    { id: "whale", name: "Whale", kind: "animal", fps: 5, build: whaleAnimations },
    { id: "shark", name: "Shark", kind: "animal", fps: 6, build: sharkAnimations },
    { id: "crab", name: "Giant crab", kind: "animal", fps: 8, build: crabAnimations },
    { id: "serpent", name: "Sea serpent", kind: "animal", fps: 8, build: serpentAnimations },
    { id: "shade", name: "Shade", kind: "animal", fps: 8, build: shadeAnimations },
    { id: "chicken", name: "Chicken", kind: "animal", fps: 8, build: animals.chickenAnimations },
    { id: "bird", name: "Bird", kind: "animal", fps: 10, build: animals.birdAnimations },
    { id: "butterfly", name: "Butterfly", kind: "animal", fps: 12, build: animals.butterflyAnimations },
    { id: "fish", name: "Fish", kind: "animal", fps: 8, build: animals.fishAnimations },
];
