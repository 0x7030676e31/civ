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
    // 1 mirrors the picture, 2 draws only its outline.
    @location(3) flags: u32,
    @location(4) lean: f32,
    @location(5) tint: vec4<f32>,
};

struct Corner {
    @builtin(position) position: vec4<f32>,
    // Where in the drawn rectangle, before any row is shifted.
    @location(0) local: vec2<f32>,
    @location(1) @interpolate(flat) size: vec2<f32>,
    @location(2) @interpolate(flat) source: vec2<u32>,
    @location(3) @interpolate(flat) flags: u32,
    @location(4) @interpolate(flat) lean: f32,
    @location(5) @interpolate(flat) tint: vec4<f32>,
};

@vertex
fn vertex(@builtin(vertex_index) index: u32, quad: Quad) -> Corner {
    let corner = vec2<f32>(f32(index & 1u), f32(index >> 1u));
    let size = vec2<f32>(quad.size);
    // Leaning rows reach past the sides of the picture, and an outline a pixel past all of it.
    let rim = f32((quad.flags >> 1u) & 1u);
    let reach = vec2<f32>(max(ceil(abs(quad.lean)), rim), rim);
    let local = corner * (size + 2.0 * reach) - reach;
    let position = vec2<f32>(quad.at) + local;
    let clip = position / scene.size * vec2<f32>(2.0, -2.0) + vec2<f32>(-1.0, 1.0);

    return Corner(vec4<f32>(clip, 0.0, 1.0), local, size, quad.source, quad.flags, quad.lean, quad.tint);
}

// The colour of a pixel of the picture, counted from its top left corner, mirrored if it is to be.
fn texel(corner: Corner, at: vec2<i32>) -> vec4<f32> {
    var column = at.x;

    if (corner.flags & 1u) == 1u {
        column = i32(corner.size.x) - 1 - column;
    }

    return textureLoad(image, vec2<i32>(corner.source) + vec2<i32>(column, at.y), 0);
}

// Whether the thing itself is there: anything fainter is shadow or haze.
fn solid(corner: Corner, at: vec2<i32>) -> bool {
    if at.x < 0 || at.y < 0 || at.x >= i32(corner.size.x) || at.y >= i32(corner.size.y) {
        return false;
    }

    return texel(corner, at).a > 0.59;
}

@fragment
fn fragment(corner: Corner) -> @location(0) vec4<f32> {
    if (corner.flags & 2u) == 2u {
        let at = vec2<i32>(floor(corner.local));

        if solid(corner, at) {
            return vec4<f32>(corner.tint.rgb, corner.tint.a * 0.16);
        }

        if solid(corner, at + vec2<i32>(1, 0)) || solid(corner, at - vec2<i32>(1, 0))
            || solid(corner, at + vec2<i32>(0, 1)) || solid(corner, at - vec2<i32>(0, 1)) {
            return corner.tint;
        }

        discard;
    }

    let row = floor(corner.local.y);
    // The top row moves by the whole lean, the bottom row hardly at all, each by whole pixels.
    let moved = round(corner.lean * (corner.size.y - row) / corner.size.y);
    let column = floor(corner.local.x) - moved;

    if column < 0.0 || column >= corner.size.x {
        discard;
    }

    return texel(corner, vec2<i32>(i32(column), i32(row))) * corner.tint;
}
