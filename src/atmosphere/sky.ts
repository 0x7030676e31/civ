import { createRng, type Rng } from "../core/rng";
import type { Season } from "../content/palette";
import { clamp01, smooth, smoothstep } from "../world/math";

/** Time of day and weather. Purely a description of the sky: it draws nothing and changes no rules. */

export type TimeMode = "cycle" | "dawn" | "noon" | "dusk" | "night";
export type WeatherKind =
    "clear" | "cloudy" | "rain" | "storm" | "snow" | "fog" | "violet-storm" | "ashfall" | "flux-mist";
export type WeatherMode = "auto" | WeatherKind;

/** Real seconds for one whole day and night. */
export const DAY_SECONDS = 300;

const FIXED_HOURS: Record<Exclude<TimeMode, "cycle">, number> = {
    dawn: 6.4,
    noon: 12.5,
    dusk: 19.1,
    night: 23.5,
};

export interface Conditions {
    /** Strengths from 0 to 1, always eased so that weather rolls in gradually. */
    cloud: number;
    rain: number;
    snow: number;
    fog: number;
    storm: number;
    wind: number;
    /** Weather no honest sky makes: ash from nowhere, and Flux in the air. */
    ash: number;
    violet: number;
}

const sky = (
    cloud: number,
    rain: number,
    snow: number,
    fog: number,
    storm: number,
    wind: number,
    ash = 0,
    violet = 0,
): Conditions => ({ cloud, rain, snow, fog, storm, wind, ash, violet });

const WEATHER: Record<WeatherKind, Conditions> = {
    clear: sky(0.15, 0, 0, 0, 0, 0.2),
    cloudy: sky(0.75, 0, 0, 0, 0, 0.45),
    rain: sky(0.85, 0.6, 0, 0.15, 0, 0.5),
    storm: sky(1, 1, 0, 0.2, 1, 1),
    snow: sky(0.8, 0, 0.8, 0.2, 0, 0.35),
    fog: sky(0.4, 0, 0, 1, 0, 0.08),
    "violet-storm": sky(1, 0.7, 0, 0.2, 1, 1, 0, 1),
    ashfall: sky(0.85, 0, 0, 0.2, 0, 0.25, 1, 0.15),
    "flux-mist": sky(0.5, 0, 0, 0.8, 0, 0.05, 0, 0.75),
};

/** The weathers chaos brings, and the level from which it can. */
const UNNATURAL: WeatherKind[] = ["flux-mist", "ashfall", "violet-storm"];
const UNNATURAL_FROM = 38;

/** How likely each weather is, by season. */
const FORECAST: Record<Season, [WeatherKind, number][]> = {
    spring: [
        ["clear", 4],
        ["cloudy", 3],
        ["rain", 3],
        ["storm", 1],
        ["fog", 1],
    ],
    summer: [
        ["clear", 7],
        ["cloudy", 2],
        ["rain", 1],
        ["storm", 1.2],
    ],
    autumn: [
        ["clear", 3],
        ["cloudy", 3],
        ["rain", 3],
        ["storm", 1],
        ["fog", 2.5],
    ],
    winter: [
        ["clear", 3],
        ["cloudy", 3],
        ["snow", 5],
        ["fog", 1],
    ],
};

type Rgb = [number, number, number];

/** When the sun rises and sets in each season. */
const SUN: Record<Season, [number, number]> = {
    spring: [6.2, 19.8],
    summer: [4.6, 21.6],
    autumn: [6.8, 18.8],
    winter: [8.2, 16.6],
};

/** The sunrise and sunset that the colours and brightness of a day are laid out around. */
const USUAL: [number, number] = [6.4, 19.7];

/** Stretches or squeezes day and night, so that one table of light serves every season. */
function usualHour(hour: number, [rise, set]: [number, number]): number {
    if (hour < rise) {
        return (hour / rise) * USUAL[0];
    }

    if (hour < set) {
        return USUAL[0] + ((hour - rise) / (set - rise)) * (USUAL[1] - USUAL[0]);
    }

    return USUAL[1] + ((hour - set) / (24 - set)) * (24 - USUAL[1]);
}

