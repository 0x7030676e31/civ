import { PERKS } from "./chronicle";
import { DAY_SECONDS } from "../atmosphere/sky";
import type { Finale } from "../chaos/finale";
import type { World } from "../settlement/world";
import { dayNumber } from "./calendar";
import { SCENERY } from "./resources";

export type EndingId = "ashes" | "remnant" | "edge";

export const ENDINGS: Record<EndingId, { name: string; text: string; bonus: number }> = {
    ashes: {
        name: "Ashes",
        text: "The world forgets your people. The ground will remember where the fire was.",
        bonus: 0,
    },
    remnant: {
        name: "Remnant",
        text: "Something came through. A few embers, carried on into whatever comes next.",
        bonus: 250,
    },
    edge: {
        name: "The Edge",
        text: "You did not hide from chaos, nor drown in it. Your people walk out of the storm whole.",
        bonus: 700,
    },
};

/** What The Edge asks: how many of those mustered must live, and how much of life must have been flow. */
export const EDGE = { kept: 0.75, flow: 0.4 };

/** Points for each day lived in flow. */
const FLOW_WORTH = 25;

/** Points for each point of the clock still empty when the end was called down. */
export const CALL_WORTH = 8;

export interface ScoreLine {
    label: string;
    detail: string;
    points: number;
}

export interface Outcome {
    /** Tells one finished run from another. */
    id: string;
    ending: EndingId;
    reason: string;
    seed: string;
    day: number;
    era: number;
    people: number;
    muster: number;
    /** Share of life since the grace spent in flow, 0 to 1. */
    flow: number;
    /** The share of life in flow that The Edge asked of this run. */
    flowNeeded?: number;
    lines: ScoreLine[];
    total: number;
}

const ERA_WORTH = [1, 1.5, 2];

/** Reckons up a run that has just ended. */
export function score(world: World, finale: Finale, survived: boolean, reason: string): Outcome {
    const { data } = finale;
    const people = world.villagers.length;
    const muster = Math.max(data.muster, people);
    const flow = data.lived > 0 ? data.flowed / data.lived : 0;
    const walkers = world.boon("edgewalker");
    const flowWorth = walkers ? PERKS.flowScore : FLOW_WORTH;
    const flowNeeded = walkers ? EDGE.flow - PERKS.edgeEase : EDGE.flow;
    const ending: EndingId = !survived
        ? "ashes"
        : people >= muster * EDGE.kept && flow >= flowNeeded
          ? "edge"
          : "remnant";
    const worth = ERA_WORTH[world.era - 1] ?? 2;
    const built = [...world.settlement.buildings.values()].filter(
        (building) => !building.site && !SCENERY.includes(building.type),
    ).length;
    const trials = survived ? 3 : finale.weathered;
    const flowDays = data.flowed / DAY_SECONDS;
    const day = dayNumber(world.elapsed);

    const line = (label: string, detail: string, points: number): ScoreLine => ({
        label,
        detail,
        points: Math.round(points),
    });

    const lines = [
        line(
            "Survivors",
            survived ? `${people} × 25 × ${worth} for the age` : "none came through",
            survived ? people * 25 * worth : 0,
        ),
        line("Days lived", `${day} × 10`, day * 10),
        line("Trials weathered", `${trials} × 120`, trials * 120),
        line("Discoveries", `${world.discovered.size} × 15`, world.discovered.size * 15),
        line("Buildings standing", `${built} × 3`, built * 3),
        line("Artifacts", `${world.artifacts} × 30`, world.artifacts * 30),
        line("Days in flow", `${flowDays.toFixed(1)} × ${flowWorth}`, flowDays * flowWorth),
        line(
            "The hearth",
            survived ? `${Math.ceil(data.hearth)} health × 2` : "gone cold",
            survived ? Math.ceil(data.hearth) * 2 : 0,
        ),
        line(
            "Called down early",
            data.called === null ? "no" : `at ${Math.round(data.called)}% of the clock`,
            data.called === null || !survived ? 0 : (100 - data.called) * CALL_WORTH,
        ),
        line("The ending", ENDINGS[ending].name, ENDINGS[ending].bonus),
    ];

    return {
        id: `${world.seed}-${Math.random().toString(36).slice(2, 10)}`,
        ending,
        reason,
        seed: world.seed,
        day,
        era: world.era,
        people,
        muster,
        flow,
        flowNeeded,
        lines,
        total: lines.reduce((sum, entry) => sum + entry.points, 0),
    };
}
