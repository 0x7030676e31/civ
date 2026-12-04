import { createRng, type Rng } from "../core/rng";
import { ERA_MUSIC, MOTIF, SCALES, type EraMusic } from "../content/music";
import type { Season } from "../content/palette";
import type { AudioEngine } from "./engine";

/** How far ahead of the audio clock notes are queued, in seconds. */
const LOOKAHEAD = 0.12;
const SCHEDULER_INTERVAL_MS = 25;

const midiToHz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

interface Note {
    time: number;
    midi: number;
    duration: number;
    wave: OscillatorType;
    gain: number;
    attack: number;
    release: number;
    cutoff: number;
    detune?: number;
}

/** Position of one sixteenth note within the piece. */
interface Beat {
    time: number;
    /** Step within the bar, 0 to 15. */
    step: number;
    bar: number;
    /** Length of a sixteenth note in seconds. */
    length: number;
    chordDegree: number;
}

/**
 * Generative music that reacts to chaos. A lookahead scheduler queues notes just
 * ahead of the audio clock, so nothing here runs per animation frame.
 */
export class MusicDirector {
    chaos = 0;

    private timer: number | null = null;
    private step = 0;
    private nextTime = 0;
    private theme: EraMusic = ERA_MUSIC[0]!;
    private rng: Rng = createRng(104);
    private motifQueue: { degree: number | null; length: number }[] = [];
    private motifIndex = 0;
    private motifWait = 0;
    private lastDegree = 0;

    constructor(private engine: AudioEngine) {}

    get playing() {
        return this.timer !== null;
    }

    setEra(era: number) {
        this.theme = ERA_MUSIC.find((music) => music.era === era) ?? this.theme;
        this.engine.reverbSend.gain.setTargetAtTime(this.theme.reverb, this.engine.context.currentTime, 0.5);
    }

    setChaos(chaos: number) {
        this.chaos = chaos;
        this.engine.setChaos(chaos);
    }

    start() {
        if (this.timer !== null) {
            return;
        }

        this.nextTime = this.engine.context.currentTime + 0.1;
        this.step = 0;
        this.timer = window.setInterval(() => this.schedule(), SCHEDULER_INTERVAL_MS);
    }

    stop() {
        if (this.timer !== null) {
            window.clearInterval(this.timer);
        }

        this.timer = null;
    }

    private schedule() {
        while (this.nextTime < this.engine.context.currentTime + LOOKAHEAD) {
            const length = 60 / this.theme.bpm / 4;
            const bar = Math.floor(this.step / 16);
            const beat: Beat = {
                time: this.nextTime,
                step: this.step % 16,
                bar,
                length,
                chordDegree: this.theme.progression[bar % this.theme.progression.length]!,
            };

            this.playPercussion(beat);
            this.playHarmony(beat);
            this.playMelody(beat);
            this.playAccents(beat);

            // The tempo wobbles as chaos grows.
            this.nextTime += length * (1 + Math.sin(this.step * 0.13) * this.chaos * 0.05);
            this.step++;
        }
    }

    /** Pitch of a scale degree. Under chaos, out-of-scale notes creep in. */
    private pitch(degree: number, octave: number): number {
        const scale = SCALES[this.theme.scale];
        const wraps = Math.floor(degree / scale.length);
        const index = ((degree % scale.length) + scale.length) % scale.length;
        const midi = this.theme.root + scale[index]! + 12 * (wraps + octave);

        return this.rng.chance(this.chaos * 0.3) ? midi + this.rng.pick([1, -1, 6]) : midi;
    }

    private playPercussion({ time, step, length }: Beat) {
        const { chaos, rng } = this;
        const { kick, drum, hat, clank } = this.theme.perc;
        // Patterns slip out of place under chaos.
        const shift = chaos > 0.6 && rng.chance(chaos - 0.5) ? rng.int(1, 3) : 0;
        const hit = (pattern?: string) => pattern?.[(step + shift) % 16] ?? ".";

        if (hit(kick) !== ".") {
            this.drumHit(time, hit(kick) === "x" ? 1 : 0.5, 120, 45);
        }

        if (hit(drum) !== ".") {
            this.drumHit(time, hit(drum) === "x" ? 0.8 : 0.4, 180, 70, 0.25);
        }

        if (hit(hat) !== ".") {
            this.hiHat(time, hit(hat) === "x" ? 0.25 : 0.12);
        }

        if (chaos > 0.55 && rng.chance((chaos - 0.55) * 0.5)) {
            this.hiHat(time + length / 2, 0.2);
        }

        if (hit(clank) !== ".") {
            this.clank(time);
        }
    }

