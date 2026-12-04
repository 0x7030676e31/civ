import { SEASONS, type Season } from "../content/palette";
import { DAY_SECONDS } from "../atmosphere/sky";

export const DAYS_PER_SEASON = 3;
/** Until this many days have passed, nobody starves or leaves and nothing is raided or wrecked. */
export const GRACE_DAYS = 5;
/** The settlement is founded in the morning. */
export const FIRST_HOUR = 7;

/** Days elapsed since the founding, with fractions. */
export function daysElapsed(seconds: number): number {
    return seconds / DAY_SECONDS;
}

/** The day number shown to the player, starting at 1. It turns over at midnight. */
export function dayNumber(seconds: number): number {
    return Math.floor(daysElapsed(seconds) + FIRST_HOUR / 24) + 1;
}

export function seasonAt(seconds: number): Season {
    return SEASONS[Math.floor((dayNumber(seconds) - 1) / DAYS_PER_SEASON) % SEASONS.length]!;
}

export function inGrace(seconds: number): boolean {
    return dayNumber(seconds) <= GRACE_DAYS;
}
