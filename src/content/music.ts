/**
 * Music content. The engine is generative, but anchored by one hand-composed
 * leitmotif that every era reinterprets in its own mode and instrumentation.
 */

export const SCALES = {
    minorPent: [0, 3, 5, 7, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
} as const;
export type ScaleId = keyof typeof SCALES;

/**
 * The CiV motif: [scale degree, length in 16ths]. Degree -1 = rest.
 * Rises, hesitates, falls back home — order reaching up, chaos pulling down.
 */
export const MOTIF: [number, number][] = [
    [0, 4],
    [2, 2],
    [3, 2],
    [4, 4],
    [3, 2],
    [2, 2],
    [1, 3],
    [2, 1],
    [0, 8],
    [-1, 4],
];

export type Wave = OscillatorType;

export interface EraMusic {
    era: number;
    name: string;
    bpm: number;
    /** MIDI note of the tonic. */
    root: number;
    scale: ScaleId;
    /** Chord roots (scale degrees), one per bar. */
    progression: number[];
    drone?: { wave: Wave; voices: number; cutoff: number; gain: number };
    bass?: { wave: Wave; pattern: string; gain: number };
    melody: { wave: Wave; octave: number; gain: number; density: number; attack: number; release: number };
    counter?: { wave: Wave; octave: number; gain: number };
    /** 16-step patterns: 'x' hit, 'o' soft hit, '.' rest. */
    perc: { kick?: string; hat?: string; clank?: string; drum?: string };
    bell?: boolean;
    reverb: number;
}

export const ERA_MUSIC: EraMusic[] = [
    {
        era: 1,
        name: "I · Embers",
        bpm: 70,
        root: 50,
        scale: "minorPent",
        progression: [0, 0, 3, 2],
        drone: { wave: "sawtooth", voices: 2, cutoff: 500, gain: 0.07 },
        melody: { wave: "sine", octave: 1, gain: 0.16, density: 0.55, attack: 0.04, release: 0.5 },
        perc: { drum: "x.....o.x...o..." },
        reverb: 0.45,
    },
    {
        era: 3,
        name: "III · Bronze",
        bpm: 82,
        root: 52,
        scale: "dorian",
        progression: [0, 3, 4, 0],
        drone: { wave: "sawtooth", voices: 2, cutoff: 700, gain: 0.06 },
        bass: { wave: "triangle", pattern: "x...x...x.x.x...", gain: 0.16 },
        melody: { wave: "triangle", octave: 1, gain: 0.15, density: 0.65, attack: 0.005, release: 0.35 },
        perc: { drum: "x...o...x.o.o...", hat: "..x...x...x...x." },
        reverb: 0.4,
    },
    {
        era: 5,
        name: "V · Crown",
        bpm: 92,
        root: 50,
        scale: "mixolydian",
        progression: [0, 4, 5, 3],
        drone: { wave: "square", voices: 3, cutoff: 900, gain: 0.04 },
        bass: { wave: "triangle", pattern: "x.......x...x...", gain: 0.17 },
        melody: { wave: "square", octave: 1, gain: 0.08, density: 0.7, attack: 0.01, release: 0.25 },
        counter: { wave: "triangle", octave: 0, gain: 0.08 },
        perc: { kick: "x.......x.......", hat: "....x.......x...", drum: "......o.....o.o." },
        reverb: 0.5,
    },
    {
        era: 7,
        name: "VII · Steam",
        bpm: 104,
        root: 45,
        scale: "harmonicMinor",
        progression: [0, 5, 3, 4],
        drone: { wave: "sawtooth", voices: 2, cutoff: 600, gain: 0.05 },
        bass: { wave: "square", pattern: "x.x.x.x.x.x.x.x.", gain: 0.09 },
        melody: { wave: "square", octave: 1, gain: 0.07, density: 0.8, attack: 0.005, release: 0.15 },
        perc: { kick: "x...x...x...x...", clank: "..x...x...x..xx.", hat: "xxxxxxxxxxxxxxxx" },
        reverb: 0.3,
    },
    {
        era: 9,
        name: "IX · Signal",
        bpm: 114,
        root: 47,
        scale: "phrygian",
        progression: [0, 1, 0, 5],
        drone: { wave: "sawtooth", voices: 3, cutoff: 1200, gain: 0.045 },
        bass: { wave: "sawtooth", pattern: "x.xxx.xxx.xxx.x.", gain: 0.08 },
        melody: { wave: "sawtooth", octave: 1, gain: 0.06, density: 0.85, attack: 0.002, release: 0.12 },
        counter: { wave: "square", octave: 2, gain: 0.035 },
        perc: { kick: "x..x..x...x..x..", hat: ".x.x.x.x.x.x.x.x", clank: "....x.......x..." },
        bell: true,
        reverb: 0.35,
    },
];
