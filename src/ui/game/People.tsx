import { ERAS } from "../../game/eras";
import { JOB_ERA, JOB_HINTS, JOB_NAMES, JOBS, type Job } from "../../game/jobs";
import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../audioBridge";
import { inspect, useGame } from "./gameStore";
import { Dropdown } from "./Widgets";
import { Tip, TipText } from "./Tooltip";

/** How many people work each job. Workers move to and from the unassigned. */
function Jobs({ world }: { world: World }) {
    const jobs = useGame((state) => state.snapshot?.jobs);
    const era = useGame((state) => state.snapshot?.era ?? 1);

    if (!jobs) {
        return null;
    }

    const change = (job: Job, by: 1 | -1) => {
        playSfx(world.changeJob(job, by) ? "ui-click" : "ui-error");
    };

    return (
        <div className="jobs scrolls">
            <div className="row spread">
                <b>Jobs</b>
                <span className={`num ${jobs.idle ? "" : "dim"}`}>{jobs.idle} unassigned</span>
            </div>

            {JOBS.filter((job) => job !== "idle").map((job) => (
                <div className={`job ${(JOB_ERA[job] ?? 1) > era ? "locked" : ""}`} key={job}>
                    <Tip
                        block
                        content={
                            <TipText title={JOB_NAMES[job]}>
                                <span>{JOB_HINTS[job]}</span>
                                <span className="dim">Whoever has practised least is moved first.</span>
                                {(JOB_ERA[job] ?? 1) > era ? (
                                    <span className="warn">From the {ERAS[JOB_ERA[job]! - 1]!.name} era</span>
                                ) : null}
                            </TipText>
                        }
                    >
                        <span>{JOB_NAMES[job]}</span>
                    </Tip>
                    <button
                        className="btn sm"
                        disabled={!jobs[job]}
                        onClick={() => change(job, -1)}
                        aria-label={`fewer ${JOB_NAMES[job]}`}
                    >
                        −
                    </button>
                    <span className="num">{jobs[job]}</span>
                    <button
                        className="btn sm"
                        disabled={!jobs.idle || (JOB_ERA[job] ?? 1) > era}
                        onClick={() => change(job, 1)}
                        aria-label={`more ${JOB_NAMES[job]}`}
                    >
                        +
                    </button>
                </div>
            ))}
        </div>
    );
}

/** The old places that have been sighted, so that none needs hunting for twice. */
function Places({ onLook }: { onLook: (id: string) => void }) {
    const sites = useGame((state) => state.snapshot?.sites);
    const open = sites?.filter((site) => !site.emptied) ?? [];

    return (
        <div className="places">
            <b>Places sighted</b>
            {open.length ? null : <span className="dim">None yet. Explorers find them</span>}
            {open.map((site) => (
                <button
                    key={site.id}
                    className="villager place"
                    onClick={() => {
                        inspect({ site: site.id });
                        onLook(site.id);
                    }}
                >
                    <SpriteCanvas id="icon-explore" scale={2} />
                    <span>
                        <b>{site.name}</b>
                        <span className="dim doing">
                            {site.party.length ? `${site.party.join(", ")} on the way` : site.where}
                        </span>
                    </span>
                </button>
            ))}
        </div>
    );
}

export function PeoplePanel({
    world,
    onLook,
    onLookAtSite,
}: {
    world: World;
    onLook: (id: number) => void;
    onLookAtSite: (id: string) => void;
}) {
    const villagers = useGame((state) => state.snapshot?.villagers);
    const selected = useGame((state) => state.selected);

    return (
        <div className="panel drop people-panel">
            <div className="stack scrolls jobs-column">
                <Jobs world={world} />
                <Places onLook={onLookAtSite} />
            </div>

            <div className="villager-list scrolls">
                {villagers?.map((villager) => (
                    <button
                        key={villager.id}
                        className={`villager ${villager.id === selected ? "active" : ""}`}
                        onClick={() => {
                            inspect({ selected: villager.id });
                            onLook(villager.id);
                        }}
                    >
                        <SpriteCanvas
                            id="citizen"
                            variant={villager.job}
                            animation="idle-down"
                            scale={1}
                            fps={0}
                        />
                        <span>
                            <b>{villager.name}</b>{" "}
                            <span className="dim">
                                {JOB_NAMES[villager.job]}
                                {villager.job === "idle" ? "" : ` · level ${villager.level}`}
                            </span>
                            {villager.hurt ? <span className="warn"> injured</span> : null}
                            <span className="dim doing">{villager.activity}</span>
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}

export function VillagerCard({ world, onLook }: { world: World; onLook: (id: number) => void }) {
    const selected = useGame((state) => state.selected);
    const follow = useGame((state) => state.follow);
    const villager = useGame((state) =>
        state.snapshot?.villagers.find((entry) => entry.id === state.selected),
    );
    const set = useGame((state) => state.set);
    const era = useGame((state) => state.snapshot?.era ?? 1);

    if (selected === null || !villager) {
        return null;
    }

    return (
        <div className="panel hud-card scrolls">
            <div className="row spread">
                <div className="row" style={{ gap: 8 }}>
                    <SpriteCanvas id="citizen" variant={villager.job} animation="walk-down" scale={2} />
                    <b>{villager.name}</b>
                </div>
                <button className="btn sm ghost" onClick={() => set({ selected: null, follow: false })}>
                    Close
                </button>
            </div>

            <dl className="kv">
                <dt>Doing</dt>
                <dd>{villager.activity}</dd>
                {villager.inside ? (
                    <>
                        <dt>Inside</dt>
                        <dd>{villager.inside}</dd>
                    </>
                ) : null}
                <dt>Carrying</dt>
                <dd>{villager.carrying ?? "nothing"}</dd>
                <dt>Health</dt>
                <dd className={villager.hurt ? "warn" : ""}>
                    {villager.hurt ? "Injured: another blow could be the last" : "Well"}
                </dd>
                {villager.job === "idle" ? null : (
                    <>
                        <dt>Level</dt>
                        <dd>
                            {villager.level} · {villager.title}
                            <span className="levelbar">
                                <span style={{ width: `${Math.round(villager.progress * 100)}%` }} />
                            </span>
                            {villager.level >= villager.cap ? (
                                <span className="dim block">As far as this age allows</span>
                            ) : null}
                        </dd>
                    </>
                )}
                <dt>Job</dt>
                <dd>
                    <Dropdown
                        label="Job"
                        value={villager.job}
                        options={JOBS.map((job) => ({
                            value: job,
                            label: JOB_NAMES[job],
                            disabled: (JOB_ERA[job] ?? 1) > era,
                        }))}
                        onChange={(job) => world.assign(villager.id, job)}
                    />
                </dd>
            </dl>
            <span className="dim">{JOB_HINTS[villager.job]}</span>
            {villager.job === "idle" ? null : (
                <span className="dim">
                    Work teaches: the practised work faster, bring home more now and then, and fight harder.
                    Changing trade starts the new one at level 1.
                </span>
            )}

            <div className="row">
                <button className="btn sm" onClick={() => onLook(villager.id)}>
                    Look
                </button>
                <button
                    className={`btn sm ${follow ? "active" : ""}`}
                    onClick={() => set({ follow: !follow })}
                >
                    {follow ? "Following" : "Follow"}
                </button>
            </div>
        </div>
    );
}
