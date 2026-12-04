/**
 * Offline SFX synthesiser (pure TS, no Web Audio): renders a sound definition to a
 * Float32Array. Used at runtime (→ AudioBuffer, cached) and by the export script (→ WAV).
 */

export type Wave = "sine" | "triangle" | "square" | "saw" | "noise";

export interface SfxLayer {
    wave: Wave;
    /** Start frequency in Hz. */
    freq: number;
    /** End frequency (exponential slide). Defaults to freq. */
    freqEnd?: number;
    /** Seconds. */
    attack?: number;
    decay: number;
    /** Start offset in seconds. */
    delay?: number;
    volume?: number;
    /** Pulse width for square (0–1). */
    duty?: number;
    vibrato?: { rate: number; depth: number };
    /** One-pole low-pass cutoff in Hz. */
    lowpass?: number;
    /** Quantise amplitude to N levels (bit-crush feel). */
    crush?: number;
    /** Arpeggio: frequency multipliers stepped every `arpStep` seconds. */
    arp?: number[];
    arpStep?: number;
    /** Repeat the layer n extra times every `repeatGap` seconds with decaying volume. */
    repeat?: number;
    repeatGap?: number;
}

export interface SfxDef {
    id: string;
    name: string;
    layers: SfxLayer[];
    gain?: number;
}

export const SAMPLE_RATE = 44100;

const DEFAULT_ATTACK = 0.005;

/** Deterministic noise, so that exported WAV files are reproducible. */
function createNoise(seed: number) {
    let state = seed >>> 0 || 1;

    return () => {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;

        return ((state >>> 0) / 4294967296) * 2 - 1;
    };
}

/** Total length of a layer in seconds, including its delay and repeats. */
function layerLength(layer: SfxLayer): number {
    const single = (layer.attack ?? DEFAULT_ATTACK) + layer.decay;

    return (layer.delay ?? 0) + single + (layer.repeat ?? 0) * (layer.repeatGap ?? single);
}

export function renderSfx(definition: SfxDef, sampleRate = SAMPLE_RATE): Float32Array {
    const duration = Math.max(...definition.layers.map(layerLength)) + 0.02;
    const output = new Float32Array(Math.ceil(duration * sampleRate));

    definition.layers.forEach((layer, layerIndex) => {
        const plays = (layer.repeat ?? 0) + 1;

        for (let play = 0; play < plays; play++) {
            const start = (layer.delay ?? 0) + play * (layer.repeatGap ?? 0);

            renderLayer(layer, output, {
                offset: Math.floor(start * sampleRate),
                volumeScale: Math.pow(0.55, play),
                sampleRate,
                seed: layerIndex * 977 + play,
            });
        }
    });

    normalise(output, definition.gain ?? 0.8);

    return output;
}

/** Scales to the requested peak level, with a soft clip for safety. */
function normalise(samples: Float32Array, level: number) {
    let peak = 0;

    for (const sample of samples) {
        peak = Math.max(peak, Math.abs(sample));
    }

    const gain = level / Math.max(peak, 1e-6);

    for (let i = 0; i < samples.length; i++) {
        samples[i] = Math.tanh(samples[i]! * gain * 1.1) / Math.tanh(1.1);
    }
}

interface RenderTarget {
    offset: number;
    volumeScale: number;
    sampleRate: number;
    seed: number;
}

function renderLayer(layer: SfxLayer, output: Float32Array, target: RenderTarget) {
    const { offset, volumeScale, sampleRate, seed } = target;
    const attack = layer.attack ?? DEFAULT_ATTACK;
    const total = attack + layer.decay;
    const count = Math.floor(total * sampleRate);
    const startFrequency = layer.freq;
    const endFrequency = layer.freqEnd ?? layer.freq;
    const volume = (layer.volume ?? 1) * volumeScale;
    const noise = createNoise(seed + 12345);
    const smoothing = layer.lowpass ? 1 - Math.exp((-2 * Math.PI * layer.lowpass) / sampleRate) : 1;

    let filtered = 0;
    let phase = 0;
    let heldNoise = 0;

    for (let i = 0; i < count && offset + i < output.length; i++) {
        const time = i / sampleRate;
        let frequency = startFrequency * Math.pow(endFrequency / startFrequency, time / total);

        if (layer.arp?.length) {
            frequency *= layer.arp[Math.floor(time / (layer.arpStep ?? 0.06)) % layer.arp.length]!;
        }

        if (layer.vibrato) {
            frequency *= 1 + Math.sin(2 * Math.PI * layer.vibrato.rate * time) * layer.vibrato.depth;
        }

        phase += frequency / sampleRate;

        const cycle = phase % 1;
        let sample: number;

        switch (layer.wave) {
            case "sine":
                sample = Math.sin(2 * Math.PI * cycle);
                break;
            case "triangle":
                sample = 1 - 4 * Math.abs(cycle - 0.5);
                break;
            case "square":
                sample = cycle < (layer.duty ?? 0.5) ? 1 : -1;
                break;
            case "saw":
                sample = 2 * cycle - 1;
                break;
            case "noise":
                // Sample-and-hold noise: the pitch controls how often it changes.
                if (Math.floor(phase) !== Math.floor(phase - frequency / sampleRate) || i === 0) {
                    heldNoise = noise();
                }

                sample = heldNoise;
                break;
        }

        // Linear attack, curved decay.
        const envelope = time < attack ? time / attack : Math.pow(1 - (time - attack) / layer.decay, 2);

        sample *= envelope * volume;

        if (layer.crush) {
            sample = Math.round(sample * layer.crush) / layer.crush;
        }

        filtered += (sample - filtered) * smoothing;
        output[offset + i]! += filtered;
    }
}

/** Encodes mono float samples as a 16 bit PCM WAV file. */
export function encodeWav(samples: Float32Array, sampleRate = SAMPLE_RATE): Uint8Array {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);

    const writeText = (offset: number, text: string) => {
        for (let i = 0; i < text.length; i++) {
            view.setUint8(offset + i, text.charCodeAt(i));
        }
    };

    // RIFF header
    writeText(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    writeText(8, "WAVE");

    // Format block: PCM, mono, 16 bit
    writeText(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);

    // Sample data
    writeText(36, "data");
    view.setUint32(40, samples.length * 2, true);

    for (let i = 0; i < samples.length; i++) {
        view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i]!)) * 0x7fff, true);
    }

    return new Uint8Array(buffer);
}
