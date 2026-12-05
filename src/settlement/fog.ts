/** Side of the squares the unknown is lifted in, in tiles. */
export const FOG_CELL = 8;

const key = (column: number, row: number) => `${column},${row}`;

/** What of the endless world has been seen. Everything else lies under cloud. */
export class Fog {
    private seen = new Set<string>();

    /** Lifts the cloud around a tile. Returns how many squares were new. */
    reveal(tx: number, ty: number, radius: number): number {
        let fresh = 0;
        const reach = Math.ceil(radius / FOG_CELL) + 1;
        const column = Math.floor(tx / FOG_CELL);
        const row = Math.floor(ty / FOG_CELL);

        for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
                const centre = {
                    x: (column + dx + 0.5) * FOG_CELL,
                    y: (row + dy + 0.5) * FOG_CELL,
                };

                if (
                    Math.hypot(centre.x - tx, centre.y - ty) <= radius &&
                    !this.seen.has(key(column + dx, row + dy))
                ) {
                    this.seen.add(key(column + dx, row + dy));
                    fresh++;
                }
            }
        }

        return fresh;
    }

    cell(column: number, row: number): boolean {
        return this.seen.has(key(column, row));
    }

    knows(tx: number, ty: number): boolean {
        return this.cell(Math.floor(tx / FOG_CELL), Math.floor(ty / FOG_CELL));
    }

    get size(): number {
        return this.seen.size;
    }

    toData(): string[] {
        return [...this.seen];
    }

    restore(data: string[]) {
        data.forEach((entry) => this.seen.add(entry));
    }
}
