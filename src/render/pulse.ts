import type { Outbreak } from "../chaos/outbreaks";
import type { World } from "../settlement/world";

/**
 * The slow swell of an outbreak. It comes a little quicker and fuller the riper it
 * is and the wilder things are, both everywhere and just there.
 */
export function pulseOf(world: World, outbreak: Outbreak) {
    const heat = Math.max(0, world.chaos.heat.at(outbreak.tx, outbreak.ty));
    const intensity = Math.min(
        1.8,
        0.35 + outbreak.strength * 0.4 + (world.chaos.level / 100) * 0.8 + heat * 0.4,
    );
    // Seconds of play, so that a paused world holds its breath.
    const phase = (world.elapsed * (0.14 + intensity * 0.1) + outbreak.id * 0.37) % 1;
    const swell = (0.5 - 0.5 * Math.cos(phase * Math.PI * 2)) ** 1.5;

    return { intensity, phase, beat: swell };
}
