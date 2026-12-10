// Shows the scene enlarged and lit. Each screen pixel reads exactly one texel. At rest the enlargement is a whole
// number, so that every texel covers the same square of pixels. Chaos tears at the picture as it grows.

struct Composite {
    shift: vec2<i32>,
    origin: vec2<i32>,
    zoom: f32,
    linearise: u32,
    chaos: f32,
    seconds: f32,
    // The art pixel at the top left of the scene.
    view: vec4<f32>,
    // Fog, the shadows of clouds, and the sunlight, and how far each has drifted.
    haze: vec4<f32>,
    drift: vec4<f32>,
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

// A number from 0 to 1 for a point of a grid. Every point has its own, however far the world runs.
fn grain(point: vec2<i32>, seed: u32) -> f32 {
    let q = bitcast<u32>(point.x) * 374761393u + bitcast<u32>(point.y) * 668265263u + seed * 2147483647u;
    let n = (q ^ (q >> 13u)) * 1274126177u;

    return f32((n ^ (n >> 16u)) & 65535u) / 65535.0;
}

// Smooth noise at one scale.
fn smooth_noise(point: vec2<f32>, seed: u32) -> f32 {
    let cell = vec2<i32>(floor(point));
    let part = fract(point);
    let ease = part * part * (3.0 - 2.0 * part);
    let top = mix(grain(cell, seed), grain(cell + vec2<i32>(1, 0), seed), ease.x);
    let low = mix(grain(cell + vec2<i32>(0, 1), seed), grain(cell + vec2<i32>(1, 1), seed), ease.x);

    return mix(top, low, ease.y);
}

// Soft noise of three scales, which never comes round again.
fn drifting(point: vec2<f32>, size: f32, seed: u32) -> f32 {
    let at = point / size;

    return (smooth_noise(at, seed) * 4.0 + smooth_noise(at * 2.0, seed + 1u) * 2.0 + smooth_noise(at * 4.0, seed + 2u)) / 7.0;
}

// The lit colour of the scene under a point of the window, in screen pixels from its corner, in fog and under
// the shadows of clouds, which are laid out on the world and not on the picture.
fn lit(point: vec2<f32>) -> vec3<f32> {
    let last = vec2<i32>(textureDimensions(scene)) - 1;
    let at = clamp(vec2<i32>((point + 0.5) / composite.zoom), vec2<i32>(0, 0), last);
    var colour = textureLoad(scene, at, 0).rgb * textureLoad(light, at, 0).rgb;
    let world = vec2<f32>(at) + composite.view.xy;

    if composite.haze.y > 0.0 {
        let shade = clamp((drifting(world - composite.drift.zw, 330.0, 23u) - 0.46) / 0.22, 0.0, 1.0);

        colour = mix(colour, vec3<f32>(0.094, 0.125, 0.25), shade * composite.haze.y);
    }

    if composite.haze.x > 0.0 {
        let fog = clamp((drifting(world - composite.drift.xy, 170.0, 11u) - 0.36) / 0.34, 0.0, 1.0);

        colour = mix(colour, vec3<f32>(0.847, 0.886, 0.918), fog * composite.haze.x);
    }

    return colour;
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
