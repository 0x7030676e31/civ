//! The picture. The world is drawn into a texture with one texel for each art pixel, which is then shown a
//! whole number of times larger. Nothing in between is smoothed, scaled or rotated, so every piece of art
//! shares one pixel grid.

pub mod camera;
pub mod ground;
pub mod headless;
pub mod preview;
mod renderer;
pub mod sprites;

pub use eframe::wgpu;
pub use renderer::{Quad, Renderer, TextureKey};
