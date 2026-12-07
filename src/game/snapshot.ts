import { getSpriteDef } from "../render/sprites";
import { BREEDS } from "./greatBeasts";
import { Beasts } from "../settlement/beasts";
import { ACTIONS, type ChaosAction } from "../chaos/chaos";
import { CLIMES, DEEDS, menaceOf, TRIALS, type Deed, type StageId, type TrialId } from "../chaos/finale";
import { REWARD } from "../balance/expedition";
import { STAGES } from "../balance/finale";
import { progressOf, TITLES } from "../balance/levels";
import { CALL_WORTH } from "../balance/score";
import type { Outcome } from "./score";
import { DAY_SECONDS } from "../atmosphere/sky";
import { OUTBREAKS, whereabouts } from "../chaos/outbreaks";
import { fluxRoom, warded } from "../settlement/flux";
import { SALVAGE, SITES, type Site } from "../settlement/sites";
import { dangerWord, roleOf } from "../settlement/expedition";
import { DISCOVERIES, type DiscoveryId } from "./research";
import type { Force } from "../chaos/pressure";
import { homes } from "../settlement/work";
import type { Message, Requirement } from "../settlement/data";
import type { World } from "../settlement/world";
import { JOBS, type Job } from "./jobs";
import { foodIn, RESOURCES, type Cost, type Stock } from "./resources";
import { buildingInfo, goodsOf, type BuildingInfo, type Good } from "./buildingInfo";
import type { Season } from "../content/palette";

export interface SiteInfo {
    id: string;
    name: string;
    about: string;
    promise: string;
    where: string;
    emptied: boolean;
    /** Whether builders have been asked to cart it away, and what that would save. */
    clearing: boolean;
    salvage: string;
    party: string[];
    /** What waits there: the word for it, what it is, which trouble, and how likely it is to be held. */
    danger: { word: string; name: string; threat: string; level: number; pays: number };
    /** What a party at the place is waiting on, if it is. */
    meeting: string | null;
}

/** Someone who could be sent on a journey. */
export interface TravellerInfo {
    id: number;
    name: string;
    job: Job;
    role: string;
}

export interface VillagerInfo {
    id: number;
    name: string;
    job: Job;
    activity: string;
    carrying: string | null;
    hurt: boolean;
    /** Their level in the trade, the word for it, and how far they are towards the next. */
    level: number;
    title: string;
    progress: number;
    /** The most the age lets them reach. */
    cap: number;
    /** The building they are indoors in, if they are. */
    inside: string | null;
}

export interface ChaosInfo {
    level: number;
    target: number;
    summary: string;
    clock: number;
    grace: boolean;
    sources: Force[];
    sinks: Force[];
    actions: (ChaosAction & { ready: boolean; wait: string })[];
    outbreaks: OutbreakInfo[];
}

export interface FinaleInfo {
    /** The running stage, or null while the end has not begun or once it is over. */
    stage: StageId | null;
    /** Counts the stages, so that each new one can be told. */
    index: number;
    title: string;
    text: string;
    counsel: string;
    /** Seconds left of the stage, and the share of it. */
    left: number;
    share: number;
    hearth: number;
    /** The three trials in order. */
    trials: { id: TrialId; name: string; counsel: string; state: "passed" | "now" | "ahead" }[];
    /** Wood the hearth will still eat before the Turning is over. */
    fuel: number | null;
    unrest: { level: number; rate: number } | null;
    /** Seconds left of a Flux shield. */
    shield: number;
    deeds: (Deed & { food: number; flux: number; ready: boolean; done: boolean })[];
    /** How hard the end hits, as a share of its ordinary strength. */
    menace: number;
    /** Whether the end can be called down, and what that would add to the score. */
    canCall: boolean;
    callBonus: number;
    outcome: Outcome | null;
}

function finaleInfo(world: World): FinaleInfo {
    const { finale } = world;
    const { stage, trial, data } = finale;
    const clime = CLIMES[finale.clime(world)];
    const nameOf = (id: TrialId) => (id === "turning" ? clime.name : TRIALS[id].name);
    const told =
        stage?.id === "omens"
            ? {
                  title: "Omens",
                  text: "The sky holds its breath. Three trials are coming: make ready.",
                  counsel: "Stock wood and food, set wardens and priests, and keep builders for the hearth.",
              }
            : stage?.id === "lull"
              ? {
                    title: "A breath",
                    text: `Next: ${nameOf(finale.ahead!)}.`,
                    counsel: TRIALS[finale.ahead!].counsel,
                }
              : trial
                ? {
                      title: nameOf(trial),
                      text: trial === "turning" ? clime.text : TRIALS[trial].text,
                      counsel: TRIALS[trial].counsel,
                  }
                : { title: "", text: "", counsel: "" };

    return {
        stage: stage?.id ?? null,
        index: data.stage,
        ...told,
        left: finale.left,
        share: stage ? finale.left / (stage.days * DAY_SECONDS) : 0,
        hearth: data.hearth,
        trials: STAGES.flatMap(({ id }, index) =>
            id === "omens" || id === "lull"
                ? []
                : [
                      {
                          id,
                          name: nameOf(id),
                          counsel: TRIALS[id].counsel,
                          state:
                              index < data.stage
                                  ? ("passed" as const)
                                  : index === data.stage
                                    ? ("now" as const)
                                    : ("ahead" as const),
                      },
                  ],
        ),
        fuel: trial === "turning" ? (finale.fuel(world) * finale.left) / DAY_SECONDS : null,
        unrest: trial === "fracture" ? { level: data.unrest, rate: finale.unrestRate(world) } : null,
        deeds: DEEDS.filter((deed) => trial && (deed.trial === trial || deed.trial === "any")).map((deed) => {
            const { food, flux, affordable } = finale.priceOf(world, deed);
            const done = finale.isDone(deed);

            return { ...deed, food, flux, done, ready: affordable && !done };
        }),
        shield: Math.ceil(data.shield),
        canCall: finale.canCall(world),
        callBonus: Math.round((100 - world.chaos.clock) * CALL_WORTH),
        outcome: data.outcome,
        menace: stage ? data.menace : menaceOf(world.chaos.level),
    };
}

