//! A square of the world made ready to draw.

use civ_content::{
    colour::{Rgb, hex},
    plant::PlantKind,
    season::Season,
};
use civ_core::{js, math::smoothstep, rng::hash3};

use crate::{
    CHUNK, TILE,
    generator::WorldGen,
    land::{MAX_LIFT, mountain_lift},
    sampler::FieldSampler,
    terrain::{mix, terrain_colour},
    vegetation::{Clearing, SPOT_HEIGHT, SPOT_WIDTH, planting_at},
    water::water_at,
};

/// Side of a chunk, in pixels.
pub const CHUNK_PX: i64 = CHUNK * TILE;

/// The face of a cliff, seen from the south.
const CLIFF: Rgb = hex(0x40324e);

/// A plant standing on a chunk. It is drawn apart from the ground, so that it can be felled.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PlacedPlant {
    pub kind: PlantKind,
    pub variant: u32,
    /// Where its foot stands, in world pixels.
    pub x: i64,
    pub y: i64,
    /// How far up the screen the ground under it is pushed.
    pub lift: i64,
}

#[derive(Debug, Clone)]
pub struct Chunk {
    pub cx: i64,
    pub cy: i64,
    pub season: Season,
    /// The bare ground, `CHUNK_PX` squared, four bytes a pixel.
    pub rgba: Vec<u8>,
    /// Where chaos rifts would open, per pixel.
    pub rift: Vec<u8>,
    /// Per pixel: it shows the ground this many pixels south of where it is drawn.
    pub lift: Vec<u8>,
    /// The plants rooted here, north to south.
    pub plants: Vec<PlacedPlant>,
    /// Open water that can sparkle, as pixels within the chunk.
    pub glints: Vec<(u16, u16)>,
}

/// 1 in the heart of a clearing, fading to 0 beyond its edge.
fn lawn_at(clearings: &[Clearing], x: i64, y: i64) -> f64 {
    clearings
        .iter()
        .map(|clearing| 1.0 - smoothstep(0.45, 1.25, clearing.distance(x as f64, y as f64)))
        .fold(0.0, f64::max)
}

/// Draws the ground as a height field seen from the south: raised land is pushed up the screen, which turns
/// mountain ranges into solid, overlapping shapes.
pub fn generate_chunk(world: &WorldGen, cx: i64, cy: i64, season: Season, clearings: &[Clearing]) -> Chunk {
    let (origin_x, origin_y) = (cx * CHUNK_PX, cy * CHUNK_PX);
    let pixels = (CHUNK_PX * CHUNK_PX) as usize;
    let mut chunk = Chunk {
        cx,
        cy,
        season,
        rgba: vec![0; pixels * 4],
        rift: vec![0; pixels],
        lift: vec![0; pixels],
        plants: gather_plants(world, cx, cy, clearings),
        glints: Vec::new(),
    };
    let sampler = FieldSampler::new(world, origin_x, origin_y, CHUNK_PX, CHUNK_PX + MAX_LIFT);

    for x in 0..CHUNK_PX {
        // Rows are worked from the south up; this is the highest screen row filled so far.
        let mut filled_from = CHUNK_PX;

        for row in (0..CHUNK_PX + MAX_LIFT).rev() {
            if filled_from <= 0 {
                break;
            }

            let screen_y = row - mountain_lift(sampler.elevation(x, row));

            if screen_y >= filled_from {
                continue;
            }

            let sample = sampler.read(x, row);
            let colour = terrain_colour(&sample, lawn_at(clearings, origin_x + x, origin_y + row), season);
            let top = screen_y.max(0);

            // A scattered few pixels of open water are noted as places for the sun to glint.
            if screen_y >= 0
                && hash3(origin_x + x, origin_y + row, i64::from(world.seed())).is_multiple_of(640)
                && sample.fields.temperature > 0.2
                && water_at(&sample.fields).is_some_and(|water| water.shore > 1.6)
            {
                chunk.glints.push((x as u16, screen_y as u16));
            }

            let span = filled_from - screen_y;
            let rift = sampler.rift(x, row) as u8;

            for y in (top..filled_from).rev() {
                let index = (y * CHUNK_PX + x) as usize;
                let mut pixel = colour;

                // Pixels stretched far below their own row are steep south facing cliffs.
                if span > 3 {
                    let depth = (y - screen_y) as f64 / span as f64;

                    mix(
                        &mut pixel,
                        CLIFF,
                        ((span - 3) as f64 * 0.045).min(0.4) * (0.45 + depth * 0.55),
                    );
                }

                let [red, green, blue] = pixel.map(js::to_u8);

                chunk.rgba[index * 4..index * 4 + 4].copy_from_slice(&[red, green, blue, 255]);
                chunk.rift[index] = rift;
                chunk.lift[index] = (row - y).max(0) as u8;
            }

            filled_from = top;
        }
    }

    chunk
}

/// The plants rooted in a chunk.
fn gather_plants(world: &WorldGen, cx: i64, cy: i64, clearings: &[Clearing]) -> Vec<PlacedPlant> {
    let (origin_x, origin_y) = (cx * CHUNK_PX, cy * CHUNK_PX);
    let across = origin_x..origin_x + CHUNK_PX;
    let down = origin_y..origin_y + CHUNK_PX;
    let rows = origin_y.div_euclid(SPOT_HEIGHT) - 1..=(origin_y + CHUNK_PX).div_euclid(SPOT_HEIGHT) + 2;
    let columns = origin_x.div_euclid(SPOT_WIDTH) - 2..=(origin_x + CHUNK_PX).div_euclid(SPOT_WIDTH) + 2;
    let mut plants = Vec::new();

    for row in rows {
        for column in columns.clone() {
            let Some(planting) = planting_at(world, column, row, clearings) else {
                continue;
            };

            if across.contains(&planting.x) && down.contains(&planting.y) {
                plants.push(PlacedPlant {
                    kind: planting.kind,
                    variant: planting.variant,
                    x: planting.x,
                    y: planting.y,
                    lift: mountain_lift(planting.elevation),
                });
            }
        }
    }

    // A stable sort: plants level with one another keep the order they were found in.
    plants.sort_by_key(|plant| plant.y);

    plants
}