    /** Drone chords once per bar, and the bass line. */
    private playHarmony({ time, step, length, chordDegree }: Beat) {
        const { drone, bass } = this.theme;

        if (step === 0 && drone) {
            const rootMidi = this.pitch(chordDegree, -1);

            for (let voice = 0; voice < drone.voices; voice++) {
                this.tone({
                    time,
                    midi: rootMidi + [0, 7, 12][voice]!,
                    duration: length * 16,
                    wave: drone.wave,
                    gain: drone.gain,
                    attack: 0.6,
                    release: 0.9,
                    cutoff: drone.cutoff,
                    detune: (voice - 1) * 7 + (this.rng.next() - 0.5) * this.chaos * 80,
                });
            }
        }

        if (bass && bass.pattern[step] === "x") {
            this.tone({
                time,
                midi: this.pitch(chordDegree, -2),
                duration: length * 1.6,
                wave: bass.wave,
                gain: bass.gain,
                attack: 0.005,
                release: 0.08,
                cutoff: 900,
            });
        }
    }

    /** The motif on bars 1, 2, 5 and 6 of each eight bar phrase; generated answers elsewhere. */
    private playMelody(beat: Beat) {
        const phraseBar = beat.bar % 8;

        if (beat.step === 0 && (phraseBar === 0 || phraseBar === 4)) {
            const lift = phraseBar === 4 ? 2 : 0;

            this.motifQueue = MOTIF.map(([degree, length]) => ({
                degree: degree < 0 ? null : degree + lift,
                length,
            }));
            this.motifIndex = 0;
            this.motifWait = 0;
        }

        if (phraseBar < 2 || phraseBar === 4 || phraseBar === 5) {
            this.playMotif(beat);
        } else {
            this.playAnswer(beat, phraseBar === 7 ? 0.4 : 1);
        }
    }

    private playMotif({ time, length }: Beat) {
        const note = this.motifQueue[this.motifIndex];

        if (this.motifWait === 0 && note) {
            this.motifWait = note.length;
            this.motifIndex++;

            if (note.degree !== null) {
                if (!this.rng.chance(this.chaos * 0.25)) {
                    this.melodyNote(
                        time,
                        this.pitch(note.degree, this.theme.melody.octave),
                        length * note.length,
                    );
                }

                this.lastDegree = note.degree;
            }
        }

        if (this.motifWait > 0) {
            this.motifWait--;
        }
    }

    /** A random walk around the last degree, pulled towards the chord tone. */
    private playAnswer({ time, step, length, chordDegree }: Beat, densityScale: number) {
        const { melody, counter } = this.theme;
        const rng = this.rng;

        if (step % 2 !== 0 || !rng.chance(melody.density * densityScale)) {
            return;
        }

        const pull = Math.sign(chordDegree - this.lastDegree) * (rng.chance(0.3) ? 1 : 0);
        const wander = rng.pick([-2, -1, -1, 0, 1, 1, 2]);

        this.lastDegree = Math.max(-3, Math.min(9, this.lastDegree + wander + pull));

        const duration = length * rng.pick([2, 2, 4]);

        this.melodyNote(time, this.pitch(this.lastDegree, melody.octave), duration);

        if (counter && rng.chance(0.5)) {
            this.tone({
                time,
                midi: this.pitch(this.lastDegree - 2, counter.octave),
                duration,
                wave: counter.wave,
                gain: counter.gain,
                attack: 0.01,
                release: 0.2,
                cutoff: 2500,
            });
        }
    }

    private playAccents({ time, step, length, chordDegree }: Beat) {
        if (this.theme.bell && step === 8 && this.rng.chance(0.35)) {
            this.bell(time, this.pitch(chordDegree + 4, 2));
        }

        if (this.chaos > 0.5 && step === 15 && this.rng.chance(this.chaos - 0.4)) {
            this.glitch(time, length);
        }
    }