export interface BeastInfo {
    id: number;
    name: string;
    text: string;
    ways: string;
    species: string;
    variant: string;
    flux: number;
    risk: string;
    spared: boolean;
}

function beastInfo(world: World, id: number): BeastInfo | null {
    const beast = world.wildlife.beasts.find((entry) => entry.id === id);

    if (!beast) {
        return null;
    }

    const breed = beast.breed && BREEDS[beast.breed];
    const risk = breed ? breed.risk : 0.18;

    return {
        id,
        name: breed ? breed.name : `A ${beast.species} that is not right`,
        text: breed ? breed.text : "It stands too still, in the wrong place, looking the wrong way.",
        ways: breed ? breed.ways : "It makes for people and fields, and chaos gathers where it goes.",
        species: beast.species,
        variant: beast.breed ?? "marked",
        flux: Beasts.yieldOf(beast),
        risk: risk > 0.25 ? "great" : risk > 0.15 ? "real" : "some",
        spared: beast.spared,
    };
}

export interface OutbreakInfo {
    id: number;
    name: string;
    text: string;
    threat: string;
    where: string;
    visit: boolean;
    strength: number;
    contained: number;
    /** Who has been sent, and whether anyone more could go. */
    helpers: string[];
    canSend: boolean;
    pay: { label: string; cost: string; affordable: boolean };
    reward: string;
    /** For a rift that can be held open: what it then gives, and whether it is. */
    anchor: { boon: string; held: boolean; warded: boolean; affordable: boolean } | null;
}

const listed = (amounts: object) =>
    Object.entries(amounts)
        .filter(([name]) => name !== "label")
        .map(([name, amount]) => `${amount} ${name}`)
        .join(", ");

function outbreakInfo(world: World): OutbreakInfo[] {
    const { outbreaks } = world.chaos;

    return outbreaks.list.map((outbreak) => {
        const rules = OUTBREAKS[outbreak.kind];

        return {
            id: outbreak.id,
            name: rules.name,
            text: rules.text,
            threat: rules.threat,
            where: whereabouts(world, outbreak),
            visit: !!rules.visit,
            strength: outbreak.strength,
            contained: outbreak.contained,
            helpers: world.villagers
                .filter((villager) => villager.mission === outbreak.id)
                .map(({ name }) => name),
            canSend: world.helpersFor(outbreak.id).length > 0,
            pay: {
                label: rules.pay.label,
                cost: listed(
                    Object.fromEntries(
                        Object.entries(outbreaks.priceOf(world, outbreak)).filter(([, amount]) => amount > 0),
                    ),
                ),
                affordable: outbreaks.canPay(world, outbreak),
            },
            reward: listed(rules.reward),
            anchor: rules.anchor
                ? {
                      boon: rules.anchor,
                      held: !!outbreak.anchored,
                      warded: warded(world, outbreak),
                      affordable: outbreaks.canAnchor(world, outbreak),
                  }
                : null,
        };
    });
}

/** A plain copy of what the interface shows, taken a few times a second. */
export interface Snapshot {
    day: number;
    season: Season;
    era: number;
    requirements: Requirement[];
    canAdvance: boolean;
    /** The beast being looked at. */
    beast: BeastInfo | null;
    daylight: string;
    /** The building being looked at. */
    building: BuildingInfo | null;
    artifacts: number;
    /** For each discovery: understood, ready (null), or why not. */
    research: Record<DiscoveryId, string | null>;
    demands: { label: string; met: boolean }[];
    sites: SiteInfo[];
    travellers: TravellerInfo[];
    /** How much of each goods there is room to keep. */
    room: Stock;
    goods: Good[];
    /** Orders still waiting to be carried out. */
    pending: { trees: number; boulders: number; tiles: number };
    clock: string;
    weather: string;
    sky: { title: string; notes: string[] };
    graceDays: number;
    /** Seconds until a surge breaks, once one has been told of. */
    surge: number | null;
    /** Wood the buildings ask in repairs of a morning. */
    upkeep: number;
    stock: Stock;
    food: number;
    appetite: number;
    free: Cost;
    beds: number;
    jobs: Record<Job, number>;
    villagers: VillagerInfo[];
    messages: Message[];
    affordable: Record<string, boolean>;
    /** Knowledge people come upon in a day. */
    insight: number;
    /** How much Flux the vessels have room for. */
    fluxRoom: number;
    chaos: ChaosInfo;
    finale: FinaleInfo;
}

