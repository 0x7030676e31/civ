import { clamp, smooth } from "../world/math";

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

const FOLLOW_RATE = 18;
const ZOOM_RATE = 12;
const KEY_RATE = 9;

/** Keyboard panning speed in screen pixels per second. */
const KEY_SPEED = 760;

interface Anchor {
    /** The world point that stays under the cursor while zooming. */
    worldX: number;
    worldY: number;
    /** Its position on screen, measured from the centre of the view. */
    offsetX: number;
    offsetY: number;
}

/**
 * Every control only moves a target; the camera itself approaches it with
 * exponential smoothing, which feels the same at any frame rate.
 */
export class Camera {
    x = 0;
    y = 0;
    zoom = 2;
    /** Held direction keys, each axis from -1 to 1. */
    steer = { x: 0, y: 0 };
    /** Drifting towards the pointer while a side button is held: as a share of key speed. */
    glide = { x: 0, y: 0 };
    /** How much faster the keys move the view just now. */
    boost = 1;

    private targetX = 0;
    private targetY = 0;
    private targetZoom = 2;
    private velocityX = 0;
    private velocityY = 0;
    private anchor: Anchor | null = null;

    jumpTo(x: number, y: number, zoom = this.targetZoom) {
        this.x = this.targetX = x;
        this.y = this.targetY = y;
        this.zoom = this.targetZoom = zoom;
        this.anchor = null;
    }

    /** Where the camera is heading. */
    get destination() {
        return { x: this.targetX, y: this.targetY, zoom: this.targetZoom };
    }

    /** Keeps gliding towards something that moves. */
    follow(x: number, y: number) {
        this.anchor = null;
        this.targetX = x;
        this.targetY = y;
    }

    /** Drags the view by a distance in screen pixels. */
    drag(dx: number, dy: number) {
        this.anchor = null;
        this.targetX -= dx / this.zoom;
        this.targetY -= dy / this.zoom;
    }

    /** Zooms one step in or out around a point given relative to the centre of the view. */
    zoomAt(step: number, offsetX: number, offsetY: number) {
        const next = clamp(this.targetZoom + step, MIN_ZOOM, MAX_ZOOM);

        if (next === this.targetZoom) {
            return;
        }

        this.targetZoom = next;
        this.anchor = {
            worldX: this.x + offsetX / this.zoom,
            worldY: this.y + offsetY / this.zoom,
            offsetX,
            offsetY,
        };
    }

    update(delta: number) {
        const pushX = this.steer.x * this.boost + this.glide.x;
        const pushY = this.steer.y * this.boost + this.glide.y;

        this.velocityX = smooth(this.velocityX, pushX * KEY_SPEED, KEY_RATE, delta);
        this.velocityY = smooth(this.velocityY, pushY * KEY_SPEED, KEY_RATE, delta);

        const moveX = (this.velocityX / this.zoom) * delta;
        const moveY = (this.velocityY / this.zoom) * delta;

        this.targetX += moveX;
        this.targetY += moveY;
        this.zoom = smooth(this.zoom, this.targetZoom, ZOOM_RATE, delta);

        // Smoothing never quite arrives, so finish off once the gap is invisible.
        if (Math.abs(this.zoom - this.targetZoom) < 0.002) {
            this.zoom = this.targetZoom;
        }

        if (this.anchor) {
            if (pushX || pushY) {
                this.anchor = null;
            } else {
                this.x = this.targetX = this.anchor.worldX - this.anchor.offsetX / this.zoom;
                this.y = this.targetY = this.anchor.worldY - this.anchor.offsetY / this.zoom;

                if (this.zoom === this.targetZoom) {
                    this.anchor = null;
                }

                return;
            }
        }

        this.x = smooth(this.x, this.targetX, FOLLOW_RATE, delta);
        this.y = smooth(this.y, this.targetY, FOLLOW_RATE, delta);
    }
}
