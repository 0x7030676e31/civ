import { useState } from "react";
import type { Threat } from "../../balance/expedition";
import { cover } from "../../settlement/expedition";
import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../audioBridge";
import { useGame } from "./gameStore";

const MAX = 4;

const THREAT_TEXT = {
    beasts: "fighters answer it",
    exposure: "providers answer it",
    chaos: "warders answer it",
} as Record<string, string>;

const COVER_TEXT = {
    well: "Well covered against what is there.",
    thin: "Thinly covered: somebody is likely to be hurt.",
    open: "Open to it: expect people to be hurt, and a small chance of worse.",
};

/** An old place out in the wild, and the party that might be sent to it. */
export function SiteCard({ world }: { world: World }) {
    const site = useGame((state) => state.snapshot?.sites.find((entry) => entry.id === state.site));
    const set = useGame((state) => state.set);
    const travellers = useGame((state) => state.snapshot?.travellers ?? []);
    const [chosen, setChosen] = useState<number[]>([]);
    const [guard, setGuard] = useState<number | null>(null);

    if (!site) {
        return null;
    }

    // Anyone who is no longer free drops out of the choice.
    const picked = chosen.filter((id) => travellers.some((person) => person.id === id));

    const toggle = (id: number) => {
        const next = picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id].slice(0, MAX);

        setChosen(next);

        if (guard === id && !next.includes(id)) {
            setGuard(null);
        }
    };

    const party = picked.map((id) => ({
        id,
        job: travellers.find((person) => person.id === id)!.job,
        guard: id === guard,
    }));
    const held = cover(party, {
        threat: site.danger.threat as Threat,
        level: site.danger.level,
        name: site.danger.name,
    });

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
                    <span className="dim">
                        The danger raises what it pays: about {site.danger.pays.toFixed(1)} times the usual
                        haul, and a quarter more if the party comes through unhurt.
                    </span>

                    <span className={`danger ${site.danger.threat}`}>
                        Danger: {site.danger.word}. Expect {site.danger.name}
                        {" ("}
                        {THREAT_TEXT[site.danger.threat]}
                        {")."}
                    </span>

                    {site.party.length ? (
                        <>
                            <span>On their way: {site.party.join(", ")}</span>
                            {site.meeting ? <span className="note">{site.meeting}</span> : null}
                            <button
                                className="btn sm"
                                onClick={() => playSfx(world.callBack(site.id) ? "ui-click" : "ui-error")}
                            >
                                Call them back
                            </button>
                        </>
                    ) : (
                        <>
                            <b>Send an expedition</b>
                            <span className="dim">
                                Choose up to {MAX} people and, if you like, a guardian: the one who stands in
                                front and takes the first blow. Without one the party moves faster but is more
                                exposed.
                            </span>
                            <div className="row spread">
                                <b>Party</b>
                                <span className="dim">
                                    {picked.length} of {MAX}
                                </span>
                            </div>
                            <div className="roster">
                                {travellers.length ? (
                                    travellers.map((person) => {
                                        const going = picked.includes(person.id);
                                        const leads = guard === person.id;

                                        return (
                                            <div key={person.id} className={`member ${going ? "going" : ""}`}>
                                                <button className="pick" onClick={() => toggle(person.id)}>
                                                    <span className="tick">{going ? "✓" : ""}</span>
                                                    <span className="who">{person.name}</span>
                                                    <span className="dim">{person.role}</span>
                                                </button>
                                                <button
                                                    className={`btn sm guard ${leads ? "primary" : ""}`}
                                                    style={{ visibility: going ? "visible" : "hidden" }}
                                                    onClick={() => setGuard(leads ? null : person.id)}
                                                >
                                                    {leads ? "Guardian" : "Guard"}
                                                </button>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <span className="dim">Nobody is free to go.</span>
                                )}
                            </div>
                            {picked.length ? (
                                <span className={`cover ${held}`}>{COVER_TEXT[held]}</span>
                            ) : null}
                            <button
                                className="btn primary"
                                disabled={!picked.length}
                                onClick={() => {
                                    const sent = world.expedition(site.id, picked, guard);

                                    playSfx(sent ? "place-building" : "ui-error");

                                    if (sent) {
                                        setChosen([]);
                                        setGuard(null);
                                    }
                                }}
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
