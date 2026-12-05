import { SpriteCanvas } from "../SpriteCanvas";
import { useGame } from "./gameStore";

/** Everything the settlement holds, how much room there is for it, and what it is worth as food. */
export function StoresPanel() {
    const snapshot = useGame((state) => state.snapshot);

    if (!snapshot) {
        return null;
    }

    const { goods, food, appetite } = snapshot;
    const days = appetite ? food / appetite : 0;
    const spilling = goods.filter((good) => good.amount > good.room);

    const table = (title: string, entries: typeof goods) => (
        <div className="goods">
            <b>{title}</b>
            {entries.map((good) => (
                <div className={`good-line ${good.amount || good.room > 40 ? "" : "none"}`} key={good.id}>
                    <SpriteCanvas id={`good-${good.id}`} scale={2} />
                    <span>{good.name}</span>
                    <span className={`num ${good.amount > good.room ? "warn" : ""}`}>
                        {good.amount} / {good.room}
                    </span>
                    <span className="num dim">
                        {good.value ? `${Math.floor(good.amount * good.value)} food` : ""}
                    </span>
                </div>
            ))}
        </div>
    );

    return (
        <div className="panel drop scrolls stores-panel">
            <span>
                <b>{Math.floor(food)} food</b> in all, enough for {days.toFixed(1)} days
            </span>
            {table(
                "Materials",
                goods.filter((good) => !good.value),
            )}
            {table(
                "Food",
                goods.filter((good) => good.value),
            )}
            <span className={spilling.length ? "warn" : "dim"}>
                {spilling.length
                    ? `No room for ${spilling.map((good) => good.name.toLowerCase()).join(", ")}: it spoils outside.`
                    : "Everything is under cover. Click a storehouse to set what it holds."}
            </span>
        </div>
    );
}
