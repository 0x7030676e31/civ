import { useState } from "react";
import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { useGame } from "./gameStore";

const PARTIES = [1, 2, 3];

/** An old place out in the wild, and the party that might be sent to it. */
export function SiteCard({ world }: { world: World }) {
    const site = useGame((state) => state.snapshot?.sites.find((entry) => entry.id === state.site));
    const set = useGame((state) => state.set);
    const [size, setSize] = useState(2);

    if (!site) {
        return null;
    }

    return (
        <div className="panel hud-card scrolls">
            <div className="row spread">
                <div className="row" style={{ gap: 8 }}>
                    <SpriteCanvas id="icon-explore" scale={3} />
                    <div>
                        <b>{site.name}</b>
                        <span className="dim block">{site.where}</span>
                    </div>
                </div>
                <button className="btn sm ghost" onClick={() => set({ site: null })}>
                    Close
                </button>
            </div>

            <span>{site.about}</span>

            {site.emptied ? (
                <>
                    <span className="dim">
                        Nothing is left here. Builders can cart it away, saving {site.salvage}.
                    </span>
                    <button
                        className={`btn sm ${site.clearing ? "active" : ""}`}
                        onClick={() =>
                            playSfx(world.clearSite(site.id, !site.clearing) ? "ui-click" : "ui-error")
                        }
                    >
                        {site.clearing ? "Leave it standing" : "Clear it away"}
                    </button>
                </>
            ) : (
                <>
                    <span className="grace">{site.promise}</span>

                    {site.party.length ? (
                        <span>On their way: {site.party.join(", ")}</span>
                    ) : (
                        <>
                            <b>Send an expedition</b>
                            <span className="dim">
                                A larger party brings back more and is safer. Explorers and idle hands go
                                first.
                            </span>
                            <div className="row">
                                {PARTIES.map((option) => (
                                    <button
                                        key={option}
                                        className={`btn sm ${size === option ? "active" : "ghost"}`}
                                        onClick={() => setSize(option)}
                                    >
                                        {option} {option === 1 ? "person" : "people"}
                                    </button>
                                ))}
                            </div>
                            <button
                                className="btn primary"
                                onClick={() =>
                                    playSfx(world.expedition(site.id, size) ? "place-building" : "ui-error")
                                }
                            >
                                Set out
                            </button>
                        </>
                    )}
                </>
            )}
        </div>
    );
}
