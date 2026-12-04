export type Quality = "auto" | "high" | "low";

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

export function detailFor(zoom: number, low: boolean): Detail {
    const near = zoom >= NEAR;
    // Zoomed out, the view covers more ground: thinning keeps the number on screen steady.
    const spread = Math.min(1, (zoom / 2) ** 2);

    return {
        sway: near && !low,
        treeShadows: near && !low,
        glints: near && !low,
        cloudShadows: !low,
        particles: spread * (low ? 0.4 : 1),
        // At twice zoom and closer, every art pixel covers at least 2x2 on screen, so drawing
        // a quarter of the pixels and scaling up looks all but the same.
        resolution: low && zoom >= 1.9 ? 0.5 : 1,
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

    isLow(quality: Quality, fps: number, delta: number): boolean {
        if (quality !== this.quality) {
            this.quality = quality;
            this.slowFor = 0;
            this.gaveUp = false;
        }

        if (quality !== "auto") {
            return quality === "low";
        }

        this.slowFor = fps < SLOW_FPS ? this.slowFor + delta : 0;
        this.gaveUp ||= this.slowFor > SLOW_SECONDS;

        return this.gaveUp;
    }
}
