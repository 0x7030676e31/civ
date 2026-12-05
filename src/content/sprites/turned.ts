import * as art from "../../render/art/buildings";
import { fluxVault, type Fill } from "../../render/art/flux";
import { logSeat } from "../../render/art/hearth";
import { fieldFrames } from "../../render/art/crops";
import * as side from "../../render/art/turned";
import { cairn, greatHall, type View } from "../../render/art/wonders";
import type { KeyGrid } from "../../render/pixels";
import type { SpriteDef } from "./types";

type Animations = ReturnType<SpriteDef["build"]>;

const FIELD_CROPS = ["turnip", "barley", "pumpkin", "maize", "rice"] as const;
const STAGES = ["ripe", "growing", "sown"] as const;

/** The stages of a great work, and the work finished. */
export function raised(stage: (done: number, view?: View) => KeyGrid[], view?: View): Animations {
    return {
        stage0: stage(0, view),
        stage1: stage(1, view),
        stage2: stage(2, view),
        idle: stage(3, view),
    };
}

/** A field with its furrows lying one way, sown with any crop. */
export function fields(lie: art.FieldLie = "s"): Animations {
    return {
        // The plain names are wheat; other crops carry theirs in front.
        idle: art.cropStage("ripe", lie),
        growing: art.cropStage("growing", lie),
        sown: art.cropStage("sown", lie),
        ...Object.fromEntries(
            FIELD_CROPS.flatMap((kind) =>
                STAGES.map((stage) => [`${kind}-${stage}`, fieldFrames(kind, stage, lie)]),
            ),
        ),
    };
}

/** The vault from one side, however full it is. */
export function vault(view: "s" | "n" | "w" = "s"): Animations {
    const fill = (level: Fill) => fluxVault(level, view);

    return { idle: fill("empty"), half: fill("half"), full: fill("full") };
}

/** Pictures of the things without a doorway, from behind and side on. What is missing looks as from the front. */
export const TURNED: Record<string, Partial<Record<"n" | "w", () => Animations>>> = {
    "log-seat": { n: () => ({ idle: logSeat("n") }), w: () => ({ idle: logSeat("w") }) },
    "flux-vault": { n: () => vault("n"), w: () => vault("w") },
    totem: {
        n: () => ({ idle: side.totemTurned("n") }),
        w: () => ({ idle: side.totemTurned("w") }),
    },
    well: { w: () => ({ idle: side.wellSide() }) },
    woodpile: { w: () => ({ idle: side.woodpileSide() }) },
    "market-stall": {
        n: () => ({ idle: side.marketStallBack() }),
        w: () => ({ idle: side.marketStallSide() }),
    },
    signpost: { w: () => ({ idle: side.signpostSide() }) },
    "crop-plot": { n: () => fields("n"), w: () => fields("w") },
    cairn: { n: () => raised(cairn, "n"), w: () => raised(cairn, "w") },
    "great-hall": { n: () => raised(greatHall, "n"), w: () => raised(greatHall, "w") },
};
