//! Painting code that writes the sprite files the game loads. `cargo run -p civ-tools -- art` repaints them.

mod canvas;
mod hide_tent;
mod parts;

use std::path::{Path, PathBuf};

use civ_content::facing::Facing;

use self::canvas::Canvas;
use crate::picture;

/// The folder of painted buildings.
fn folder() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../assets/sprites/buildings")
}

/// Frames side by side, as one picture: its width, height and pixels. A thing that never moves keeps one.
fn strip(frames: &[Canvas]) -> (u32, u32, Vec<u8>) {
    let still = frames.windows(2).all(|pair| pair[0].rgba == pair[1].rgba);
    let frames = if still { &frames[..1] } else { frames };
    let (width, height) = (frames[0].width as usize, frames[0].height as usize);
    let rgba = (0..height)
        .flat_map(|row| {
            frames
                .iter()
                .flat_map(move |frame| &frame.rgba[row * width * 4..(row + 1) * width * 4])
        })
        .copied()
        .collect();

    ((width * frames.len()) as u32, height as u32, rgba)
}

/// The file name and painting of every building sprite.
fn paintings() -> impl Iterator<Item = (String, Vec<Canvas>)> {
    Facing::ALL.into_iter().map(|facing| {
        let letter = match facing {
            Facing::South => 's',
            Facing::North => 'n',
            Facing::West => 'w',
            Facing::East => 'e',
        };

        (format!("hide_tent_{letter}.png"), hide_tent::paint(facing))
    })
}

pub(crate) fn run() -> Result<(), String> {
    let folder = folder();

    std::fs::create_dir_all(&folder).map_err(|error| format!("{}: {error}", folder.display()))?;

    for (name, frames) in paintings() {
        let (width, height, rgba) = strip(&frames);

        picture::save(&folder.join(&name), (width, height), &rgba)?;
        println!("{name}: {width}×{height}");
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use civ_render::sprites::{Sprite, Sprites};

    use super::*;

    #[test]
    fn the_files_the_game_loads_are_what_the_painters_paint() {
        let sprites = Sprites::default();

        for facing in Facing::ALL {
            let painted = hide_tent::paint(facing);
            let loaded = &sprites.sheet(Sprite::HideTent(facing)).frames;

            for (index, frame) in painted.iter().enumerate() {
                assert!(
                    loaded[index % loaded.len()] == frame.rgba,
                    "{facing:?} frame {index} is stale: run `cargo run -p civ-tools -- art`"
                );
            }
        }
    }
}
