import { Container, defaultFilterVert, Filter, GlProgram } from "pixi.js";
import { hexToRgb, PALETTE } from "../../content/palette";
import { RIFT_ONSET, RIFT_SPREAD, RIFT_SWELL } from "../colorize";

/** A palette colour as the shader writes it. */
function vec(hex: string): string {
    return `vec3(${hexToRgb(hex)
        .map((channel) => (channel / 255).toFixed(4))
        .join(", ")})`;
}

/*
 * Each chunk hands over how near every pixel is to tearing open. One threshold,
 * shared by the whole map, says which of them have: as it eases up and down, every
 * rift widens and narrows a pixel at a time.
 */
const FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uThreshold;
uniform float uBreath;
uniform vec3 uTint;

void main() {
    vec4 source = texture(uTexture, vTextureCoord);
    float strength = source.a > 0.0 ? source.r / source.a : 0.0;
    float depth = (strength - uThreshold) * 255.0;
    float cover = smoothstep(-2.5, 2.5, depth) * source.a;

    vec3 color = mix(${vec(PALETTE.p)}, ${vec(PALETTE.m)}, smoothstep(9.0, 25.0, depth));
    vec3 heart = mix(${vec(PALETTE.M)}, uTint, 0.3 + 0.55 * uBreath);

    color = mix(color, heart, smoothstep(42.0, 68.0, depth));
    // Light wells up from the middle as the rift draws breath.
    color += uTint * smoothstep(8.0, 90.0, depth) * uBreath * 0.3;

    finalColor = vec4(color * cover, cover);
}
`;

/** The colours the light of the rifts drifts through. */
const HUES = [0xff6ac8, 0xa77bff, 0x6fd0ff, 0xa77bff];

interface Uniforms {
    uThreshold: number;
    uBreath: number;
    uTint: Float32Array;
}

/**
 * The rifts across the whole land, breathing as one. The wilder things are, the
 * quicker and deeper the breath.
 */
export class RiftLayer {
    /** Holds one picture per chunk; the filter turns them into rifts. */
    readonly container = new Container();

    private filter = new Filter({
        glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment: FRAGMENT, name: "civ-rifts" }),
        resources: {
            rifts: {
                uThreshold: { value: 1, type: "f32" },
                uBreath: { value: 0, type: "f32" },
                uTint: { value: new Float32Array(3), type: "vec3<f32>" },
            },
        },
        resolution: "inherit",
    });

    /** Counted up step by step, so that a change of pace never makes anything jump. */
    private breaths = 0;
    private drift = 0;

    constructor() {
        this.container.filters = [this.filter];
    }

    update(chaos: number, delta: number) {
        const reveal = Math.max(0, Math.min(1, (chaos - RIFT_ONSET) / (1 - RIFT_ONSET)));

        this.container.visible = reveal > 0;

        if (!reveal) {
            return;
        }

        this.breaths += delta * (0.17 + reveal * 0.14);
        this.drift += delta * 0.06;

        const breath = 0.5 - 0.5 * Math.cos(this.breaths * Math.PI * 2);
        const swell = RIFT_SWELL * (0.55 + reveal * 0.45) * breath;
        const at = (this.drift % 1) * HUES.length;
        const from = hexToRgb(`#${HUES[Math.floor(at)]!.toString(16).padStart(6, "0")}`);
        const to = hexToRgb(`#${HUES[(Math.floor(at) + 1) % HUES.length]!.toString(16).padStart(6, "0")}`);
        const uniforms = (this.filter.resources.rifts as { uniforms: Uniforms }).uniforms;

        uniforms.uThreshold = (255 * (1 - RIFT_SPREAD * reveal) - swell) / 255;
        // The rifts come in gently when chaos first reaches them.
        uniforms.uBreath = breath * Math.min(1, reveal * 4);
        from.forEach((channel, index) => {
            uniforms.uTint[index] = (channel + (to[index]! - channel) * (at % 1)) / 255;
        });
    }

    destroy() {
        this.container.filters = [];
        this.filter.destroy();
        this.container.destroy({ children: true });
    }
}
