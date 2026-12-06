import { getAudio, type AudioEngine } from "../audio/engine";
import { Ambience, MusicDirector } from "../audio/music";
import { gameStore } from "./game/gameStore";
import { settingsStore } from "./settingsStore";

/**
 * Connects the lab store to the audio engine outside React. Audio is created
 * lazily on the first user gesture (browser autoplay rules).
 */
let bridge: { engine: AudioEngine; music: MusicDirector; ambience: Ambience } | null = null;

function toggle(player: MusicDirector | Ambience, wanted: boolean) {
    if (wanted && !player.playing) {
        player.start();
    } else if (!wanted && player.playing) {
        player.stop();
    }
}

export function ensureAudio() {
    if (bridge) {
        void bridge.engine.resume();

        return bridge;
    }

    const engine = getAudio();
    const music = new MusicDirector(engine);
    const ambience = new Ambience(engine);
    bridge = { engine, music, ambience };

    const apply = (state = settingsStore.getState()) => {
        const snapshot = gameStore.getState().snapshot;

        // In the game the music follows the settlement; in the gallery, its own picker.
        music.setEra(state.view === "game" ? (snapshot?.era ?? 1) : state.era);
        engine.sfx.gain.value = state.sfxVolume;
        engine.music.gain.value = state.musicVolume;
        engine.ambience.gain.value = state.ambienceVolume;
        const chaos = state.chaos ?? (gameStore.getState().snapshot?.chaos.level ?? 15) / 100;

        music.setChaos(chaos);
        ambience.season =
            state.season === "auto" ? (gameStore.getState().snapshot?.season ?? "spring") : state.season;
        ambience.setChaos(chaos);
        toggle(music, state.musicOn);
        toggle(ambience, state.ambienceOn);
    };

    apply();
    settingsStore.subscribe((state) => apply(state));
    gameStore.subscribe(() => apply(settingsStore.getState()));

    return bridge;
}

export function playSfx(id: string) {
    ensureAudio().engine.playSfx(id);
}