const timeOfDay = (hour: number) => {
    const minutes = Math.round(hour * 6) * 10;

    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

/** The colour of the light through a day, as [hour, colour]. */
const DAYLIGHT: [number, Rgb][] = [
    [0, [62, 72, 128]],
    [4.5, [70, 80, 136]],
    [6, [196, 148, 166]],
    [7.2, [255, 212, 176]],
    [9, [255, 250, 240]],
    [16, [255, 250, 240]],
    [18, [255, 218, 168]],
    [19.3, [222, 138, 132]],
    [20.6, [112, 96, 156]],
    [22, [62, 72, 128]],
    [24, [62, 72, 128]],
];

function daylight(hour: number): Rgb {
    const next = DAYLIGHT.findIndex(([at]) => at > hour);
    const [fromHour, from] = DAYLIGHT[Math.max(0, next - 1)]!;
    const [toHour, to] = DAYLIGHT[next < 0 ? DAYLIGHT.length - 1 : next]!;
    const amount = clamp01((hour - fromHour) / (toHour - fromHour || 1));

    return [0, 1, 2].map((i) => from[i]! + (to[i]! - from[i]!) * amount) as Rgb;
}

export class Sky {
    hour = 9;
    timeMode: TimeMode = "cycle";
    weatherMode: WeatherMode = "auto";
    kind: WeatherKind = "clear";
    /** Weather forced on the world from beyond it, which no forecast can answer. */
    omen: WeatherKind | null = null;
    readonly now: Conditions = { ...WEATHER.clear };
    /** A lightning flash, decaying from 1. */
    flash = 0;
    /*
     * Distances travelled by wind-blown things. They are summed up step by step:
     * multiplying the clock by a changing wind would make everything jump.
     */
    blown = 0;
    swayPhase = 0;

    private rng: Rng;
    private untilChange = 25;
    /** How far high chaos has tinged the light, 0 to 1. */
    private unrest = 0;
    /** Today's sunrise and sunset, easing from one season's into the next. */
    private sun: [number, number] | null = null;

    constructor(seed: number) {
        this.rng = createRng(seed ^ 0x5c1);
    }

    private forecast(season: Season, chaos: number): WeatherKind {
        // The wilder things are, the likelier the sky is to turn strange.
        if (this.rng.chance(((chaos - UNNATURAL_FROM) / 100) * 0.75)) {
            return this.rng.pick(UNNATURAL);
        }

        const options = FORECAST[season];
        let roll = this.rng.range(
            0,
            options.reduce((sum, [, weight]) => sum + weight, 0),
        );

        for (const [kind, weight] of options) {
            roll -= weight;

            if (roll <= 0) {
                return kind;
            }
        }

        return "clear";
    }

    /** `chaos` is the level of the chaos meter, 0 to 100, which can bend the weather. */
    update(delta: number, season: Season, chaos = 0) {
        const [rise, set] = SUN[season];

        this.sun = this.sun
            ? [smooth(this.sun[0], rise, 0.05, delta), smooth(this.sun[1], set, 0.05, delta)]
            : [rise, set];

        if (this.timeMode === "cycle") {
            this.hour = (this.hour + (delta * 24) / DAY_SECONDS) % 24;
        } else {
            // Glide to the chosen hour the short way round the clock.
            const target = FIXED_HOURS[this.timeMode];
            const gap = ((target - this.hour + 36) % 24) - 12;

            this.hour = (this.hour + gap - smooth(gap, 0, 2.5, delta) + 24) % 24;
        }

        this.untilChange -= delta;

        const allowed =
            UNNATURAL.includes(this.kind) || FORECAST[season].some(([kind]) => kind === this.kind);

        if (this.weatherMode !== "auto") {
            this.kind = this.weatherMode;
        } else if (this.omen) {
            this.kind = this.omen;
            this.untilChange = 5;
        } else if (this.untilChange <= 0 || !allowed) {
            this.kind = this.forecast(season, chaos);
            this.untilChange = this.rng.range(35, 90);
        }

        const target = WEATHER[this.kind];

        for (const key of Object.keys(target) as (keyof Conditions)[]) {
            this.now[key] = smooth(this.now[key], target[key], 0.7, delta);
        }

        this.unrest = smooth(this.unrest, clamp01((chaos - 60) / 40), 0.3, delta);
        this.flash = smooth(this.flash, 0, 7, delta);
        this.blown += this.now.wind * delta;
        this.swayPhase += (1.1 + this.now.wind * 0.9) * delta;

        if (this.now.storm > 0.6 && this.rng.chance(delta * 0.14)) {
            this.flash = 1;
        }
    }

    private get usual(): number {
        return usualHour(this.hour, this.sun ?? USUAL);
    }

    get daylightHours(): string {
        const [rise, set] = this.sun ?? USUAL;

        return `Sunrise ${timeOfDay(rise)}, sunset ${timeOfDay(set)}`;
    }

    /** 0 at night to 1 in full daylight. */
    get sunlight(): number {
        return smoothstep(5.2, 7.6, this.usual) * (1 - smoothstep(18.4, 21, this.usual));
    }

    /** The colour everything is lit with, after weather. */
    get ambient(): Rgb {
        const [r, g, b] = daylight(this.usual);
        const gloom = this.now.cloud * 0.2 + this.now.storm * 0.18;
        const grey = (r + g + b) / 3;
        const overcast = this.now.cloud * 0.45;
        const lit = (channel: number, tint: number) =>
            Math.min(255, (channel + (grey - channel) * overcast) * (1 - gloom) * tint + this.flash * 190);
        const violet = Math.min(1, this.now.violet + this.unrest * 0.35);
        const ash = this.now.ash;

        return [
            lit(r, 0.97 * (1 - ash * 0.08)),
            lit(g, (1 - violet * 0.22) * (1 - ash * 0.14)),
            lit(b, 1.04 * (1 + violet * 0.06) * (1 - ash * 0.2)),
        ];
    }

    /** Which way shadows lean (-1 west to 1 east) and how long they are (0 to 1). */
    get shadow(): { lean: number; length: number; strength: number } {
        const progress = clamp01((this.usual - 5.5) / 14.5);
        const lean = (progress - 0.5) * 2;

        return {
            lean,
            length: 0.28 + Math.abs(lean) * 0.4,
            strength: this.sunlight * (1 - this.now.cloud * 0.75) * 0.28,
        };
    }

    get clock(): string {
        const hours = Math.floor(this.hour);
        const minutes = Math.floor((this.hour % 1) * 6) * 10;

        return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
    }
}
