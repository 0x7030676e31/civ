//! Pictures of things that stand on the land. They are painted ahead of time (`civ-tools art`,
//! `scripts/art/people.ts` and `plants.ts`) and built into the program, so a release needs no files beside
//! it.

use std::collections::BTreeMap;

use civ_content::{
    facing::Facing,
    plant::{PLANT_VARIANTS, PlantKind},
    season::Season,
};

use crate::{
    Quad, TextureKey, atlas,
    picture::{Image, decode},
};

/// Side of a cell of a vegetation sheet, and where in it a plant's spot is: as `plants.ts` lays them out.
const PLANT_CELL: u32 = 42;
const PLANT_FOOT: (i64, i64) = (21, 37);

/// Everything there is a picture of.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Sprite {
    HideTent(Facing),
    Storehouse(Facing),
    Woodpile(Facing),
    /// The camp's hearth, which looks the same from every side.
    Campfire,
    /// A forager walking.
    Forager(Facing),
    /// Each variant of the plant is a frame, which stays put.
    Plant(PlantKind, Season),
}

/// What is known of a picture file.
struct Art {
    png: &'static [u8],
    /// Frames side by side in a row of the file.
    frames: u32,
    /// The size of a frame and the row it is on, for files of many rows. Otherwise the frames fill the file.
    cell: Option<(u32, u32)>,
    /// The pixel of a frame that stands on the thing's spot: the middle of a footprint's near edge, the
    /// ground between somebody's feet, or a plant's root.
    anchor: (i64, i64),
    frames_a_second: f64,
    mirrored: bool,
    /// How far the wind moves it, against an oak.
    sway: f32,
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
        cell: None,
        anchor: (anchor_x, 54),
        frames_a_second: 7.0,
        mirrored: false,
        sway: 0.0,
    };
    let still = |png: &'static [u8], anchor| Art {
        png,
        frames: 1,
        cell: None,
        anchor,
        frames_a_second: 0.0,
        mirrored: false,
        sway: 0.0,
    };
    let forager = |png: &'static [u8], mirrored| Art {
        png,
        frames: 6,
        cell: None,
        anchor: (18, 34),
        frames_a_second: 9.0,
        mirrored,
        sway: 0.0,
    };

    match sprite {
        Sprite::HideTent(Facing::South) => tent(file!("buildings/hide_tent_s.png"), 4, 32),
        Sprite::HideTent(Facing::North) => tent(file!("buildings/hide_tent_n.png"), 1, 32),
        Sprite::HideTent(Facing::West) => tent(file!("buildings/hide_tent_w.png"), 4, 40),
        Sprite::HideTent(Facing::East) => tent(file!("buildings/hide_tent_e.png"), 4, 34),
        Sprite::Storehouse(Facing::South) => still(file!("buildings/storehouse_s.png"), (31, 56)),
        Sprite::Storehouse(Facing::North) => still(file!("buildings/storehouse_n.png"), (31, 56)),
        Sprite::Storehouse(Facing::West) => still(file!("buildings/storehouse_w.png"), (40, 56)),
        Sprite::Storehouse(Facing::East) => still(file!("buildings/storehouse_e.png"), (34, 56)),
        // Turned about, a woodpile shows its ends again.
        Sprite::Woodpile(Facing::South | Facing::North) => still(file!("buildings/woodpile_s.png"), (21, 35)),
        Sprite::Woodpile(Facing::West) => still(file!("buildings/woodpile_w.png"), (13, 36)),
        Sprite::Woodpile(Facing::East) => still(file!("buildings/woodpile_e.png"), (13, 36)),
        Sprite::Campfire => Art {
            png: file!("buildings/campfire.png"),
            frames: 4,
            cell: None,
            anchor: (27, 53),
            frames_a_second: 7.0,
            mirrored: false,
            sway: 0.0,
        },
        Sprite::Forager(Facing::South) => forager(file!("people/forager_walk_down.png"), false),
        Sprite::Forager(Facing::North) => forager(file!("people/forager_walk_up.png"), false),
        Sprite::Forager(Facing::East) => forager(file!("people/forager_walk_side.png"), false),
        Sprite::Forager(Facing::West) => forager(file!("people/forager_walk_side.png"), true),
        Sprite::Plant(kind, season) => Art {
            png: match season {
                Season::Spring => file!("plants/spring.png"),
                Season::Summer => file!("plants/summer.png"),
                Season::Autumn => file!("plants/autumn.png"),
                Season::Winter => file!("plants/winter.png"),
            },
            frames: PLANT_VARIANTS,
            cell: Some((PLANT_CELL, kind as u32)),
            anchor: PLANT_FOOT,
            frames_a_second: 0.0,
            mirrored: false,
            sway: kind.sway(),
        },
    }
}

/// Every sprite, for loading.
fn every_sprite() -> impl Iterator<Item = Sprite> {
    let facings = Facing::ALL
        .into_iter()
        .flat_map(|facing| {
            [
                Sprite::HideTent(facing),
                Sprite::Storehouse(facing),
                Sprite::Woodpile(facing),
                Sprite::Forager(facing),
            ]
        })
        .chain([Sprite::Campfire]);
    let plants = Season::ALL
        .into_iter()
        .flat_map(|season| PlantKind::ALL.map(|kind| Sprite::Plant(kind, season)));

    facings.chain(plants)
}

/// Something standing on a spot of the world, in art pixels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Placed {
    pub sprite: Sprite,
    pub x: i64,
    pub y: i64,
    /// How far up the screen the ground under it is pushed.
    pub lift: i64,
    /// Which frame to start from: the variant of a plant.
    pub variant: u32,
}

