import type { Sky } from "../atmosphere/sky";

/** What the sky currently does to life in the world. These are rules, not decoration. */
export interface Conditions {
    night: boolean;
    /** Dawn or dusk, when fish and game stir. */
    twilight: boolean;
    storm: boolean;
    /** Weather born of chaos. */
    ash: boolean;
    violet: boolean;
    /** Share of normal walking speed over open ground, and on roads and foundations. */
    pace: number;
    pavedPace: number;
    /** How eagerly fish leap, as a multiple of a calm day. */
    leaping: number;
    birds: boolean;
    butterflies: boolean;
    /** A name for the moment and what it is doing, for the player. */
    title: string;
    notes: string[];
}

/** How much of the slowing from weather is still felt on a made surface. */
const PAVED_SHARE = 0.35;

export const CALM: Conditions = {
    night: false,
    twilight: false,
    storm: false,
    ash: false,
    violet: false,
    pace: 1,
    pavedPace: 1,
    leaping: 1,
    birds: true,
    butterflies: true,
    title: "Fair weather",
    notes: ["Everyone is at work"],
};

/** `sleepless` is so while a trial keeps everyone up. */
export function conditionsOf(sky: Sky, sleepless = false): Conditions {
    const { rain, snow, fog, storm: thunder, ash: ashes, violet: haze } = sky.now;
    const ash = ashes > 0.4;
    const violet = haze > 0.5;
    const night = sky.sunlight < 0.2;
    const twilight = !night && sky.sunlight < 0.95;
    const storm = thunder > 0.5;
    const wet = !storm && rain > 0.3;
    const pace = Math.max(
        0.5,
        1 - rain * 0.22 - snow * 0.42 - fog * 0.15 - ashes * 0.18 - (night ? 0.08 : 0),
    );
    const pavedPace = 1 - (1 - pace) * PAVED_SHARE;
    const notes: string[] = [];
    let title = "Fair weather";

    if (storm && violet) {
        title = "Violet storm";
        notes.push("Everyone takes shelter", "Outbreaks come twice as often");
    } else if (storm) {
        title = "Storm";
        notes.push("Everyone takes shelter", "Animals hunker down");
    } else if (night) {
        title = "Night";
        notes.push(
            sleepless ? "Nobody sleeps through a trial" : "People sleep, except the flux-weaver",
            "Herds rest while wolves roam",
        );
    } else {
        if (twilight) {
            title = sky.hour < 12 ? "Dawn" : "Dusk";
            notes.push("Fish are leaping");
        }

        if (wet) {
            title = "Rain";
            notes.push("Birds and butterflies hide", "Fish are leaping");
        } else if (snow > 0.3) {
            title = "Snow";
        } else if (fog > 0.4) {
            title = "Fog";
        }
    }

    if (ash) {
        title = "Ashfall";
        notes.push("Crops grow half as fast", "The ash comes from nowhere");
    } else if (violet && !storm) {
        title = "Flux mist";
        notes.push("Flux-weavers draw more", "Animals turn strange sooner");
    }

    if (!storm && pace < 0.95) {
        notes.push(
            `Walking ${Math.round((1 - pace) * 100)}% slower, ${Math.round((1 - pavedPace) * 100)}% on roads`,
        );
    }

    return {
        night,
        twilight,
        storm,
        ash,
        violet,
        pace,
        pavedPace,
        leaping: storm ? 0 : (twilight ? 1.8 : night ? 0.4 : 1) * (wet ? 1.5 : 1),
        birds: !night && !storm && rain < 0.3,
        butterflies: !night && !storm && rain < 0.2 && snow < 0.1,
        title,
        notes: notes.length ? [...new Set(notes)] : ["Everyone is at work"],
    };
}
