import { SFX_BY_ID } from "../content/sfx";
import { renderSfx } from "./synth";

/**
 * Audio graph:
 *   sfx ─────────────────────────────┐
 *   music → chaosFilter → shaper ─┬──┼→ master → compressor → analyser → out
 *                                  └→ reverb ┘
 *   ambience ──────────────────────────┘
 */
export class AudioEngine {
    readonly context: AudioContext;
    readonly master: GainNode;
    readonly sfx: GainNode;
    readonly music: GainNode;
    readonly ambience: GainNode;
    readonly analyser: AnalyserNode;
    readonly chaosFilter: BiquadFilterNode;
    readonly shaperWet: GainNode;
    readonly shaperDry: GainNode;
    readonly reverbSend: GainNode;
    private buffers = new Map<string, AudioBuffer>();
    private noise?: AudioBuffer;

    constructor() {
        const context = new AudioContext({ latencyHint: "interactive" });

        this.context = context;

        // Output chain
        const compressor = context.createDynamicsCompressor();

        compressor.threshold.value = -14;
        compressor.ratio.value = 4;
        this.analyser = context.createAnalyser();
        this.analyser.fftSize = 1024;
        this.master = context.createGain();
        this.master.gain.value = 0.8;
        this.master.connect(compressor).connect(this.analyser).connect(context.destination);

        // Effect and ambience buses
        this.sfx = context.createGain();
        this.sfx.connect(this.master);
        this.ambience = context.createGain();
        this.ambience.gain.value = 0.5;
        this.ambience.connect(this.master);

        // Music bus, split into a clean path and a distorted path for chaos
        this.music = context.createGain();
        this.music.gain.value = 0.7;
        this.chaosFilter = context.createBiquadFilter();
        this.chaosFilter.type = "lowpass";
        this.chaosFilter.frequency.value = 18000;

        const shaper = context.createWaveShaper();

        shaper.curve = distortionCurve(18);
        shaper.oversample = "2x";
        this.shaperWet = context.createGain();
        this.shaperWet.gain.value = 0;
        this.shaperDry = context.createGain();
        this.music.connect(this.chaosFilter);
        this.chaosFilter.connect(this.shaperDry).connect(this.master);
        this.chaosFilter.connect(shaper).connect(this.shaperWet).connect(this.master);

        // Reverb send
        const reverb = context.createConvolver();

        reverb.buffer = impulseResponse(context, 2.8, 2.5);
        this.reverbSend = context.createGain();
        this.reverbSend.gain.value = 0.4;
        this.chaosFilter.connect(this.reverbSend).connect(reverb).connect(this.master);
    }

    async resume() {
        if (this.context.state !== "running") {
            await this.context.resume();
        }
    }

    /** Renders a sound effect on first use and caches it. */
    private sfxBuffer(id: string): AudioBuffer | null {
        let buffer = this.buffers.get(id);

        if (!buffer) {
            const definition = SFX_BY_ID.get(id);

            if (!definition) {
                return null;
            }

            const samples = renderSfx(definition, this.context.sampleRate);

            buffer = this.context.createBuffer(1, samples.length, this.context.sampleRate);
            buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
            this.buffers.set(id, buffer);
        }

        return buffer;
    }

    playSfx(id: string, { volume = 1, rate = 1 } = {}) {
        const buffer = this.sfxBuffer(id);

        if (!buffer) {
            return;
        }

        const source = this.context.createBufferSource();
        const gain = this.context.createGain();

        source.buffer = buffer;
        source.playbackRate.value = rate;
        gain.gain.value = volume;
        source.connect(gain).connect(this.sfx);
        source.start();
    }

    /** Global chaos colouring of the music bus, 0 to 1. */
    setChaos(chaos: number) {
        const now = this.context.currentTime;
        const wet = Math.max(0, chaos - 0.45) * 0.9;

        this.shaperWet.gain.setTargetAtTime(wet, now, 0.2);
        this.shaperDry.gain.setTargetAtTime(1 - wet * 0.6, now, 0.2);
    }

    /** Two seconds of white noise, shared by percussion and wind. */
    noiseBuffer(): AudioBuffer {
        if (!this.noise) {
            const length = this.context.sampleRate * 2;

            this.noise = this.context.createBuffer(1, length, this.context.sampleRate);

            const samples = this.noise.getChannelData(0);

            for (let i = 0; i < length; i++) {
                samples[i] = Math.random() * 2 - 1;
            }
        }

        return this.noise;
    }
}

/** Soft clipping with a slight stepping, for a lo-fi edge. */
function distortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const curve = new Float32Array(1024);

    for (let i = 0; i < curve.length; i++) {
        const input = (i / (curve.length - 1)) * 2 - 1;
        const clipped = ((1 + amount) * input) / (1 + amount * Math.abs(input));

        curve[i] = Math.round(clipped * 12) / 12;
    }

    return curve;
}

/** A synthetic reverb tail: decaying stereo noise. */
function impulseResponse(context: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
    const length = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(2, length, context.sampleRate);

    for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);

        for (let i = 0; i < length; i++) {
            samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
        }
    }

    return buffer;
}

let engine: AudioEngine | null = null;

/** Creates the engine on first use, which must follow a user gesture. */
export function getAudio(): AudioEngine {
    engine ??= new AudioEngine();
    void engine.resume();

    return engine;
}

export function hasAudio() {
    return engine !== null;
}