function dangerInfo(world: World, site: Site): SiteInfo["danger"] {
    const danger = world.dangerAt(site);

    return {
        word: dangerWord(danger.level),
        name: danger.name,
        threat: danger.threat,
        level: danger.level,
        pays: REWARD.base + REWARD.perLevel * danger.level,
    };
}

function chaosInfo(world: World): ChaosInfo {
    const { chaos } = world;

    return {
        level: chaos.level,
        target: Math.max(0, Math.min(100, chaos.pressure.target + chaos.push)),
        summary: chaos.band.summary,
        clock: chaos.clock,
        grace: world.graceDaysLeft > 0,
        sources: chaos.pressure.sources,
        sinks: chaos.pressure.sinks,
        actions: ACTIONS.map((action) => {
            const wait = chaos.waitFor(world, action);

            return {
                ...action,
                ready: !wait && world.food >= action.food,
                wait: wait ? `${Math.ceil(wait)}s` : "",
            };
        }),
        outbreaks: outbreakInfo(world),
    };
}

export function takeSnapshot(
    world: World,
    buildings: string[],
    selected: number | null,
    beast: number | null = null,
): Snapshot {
    const orders = [...world.settlement.orders.values()];

    return {
        day: world.day,
        season: world.season,
        era: world.era,
        requirements: world.requirements(),
        canAdvance: world.canAdvance,
        daylight: world.sky.daylightHours,
        building: selected === null ? null : buildingInfo(world, selected),
        beast: beast === null ? null : beastInfo(world, beast),
        artifacts: world.artifacts,
        research: Object.fromEntries(
            DISCOVERIES.map(({ id }) => [id, world.has(id) ? "known" : world.researchBlock(id)]),
        ) as Record<DiscoveryId, string | null>,
        demands: world.demands(),
        sites: world.sites
            .filter((site) => world.fog.knows(site.tx, site.ty))
            .map((site) => ({
                id: site.id,
                ...SITES[site.kind],
                where: whereabouts(world, site),
                emptied: world.looted.has(site.id),
                clearing: world.clearingSites.has(site.id),
                salvage: `${SALVAGE[site.kind].amount} ${SALVAGE[site.kind].resource}`,
                party: world.partyAt(site.id).map(({ name }) => name),
                danger: dangerInfo(world, site),
                meeting: world.meetings.has(site.id)
                    ? `Waiting on ${world.meetings.get(site.id)!.danger.name}: ${Math.ceil(world.meetings.get(site.id)!.left)} s`
                    : null,
            })),
        travellers: world.travellers.map((villager) => ({
            id: villager.id,
            name: villager.name,
            job: villager.job,
            role: roleOf(villager.job),
        })),
        goods: goodsOf(world),
        room: Object.fromEntries(RESOURCES.map((resource) => [resource, world.capacity(resource)])) as Stock,
        pending: {
            trees: orders.filter((order) => order.tree).length,
            boulders: orders.filter((order) => !order.tree).length,
            tiles: world.settlement.plans.size,
        },
        clock: world.sky.clock,
        weather: world.sky.kind,
        sky: { title: world.conditions.title, notes: world.conditions.notes },
        graceDays: world.graceDaysLeft,
        surge:
            world.chaos.surgeIn === null || world.finale.begun
                ? null
                : Math.max(0, world.chaos.surgeIn - world.elapsed),
        upkeep: world.upkeep,
        stock: { ...world.stock },
        food: foodIn(world.stock),
        appetite: world.appetite,
        free: world.available,
        beds: homes(world).reduce((sum, home) => sum + world.settlement.bedsIn(home), 0),
        jobs: Object.fromEntries(JOBS.map((job) => [job, world.jobCount(job)])) as Record<Job, number>,
        villagers: world.villagers.map(
            ({ id, name, job, activity, load, hurt, level, experience, cap, indoors }) => ({
                id,
                name,
                job,
                activity,
                hurt: hurt > 0,
                carrying: load ? `${load.amount} ${load.resource}` : null,
                level,
                title: TITLES[level - 1]!,
                progress: progressOf(experience, cap),
                cap,
                inside: indoors ? getSpriteDef(indoors.type).name : null,
            }),
        ),
        insight: world.insight,
        fluxRoom: fluxRoom(world),
        chaos: chaosInfo(world),
        finale: finaleInfo(world),
        // Old news is not worth showing.
        messages: world.messages.filter((message) => world.elapsed - message.at < 90).slice(-4),
        affordable: Object.fromEntries(buildings.map((type) => [type, world.canAfford(type)])),
    };
}
