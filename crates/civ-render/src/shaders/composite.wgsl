// Shows the scene enlarged. Each screen pixel reads exactly one texel. At rest the enlargement is a whole number,
// so that every texel covers the same square of pixels.

struct Composite {
    shift: vec2<i32>,
    origin: vec2<i32>,
    zoom: f32,
    linearise: u32,
};

@group(0) @binding(0) var<uniform> composite: Composite;
@group(0) @binding(1) var scene: texture_2d<f32>;

@vertex
fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {
    let corner = vec2<f32>(f32((index << 1u) & 2u), f32(index & 2u));

    return vec4<f32>(corner * vec2<f32>(2.0, -2.0) + vec2<f32>(-1.0, 1.0), 0.0, 1.0);
}

@fragment
fn fragment(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
    let pixel = vec2<i32>(floor(position.xy)) - composite.origin + composite.shift;
    var colour = textureLoad(scene, vec2<i32>((vec2<f32>(pixel) + 0.5) / composite.zoom), 0);

    // A target that stores sRGB converts on writing, so the conversion is undone beforehand.
    if composite.linearise == 1u {
        let low = colour.rgb / 12.92;
        let high = pow((colour.rgb + 0.055) / 1.055, vec3<f32>(2.4));

        colour = vec4<f32>(select(high, low, colour.rgb <= vec3<f32>(0.04045)), colour.a);
    }

    return colour;
}
