import { homes } from "../settlement/work";
import { APPETITE, type Message, type World } from "../settlement/world";
import { JOBS, type Job } from "./jobs";
import { foodIn, rulesFor, type Cost, type Stock } from "./resources";
import type { Season } from "../content/palette";

export interface VillagerInfo {
    id: number;
    name: string;
    job: Job;
    activity: string;
    carrying: string | null;
}

/** A plain copy of what the interface shows, taken a few times a second. */
export interface Snapshot {
    day: number;
    season: Season;
    clock: string;
    weather: string;
    sky: { title: string; notes: string[] };
    graceDays: number;
    stock: Stock;
    food: number;
    appetite: number;
    free: Cost;
    beds: number;
    jobs: Record<Job, number>;
    villagers: VillagerInfo[];
    messages: Message[];
    affordable: Record<string, boolean>;
}

export function takeSnapshot(world: World, buildings: string[]): Snapshot {
    return {
        day: world.day,
        season: world.season,
        clock: world.sky.clock,
        weather: world.sky.kind,
        sky: { title: world.conditions.title, notes: world.conditions.notes },
        graceDays: world.graceDaysLeft,
        stock: { ...world.stock },
        food: foodIn(world.stock),
        appetite: world.villagers.length * APPETITE,
        free: world.available,
        beds: homes(world).reduce((sum, home) => sum + (rulesFor(home.type).beds ?? 0), 0),
        jobs: Object.fromEntries(JOBS.map((job) => [job, world.jobCount(job)])) as Record<Job, number>,
        villagers: world.villagers.map(({ id, name, job, activity, load }) => ({
            id,
            name,
            job,
            activity,
            carrying: load ? `${load.amount} ${load.resource}` : null,
        })),
        // Old news is not worth showing.
        messages: world.messages.filter((message) => world.elapsed - message.at < 90).slice(-4),
        affordable: Object.fromEntries(buildings.map((type) => [type, world.canAfford(type)])),
    };
}
