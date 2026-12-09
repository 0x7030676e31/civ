//! Painting code that writes the sprite files the game loads. `cargo run -p civ-tools -- art` repaints them.

mod campfire;
mod canvas;
mod cloud;
mod flame;
mod hide_tent;
mod parts;
mod storehouse;
mod tiles;
mod woodpile;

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

/// The end of a facing's file name.
fn letter(facing: Facing) -> char {
    match facing {
        Facing::South => 's',
        Facing::North => 'n',
        Facing::West => 'w',
        Facing::East => 'e',
    }
}

/// The file name and painting of every building sprite.
fn paintings() -> impl Iterator<Item = (String, Vec<Canvas>)> {
    let facing = Facing::ALL.into_iter().flat_map(|facing| {
        let letter = letter(facing);

        [
            (format!("hide_tent_{letter}.png"), hide_tent::paint(facing)),
            (format!("storehouse_{letter}.png"), storehouse::paint(facing)),
        ]
    });
    // Turned about, the woodpile shows its ends again: the back needs no file of its own.
    let woodpile = [Facing::South, Facing::West, Facing::East]
        .into_iter()
        .map(|facing| {
            (
                format!("woodpile_{}.png", letter(facing)),
                woodpile::paint(facing),
            )
        });
    let campfire = std::iter::once(("campfire.png".to_owned(), campfire::paint()));

    // Tiles sit side by side in one row, so they are written as frames are.
    let ground = [
        ("flame.png".to_owned(), flame::paint()),
        ("cloud.png".to_owned(), cloud::heaps()),
        ("thick.png".to_owned(), vec![cloud::thick()]),
        ("wash.png".to_owned(), vec![tiles::wash()]),
        ("dot.png".to_owned(), vec![tiles::dot()]),
        ("stake.png".to_owned(), vec![tiles::stake()]),
        ("cross.png".to_owned(), vec![tiles::cross()]),
        ("zed.png".to_owned(), vec![tiles::zed()]),
        ("bundle_wood.png".to_owned(), vec![tiles::bundle(false)]),
        ("bundle_stone.png".to_owned(), vec![tiles::bundle(true)]),
        (
            "basket_berries.png".to_owned(),
            vec![tiles::basket([0xb4, 0x3f, 0x47], [0xd0, 0x60, 0x5a])],
        ),
        (
            "basket_fish.png".to_owned(),
            vec![tiles::basket([0x72, 0xba, 0xc3], [0xc7, 0xec, 0xe4])],
        ),
        (
            "basket_wheat.png".to_owned(),
            vec![tiles::basket([0xe3, 0xb0, 0x4f], [0xfb, 0xd9, 0x75])],
        ),
        (
            "basket_meat.png".to_owned(),
            vec![tiles::basket([0xa3, 0x4a, 0x4a], [0xe0, 0xa0, 0x8c])],
        ),
        (
            "basket_flux.png".to_owned(),
            vec![tiles::basket([0xdf, 0x49, 0x9d], [0xff, 0xc4, 0xec])],
        ),
    ];

    facing.chain(woodpile).chain(campfire).chain(ground)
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
    use std::fs::File;

    use super::*;

    #[test]
    fn the_files_the_game_loads_are_what_the_painters_paint() {
        for (name, frames) in paintings() {
            let (width, height, rgba) = strip(&frames);
            let file = File::open(folder().join(&name)).expect("the sprite has been painted");
            let mut reader = png::Decoder::new(std::io::BufReader::new(file))
                .read_info()
                .expect("a PNG file");
            let mut held = vec![0; reader.output_buffer_size().expect("a small picture")];
            let info = reader.next_frame(&mut held).expect("a whole picture");

            assert!(
                (info.width, info.height) == (width, height) && held == rgba,
                "{name} is stale: run `cargo run -p civ-tools -- art`"
            );
        }
    }
}
