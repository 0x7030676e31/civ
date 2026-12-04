import type { PaletteKey } from "../../content/palette";
import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

export type Facing = "down" | "up" | "side";

type Hat = "none" | "straw" | "hood" | "cap" | "band";

type Tool = "none" | "axe" | "rod" | "bow" | "hammer" | "basket" | "staff";

export interface Appearance {
    tunic: PaletteKey;
    tunicShade: PaletteKey;
    hair: PaletteKey;
    skin: PaletteKey;
    hat: Hat;
    tool: Tool;
}

export const ROLES: Record<string, Appearance> = {
    forager: { tunic: "V", tunicShade: "v", hair: "n", skin: "h", hat: "straw", tool: "basket" },
    woodcutter: { tunic: "R", tunicShade: "r", hair: "b", skin: "H", hat: "cap", tool: "axe" },
    hunter: { tunic: "n", tunicShade: "B", hair: "b", skin: "h", hat: "hood", tool: "bow" },
    fisher: { tunic: "U", tunicShade: "u", hair: "e", skin: "h", hat: "straw", tool: "rod" },
    stonecutter: { tunic: "G", tunicShade: "g", hair: "k", skin: "j", hat: "cap", tool: "hammer" },
    farmer: { tunic: "4", tunicShade: "3", hair: "b", skin: "H", hat: "straw", tool: "basket" },
    idle: { tunic: "c", tunicShade: "s", hair: "n", skin: "h", hat: "band", tool: "none" },
    warden: { tunic: "u", tunicShade: "O", hair: "k", skin: "h", hat: "cap", tool: "staff" },
    builder: { tunic: "E", tunicShade: "e", hair: "B", skin: "j", hat: "band", tool: "hammer" },
    priest: { tunic: "W", tunicShade: "w", hair: "w", skin: "h", hat: "hood", tool: "staff" },
    smith: { tunic: "g", tunicShade: "K", hair: "k", skin: "H", hat: "band", tool: "hammer" },
    "flux-weaver": { tunic: "P", tunicShade: "p", hair: "M", skin: "h", hat: "hood", tool: "staff" },
};

const WIDTH = 22;
const HEIGHT = 28;
const CENTER = 11;
const GROUND = 25;

interface Pose {
    /** Forward swing of the left and right leg, -1 to 1. */
    legs: [number, number];
    /** Vertical offset of the upper body. */
    bob: number;
    /** Tool arm position while working: 0 raised, 1 struck. Undefined when not working. */
    swing?: number;
    blink?: boolean;
}

const WALK: Pose[] = [
    { legs: [1, -1], bob: 0 },
    { legs: [0.5, -0.5], bob: -1 },
    { legs: [0, 0], bob: -1 },
    { legs: [-1, 1], bob: 0 },
    { legs: [-0.5, 0.5], bob: -1 },
    { legs: [0, 0], bob: -1 },
];

const IDLE: Pose[] = [
    { legs: [0, 0], bob: 0 },
    { legs: [0, 0], bob: 0 },
    { legs: [0, 0], bob: 1 },
    { legs: [0, 0], bob: 1, blink: true },
];

const WORK: Pose[] = [
    { legs: [0.5, -0.5], bob: -1, swing: 0 },
    { legs: [0.5, -0.5], bob: -1, swing: 0.25 },
    { legs: [0.5, -0.5], bob: 1, swing: 1 },
    { legs: [0.5, -0.5], bob: 0, swing: 0.7 },
];

function drawTool(painter: Painter, tool: Tool, handX: number, handY: number, swing: number | undefined) {
    // Tools rest upright and swing forward in an arc while working.
    const angle = swing === undefined ? -Math.PI / 2 : -2.2 + swing * 2.6;
    const reach = (distance: number): [number, number] => [
        handX + Math.cos(angle) * distance,
        handY + Math.sin(angle) * distance,
    ];

    if (tool === "axe" || tool === "hammer") {
        painter.line(handX, handY, ...reach(7), "n");

        const [x, y] = reach(7);

        painter.rect(x - 1, y - 1, tool === "axe" ? 4 : 3, 3, "G");
        painter.set(x + (tool === "axe" ? 2 : 0), y - 1, "W");
    } else if (tool === "rod") {
        painter.line(handX, handY, ...reach(11), "N");
    } else if (tool === "staff") {
        painter.line(handX, handY + 7, handX, handY - 8, "B");
        painter.rect(handX - 1, handY - 11, 3, 3, "m");
        painter.set(handX - 1, handY - 11, "M");
    } else if (tool === "bow") {
        painter.line(handX, handY - 6, handX + 2, handY - 2, "n");
        painter.line(handX + 2, handY - 2, handX + 2, handY + 2, "n");
        painter.line(handX + 2, handY + 2, handX, handY + 6, "n");
        painter.line(handX, handY - 6, handX, handY + 6, "w");
    } else if (tool === "basket") {
        painter.rect(handX - 2, handY + 1, 6, 4, "N");
        painter.rect(handX - 2, handY + 3, 6, 1, "n");
        painter.rect(handX - 1, handY, 4, 1, "R");
    }
}

