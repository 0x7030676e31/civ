import { useEffect, useRef } from "react";
import { animationFrames, gridToCanvas } from "../render/canvasSprites";
import type { KeyGrid, Remap } from "../render/pixels";
import { getSpriteDef } from "../render/sprites";
import { subscribeTicker } from "./ticker";

interface Props {
    /** Sprite id from the registry, or pass `grids` instead. */
    id?: string;
    animation?: string;
    variant?: string;
    grids?: KeyGrid[];
    remap?: Remap;
    scale?: number;
    fps?: number;
    /** Largest on-screen size in CSS pixels. Bigger sprites are scaled down to fit. */
    fit?: number;
}

/**
 * Draws a sprite, animated if it has several frames. A shared ticker redraws the
 * canvas only when the frame changes, so React never re-renders for animation.
 */
export function SpriteCanvas({ id, animation, variant, grids, remap, scale = 3, fps, fit }: Props) {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current!;
        const frames = grids
            ? grids.map((grid) => gridToCanvas(grid, remap))
            : animationFrames(id!, animation, variant);
        const rate = fps ?? (id ? getSpriteDef(id).fps : 1);
        const width = Math.max(...frames.map((frame) => frame.width));
        const height = Math.max(...frames.map((frame) => frame.height));
        const displayScale = fit ? Math.min(scale, fit / Math.max(width, height)) : scale;
        const context = canvas.getContext("2d")!;

        canvas.width = width;
        canvas.height = height;
        canvas.style.width = `${width * displayScale}px`;
        canvas.style.height = `${height * displayScale}px`;

        let shown = -1;

        const draw = (index: number) => {
            if (index === shown) {
                return;
            }

            const frame = frames[index]!;

            shown = index;
            context.clearRect(0, 0, width, height);
            context.drawImage(frame, Math.floor((width - frame.width) / 2), height - frame.height);
        };

        draw(0);

        if (frames.length < 2 || rate === 0) {
            return;
        }

        return subscribeTicker((time) => draw(Math.floor(time * rate) % frames.length));
    }, [id, animation, variant, grids, remap, scale, fps, fit]);

    return <canvas ref={ref} />;
}
