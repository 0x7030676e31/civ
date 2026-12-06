import { useEffect, useRef } from "react";
import { SFX } from "../../content/sfx";
import { ERA_MUSIC, MOTIF } from "../../content/music";
import { hasAudio, getAudio } from "../../audio/engine";
import { subscribeTicker } from "../ticker";
import { useSettings } from "../settingsStore";
import { ensureAudio, playSfx } from "../audioBridge";

const GROUPS: { name: string; ids: string[] }[] = [
    { name: "Interface", ids: ["ui-click", "ui-hover", "ui-error"] },
    {
        name: "Work & building",
        ids: [
            "place-building",
            "place-road",
            "chop-wood",
            "mine-stone",
            "fish-splash",
            "bow-shot",
            "citizen-born",
        ],
    },
    { name: "Progression", ids: ["era-advance", "event-alert"] },
    { name: "Chaos", ids: ["flux-harvest", "chaos-surge", "rift-open", "collapse"] },
];

export function SoundLab() {
    const musicOn = useSettings((state) => state.musicOn);
    const ambienceOn = useSettings((state) => state.ambienceOn);
    const era = useSettings((state) => state.era);
    const chaos = useSettings((state) => state.chaos ?? 0.1);
    const set = useSettings((state) => state.set);
    const theme = ERA_MUSIC.find((music) => music.era === era)!;

    return (
        <div className="gallery-page">
            <section className="grid-2">
                <div className="panel stack">
                    <h2 className="section">Adaptive music</h2>
                    <p className="dim">
                        Generative, built with Web Audio, and anchored by a single hand-composed motif. Each
                        era replays it in its own mode, tempo and instruments. Chaos (top-right slider)
                        detunes it, adds wrong notes, stutters it, shifts the rhythm, adds glitch bursts and
                        pushes the mix into distortion.
                    </p>
                    <div className="row">
                        <button
                            className={`btn ${musicOn ? "active" : "primary"}`}
                            onClick={() => {
                                ensureAudio();
                                set({ musicOn: !musicOn });
                            }}
                        >
                            {musicOn ? "Stop music" : "Play music"}
                        </button>
                        <button
                            className={`btn ${ambienceOn ? "active" : ""}`}
                            onClick={() => {
                                ensureAudio();
                                set({ ambienceOn: !ambienceOn });
                            }}
                        >
                            {ambienceOn ? "Stop ambience" : "Play ambience"}
                        </button>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                        {ERA_MUSIC.map((music) => (
                            <button
                                key={music.era}
                                className={`btn sm ${music.era === era ? "active" : "ghost"}`}
                                onClick={() => set({ era: music.era })}
                            >
                                {music.name}
                            </button>
                        ))}
                    </div>
                    <dl className="kv">
                        <dt>Tempo</dt>
                        <dd className="num">
                            {theme.bpm} bpm{chaos > 0 ? ` ± ${Math.round(chaos * 5)}%` : ""}
                        </dd>
                        <dt>Mode</dt>
                        <dd>{theme.scale}</dd>
                        <dt>Layers</dt>
                        <dd>
                            {[
                                theme.drone && "drone",
                                theme.bass && "bass",
                                "melody",
                                theme.counter && "counter-melody",
                                ...Object.keys(theme.perc),
                                theme.bell && "FM bells",
                            ]
                                .filter(Boolean)
                                .join(" · ")}
                        </dd>
                        <dt>Chaos now</dt>
                        <dd>
                            {chaos < 0.2
                                ? "clean"
                                : chaos < 0.45
                                  ? "slight detune, occasional wrong notes"
                                  : chaos < 0.7
                                    ? "stutters, distortion creeping in, rhythm slips"
                                    : "glitch bursts, broken rhythm, heavy distortion, the low rumble rises"}
                        </dd>
                    </dl>
                </div>
                <div className="panel stack">
                    <h3>The CiV motif</h3>
                    <Motif />
                    <p className="dim" style={{ fontSize: 13 }}>
                        It climbs (order reaching up), hesitates, and falls back home (chaos pulling down). It
                        plays on bars 1–2 and again a step higher on bars 5–6 of every 8-bar phrase. The other
                        bars are generated around it.
                    </p>
                    <h3>Output</h3>
                    <Scope />
                    <p className="dim" style={{ fontSize: 13 }}>
                        Ambience is procedural too: wind gusts (stronger in winter), birdsong that thins out
                        as chaos rises, and a sub-bass rumble from Turmoil upward.
                    </p>
                </div>
            </section>

            <section>
                <h2 className="section">Sound effects</h2>
                <p className="dim">
                    Every effect is a small data definition (oscillators, noise, envelopes, slides, bit-crush)
                    rendered by our own synth: in the browser at runtime, and to{" "}
                    <span className="num">.wav</span> by <span className="num">bun run export:assets</span>,
                    so the same files can be polished in a DAW and dropped back in.
                </p>
                <div className="stack" style={{ gap: 16 }}>
                    {GROUPS.map((group) => (
                        <div key={group.name}>
                            <h3>{group.name}</h3>
                            <div className="sfx-grid">
                                {group.ids.map((id) => {
                                    const definition = SFX.find((effect) => effect.id === id)!;

                                    return (
                                        <div key={id} className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
                                            <button
                                                className={`btn sfx-btn ${group.name === "Chaos" ? "flux" : ""}`}
                                                onClick={() => playSfx(id)}
                                            >
                                                <span>{definition.name}</span>
                                                <span className="num dim">{definition.layers.length}L</span>
                                            </button>
                                            <a
                                                className="btn sm ghost"
                                                href={`/assets/sfx/${id}.wav`}
                                                download
                                                title="Download WAV"
                                            >
                                                wav
                                            </a>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            </section>
        </div>
    );
}

function Motif() {
    const max = Math.max(...MOTIF.map(([d]) => d));

    return (
        <div className="motif">
            {MOTIF.map(([deg, len], i) => (
                <i
                    key={i}
                    className={deg < 0 ? "rest" : ""}
                    style={{ flex: len, height: deg < 0 ? "100%" : `${20 + (deg / max) * 80}%` }}
                />
            ))}
        </div>
    );
}

function Scope() {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const canvas = ref.current!;
        const ctx = canvas.getContext("2d")!;
        let data: Uint8Array<ArrayBuffer> | null = null;

        return subscribeTicker(() => {
            const width = (canvas.width = canvas.clientWidth);
            const height = (canvas.height = canvas.clientHeight);
            ctx.fillStyle = "#14101a";
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = "#4a4458";
            ctx.fillRect(0, height / 2, width, 1);

            if (!hasAudio()) {
                return;
            }

            const an = getAudio().analyser;
            data ??= new Uint8Array(an.fftSize);
            an.getByteTimeDomainData(data);
            const chaos = Number(getComputedStyle(document.documentElement).getPropertyValue("--chaos")) || 0;
            ctx.fillStyle = chaos > 0.6 ? "#e0459b" : "#86b84a";
            const step = 3;

            for (let x = 0; x < width; x += step) {
                const level = data[Math.floor((x / width) * data.length)]! / 128 - 1;
                ctx.fillRect(x, Math.round(height / 2 + level * height * 0.45), step - 1, 3);
            }
        });
    }, []);

    return <canvas ref={ref} className="scope" />;
}
