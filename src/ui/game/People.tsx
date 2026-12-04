import { JOB_HINTS, JOB_NAMES, JOBS, type Job } from "../../game/jobs";
import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { useGame } from "./gameStore";

/** How many people work each job. Workers move to and from the unassigned. */
export function JobsPanel({ world }: { world: World }) {
    const jobs = useGame((state) => state.snapshot?.jobs);
    const showVillagers = useGame((state) => state.showVillagers);
    const set = useGame((state) => state.set);

    if (!jobs) {
        return null;
    }

    const change = (job: Job, by: 1 | -1) => {
        playSfx(world.changeJob(job, by) ? "ui-click" : "ui-error");
    };

    return (
        <div className="panel hud-jobs">
            <div className="row spread">
                <b>Jobs</b>
                <span className={`num ${jobs.idle ? "" : "dim"}`}>{jobs.idle} unassigned</span>
            </div>

            {JOBS.filter((job) => job !== "idle").map((job) => (
                <div className="job" key={job} title={JOB_HINTS[job]}>
                    <span>{JOB_NAMES[job]}</span>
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
                        disabled={!jobs.idle}
                        onClick={() => change(job, 1)}
                        aria-label={`more ${JOB_NAMES[job]}`}
                    >
                        +
                    </button>
                </div>
            ))}

            <button
                className={`btn sm ${showVillagers ? "active" : ""}`}
                onClick={() => set({ showVillagers: !showVillagers })}
            >
                Villagers <span className="num dim">V</span>
            </button>
        </div>
    );
}

/** Everyone by name, and a closer look at whoever is selected. */
export function VillagerPanel({ onLook }: { onLook: (id: number) => void }) {
    const villagers = useGame((state) => state.snapshot?.villagers);
    const open = useGame((state) => state.showVillagers);
    const selected = useGame((state) => state.selected);
    const set = useGame((state) => state.set);

    if (!open || !villagers) {
        return null;
    }

    return (
        <div className="panel hud-villagers">
            <div className="row spread">
                <b>Villagers</b>
                <button className="btn sm ghost" onClick={() => set({ showVillagers: false })}>
                    Close
                </button>
            </div>

            <div className="villager-list">
                {villagers.map((villager) => (
                    <button
                        key={villager.id}
                        className={`villager ${villager.id === selected ? "active" : ""}`}
                        onClick={() => {
                            set({ selected: villager.id, follow: false });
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
                            <b>{villager.name}</b> <span className="dim">{JOB_NAMES[villager.job]}</span>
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

    if (selected === null || !villager) {
        return null;
    }

    return (
        <div className="panel hud-card">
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
                <dt>Carrying</dt>
                <dd>{villager.carrying ?? "nothing"}</dd>
                <dt>Job</dt>
                <dd>
                    <select
                        value={villager.job}
                        onChange={(event) => world.assign(villager.id, event.target.value as Job)}
                    >
                        {JOBS.map((job) => (
                            <option key={job} value={job}>
                                {JOB_NAMES[job]}
                            </option>
                        ))}
                    </select>
                </dd>
            </dl>
            <span className="dim">{JOB_HINTS[villager.job]}</span>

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
