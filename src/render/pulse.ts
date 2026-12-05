import type { Outbreak } from "../chaos/outbreaks";
import type { World } from "../settlement/world";

/**
 * The throb of an outbreak. It beats harder and faster the riper it is and the
 * wilder things are, both everywhere and just there.
 */
export function pulseOf(world: World, outbreak: Outbreak) {
    const heat = Math.max(0, world.chaos.heat.at(outbreak.tx, outbreak.ty));
    const intensity = Math.min(
        1.8,
        0.35 + outbreak.strength * 0.4 + (world.chaos.level / 100) * 0.8 + heat * 0.4,
    );
    // Seconds of play, so that a paused world holds its breath.
    const phase = (world.elapsed * (0.35 + intensity * 0.45) + outbreak.id * 0.37) % 1;
    // A double thump, like a heart.
    const thump = (at: number) => Math.exp(-(((phase - at) / 0.07) ** 2));

    return { intensity, phase, beat: Math.min(1, thump(0.12) + thump(0.34) * 0.65) };
}
