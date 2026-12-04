import { Container } from "pixi.js";

/** Height of the bands that static scenery is sorted into, in world pixels. */
const ROW = 8;

/**
 * Everything that stands on the ground, kept in front-to-back order. Scenery that
 * never moves is gathered into rows, so that each frame only a few hundred entries
 * need sorting rather than every tree on screen.
 */
export class StandingLayer {
    readonly container = new Container({ sortableChildren: true });
    private rows = new Map<number, Container>();

    /** Leaves out the rows of scenery that lie above or below the view. */
    cull(top: number, bottom: number) {
        for (const [index, row] of this.rows) {
            const y = index * ROW;

            row.visible = y > top && y < bottom;
        }
    }

    add(child: Container, footY: number) {
        const index = Math.floor(footY / ROW);
        let row = this.rows.get(index);

        if (!row) {
            row = new Container({ sortableChildren: true });
            row.zIndex = index * ROW;
            this.rows.set(index, row);
            this.container.addChild(row);
        }

        child.zIndex = footY;
        row.addChild(child);
    }

    remove(child: Container) {
        const row = child.parent;

        child.removeFromParent();

        if (row && row !== this.container && !row.children.length) {
            this.rows.delete(row.zIndex / ROW);
            row.destroy();
        }
    }

    clear() {
        this.rows.clear();

        for (const child of this.container.removeChildren()) {
            child.destroy({ children: true });
        }
    }
}
