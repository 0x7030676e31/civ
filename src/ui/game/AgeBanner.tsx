import { useEffect } from "react";
import { ERAS } from "../../game/eras";
import { BUILDING_RULES, FLOORS, ROADS } from "../../game/resources";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { BUILDABLE } from "./buildings";
import { gameStore, useGame } from "./gameStore";

const SPARKS = Array.from({ length: 28 }, (_, index) => index);
/** How long the moment lasts, in milliseconds, unless clicked away. */
const LINGER = 9000;

/** The moment a new age begins: the world holds still while it is announced. */
export function AgeBanner() {
    const arrival = useGame((state) => state.arrival);

    useEffect(() => {
        if (arrival === null) {
            return;
        }

        playSfx("flux-harvest");

        const timer = window.setTimeout(() => gameStore.getState().set({ arrival: null }), LINGER);

        return () => window.clearTimeout(timer);
    }, [arrival]);

    if (arrival === null) {
        return null;
    }

    const era = ERAS[arrival - 1]!;
    const unlocked = [
        ...BUILDABLE.filter((sprite) => BUILDING_RULES[sprite.id]!.era === arrival).map(({ id }) => id),
        ...[...ROADS, ...FLOORS].filter((surface) => surface.era === arrival).map(({ id }) => id),
    ];

    return (
        <button className="age-banner" onClick={() => gameStore.getState().set({ arrival: null })}>
            <span className="age-ring" />
            <span className="age-ring late" />
            {SPARKS.map((spark) => (
                <i
                    key={spark}
                    className="age-spark"
                    style={{
                        rotate: `${(spark * 360) / SPARKS.length}deg`,
                        animationDelay: `${(spark % 7) * 0.09}s`,
                    }}
                />
            ))}
            <span className="age-seal">
                <SpriteCanvas id={era.icon} scale={10} />
            </span>
            <span className="age-count">Era {era.numeral}</span>
            <span className="title age-name">The {era.name} Age</span>
            <span className="age-summary">{era.summary}</span>
            <span className="age-unlocks">
                {unlocked.map((id, index) => (
                    <span key={id} className="unlock" style={{ animationDelay: `${1.4 + index * 0.14}s` }}>
                        <SpriteCanvas id={id} scale={2} fit={48} />
                    </span>
                ))}
            </span>
            <span className="age-skip">Click to go on</span>
        </button>
    );
}
