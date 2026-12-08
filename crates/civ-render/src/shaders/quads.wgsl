// Draws pictures into the scene, one texel of the picture to one texel of the scene.

struct Scene {
    size: vec2<f32>,
};

@group(0) @binding(0) var<uniform> scene: Scene;
@group(1) @binding(0) var image: texture_2d<f32>;

struct Quad {
    @location(0) at: vec2<i32>,
    @location(1) size: vec2<u32>,
    @location(2) source: vec2<u32>,
    @location(3) flip: u32,
    @location(4) lean: f32,
    @location(5) tint: vec4<f32>,
};

struct Corner {
    @builtin(position) position: vec4<f32>,
    // Where in the drawn rectangle, before any row is shifted.
    @location(0) local: vec2<f32>,
    @location(1) @interpolate(flat) size: vec2<f32>,
    @location(2) @interpolate(flat) source: vec2<u32>,
    @location(3) @interpolate(flat) flip: u32,
    @location(4) @interpolate(flat) lean: f32,
    @location(5) @interpolate(flat) tint: vec4<f32>,
};

@vertex
fn vertex(@builtin(vertex_index) index: u32, quad: Quad) -> Corner {
    let corner = vec2<f32>(f32(index & 1u), f32(index >> 1u));
    let size = vec2<f32>(quad.size);
    // Leaning rows reach past the sides of the picture.
    let reach = ceil(abs(quad.lean));
    let local = vec2<f32>(corner.x * (size.x + 2.0 * reach) - reach, corner.y * size.y);
    let position = vec2<f32>(quad.at) + local;
    let clip = position / scene.size * vec2<f32>(2.0, -2.0) + vec2<f32>(-1.0, 1.0);

    return Corner(vec4<f32>(clip, 0.0, 1.0), local, size, quad.source, quad.flip, quad.lean, quad.tint);
}

@fragment
fn fragment(corner: Corner) -> @location(0) vec4<f32> {
    let row = floor(corner.local.y);
    // The top row moves by the whole lean, the bottom row hardly at all, each by whole pixels.
    let moved = round(corner.lean * (corner.size.y - row) / corner.size.y);
    var column = floor(corner.local.x) - moved;

    if column < 0.0 || column >= corner.size.x {
        discard;
    }

    if corner.flip == 1u {
        column = corner.size.x - 1.0 - column;
    }

    return textureLoad(image, vec2<i32>(corner.source) + vec2<i32>(i32(column), i32(row)), 0) * corner.tint;
}
