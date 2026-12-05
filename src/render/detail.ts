export type Quality = "auto" | "high" | "medium" | "low";
export type Level = Exclude<Quality, "auto">;

/** The finer choices a player can make on top of a level. Each only ever takes away. */
export interface Graphics {
    sway: boolean;
    shadows: boolean;
    particles: "full" | "few" | "none";
    sharpness: "auto" | "full" | "half";
    chaosEffects: "full" | "gentle" | "off";
    frameLimit: "none" | "60" | "30";
}

export const DEFAULT_GRAPHICS: Graphics = {
    sway: true,
    shadows: true,
    particles: "full",
    sharpness: "auto",
    chaosEffects: "full",
    frameLimit: "none",
};

/** Which of the finer touches are worth drawing at the moment. */
export interface Detail {
    /** Vegetation moving in the wind. */
    sway: boolean;
    treeShadows: boolean;
    glints: boolean;
    cloudShadows: boolean;
    /** Share of the weather particles that are drawn, 0 to 1. */
    particles: number;
    /** Pixels drawn per screen pixel. */
    resolution: number;
}

/** Below this zoom, small movements cannot be made out, and there is the most to draw. */
const NEAR = 1.6;

const PARTICLES = { full: 1, few: 0.4, none: 0 };
const LEVELS = {
    high: { sway: true, shadows: true, glints: true, clouds: true, particles: 1 },
    medium: { sway: false, shadows: true, glints: true, clouds: true, particles: 0.7 },
    low: { sway: false, shadows: false, glints: false, clouds: false, particles: 0.4 },
};

export function detailFor(zoom: number, level: Level, graphics: Graphics = DEFAULT_GRAPHICS): Detail {
    const near = zoom >= NEAR;
    // Zoomed out, the view covers more ground: thinning keeps the number on screen steady.
    const spread = Math.min(1, (zoom / 2) ** 2);
    const base = LEVELS[level];
    // At twice zoom and closer, every art pixel covers at least 2x2 on screen, so drawing
    // a quarter of the pixels and scaling up looks all but the same.
    const automatic = level === "low" && zoom >= 1.9 ? 0.5 : 1;

    return {
        sway: near && base.sway && graphics.sway,
        treeShadows: near && base.shadows && graphics.shadows,
        glints: near && base.glints,
        cloudShadows: base.clouds && graphics.shadows,
        particles: spread * base.particles * PARTICLES[graphics.particles],
        resolution: { auto: automatic, full: 1, half: 0.5 }[graphics.sharpness],
    };
}

/** Frame rate under which "auto" quality gives up the finer touches, and for how long it must last. */
const SLOW_FPS = 42;
const SLOW_SECONDS = 4;

/** Watches the frame rate and settles on low quality if the machine cannot keep up. */
export class QualityGovernor {
    private slowFor = 0;
    private gaveUp = false;
    private quality: Quality = "auto";

    level(quality: Quality, fps: number, delta: number, limit: Graphics["frameLimit"]): Level {
        if (quality !== this.quality) {
            this.quality = quality;
            this.slowFor = 0;
            this.gaveUp = false;
        }

        if (quality !== "auto") {
            return quality;
        }

        // A frame limit the player asked for is not a struggling machine.
        const slow = fps < (limit === "30" ? 24 : SLOW_FPS);

        this.slowFor = slow ? this.slowFor + delta : 0;
        this.gaveUp ||= this.slowFor > SLOW_SECONDS;

        return this.gaveUp ? "low" : "high";
    }
}