    private melodyNote(time: number, midi: number, duration: number) {
        const melody = this.theme.melody;
        const note: Note = {
            time,
            midi,
            duration,
            wave: melody.wave,
            gain: melody.gain,
            attack: melody.attack,
            release: melody.release,
            cutoff: 3200,
            detune: (this.rng.next() - 0.5) * this.chaos * 90,
        };

        if (!this.rng.chance(this.chaos * 0.3)) {
            this.tone(note);

            return;
        }

        // Stutter: the note is chopped into rapid repeats.
        const repeats = this.rng.int(3, 5);

        for (let i = 0; i < repeats; i++) {
            this.tone({
                ...note,
                time: time + (i * duration) / repeats,
                duration: (duration / repeats) * 0.7,
                gain: melody.gain * (1 - i * 0.12),
            });
        }
    }

    // ───────────── instruments ─────────────

    private tone(note: Note) {
        const context = this.engine.context;
        const oscillator = context.createOscillator();
        const filter = context.createBiquadFilter();
        const envelope = context.createGain();
        const end = note.time + note.duration;

        oscillator.type = note.wave;
        oscillator.frequency.value = midiToHz(note.midi);
        oscillator.detune.value = note.detune ?? 0;
        filter.type = "lowpass";
        filter.frequency.value = note.cutoff;

        envelope.gain.setValueAtTime(0, note.time);
        envelope.gain.linearRampToValueAtTime(note.gain, note.time + note.attack);
        envelope.gain.setValueAtTime(note.gain, Math.max(note.time + note.attack, end - 0.01));
        envelope.gain.setTargetAtTime(0, end, note.release / 4);

        oscillator.connect(filter).connect(envelope).connect(this.engine.music);
        oscillator.start(note.time);
        oscillator.stop(end + note.release * 1.5);
    }

    private drumHit(time: number, velocity: number, from: number, to: number, decay = 0.18) {
        const context = this.engine.context;
        const oscillator = context.createOscillator();
        const envelope = context.createGain();

        oscillator.frequency.setValueAtTime(from, time);
        oscillator.frequency.exponentialRampToValueAtTime(to, time + decay * 0.6);
        envelope.gain.setValueAtTime(0.5 * velocity, time);
        envelope.gain.exponentialRampToValueAtTime(0.001, time + decay);

        oscillator.connect(envelope).connect(this.engine.music);
        oscillator.start(time);
        oscillator.stop(time + decay + 0.02);
    }

    private hiHat(time: number, velocity: number) {
        const context = this.engine.context;
        const source = context.createBufferSource();
        const filter = context.createBiquadFilter();
        const envelope = context.createGain();

        source.buffer = this.engine.noiseBuffer();
        filter.type = "highpass";
        filter.frequency.value = 7000;
        envelope.gain.setValueAtTime(velocity * 0.35, time);
        envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

        source.connect(filter).connect(envelope).connect(this.engine.music);
        source.start(time, Math.random());
        source.stop(time + 0.06);
    }

    private clank(time: number) {
        const context = this.engine.context;
        const envelope = context.createGain();

        envelope.gain.setValueAtTime(0.08, time);
        envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
        envelope.connect(this.engine.music);

        for (const frequency of [320, 451, 682]) {
            const oscillator = context.createOscillator();

            oscillator.type = "square";
            oscillator.frequency.value = frequency;
            oscillator.connect(envelope);
            oscillator.start(time);
            oscillator.stop(time + 0.13);
        }
    }

    /** A simple FM bell. */
    private bell(time: number, midi: number) {
        const context = this.engine.context;
        const carrier = context.createOscillator();
        const modulator = context.createOscillator();
        const depth = context.createGain();
        const envelope = context.createGain();
        const frequency = midiToHz(midi);

        carrier.frequency.value = frequency;
        modulator.frequency.value = frequency * 3.5;
        depth.gain.setValueAtTime(frequency * 2, time);
        depth.gain.exponentialRampToValueAtTime(1, time + 1.5);
        envelope.gain.setValueAtTime(0.07, time);
        envelope.gain.exponentialRampToValueAtTime(0.001, time + 2);

        modulator.connect(depth).connect(carrier.frequency);
        carrier.connect(envelope).connect(this.engine.music);

        for (const oscillator of [carrier, modulator]) {
            oscillator.start(time);
            oscillator.stop(time + 2.1);
        }
    }

