import { useEffect } from "react";
import { gameStore, useGame } from "./gameStore";

/** How long the name of a new stage stays up, in milliseconds. */
const LINGER = 4500;

/** Names each stage of the Grand Chaos as it breaks, without holding anything up. */
export function Herald() {
    const herald = useGame((state) => state.herald);

    useEffect(() => {
        if (!herald) {
            return;
        }

        const timer = window.setTimeout(() => gameStore.getState().set({ herald: null }), LINGER);

        return () => window.clearTimeout(timer);
    }, [herald]);

    if (!herald) {
        return null;
    }

    return (
        <div className="herald" key={herald.key}>
            <span className="title">{herald.title}</span>
            <span>{herald.text}</span>
        </div>
    );
}
