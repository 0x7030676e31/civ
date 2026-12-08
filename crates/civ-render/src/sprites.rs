//! Pictures of things that stand on the land. They are painted ahead of time (`civ-tools art` and
//! `scripts/art/people.ts`) and built into the program, so a release needs no files beside it.

use std::collections::BTreeMap;

use civ_content::facing::Facing;

use crate::{Quad, TextureKey};

/// Everything there is a picture of.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Sprite {
    HideTent(Facing),
    /// A forager walking.
    Forager(Facing),
}

/// What is known of a picture file.
struct Art {
    png: &'static [u8],
    /// Frames side by side in the file.
    frames: u32,
    /// The pixel of a frame that stands on the thing's spot: the middle of a footprint's near edge, or the
    /// ground between somebody's feet.
    anchor: (i64, i64),
    frames_a_second: f64,
    mirrored: bool,
}

macro_rules! file {
    ($path:literal) => {
        include_bytes!(concat!("../../../assets/sprites/", $path))
    };
}

fn art(sprite: Sprite) -> Art {
    let tent = |png: &'static [u8], frames, anchor_x| Art {
        png,
        frames,
        anchor: (anchor_x, 54),
        frames_a_second: 7.0,
        mirrored: false,
    };
    let forager = |png: &'static [u8], mirrored| Art {
        png,
        frames: 6,
        anchor: (18, 34),
        frames_a_second: 9.0,
        mirrored,
    };

    match sprite {
        Sprite::HideTent(Facing::South) => tent(file!("buildings/hide_tent_s.png"), 4, 32),
        Sprite::HideTent(Facing::North) => tent(file!("buildings/hide_tent_n.png"), 1, 32),
        Sprite::HideTent(Facing::West) => tent(file!("buildings/hide_tent_w.png"), 4, 40),
        Sprite::HideTent(Facing::East) => tent(file!("buildings/hide_tent_e.png"), 4, 34),
        Sprite::Forager(Facing::South) => forager(file!("people/forager_walk_down.png"), false),
        Sprite::Forager(Facing::North) => forager(file!("people/forager_walk_up.png"), false),
        Sprite::Forager(Facing::East) => forager(file!("people/forager_walk_side.png"), false),
        Sprite::Forager(Facing::West) => forager(file!("people/forager_walk_side.png"), true),
    }
}

/// Every sprite, for loading.
fn every_sprite() -> impl Iterator<Item = Sprite> {
    Facing::ALL
        .into_iter()
        .flat_map(|facing| [Sprite::HideTent(facing), Sprite::Forager(facing)])
}

/// One sprite's pictures, unpacked.
#[derive(Debug)]
pub struct Sheet {
    pub width: u32,
    pub height: u32,
    /// Four bytes a pixel for each frame.
    pub frames: Vec<Vec<u8>>,
    anchor: (i64, i64),
    frames_a_second: f64,
    mirrored: bool,
}

/// Something standing on a spot of the world, in art pixels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Placed {
    pub sprite: Sprite,
    pub x: i64,
    pub y: i64,
}

/// All the pictures.
#[derive(Debug)]
pub struct Sprites {
    sheets: BTreeMap<Sprite, Sheet>,
}

/// Cuts a strip of frames apart.
fn unpack(art: &Art) -> Sheet {
    let mut reader = png::Decoder::new(std::io::Cursor::new(art.png))
        .read_info()
        .expect("a sprite built into the program is a PNG");
    let size = reader.output_buffer_size().expect("a sprite is small");
    let mut strip = vec![0; size];
    let info = reader
        .next_frame(&mut strip)
        .expect("a sprite built into the program is whole");

    assert_eq!(
        info.color_type,
        png::ColorType::Rgba,
        "sprites carry transparency"
    );
    assert_eq!(info.width % art.frames, 0, "frames share a width");

    let width = info.width / art.frames;
    let frame_row = width as usize * 4;
    let frames = (0..art.frames as usize)
        .map(|frame| {
            strip
                .chunks(info.line_size)
                .flat_map(|row| &row[frame * frame_row..(frame + 1) * frame_row])
                .copied()
                .collect()
        })
        .collect();

    Sheet {
        width,
        height: info.height,
        frames,
        anchor: art.anchor,
        frames_a_second: art.frames_a_second,
        mirrored: art.mirrored,
    }
}

impl Default for Sprites {
    fn default() -> Self {
        Self {
            sheets: every_sprite()
                .map(|sprite| (sprite, unpack(&art(sprite))))
                .collect(),
        }
    }
}

impl Sprites {
    pub fn sheet(&self, sprite: Sprite) -> &Sheet {
        &self.sheets[&sprite]
    }

    /// How many pictures there are in all, for keeping them on the graphics card.
    pub fn pictures(&self) -> usize {
        self.sheets.values().map(|sheet| sheet.frames.len()).sum()
    }

    /// How to draw things at a moment, the farthest first, so that whatever stands nearer covers it.
    pub fn quads(&self, placed: &[Placed], seconds: f64) -> Vec<Quad> {
        let mut ordered = placed.to_vec();

        ordered.sort_by_key(|thing| thing.y);

        ordered
            .into_iter()
            .map(|thing| {
                let sheet = self.sheet(thing.sprite);
                let frame = (seconds * sheet.frames_a_second) as usize % sheet.frames.len();
                let anchor_x = if sheet.mirrored {
                    i64::from(sheet.width) - sheet.anchor.0
                } else {
                    sheet.anchor.0
                };

                Quad {
                    texture: TextureKey::Sprite {
                        sprite: thing.sprite,
                        frame,
                    },
                    x: thing.x - anchor_x,
                    y: thing.y - sheet.anchor.1,
                    width: sheet.width,
                    height: sheet.height,
                    flip: sheet.mirrored,
                }
            })
            .collect()
    }

    /// The pixels behind a name, if it is a sprite's.
    pub fn pixels(&self, key: TextureKey) -> Option<&[u8]> {
        match key {
            TextureKey::Sprite { sprite, frame } => self.sheet(sprite).frames.get(frame).map(Vec::as_slice),
            TextureKey::Ground { .. } => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_solid_touches_the_top_or_sides_of_a_frame() {
        let sprites = Sprites::default();

        for sprite in every_sprite() {
            let sheet = sprites.sheet(sprite);
            let (width, height) = (sheet.width as usize, sheet.height as usize);

            for frame in &sheet.frames {
                let solid = |x: usize, y: usize| frame[(y * width + x) * 4 + 3] == u8::MAX;

                assert!((0..width).all(|x| !solid(x, 0)), "{sprite:?} reaches the top");
                assert!(
                    (0..height).all(|y| !solid(0, y) && !solid(width - 1, y)),
                    "{sprite:?} reaches a side"
                );
            }
        }
    }

    #[test]
    fn things_stand_on_their_spot_and_the_nearer_is_drawn_last() {
        let sprites = Sprites::default();
        let far = Placed {
            sprite: Sprite::Forager(Facing::West),
            x: 100,
            y: 40,
        };
        let near = Placed {
            sprite: Sprite::HideTent(Facing::South),
            x: 100,
            y: 50,
        };
        let quads = sprites.quads(&[near, far], 0.0);

        assert!(quads[0].flip && !quads[1].flip);
        assert_eq!((quads[0].x, quads[0].y), (100 - (36 - 18), 40 - 34));
        assert_eq!((quads[1].x, quads[1].y), (100 - 32, 50 - 54));
    }
}