    private glitch(time: number, length: number) {
        const context = this.engine.context;
        const oscillator = context.createOscillator();
        const envelope = context.createGain();

        oscillator.type = "square";

        for (let i = 0; i < 6; i++) {
            oscillator.frequency.setValueAtTime(100 + Math.random() * 2000, time + (i * length) / 6);
        }

        envelope.gain.setValueAtTime(0.05, time);
        envelope.gain.setValueAtTime(0, time + length);

        oscillator.connect(envelope).connect(this.engine.music);
        oscillator.start(time);
        oscillator.stop(time + length + 0.01);
    }
}

/**
 * Procedural ambience: wind with gusts, birdsong in calm times, and a low rumble
 * that grows with chaos.
 */
export class Ambience {
    chaos = 0;
    season: Season = "summer";

    private sources: AudioScheduledSourceNode[] = [];
    private timer: number | null = null;
    private rumble?: GainNode;
    private wind?: GainNode;

    constructor(private engine: AudioEngine) {}

    get playing() {
        return this.timer !== null;
    }

    start() {
        if (this.timer !== null) {
            return;
        }

        const wind = this.createWind();
        const rumble = this.createRumble();

        this.sources = [...wind, rumble];

        for (const source of this.sources) {
            source.start();
        }

        this.timer = window.setInterval(() => this.maybeChirp(), 400);
        this.setChaos(this.chaos);
    }

    stop() {
        for (const source of this.sources) {
            source.stop();
        }

        this.sources = [];

        if (this.timer !== null) {
            window.clearInterval(this.timer);
        }

        this.timer = null;
    }

    setChaos(chaos: number) {
        const now = this.engine.context.currentTime;
        const windBase = this.season === "winter" ? 0.45 : 0.22;

        this.chaos = chaos;
        this.rumble?.gain.setTargetAtTime(Math.max(0, chaos - 0.3) * 0.5, now, 0.5);
        this.wind?.gain.setTargetAtTime(windBase + chaos * 0.2, now, 0.5);
    }

    /** Looping noise through a band-pass filter that slowly sweeps, like gusts. */
    private createWind(): AudioScheduledSourceNode[] {
        const context = this.engine.context;
        const noise = context.createBufferSource();
        const filter = context.createBiquadFilter();
        const sweep = context.createOscillator();
        const sweepDepth = context.createGain();

        noise.buffer = this.engine.noiseBuffer();
        noise.loop = true;
        filter.type = "bandpass";
        filter.frequency.value = 500;
        filter.Q.value = 0.7;
        sweep.frequency.value = 0.08;
        sweepDepth.gain.value = 300;
        this.wind = context.createGain();
        this.wind.gain.value = 0.25;

        sweep.connect(sweepDepth).connect(filter.frequency);
        noise.connect(filter).connect(this.wind).connect(this.engine.ambience);

        return [noise, sweep];
    }

    private createRumble(): AudioScheduledSourceNode {
        const context = this.engine.context;
        const oscillator = context.createOscillator();
        const filter = context.createBiquadFilter();

        oscillator.type = "sawtooth";
        oscillator.frequency.value = 36;
        filter.type = "lowpass";
        filter.frequency.value = 120;
        this.rumble = context.createGain();
        this.rumble.gain.value = 0;

        oscillator.connect(filter).connect(this.rumble).connect(this.engine.ambience);

        return oscillator;
    }

    private maybeChirp() {
        const frequency = { spring: 0.35, summer: 0.35, autumn: 0.15, winter: 0.05 }[this.season];

        if (Math.random() < frequency * (1 - this.chaos)) {
            this.chirp();
        }
    }

    private chirp() {
        const context = this.engine.context;
        const start = context.currentTime + 0.02;
        const pitch = 2200 + Math.random() * 2400;
        const notes = 2 + Math.floor(Math.random() * 4);
        const panner = context.createStereoPanner();

        panner.pan.value = Math.random() * 1.6 - 0.8;
        panner.connect(this.engine.ambience);

        for (let i = 0; i < notes; i++) {
            const oscillator = context.createOscillator();
            const envelope = context.createGain();
            const time = start + i * 0.09;

            oscillator.frequency.setValueAtTime(pitch, time);
            oscillator.frequency.exponentialRampToValueAtTime(
                pitch * (1.2 + Math.random() * 0.5),
                time + 0.05,
            );
            envelope.gain.setValueAtTime(0, time);
            envelope.gain.linearRampToValueAtTime(0.04, time + 0.01);
            envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.07);

            oscillator.connect(envelope).connect(panner);
            oscillator.start(time);
            oscillator.stop(time + 0.08);
        }
    }
}
