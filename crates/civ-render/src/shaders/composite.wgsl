// Shows the scene enlarged and lit. Each screen pixel reads exactly one texel. At rest the enlargement is a whole
// number, so that every texel covers the same square of pixels. Chaos tears at the picture as it grows.

struct Composite {
    shift: vec2<i32>,
    origin: vec2<i32>,
    zoom: f32,
    linearise: u32,
    chaos: f32,
    seconds: f32,
};

@group(0) @binding(0) var<uniform> composite: Composite;
@group(0) @binding(1) var scene: texture_2d<f32>;
@group(0) @binding(2) var light: texture_2d<f32>;

@vertex
fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {
    let corner = vec2<f32>(f32((index << 1u) & 2u), f32(index & 2u));

    return vec4<f32>(corner * vec2<f32>(2.0, -2.0) + vec2<f32>(-1.0, 1.0), 0.0, 1.0);
}

fn hash(value: vec2<f32>) -> f32 {
    return fract(sin(dot(value, vec2<f32>(12.9898, 78.233))) * 43758.5453);
}

// The lit colour of the scene under a point of the window, in screen pixels from its corner.
fn lit(point: vec2<f32>) -> vec3<f32> {
    let last = vec2<i32>(textureDimensions(scene)) - 1;
    let at = clamp(vec2<i32>((point + 0.5) / composite.zoom), vec2<i32>(0, 0), last);

    return textureLoad(scene, at, 0).rgb * textureLoad(light, at, 0).rgb;
}

fn turn_hue(colour: vec3<f32>, angle: f32) -> vec3<f32> {
    let axis = vec3<f32>(0.57735);

    return colour * cos(angle) + cross(axis, colour) * sin(angle) + axis * dot(axis, colour) * (1.0 - cos(angle));
}

@fragment
fn fragment(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
    let chaos = composite.chaos;
    let tick = floor(composite.seconds * 9.0);
    let pixel = vec2<f32>(vec2<i32>(floor(position.xy)) - composite.origin + composite.shift);
    var at = pixel;

    // Strips of the picture slip sideways.
    if chaos > 0.25 {
        let band = floor(pixel.y / 12.0);

        if hash(vec2<f32>(band, tick)) < (chaos - 0.25) * 0.07 {
            at.x += floor((hash(vec2<f32>(tick, band)) - 0.5) * chaos * 60.0);
        }
    }

    var colour = lit(at);

    // Colours drift apart.
    let split = floor(max(0.0, chaos - 0.5) * 7.0);

    if split > 0.0 {
        colour.r = lit(at + vec2<f32>(split, 0.0)).r;
        colour.b = lit(at - vec2<f32>(split, 0.0)).b;
    }

    if chaos > 0.5 {
        let excess = chaos - 0.5;

        colour = turn_hue(colour, (hash(vec2<f32>(floor(composite.seconds * 7.0), 3.0)) - 0.5) * excess * 1.2);
        colour = (colour - 0.5) * (1.0 + excess * 0.25) + 0.5;
    }

    // Blocks of the picture are corrupted outright.
    if chaos > 0.7 {
        let block = floor(pixel / vec2<f32>(34.0, 12.0));

        if hash(block + tick) > 1.0 - (chaos - 0.7) * 0.025 {
            let stain = select(vec3<f32>(0.24, 0.13, 0.33), vec3<f32>(0.87, 0.29, 0.62), hash(block) < 0.6);

            colour = mix(colour, stain, 0.65);
        }
    }

    colour = clamp(colour, vec3<f32>(0.0), vec3<f32>(1.0));

    // A target that stores sRGB converts on writing, so the conversion is undone beforehand.
    if composite.linearise == 1u {
        let low = colour / 12.92;
        let high = pow((colour + 0.055) / 1.055, vec3<f32>(2.4));

        colour = select(high, low, colour <= vec3<f32>(0.04045));
    }

    return vec4<f32>(colour, 1.0);
}
