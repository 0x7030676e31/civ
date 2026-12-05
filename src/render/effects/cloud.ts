import { Container, Graphics, Sprite } from "pixi.js";
import { FOG_CELL, type Fog } from "../../settlement/fog";
import { TILE } from "../../world/worldgen";
import { hash01 } from "../../core/rng";
import { SpritePool } from "./lighting";
import { effectTextures } from "./textures";

const SIZE = FOG_CELL * TILE;
/** How far past its square a heap of cloud spreads, as a multiple of the square. */
const SPREAD = 2.1;
/** The colour the thick of the cloud runs together into. */
const THICK = 0xa9abc4;

function puffSprite() {
    const sprite = new Sprite(effectTextures().puff);

    sprite.anchor.set(0.5);

    return sprite;
}

/**
 * The cloud over everything not yet seen: heaps of it, one to a square, drifting a
 * little, with the gaps filled where the unknown runs deep.
 */
export class CloudLayer {
    readonly container = new Container();

    private deep = new Graphics();
    private heaps = new Container();
    private pool: SpritePool;

    constructor() {
        this.pool = new SpritePool(this.heaps, puffSprite);
        this.container.addChild(this.deep, this.heaps);
    }

    update(fog: Fog, view: { left: number; top: number; width: number; height: number }, time: number) {
        const first = { x: Math.floor(view.left / SIZE) - 1, y: Math.floor(view.top / SIZE) - 1 };
        // Raised ground reaches up the screen, so cloud is drawn a good way below it too.
        const last = {
            x: Math.floor((view.left + view.width) / SIZE) + 1,
            y: Math.floor((view.top + view.height) / SIZE) + 2,
        };

        this.deep.clear();

        for (let row = first.y; row <= last.y; row++) {
            for (let column = first.x; column <= last.x; column++) {
                if (fog.cell(column, row)) {
                    continue;
                }

                const surrounded = [-1, 0, 1].every((dy) =>
                    [-1, 0, 1].every((dx) => !fog.cell(column + dx, row + dy)),
                );

                if (surrounded) {
                    this.deep.rect(column * SIZE, row * SIZE, SIZE, SIZE).fill(THICK);
                }

                const sway = hash01(column, row, 5) * 7;
                const heap = this.pool.next();

                heap.position.set(
                    (column + 0.5) * SIZE +
                        (hash01(column, row, 1) - 0.5) * SIZE * 0.4 +
                        Math.sin(time * 0.17 + sway) * 7,
                    (row + 0.5) * SIZE +
                        (hash01(column, row, 2) - 0.5) * SIZE * 0.4 +
                        Math.cos(time * 0.13 + sway) * 5,
                );
                heap.setSize(SIZE * SPREAD * (0.92 + hash01(column, row, 3) * 0.2), SIZE * SPREAD * 0.9);
            }
        }

        this.pool.finish();
    }
}
