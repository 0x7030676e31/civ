//! The endless world. Everything here is a pure function of the seed and a position, so any part of it can
//! be made on its own, in any order, and comes out the same.

pub mod chunk;
pub mod generator;
mod lakes;
pub mod land;
mod layers;
pub mod noise;
mod sampler;
mod terrain;
pub mod vegetation;
pub mod water;

/// Side of a tile, in pixels.
pub const TILE: i64 = 16;
/// Side of a chunk, in tiles.
pub const CHUNK: i64 = 32;
