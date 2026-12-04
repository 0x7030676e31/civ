import { createRng, type Rng } from "../core/rng";
import type { Season } from "../content/palette";
import { clamp01, smooth, smoothstep } from "../world/math";

/** Time of day and weather. Purely a description of the sky: it draws nothing and changes no rules. */

export type TimeMode = "cycle" | "dawn" | "noon" | "dusk" | "night";
export type WeatherKind = "clear" | "cloudy" | "rain" | "storm" | "snow" | "fog";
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
}

const WEATHER: Record<WeatherKind, Conditions> = {
    clear: { cloud: 0.15, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.2 },
    cloudy: { cloud: 0.75, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.45 },
    rain: { cloud: 0.85, rain: 0.6, snow: 0, fog: 0.15, storm: 0, wind: 0.5 },
    storm: { cloud: 1, rain: 1, snow: 0, fog: 0.2, storm: 1, wind: 1 },
    snow: { cloud: 0.8, rain: 0, snow: 0.8, fog: 0.2, storm: 0, wind: 0.35 },
    fog: { cloud: 0.4, rain: 0, snow: 0, fog: 1, storm: 0, wind: 0.08 },
};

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
    /** Today's sunrise and sunset, easing from one season's into the next. */
    private sun: [number, number] | null = null;

    constructor(seed: number) {
        this.rng = createRng(seed ^ 0x5c1);
    }

    private forecast(season: Season): WeatherKind {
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

    update(delta: number, season: Season) {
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

        const allowed = FORECAST[season].some(([kind]) => kind === this.kind);

        if (this.weatherMode !== "auto") {
            this.kind = this.weatherMode;
        } else if (this.untilChange <= 0 || !allowed) {
            this.kind = this.forecast(season);
            this.untilChange = this.rng.range(35, 90);
        }

        const target = WEATHER[this.kind];

        for (const key of Object.keys(target) as (keyof Conditions)[]) {
            this.now[key] = smooth(this.now[key], target[key], 0.7, delta);
        }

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

        return [lit(r, 0.97), lit(g, 1), lit(b, 1.04)];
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
