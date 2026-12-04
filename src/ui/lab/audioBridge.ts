import { getAudio, type AudioEngine } from "../../audio/engine";
import { Ambience, MusicDirector } from "../../audio/music";
import { gameStore } from "../game/gameStore";
import { labStore } from "./labStore";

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

    const apply = (state = labStore.getState()) => {
        music.setEra(state.era);
        music.setChaos(state.chaos);
        ambience.season =
            state.season === "auto" ? (gameStore.getState().snapshot?.season ?? "spring") : state.season;
        ambience.setChaos(state.chaos);
        toggle(music, state.musicOn);
        toggle(ambience, state.ambienceOn);
    };

    apply();
    labStore.subscribe((state) => apply(state));

    return bridge;
}

export function playSfx(id: string) {
    ensureAudio().engine.playSfx(id);
}
