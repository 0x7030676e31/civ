//! The picture. The world is drawn into a texture with one texel for each art pixel, which is then shown a
//! whole number of times larger. Nothing in between is smoothed, scaled or rotated, so every piece of art
//! shares one pixel grid.

mod atlas;
pub mod camera;
pub mod effects;
pub mod ground;
pub mod headless;
pub mod paving;
pub mod people;
pub mod picture;
mod renderer;
mod rise;
pub mod scene;
pub mod sprites;
pub mod village;

pub use eframe::wgpu;
pub use renderer::{Haze, Lamps, PLAIN, Quad, Renderer, TextureKey};
