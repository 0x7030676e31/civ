/** One shared animation loop for all the small animated canvases. */
type Listener = (time: number) => void;

const listeners = new Set<Listener>();
const startedAt = performance.now();
let animationFrame = 0;

function loop(now: number) {
    const time = (now - startedAt) / 1000;

    for (const listener of listeners) {
        listener(time);
    }

    animationFrame = listeners.size ? requestAnimationFrame(loop) : 0;
}

export function subscribeTicker(listener: Listener): () => void {
    listeners.add(listener);

    if (!animationFrame) {
        animationFrame = requestAnimationFrame(loop);
    }

    return () => {
        listeners.delete(listener);
    };
}
