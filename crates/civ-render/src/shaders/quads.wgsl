// Draws pictures into the scene, one texel of the picture to one texel of the scene.

struct Scene {
    size: vec2<f32>,
};

@group(0) @binding(0) var<uniform> scene: Scene;
@group(1) @binding(0) var image: texture_2d<f32>;

struct Quad {
    @location(0) at: vec2<i32>,
    @location(1) size: vec2<u32>,
    @location(2) flip: u32,
};

struct Corner {
    @builtin(position) position: vec4<f32>,
    @location(0) texel: vec2<f32>,
};

@vertex
fn vertex(@builtin(vertex_index) index: u32, quad: Quad) -> Corner {
    let corner = vec2<f32>(f32(index & 1u), f32(index >> 1u));
    let size = vec2<f32>(quad.size);
    let position = vec2<f32>(quad.at) + corner * size;
    var texel = corner * size;

    if quad.flip == 1u {
        texel.x = size.x - texel.x;
    }

    let clip = position / scene.size * vec2<f32>(2.0, -2.0) + vec2<f32>(-1.0, 1.0);

    return Corner(vec4<f32>(clip, 0.0, 1.0), texel);
}

@fragment
fn fragment(corner: Corner) -> @location(0) vec4<f32> {
    return textureLoad(image, vec2<i32>(floor(corner.texel)), 0);
}