function drawHat(painter: Painter, look: Appearance, headY: number, facing: Facing) {
    if (look.hat === "straw") {
        painter.ellipse(CENTER, headY - 3, 7, 2.2, "N");
        painter.ellipse(CENTER, headY - 5, 4, 2.6, "s");
        painter.rect(CENTER - 4, headY - 4, 8, 1, "R");
    } else if (look.hat === "hood") {
        painter.ball(CENTER, headY - 3, 5.6, 3.8, [look.tunicShade, look.tunicShade, look.tunic]);

        if (facing === "up") {
            painter.ball(CENTER, headY, 5.4, 5, [look.tunicShade, look.tunic, look.tunic]);
        } else {
            painter.rect(CENTER - 6, headY - 3, 2, 8, look.tunicShade);

            if (facing === "down") {
                painter.rect(CENTER + 4, headY - 3, 2, 8, look.tunicShade);
            }
        }
    } else if (look.hat === "cap") {
        painter.ellipse(CENTER, headY - 4, 5, 2.6, "r");
        painter.rect(
            facing === "side" ? CENTER + 2 : CENTER - 4,
            headY - 3,
            facing === "side" ? 6 : 8,
            1,
            "R",
        );
    } else if (look.hat === "band") {
        painter.rect(CENTER - 5, headY - 3, 10, 2, "R");
    }
}

function drawCitizen(look: Appearance, facing: Facing, pose: Pose): KeyGrid {
    const painter = new Painter(WIDTH, HEIGHT, 7);
    const hip = GROUND - 6 + pose.bob;
    const shoulder = hip - 6;
    const headY = shoulder - 4;
    const side = facing === "side";

    // Legs
    pose.legs.forEach((swing, index) => {
        const base = side ? CENTER - 1 : CENTER - 3 + index * 4;
        const footX = side ? base + swing * 3.5 : base;
        const footY =
            GROUND -
            (side ? (Math.abs(swing) < 0.2 && pose.bob < 0 && index === 1 ? 1 : 0) : swing > 0.2 ? 2 : 0);
        const key: PaletteKey = side && index === 0 ? "b" : "B";

        painter.line(base, hip, footX, footY - 1, key, 2);
        painter.rect(footX, footY - 1, side ? 3 : 2, 2, "b");
    });

    const swingArm = (index: number) => pose.legs[1 - index]! * (side ? 3 : 1);

    // While walking sideways, tools are slung behind the body so they never cover the face.
    if (side && pose.swing === undefined) {
        drawTool(painter, look.tool, CENTER - 5, shoulder + 4, undefined);
    }

    // Far arm, behind the body
    if (side) {
        painter.line(CENTER - 1, shoulder + 1, CENTER - 1 + swingArm(0), shoulder + 6, look.tunicShade, 2);
    }

    // Torso
    const halfWidth = side ? 3 : 4;

    painter.polygon(
        [
            [CENTER - halfWidth, shoulder],
            [CENTER + halfWidth, shoulder],
            [CENTER + halfWidth + 1, hip + 2],
            [CENTER - halfWidth - 1, hip + 2],
        ],
        look.tunic,
    );
    painter.rect(CENTER + halfWidth - 2, shoulder + 1, 2, hip - shoulder + 1, look.tunicShade);
    painter.rect(CENTER - halfWidth - 1, hip - 1, halfWidth * 2 + 2, 1, "b");

    // Near arms
    if (!side) {
        for (const index of [0, 1]) {
            const x = index === 0 ? CENTER - 6 : CENTER + 4;
            const drop = swingArm(index);

            painter.rect(x, shoulder + 1, 2, 4 + drop, look.tunicShade);
            painter.rect(x, shoulder + 5 + drop, 2, 2, look.skin);
        }
    }

    // Head
    painter.ellipse(CENTER, headY, 5, 4.8, look.skin);

    if (facing === "up") {
        painter.ellipse(CENTER, headY - 0.5, 5.2, 4.8, look.hair);
    } else {
        painter.ellipse(CENTER, headY - 3, 5.2, 2.6, look.hair);
        painter.rect(CENTER - 5, headY - 3, 2, 5, look.hair);

        if (facing === "down") {
            painter.rect(CENTER + 3, headY - 3, 2, 4, look.hair);
        }

        const eyes = side ? [CENTER + 2] : [CENTER - 3, CENTER + 1];

        for (const x of eyes) {
            if (pose.blink) {
                painter.rect(x, headY + 1, 2, 1, "H");
            } else {
                painter.rect(x, headY, 1, 2, "k");
            }
        }

        if (!side) {
            painter.set(CENTER - 4, headY + 2, "t");
            painter.set(CENTER + 3, headY + 2, "t");
        } else {
            painter.set(CENTER + 5, headY + 1, look.skin);
        }
    }

    drawHat(painter, look, headY, facing);

    const handX = side ? CENTER + swingArm(1) : CENTER + 5;
    const handY = shoulder + 6;

    if (side) {
        const working = pose.swing !== undefined;
        const targetX = working ? CENTER + 4 : handX;
        const targetY = working ? shoulder + 1 + pose.swing! * 4 : handY;

        painter.line(CENTER, shoulder + 1, targetX, targetY, look.tunicShade, 2);
        painter.rect(targetX, targetY, 2, 2, look.skin);

        if (working) {
            drawTool(painter, look.tool, targetX + 1, targetY, pose.swing);
        }
    } else if (facing === "down") {
        drawTool(painter, look.tool, handX + 1, handY - 1, pose.swing);
    }

    painter.outline("k");
    painter.shadow(CENTER + 1, GROUND + 0.5, 7, 2.2);

    return painter.grid;
}

/** Every animation of one citizen role. "side" frames face right; mirror them to face left. */
export function citizenAnimations(role: string): Record<string, KeyGrid[]> {
    const look = ROLES[role] ?? ROLES.forager!;
    const animations: Record<string, KeyGrid[]> = {};

    for (const facing of ["down", "side", "up"] as const) {
        animations[`walk-${facing}`] = WALK.map((pose) => drawCitizen(look, facing, pose));
        animations[`idle-${facing}`] = IDLE.map((pose) => drawCitizen(look, facing, pose));
    }

    animations.work = WORK.map((pose) => drawCitizen(look, "side", pose));

    return animations;
}
