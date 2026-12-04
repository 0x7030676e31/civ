import type { SfxDef } from "../audio/synth";

/** Note helper: semitones from A4. */
const note = (semitones: number) => 440 * Math.pow(2, semitones / 12);

export const SFX: SfxDef[] = [
    // ── UI ──
    {
        id: "ui-click",
        name: "UI click",
        gain: 0.5,
        layers: [{ wave: "square", freq: 1400, freqEnd: 900, decay: 0.04, duty: 0.3, lowpass: 5000 }],
    },
    { id: "ui-hover", name: "UI hover", gain: 0.3, layers: [{ wave: "triangle", freq: 2200, decay: 0.025 }] },
    {
        id: "ui-error",
        name: "UI error",
        gain: 0.5,
        layers: [
            { wave: "square", freq: 220, decay: 0.09, duty: 0.4, lowpass: 2000 },
            { wave: "square", freq: 165, decay: 0.12, delay: 0.09, duty: 0.4, lowpass: 2000 },
        ],
    },
    // ── building & work ──
    {
        id: "place-building",
        name: "Place building",
        layers: [
            { wave: "noise", freq: 2400, decay: 0.12, lowpass: 1600, volume: 0.9 },
            { wave: "sine", freq: 140, freqEnd: 60, decay: 0.18, volume: 1 },
            { wave: "triangle", freq: note(3), decay: 0.12, delay: 0.08, volume: 0.35 },
        ],
    },
    {
        id: "place-road",
        name: "Place road",
        gain: 0.6,
        layers: [{ wave: "noise", freq: 6000, decay: 0.07, lowpass: 2500, repeat: 2, repeatGap: 0.06 }],
    },
    {
        id: "chop-wood",
        name: "Chop wood",
        layers: [
            { wave: "noise", freq: 9000, decay: 0.05, lowpass: 3500, volume: 0.8 },
            { wave: "triangle", freq: 420, freqEnd: 180, decay: 0.09, volume: 0.9 },
        ],
    },
    {
        id: "mine-stone",
        name: "Mine stone",
        layers: [
            { wave: "square", freq: 1900, freqEnd: 1600, decay: 0.05, duty: 0.2, volume: 0.6 },
            { wave: "noise", freq: 12000, decay: 0.08, lowpass: 6000, volume: 0.7 },
            {
                wave: "sine",
                freq: 2600,
                decay: 0.15,
                delay: 0.01,
                volume: 0.25,
                vibrato: { rate: 30, depth: 0.01 },
            },
        ],
    },
    {
        id: "fish-splash",
        name: "Fish splash",
        layers: [
            { wave: "noise", freq: 5000, freqEnd: 1200, decay: 0.25, lowpass: 2200, volume: 0.9 },
            { wave: "sine", freq: 600, freqEnd: 1500, decay: 0.06, volume: 0.35, repeat: 2, repeatGap: 0.07 },
        ],
    },
    {
        id: "bow-shot",
        name: "Bow shot",
        layers: [
            { wave: "triangle", freq: 180, freqEnd: 90, decay: 0.08, volume: 0.8 },
            {
                wave: "noise",
                freq: 8000,
                freqEnd: 3000,
                decay: 0.18,
                delay: 0.02,
                lowpass: 4000,
                volume: 0.45,
            },
        ],
    },
    {
        id: "citizen-born",
        name: "New citizen",
        gain: 0.6,
        layers: [
            { wave: "sine", freq: note(7), decay: 0.25, volume: 0.6 },
            { wave: "sine", freq: note(14), decay: 0.3, delay: 0.09, volume: 0.45 },
            { wave: "triangle", freq: note(19), decay: 0.35, delay: 0.18, volume: 0.3 },
        ],
    },
    // ── progression ──
    {
        id: "era-advance",
        name: "Era advance",
        gain: 0.85,
        layers: [
            {
                wave: "square",
                freq: note(-12),
                decay: 0.9,
                duty: 0.25,
                lowpass: 1800,
                arp: [1, 1.25, 1.5, 2],
                arpStep: 0.11,
                volume: 0.6,
            },
            { wave: "triangle", freq: note(-24), decay: 1.1, volume: 0.7 },
            {
                wave: "sine",
                freq: note(12),
                decay: 0.8,
                delay: 0.44,
                volume: 0.5,
                vibrato: { rate: 6, depth: 0.008 },
            },
            { wave: "noise", freq: 3000, decay: 0.5, delay: 0.44, lowpass: 900, volume: 0.25 },
        ],
    },
    {
        id: "event-alert",
        name: "Event alert",
        gain: 0.7,
        layers: [
            { wave: "triangle", freq: note(5), decay: 0.14, volume: 0.8 },
            { wave: "triangle", freq: note(0), decay: 0.3, delay: 0.14, volume: 0.8 },
        ],
    },
    // ── chaos ──
    {
        id: "flux-harvest",
        name: "Flux harvest",
        gain: 0.7,
        layers: [
            {
                wave: "sine",
                freq: note(10),
                freqEnd: note(22),
                decay: 0.6,
                vibrato: { rate: 9, depth: 0.03 },
                volume: 0.6,
            },
            {
                wave: "sine",
                freq: note(17),
                freqEnd: note(29),
                decay: 0.5,
                delay: 0.05,
                vibrato: { rate: 11, depth: 0.04 },
                volume: 0.35,
            },
            { wave: "noise", freq: 14000, decay: 0.4, lowpass: 9000, volume: 0.12 },
        ],
    },
    {
        id: "chaos-surge",
        name: "Chaos surge",
        gain: 0.85,
        layers: [
            {
                wave: "saw",
                freq: 55,
                freqEnd: 38,
                decay: 1.2,
                lowpass: 400,
                volume: 1,
                vibrato: { rate: 7, depth: 0.06 },
            },
            {
                wave: "square",
                freq: 900,
                freqEnd: 200,
                decay: 0.5,
                crush: 4,
                duty: 0.1,
                volume: 0.35,
                arp: [1, 1.41, 0.7, 1.89],
                arpStep: 0.03,
            },
            { wave: "noise", freq: 400, decay: 0.9, lowpass: 700, volume: 0.6 },
        ],
    },
    {
        id: "rift-open",
        name: "Rift opens",
        gain: 0.85,
        layers: [
            {
                wave: "sine",
                freq: 2400,
                freqEnd: 70,
                decay: 1.4,
                volume: 0.5,
                vibrato: { rate: 13, depth: 0.08 },
            },
            { wave: "saw", freq: 41, decay: 1.6, attack: 0.4, lowpass: 300, volume: 0.9 },
            { wave: "noise", freq: 20000, decay: 0.12, crush: 3, volume: 0.4, repeat: 5, repeatGap: 0.19 },
        ],
    },
    {
        id: "collapse",
        name: "Building collapse",
        layers: [
            { wave: "noise", freq: 800, freqEnd: 150, decay: 1.1, lowpass: 900, volume: 1 },
            { wave: "sine", freq: 70, freqEnd: 32, decay: 0.9, volume: 0.9 },
            {
                wave: "noise",
                freq: 5000,
                decay: 0.08,
                delay: 0.25,
                lowpass: 3000,
                volume: 0.5,
                repeat: 3,
                repeatGap: 0.17,
            },
        ],
    },
];

export const SFX_BY_ID = new Map(SFX.map((effect) => [effect.id, effect]));