impl Placed {
    /// Something on level ground.
    pub fn new(sprite: Sprite, x: i64, y: i64) -> Self {
        Self {
            sprite,
            x,
            y,
            lift: 0,
            variant: 0,
        }
    }
}

/// One frame, cut down to what shows of it.
#[derive(Debug, Clone, Copy)]
struct Frame {
    source: (u32, u32),
    size: (u32, u32),
    /// From the thing's spot to the top left corner, as drawn.
    offset: (i64, i64),
}

#[derive(Debug)]
struct Sheet {
    frames: Vec<Frame>,
    frames_a_second: f64,
    mirrored: bool,
    sway: f32,
}

/// All the pictures, packed into one.
#[derive(Debug)]
pub struct Sprites {
    atlas: Image,
    sheets: BTreeMap<Sprite, Sheet>,
}

/// The whole frames of a sprite, as its file holds them.
fn frames_of(art: &Art, file: &Image) -> Vec<Image> {
    let (width, height, row) = match art.cell {
        Some((side, row)) => (side, side, row),
        None => (file.width / art.frames, file.height, 0),
    };

    (0..art.frames)
        .map(|frame| file.part((frame * width, row * height), (width, height)))
        .collect()
}

impl Default for Sprites {
    fn default() -> Self {
        // Several sprites share a file, which is unpacked once.
        let mut files: BTreeMap<*const u8, Image> = BTreeMap::new();
        let mut images = Vec::new();
        let mut waiting = Vec::new();

        for sprite in every_sprite() {
            let art = art(sprite);
            let file = files.entry(art.png.as_ptr()).or_insert_with(|| decode(art.png));
            let mut frames = Vec::new();

            for whole in frames_of(&art, file) {
                let ((left, top), cut) = whole.trimmed();
                let across = if art.mirrored {
                    art.anchor.0 - i64::from(whole.width) + i64::from(whole.width - left - cut.width)
                } else {
                    i64::from(left) - art.anchor.0
                };

                frames.push(((across, i64::from(top) - art.anchor.1), images.len()));
                images.push(cut);
            }

            waiting.push((sprite, art, frames));
        }

        let (atlas, places) = atlas::pack(&images);
        let sheets = waiting
            .into_iter()
            .map(|(sprite, art, frames)| {
                let frames = frames
                    .into_iter()
                    .map(|(offset, index)| Frame {
                        source: places[index],
                        size: (images[index].width, images[index].height),
                        offset,
                    })
                    .collect();
                let sheet = Sheet {
                    frames,
                    frames_a_second: art.frames_a_second,
                    mirrored: art.mirrored,
                    sway: art.sway,
                };

                (sprite, sheet)
            })
            .collect();

        Self { atlas, sheets }
    }
}

impl Sprites {
    /// The size and pixels of the one picture all quads of sprites are cut from.
    pub fn atlas(&self) -> ((u32, u32), &[u8]) {
        ((self.atlas.width, self.atlas.height), &self.atlas.rgba)
    }

    /// The first frame of a sprite on its own, for showing outside the world.
    pub fn image(&self, sprite: Sprite) -> Image {
        let frame = self.sheets[&sprite].frames[0];

        self.atlas.part(frame.source, frame.size)
    }

    /// How to draw one thing at a moment. `gust` is how hard the wind pushes it just now, as the fraction of
    /// its height an oak's top would move.
    pub fn quad(&self, thing: Placed, seconds: f64, gust: f32) -> Quad {
        let sheet = &self.sheets[&thing.sprite];
        let step = (seconds * sheet.frames_a_second) as usize;
        let frame = sheet.frames[(thing.variant as usize + step) % sheet.frames.len()];

        Quad {
            texture: TextureKey::Atlas,
            source: frame.source,
            x: thing.x + frame.offset.0,
            y: thing.y - thing.lift + frame.offset.1,
            width: frame.size.0,
            height: frame.size.1,
            flip: sheet.mirrored,
            lean: gust * sheet.sway * frame.size.1 as f32,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_solid_touches_the_top_or_sides_of_a_frame() {
        for sprite in every_sprite() {
            let art = art(sprite);

            for frame in frames_of(&art, &decode(art.png)) {
                let (width, height) = (frame.width as usize, frame.height as usize);
                let solid = |x: usize, y: usize| frame.rgba[(y * width + x) * 4 + 3] == u8::MAX;

                assert!((0..width).all(|x| !solid(x, 0)), "{sprite:?} reaches the top");
                assert!(
                    (0..height).all(|y| !solid(0, y) && !solid(width - 1, y)),
                    "{sprite:?} reaches a side"
                );
            }
        }
    }

    #[test]
    fn every_frame_has_something_in_it() {
        let sprites = Sprites::default();

        for (sprite, sheet) in &sprites.sheets {
            assert!(
                sheet
                    .frames
                    .iter()
                    .all(|frame| frame.size.0 > 0 && frame.size.1 > 0),
                "{sprite:?} has an empty frame"
            );
        }
    }

    #[test]
    fn a_mirrored_sprite_mirrors_about_its_anchor() {
        let sprites = Sprites::default();
        let east = sprites.quad(Placed::new(Sprite::Forager(Facing::East), 100, 40), 0.0, 0.0);
        let west = sprites.quad(Placed::new(Sprite::Forager(Facing::West), 100, 40), 0.0, 0.0);

        assert!(west.flip && !east.flip);
        assert_eq!(
            (east.width, east.height, east.y),
            (west.width, west.height, west.y)
        );
        assert_eq!(east.x - 100, 100 - (west.x + i64::from(west.width)));
    }
}
