import { defaultFilterVert, Filter, GlProgram } from "pixi.js";

/** The finishing pass over the whole picture: a soft vignette, and chaos tearing at the image. */
const FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform float uTime;
uniform float uChaos;

float hash(vec2 value) {
    return fract(sin(dot(value, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 rotateHue(vec3 color, float angle) {
    vec3 axis = vec3(0.57735);

    return color * cos(angle) + cross(axis, color) * sin(angle) + axis * dot(axis, color) * (1.0 - cos(angle));
}

void main() {
    vec2 uv = vTextureCoord;
    vec2 pixel = uv * uInputSize.xy;
    vec2 across = pixel / uOutputFrame.zw;
    float tick = floor(uTime * 9.0);

    // Strips of the picture slip sideways.
    if (uChaos > 0.25) {
        float band = floor(pixel.y / 12.0);

        if (hash(vec2(band, tick)) < (uChaos - 0.25) * 0.07) {
            uv.x += (hash(vec2(tick, band)) - 0.5) * uChaos * 60.0 * uInputSize.z;
        }
    }

    // Colours drift apart.
    float split = max(0.0, uChaos - 0.5) * 7.0 * uInputSize.z;
    vec4 color = texture(uTexture, uv);

    if (split > 0.0) {
        color.r = texture(uTexture, uv + vec2(split, 0.0)).r;
        color.b = texture(uTexture, uv - vec2(split, 0.0)).b;
    }

    if (uChaos > 0.5) {
        float excess = uChaos - 0.5;

        color.rgb = rotateHue(color.rgb, (hash(vec2(floor(uTime * 7.0), 3.0)) - 0.5) * excess * 1.2);
        color.rgb = (color.rgb - 0.5) * (1.0 + excess * 0.25) + 0.5;
    }

    // Blocks of the picture are corrupted outright.
    if (uChaos > 0.7) {
        vec2 block = floor(pixel / vec2(34.0, 12.0));

        if (hash(block + tick) > 1.0 - (uChaos - 0.7) * 0.025) {
            color.rgb = mix(color.rgb, hash(block) < 0.6 ? vec3(0.87, 0.29, 0.62) : vec3(0.24, 0.13, 0.33), 0.65);
        }
    }

    float edge = smoothstep(0.55, 1.05, length(across - 0.5) * 1.35);

    color.rgb *= 1.0 - edge * (0.26 + uChaos * 0.2);
    finalColor = color;
}
`;

export class ScreenFilter {
    readonly filter = new Filter({
        glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment: FRAGMENT, name: "civ-screen" }),
        resources: {
            screen: {
                uTime: { value: 0, type: "f32" },
                uChaos: { value: 0, type: "f32" },
            },
        },
    });

    update(time: number, chaos: number) {
        const uniforms = (this.filter.resources.screen as { uniforms: { uTime: number; uChaos: number } })
            .uniforms;

        // Wrapped, so that precision holds up in long sessions.
        uniforms.uTime = time % 600;
        uniforms.uChaos = chaos;
    }
}
