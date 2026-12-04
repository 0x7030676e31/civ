import { SpriteCanvas } from "../SpriteCanvas";
import { Logo } from "../Logo";
import { chaosBand, useLab } from "./labStore";
import { playSfx } from "./audioBridge";

export function UiKit() {
    const chaos = useLab((s) => s.chaos ?? 0.1);
    const band = chaosBand(chaos);

    return (
        <div className="lab-page">
            <section className="grid-3">
                <div className="panel stack">
                    <span className="tag">Title · Jacquard 24</span>
                    <h1 className="title" style={{ fontSize: 64, color: "var(--amber)" }}>
                        The Iron Age
                    </h1>
                    <p className="dim" style={{ fontSize: 13 }}>
                        A pixel blackletter for era names, endings and the logo. Use it rarely, so it keeps
                        its weight.
                    </p>
                </div>
                <div className="panel stack">
                    <span className="tag">Interface · Pixelify Sans</span>
                    <p style={{ fontSize: 20, fontWeight: 600 }}>Assign 3 woodcutters</p>
                    <p>
                        Body text, tooltips and panels. It stays readable at 15px and sits cleanly on the 2px
                        grid.
                    </p>
                </div>
                <div className="panel stack">
                    <span className="tag">Numbers · Silkscreen</span>
                    <p className="num" style={{ fontSize: 22 }}>
                        412 +14 · 23:14
                    </p>
                    <p className="dim" style={{ fontSize: 13 }}>
                        Counters, timers and hotkeys. Monospaced-looking, so numbers don't jitter as they
                        change.
                    </p>
                </div>
            </section>

            <section className="grid-2">
                <div className="panel stack">
                    <h3>Buttons</h3>
                    <div className="row">
                        <button className="btn primary" onClick={() => playSfx("place-building")}>
                            Build
                        </button>
                        <button className="btn" onClick={() => playSfx("ui-click")}>
                            Assign
                        </button>
                        <button className="btn flux" onClick={() => playSfx("flux-harvest")}>
                            Harvest flux
                        </button>
                        <button className="btn ghost" onClick={() => playSfx("ui-click")}>
                            Cancel
                        </button>
                        <button className="btn" disabled onClick={() => playSfx("ui-error")}>
                            Locked
                        </button>
                    </div>
                    <h3 style={{ marginTop: 8 }}>Meters</h3>
                    <div className="stack" style={{ gap: 12 }}>
                        <div className="row" style={{ justifyContent: "space-between" }}>
                            <span>
                                Chaos band: <b>{band.label}</b>
                            </span>
                            <span className="num dim">{Math.round(chaos * 100)}%</span>
                        </div>
                        <div className="band">
                            <i />
                            <i />
                            <i />
                            <i />
                            <span className="marker" style={{ left: `${chaos * 100}%` }} />
                        </div>
                        <div className="row" style={{ justifyContent: "space-between" }}>
                            <span>Grand Chaos clock</span>
                            <span className="num dim">72%</span>
                        </div>
                        <div className="clock">
                            <i style={{ width: "72%" }} />
                        </div>
                        <div className="row" style={{ justifyContent: "space-between" }}>
                            <span>Granary</span>
                            <span className="num dim">640 / 800</span>
                        </div>
                        <div className="meter">
                            <i style={{ width: "80%" }} />
                        </div>
                    </div>
                </div>

                <div className="panel stack">
                    <div className="row" style={{ gap: 12 }}>
                        <SpriteCanvas id="smithy" scale={2} />
                        <div>
                            <h3 style={{ margin: 0 }}>Bronze Smithy</h3>
                            <span className="tag">Era III</span>{" "}
                            <span className="dim" style={{ fontSize: 13 }}>
                                Production
                            </span>
                        </div>
                    </div>
                    <dl className="kv">
                        <dt>Workers</dt>
                        <dd className="row" style={{ gap: 4 }}>
                            <SpriteCanvas id="citizen" variant="smith" animation="idle-down" scale={2} />
                            <SpriteCanvas id="citizen" variant="smith" animation="idle-down" scale={2} />
                            <span className="dim">2 / 3</span>
                        </dd>
                        <dt>Recipe</dt>
                        <dd>2 copper + 1 tin → 2 bronze</dd>
                        <dt>Output</dt>
                        <dd className="num">4.2 / min</dd>
                        <dt>Chaos</dt>
                        <dd className="num" style={{ color: "var(--amber)" }}>
                            +0.3 / min (smoke, noise)
                        </dd>
                        <dt>Condition</dt>
                        <dd>
                            <div className="meter" style={{ width: 140 }}>
                                <i style={{ width: "64%", background: "var(--amber)" }} />
                            </div>
                        </dd>
                    </dl>
                    <div className="row">
                        <button className="btn sm">Priority ▲</button>
                        <button className="btn sm">Pause</button>
                        <button className="btn sm ghost">Demolish</button>
                    </div>
                </div>
            </section>

            <section>
                <h3>Event cards: one accent per chaos phase</h3>
                <div className="grid-2" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
                    <div className="panel event nature">
                        <div>
                            <b>Salmon run</b>
                            <span className="dim">The lake teems. Fishers +50% for one season.</span>
                        </div>
                    </div>
                    <div className="panel event society">
                        <div>
                            <b>Heresy spreads</b>
                            <span className="dim">A new idea is mutating along the trade road.</span>
                        </div>
                    </div>
                    <div className="panel event systems">
                        <div>
                            <b>Market crash</b>
                            <span className="dim">Coin loses value. Workshops slow.</span>
                        </div>
                    </div>
                    <div className="panel event reality glitch">
                        <div>
                            <b>Rift opens</b>
                            <span className="dim">Flux +40. Something walks out.</span>
                        </div>
                    </div>
                </div>
            </section>

            <section className="grid-2">
                <div className="panel parchment stack">
                    <span className="tag">The Chronicle · page 7</span>
                    <h2 className="title" style={{ fontSize: 44 }}>
                        The Lakefolk of “civ”
                    </h2>
                    <dl className="kv" style={{ color: "var(--bark)" }}>
                        <dt style={{ color: "var(--wood)" }}>Origin</dt>
                        <dd>Lakefolk, temperate lake shore</dd>
                        <dt style={{ color: "var(--wood)" }}>Reached</dt>
                        <dd>Era V · Crown</dd>
                        <dt style={{ color: "var(--wood)" }}>Ending</dt>
                        <dd>
                            <b>The Iron Silence</b>: ordered, safe, and frozen forever
                        </dd>
                        <dt style={{ color: "var(--wood)" }}>Score</dt>
                        <dd className="num">18 420</dd>
                        <dt style={{ color: "var(--wood)" }}>Earned</dt>
                        <dd>
                            1 240 Echoes · Relic: <i>The Unbroken Seal</i>
                        </dd>
                    </dl>
                </div>
                <div
                    className="panel stack"
                    style={{ justifyItems: "center", textAlign: "center", background: "var(--void)" }}
                >
                    <Logo sub="" />
                    <h2 className="title glitch" style={{ fontSize: 56, color: "var(--rift-glow)" }}>
                        The Grand Chaos
                    </h2>
                    <p className="dim">Trial 3 of 4 · The Cascade</p>
                    <p style={{ maxWidth: 380 }}>
                        Roads become veins. Every connection you built now carries the fire.
                    </p>
                    <div className="row">
                        <button className="btn flux">Endure</button>
                        <button className="btn ghost">Open the Chronicle</button>
                    </div>
                </div>
            </section>
        </div>
    );
}
