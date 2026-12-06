import { SpriteCanvas } from "../SpriteCanvas";

/** An amount of embers, the way they are always shown: the coal, then the figure. */
export function Embers({ amount, big = false }: { amount: number; big?: boolean }) {
    return (
        <span className={`embers-figure ${big ? "big" : ""}`}>
            <SpriteCanvas id="icon-ember" scale={big ? 3 : 2} />
            <span className="figure">{amount}</span>
        </span>
    );
}
