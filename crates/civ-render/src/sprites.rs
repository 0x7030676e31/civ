//! Pictures of things that stand on the land. They are painted ahead of time (`civ-tools art`,
//! `scripts/art/people3d/` and `plants.ts`) and built into the program, so a release needs no files beside
//! it.

use std::collections::BTreeMap;

use civ_content::{
    animal::Species,
    breed::Breed,
    building::BuildingKind,
    facing::Facing,
    job::Job,
    place::PlaceKind,
    plant::{PLANT_VARIANTS, PlantKind},
    season::Season,
};
use civ_sim::{Good, beasts::GrowthKind, frontier::Country, rifts::RiftKind, sea::Swimmer};

use crate::{
    PLAIN, Quad, TextureKey, atlas,
    effects::Effect,
    people::{self, Outfit, Wardrobe},
    picture::{Image, decode},
};

/// Side of a cell of a vegetation sheet, and where in it a plant's spot is: as `plants.ts` lays them out.
const PLANT_CELL: u32 = 42;
const PLANT_FOOT: (i64, i64) = (21, 37);

/// What a person is seen to be doing.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Pose {
    Walk,
    Stand,
    Work,
}

impl Pose {
    pub const ALL: [Self; 3] = [Self::Walk, Self::Stand, Self::Work];

    /// Frames of the pose for somebody dressed so, and where along their sheet they begin.
    const fn frames(self, outfit: Outfit) -> (u32, u32) {
        match self {
            Pose::Walk => people::WALK,
            Pose::Stand => people::STAND,
            Pose::Work => outfit.work(),
        }
    }
}

/// Everything there is a picture of.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Sprite {
    Building(BuildingKind, Facing),
    /// What has broken out: its moving heart, one of the things sprouting about it, and the ground it has
    /// stained at one of [`STAIN_RADII`].
    Heart(RiftKind),
    Sprout(RiftKind),
    Stain(RiftKind, u8),
    /// The mark that floats over what wants seeing to.
    Alert,
    /// A tongue of fire on something burning.
    Flame,
    /// A speck two pixels square, for drawing rings.
    Dot,
    /// An even square of one tile, to tint the land with.
    Wash,
    /// A corner post of a building site.
    Stake,
    /// Struck on what is to be felled or broken.
    Cross,
    /// Drifts up from whoever is asleep.
    Zed,
    /// Weather, water and light: see [`crate::effects`].
    Effect(Effect),
    /// Somebody of a trade, doing something, turned a way. The variant picks the frame.
    Person(Outfit, Pose, Facing),
    /// An animal doing something, turned to the left or the right. The variant picks the frame.
    Animal(Species, Gait, bool),
    /// The same for one chaos has marked, and for one of the great beasts.
    Marked(Species, Gait, bool),
    Great(Breed, Gait, bool),
    /// Life in the water and a bird, turned to the left or the right.
    Wild(Creature, bool),
    /// What swims, seen from above, headed one of eight ways: 0 east, then round by way of the south.
    Swim(Swimmer, u8),
    /// An old place, weathered as the country about it.
    Place(PlaceKind, Country),
    /// A heap of the cloud over the unknown, and a square of its thick.
    Cloud,
    Thick,
    /// Something a great beast left, in one of its looks.
    Growth(GrowthKind, u8),
    /// What somebody is carrying.
    Bundle(Good),
    /// A field: sown, growing or ripe, laid the way its plot faces.
    Field(u8, Facing),
    /// Each variant of the plant is a frame, which stays put.
    Plant(PlantKind, Season),
}

/// The hearts and sprouts of rifts, as `animals3d/species.py` lays them out; the stains, as
/// `animals3d/stains.py` does, with their half widths in tiles.
const HEART_BEATS: u32 = 24;
const SPROUT_LOOKS: u32 = 6;
const STAIN: (u32, u32) = (226, 182);
pub const STAIN_RADII: [f64; 3] = [3.0, 5.0, 7.0];
/// How many different heaps of cloud there are, as `civ-tools` paints them.
const CLOUD_HEAPS: u32 = 20;
/// How many frames a beat of a swimmer's tail has.
const SWIM_BEATS: u32 = 12;
/// How many looks each thing the great beasts leave has.
pub const GROWTH_LOOKS: u8 = 6;

/// Where a picture's pixels come from.
#[derive(Debug, Clone, Copy)]
enum Source {
    File(&'static [u8]),
    /// A sheet made by dressing somebody.
    Worn(Outfit),
    /// A picture painted for the effects.
    Painted(Effect),
}

/// The same, to tell one from another.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Key {
    File(*const u8),
    Worn(Outfit),
    Painted(Effect),
}

impl Source {
    fn key(self) -> Key {
        match self {
            Self::File(png) => Key::File(png.as_ptr()),
            Self::Worn(outfit) => Key::Worn(outfit),
            Self::Painted(effect) => Key::Painted(effect),
        }
    }
}

/// What is known of a picture file.
struct Art {
    source: Source,
    /// Frames side by side in a row of the file.
    frames: u32,
    /// For files of many rows: the size of a cell, and the row and column the first frame is at. Otherwise
    /// the frames fill the file.
    cell: Option<((u32, u32), u32, u32)>,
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

/// A picture that does not move, filling its file.
fn still(png: &'static [u8], anchor: (i64, i64)) -> Art {
    Art {
        source: Source::File(png),
        frames: 1,
        cell: None,
        anchor,
        frames_a_second: 0.0,
        mirrored: false,
        sway: 0.0,
    }
}

/// A picture whose frames follow one another.
fn moving(png: &'static [u8], frames: u32, anchor: (i64, i64), frames_a_second: f64) -> Art {
    Art {
        frames,
        frames_a_second,
        ..still(png, anchor)
    }
}

/// What an animal is doing, or what is left of it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Gait {
    Walk,
    Graze,
    Sleep,
    Body,
    Bones,
    /// Walking down the screen and up it. Animals with no such views walk side on.
    Coming,
    Going,
}

impl Gait {
    pub const ALL: [Self; 7] = [
        Self::Walk,
        Self::Graze,
        Self::Sleep,
        Self::Body,
        Self::Bones,
        Self::Coming,
        Self::Going,
    ];
}

/// What swims and flies, and what each is doing.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Creature {
    FishLeap,
    Bird,
}

impl Creature {
    pub const ALL: [Self; 2] = [Self::FishLeap, Self::Bird];

    /// How many frames it has.
    pub const fn frames(self) -> u32 {
        match self {
            Self::FishLeap | Self::Bird => 12,
        }
    }
}

/// A picture from a sheet of `animals3d/paint.py`, anchored on the waterline, or on a bird's body.
fn wild(creature: Creature, left: bool) -> Art {
    let (png, cell, ground, first): (&'static [u8], (u32, u32), u32, u32) = match creature {
        Creature::FishLeap => (file!("animals/fish.png"), (20, 18), 10, 0),
        Creature::Bird => (file!("animals/bird.png"), (20, 20), 11, 0),
    };

    Art {
        frames: creature.frames(),
        cell: Some((cell, 0, first)),
        mirrored: left,
        ..still(png, (i64::from(cell.0 / 2), i64::from(ground)))
    }
}

/// A picture from a sheet of an animal, as `animals3d/paint.py` lays it out: one row facing right of walking,
/// grazing, sleeping, the body, the bones, and walking down the screen and up it.
fn strip_art(png: &'static [u8], cell: (u32, u32), gait: Gait, left: bool) -> Art {
    const WALK: u32 = 24;
    const GRAZE: u32 = 16;
    const SLEEP: u32 = 12;
    const DEAD: u32 = WALK + GRAZE + SLEEP;

    let (first, frames) = match gait {
        Gait::Walk => (0, WALK),
        Gait::Graze => (WALK, GRAZE),
        Gait::Sleep => (WALK + GRAZE, SLEEP),
        Gait::Body => (DEAD, 1),
        Gait::Bones => (DEAD + 1, 1),
        Gait::Coming => (DEAD + 2, WALK),
        Gait::Going => (DEAD + 2 + WALK, WALK),
    };

    Art {
        frames,
        cell: Some((cell, 0, first)),
        mirrored: left,
        // Room is left under the hooves for a shadow.
        ..still(png, (i64::from(cell.0 / 2), i64::from(cell.1 - 2)))
    }
}

fn great(breed: Breed, gait: Gait, left: bool) -> Art {
    let (png, cell): (&'static [u8], (u32, u32)) = match breed {
        Breed::Mossback => (file!("animals/mossback.png"), (92, 76)),
        Breed::PineRidge => (file!("animals/pineridge.png"), (92, 84)),
        Breed::OldOak => (file!("animals/oldoak.png"), (92, 92)),
        Breed::BurningStag => (file!("animals/burntip.png"), (68, 70)),
        Breed::WispStag => (file!("animals/wisp.png"), (68, 70)),
        Breed::LanternStag => (file!("animals/lanternfruit.png"), (68, 70)),
    };

    strip_art(png, cell, gait, left)
}

fn animal(species: Species, marked: bool, gait: Gait, left: bool) -> Art {
    use Species as S;

    macro_rules! coats {
        ($name:literal) => {
            if marked {
                include_bytes!(concat!("../../../assets/sprites/animals/marked_", $name))
            } else {
                include_bytes!(concat!("../../../assets/sprites/animals/", $name))
            }
        };
    }

    let (png, cell): (&'static [u8], (u32, u32)) = match species {
        S::Deer => (coats!("deer.png"), (60, 56)),
        S::Sheep => (coats!("sheep.png"), (48, 38)),
        S::Boar => (coats!("boar.png"), (52, 36)),
        S::Wolf => (coats!("wolf.png"), (56, 42)),
        S::Hare => (coats!("hare.png"), (40, 34)),
        S::Mammoth => (coats!("mammoth.png"), (92, 66)),
        S::Reindeer => (coats!("reindeer.png"), (62, 58)),
        S::SnowFox => (coats!("snowfox.png"), (48, 34)),
        S::PolarBear => (coats!("polarbear.png"), (66, 48)),
        // Chaos leaves chickens be.
        S::Chicken => (file!("animals/chicken.png"), (26, 24)),
    };

    strip_art(png, cell, gait, left)
}

/// How many frames of walking a second keep an animal's feet still on the ground at its own pace.
pub fn walk_rate(species: Species) -> f64 {
    // The ground one cycle covers, as `animals3d/species.py` has it.
    let stride = match species {
        Species::Deer => 18.0,
        Species::Reindeer | Species::Wolf => 17.0,
        Species::Mammoth => 16.0,
        Species::PolarBear => 15.0,
        Species::SnowFox => 12.0,
        Species::Boar => 11.0,
        Species::Sheep => 9.0,
        Species::Chicken => 6.0,
        // A hare's bound keeps time with the rules, which move it in leaps.
        Species::Hare => return 36.0,
    };

    species.def().speed * 24.0 / stride
}

/// A structure rendered in the round by `scripts/art/structures3d`: its four ways of facing side by side,
/// south, north, west, east, with the middle of the near edge of its footprint across the middle and four
/// rows up.
fn modelled(png: &'static [u8], cell: (u32, u32), facing: Facing) -> Art {
    let column = match facing {
        Facing::South => 0,
        Facing::North => 1,
        Facing::West => 2,
        Facing::East => 3,
    };

    Art {
        cell: Some((cell, 0, column)),
        ..still(png, (i64::from(cell.0 / 2), i64::from(cell.1 - 4)))
    }
}

fn building(kind: BuildingKind, facing: Facing) -> Art {
    use BuildingKind as Kind;

    let tent = |png, anchor_x| moving(png, 4, (anchor_x, 54), 7.0);

    match (kind, facing) {
        (Kind::HideTent, Facing::South) => tent(file!("buildings/hide_tent_s.png"), 32),
        (Kind::HideTent, Facing::North) => still(file!("buildings/hide_tent_n.png"), (32, 54)),
        (Kind::HideTent, Facing::West) => tent(file!("buildings/hide_tent_w.png"), 40),
        (Kind::HideTent, Facing::East) => tent(file!("buildings/hide_tent_e.png"), 34),
        (Kind::Storehouse, Facing::South) => still(file!("buildings/storehouse_s.png"), (31, 56)),
        (Kind::Storehouse, Facing::North) => still(file!("buildings/storehouse_n.png"), (31, 56)),
        (Kind::Storehouse, Facing::West) => still(file!("buildings/storehouse_w.png"), (40, 56)),
        (Kind::Storehouse, Facing::East) => still(file!("buildings/storehouse_e.png"), (34, 56)),
        // Turned about, a woodpile shows its ends again.
        (Kind::Woodpile, Facing::South | Facing::North) => still(file!("buildings/woodpile_s.png"), (21, 35)),
        (Kind::Woodpile, Facing::West) => still(file!("buildings/woodpile_w.png"), (13, 36)),
        (Kind::Woodpile, Facing::East) => still(file!("buildings/woodpile_e.png"), (13, 36)),
        // The hearth looks the same from every side.
        (Kind::Campfire, _) => moving(file!("buildings/campfire.png"), 4, (27, 60), 7.0),
        (Kind::RoundHut, _) => modelled(file!("buildings/round_hut.png"), (64, 68), facing),
        (Kind::Cottage, _) => modelled(file!("buildings/cottage.png"), (76, 80), facing),
        (Kind::Granary, _) => modelled(file!("buildings/granary.png"), (72, 76), facing),
        (Kind::Windmill, _) => modelled(file!("buildings/windmill.png"), (80, 96), facing),
        (Kind::Smithy, _) => modelled(file!("buildings/smithy.png"), (96, 80), facing),
        (Kind::Workshop, _) => modelled(file!("buildings/workshop.png"), (116, 96), facing),
        (Kind::Cairn, _) => modelled(file!("buildings/cairn.png"), (72, 84), facing),
        (Kind::GreatHall, _) => modelled(file!("buildings/great_hall.png"), (104, 112), facing),
        (Kind::FluxJar, _) => modelled(file!("buildings/flux_jar.png"), (32, 40), facing),
        (Kind::FluxVault, _) => modelled(file!("buildings/flux_vault.png"), (72, 72), facing),
        (Kind::WardStone, _) => modelled(file!("buildings/ward_stone.png"), (32, 52), facing),
        (Kind::LogSeat, _) => modelled(file!("buildings/log_seat.png"), (44, 28), facing),
        (Kind::CookPot, _) => modelled(file!("buildings/cooking_pot.png"), (32, 40), facing),
        (Kind::Totem, _) => modelled(file!("buildings/totem.png"), (44, 64), facing),
        (Kind::Lantern, _) => modelled(file!("buildings/lantern.png"), (30, 60), facing),
        (Kind::Well, _) => modelled(file!("buildings/well.png"), (48, 58), facing),
        (Kind::Shrine, _) => modelled(file!("buildings/shrine.png"), (48, 56), facing),
        (Kind::Temple, _) => modelled(file!("buildings/temple.png"), (92, 80), facing),
        (Kind::FluxAltar, _) => modelled(file!("buildings/flux_altar.png"), (72, 72), facing),
        (Kind::Signpost, _) => modelled(file!("buildings/signpost.png"), (40, 52), facing),
        (Kind::MarketStall, _) => modelled(file!("buildings/market_stall.png"), (52, 60), facing),
        // A field is shown by how far it has come, see `Sprite::Field`.
        (Kind::CropPlot, _) => modelled(file!("buildings/field_0.png"), (72, 48), facing),
    }
}

/// The row of a kind in the sheet of stains. The last kind, the visit, borrows the first.
const fn rift_row(kind: RiftKind) -> u32 {
    if matches!(kind, RiftKind::Strangers) {
        0
    } else {
        kind as u32
    }
}

/// The files of a kind's heart and sprouts. The last kind, the visit, is drawn as people and borrows the
/// first.
fn rift_files(kind: RiftKind) -> (&'static [u8], &'static [u8]) {
    macro_rules! both {
        ($name:literal) => {
            (
                include_bytes!(concat!(
                    "../../../assets/sprites/rifts/heart_",
                    $name,
                    ".png"
                )),
                include_bytes!(concat!(
                    "../../../assets/sprites/rifts/sprout_",
                    $name,
                    ".png"
                )),
            )
        };
    }

    match kind {
        RiftKind::Leak | RiftKind::Strangers => both!("leak"),
        RiftKind::Blight => both!("blight"),
        RiftKind::Whispers => both!("whispers"),
        RiftKind::Embers => both!("embers"),
        RiftKind::TimePocket => both!("timepocket"),
        RiftKind::Bloom => both!("bloom"),
        RiftKind::Hollow => both!("hollow"),
        RiftKind::Echo => both!("echo"),
        RiftKind::Silence => both!("silence"),
    }
}

/// A field at a stage, laid the way its plot faces.
fn field(stage: u8, facing: Facing) -> Art {
    let png: &'static [u8] = match stage {
        0 => file!("buildings/field_0.png"),
        1 => file!("buildings/field_1.png"),
        _ => file!("buildings/field_2.png"),
    };

    modelled(png, (72, 48), facing)
}

fn art(sprite: Sprite) -> Art {
    match sprite {
        Sprite::Building(kind, facing) => building(kind, facing),
        Sprite::Animal(species, gait, left) => animal(species, false, gait, left),
        Sprite::Marked(species, gait, left) => animal(species, true, gait, left),
        Sprite::Great(breed, gait, left) => great(breed, gait, left),
        Sprite::Wild(creature, left) => wild(creature, left),
        Sprite::Swim(swimmer, point) => {
            let (png, side): (&'static [u8], u32) = match swimmer {
                Swimmer::Fish => (file!("animals/swim_fish.png"), 22),
                Swimmer::Shark => (file!("animals/swim_shark.png"), 56),
                Swimmer::Whale => (file!("animals/swim_whale.png"), 104),
            };

            Art {
                frames: SWIM_BEATS,
                cell: Some(((side, side), 0, u32::from(point) * SWIM_BEATS)),
                ..still(png, (i64::from(side / 2), i64::from(side / 2)))
            }
        }
        Sprite::Place(kind, country) => Art {
            cell: Some(((64, 55), kind as u32, country as u32)),
            ..still(file!("places/places.png"), (32, 55))
        },
        Sprite::Cloud => moving(file!("buildings/cloud.png"), CLOUD_HEAPS, (176, 152), 0.0),
        Sprite::Thick => still(file!("buildings/thick.png"), (0, 0)),
        Sprite::Growth(kind, look) => Art {
            cell: Some(((22, 31), kind as u32, u32::from(look))),
            ..still(file!("animals/growths.png"), (11, 31))
        },
        // Strangers are drawn as people, so they have no row in these sheets.
        Sprite::Heart(kind) => Art {
            frames: HEART_BEATS,
            frames_a_second: 12.0,
            ..still(rift_files(kind).0, (30, 60))
        },
        Sprite::Sprout(kind) => Art {
            frames: SPROUT_LOOKS,
            ..still(rift_files(kind).1, (10, 23))
        },
        Sprite::Stain(kind, size) => Art {
            cell: Some((STAIN, rift_row(kind), u32::from(size))),
            ..still(file!("rifts/stains.png"), (113, 91))
        },
        Sprite::Alert => still(file!("rifts/alert.png"), (5, 10)),
        Sprite::Flame => moving(file!("buildings/flame.png"), 4, (8, 15), 9.0),
        Sprite::Dot => still(file!("buildings/dot.png"), (1, 1)),
        Sprite::Effect(effect) => Art {
            source: Source::Painted(effect),
            ..still(&[], effect.anchor())
        },
        Sprite::Wash => still(file!("buildings/wash.png"), (0, 0)),
        Sprite::Stake => still(file!("buildings/stake.png"), (3, 10)),
        Sprite::Cross => still(file!("buildings/cross.png"), (7, 7)),
        Sprite::Zed => still(file!("buildings/zed.png"), (4, 7)),
        Sprite::Bundle(good) => still(
            match good {
                Good::Wood => file!("buildings/bundle_wood.png"),
                Good::Stone => file!("buildings/bundle_stone.png"),
                Good::Berries => file!("buildings/basket_berries.png"),
                Good::Fish => file!("buildings/basket_fish.png"),
                Good::Wheat => file!("buildings/basket_wheat.png"),
                Good::Meat => file!("buildings/basket_meat.png"),
                Good::Flux => file!("buildings/basket_flux.png"),
            },
            (7, 8),
        ),
        Sprite::Field(stage, facing) => field(stage, facing),
        Sprite::Person(outfit, pose, facing) => {
            let (frames, first) = pose.frames(outfit);
            // From before, from behind and from the side; west is the side view mirrored.
            let view = match facing {
                Facing::South => 0,
                Facing::North => 1,
                Facing::West | Facing::East => 2,
            };

            Art {
                source: Source::Worn(outfit),
                frames,
                cell: Some((people::CELL, view, first)),
                mirrored: facing == Facing::West,
                ..still(&[], people::ANCHOR)
            }
        }
        Sprite::Plant(kind, season) => Art {
            frames: PLANT_VARIANTS,
            cell: Some(((PLANT_CELL, PLANT_CELL), kind as u32, 0)),
            sway: kind.sway(),
            ..still(
                match season {
                    Season::Spring => file!("plants/spring.png"),
                    Season::Summer => file!("plants/summer.png"),
                    Season::Autumn => file!("plants/autumn.png"),
                    Season::Winter => file!("plants/winter.png"),
                },
                PLANT_FOOT,
            )
        },
    }
}

/// Every sprite, for loading.
fn every_sprite() -> impl Iterator<Item = Sprite> {
    let buildings = BuildingKind::ALL
        .into_iter()
        .flat_map(|kind| Facing::ALL.map(|facing| Sprite::Building(kind, facing)));
    let people = Job::ALL.into_iter().map(Outfit::of).flat_map(|outfit| {
        Pose::ALL
            .into_iter()
            .flat_map(move |pose| Facing::ALL.map(|facing| Sprite::Person(outfit, pose, facing)))
    });
    let carried = Good::ALL
        .into_iter()
        .chain([Good::Flux])
        .map(Sprite::Bundle)
        .chain((0..3).flat_map(|stage| Facing::ALL.map(move |facing| Sprite::Field(stage, facing))));
    let plants = Season::ALL
        .into_iter()
        .flat_map(|season| PlantKind::ALL.map(|kind| Sprite::Plant(kind, season)));

    let animals = Species::ALL.into_iter().flat_map(|species| {
        Gait::ALL.into_iter().flat_map(move |gait| {
            [false, true].into_iter().flat_map(move |left| {
                [
                    Sprite::Animal(species, gait, left),
                    Sprite::Marked(species, gait, left),
                ]
            })
        })
    });
    let great = Breed::ALL.into_iter().flat_map(|breed| {
        Gait::ALL
            .into_iter()
            .flat_map(move |gait| [false, true].map(|left| Sprite::Great(breed, gait, left)))
    });
    let growths = [GrowthKind::Moss, GrowthKind::Pine, GrowthKind::Fruit]
        .into_iter()
        .flat_map(|kind| (0..GROWTH_LOOKS).map(move |look| Sprite::Growth(kind, look)));

    buildings
        .chain(animals)
        .chain(great)
        .chain(growths)
        .chain(PlaceKind::ALL.into_iter().flat_map(|kind| {
            [Country::Temperate, Country::Arid, Country::Cold, Country::Wet]
                .map(|country| Sprite::Place(kind, country))
        }))
        .chain([Sprite::Cloud, Sprite::Thick])
        .chain(
            [Swimmer::Fish, Swimmer::Shark, Swimmer::Whale]
                .into_iter()
                .flat_map(|swimmer| (0..8).map(move |point| Sprite::Swim(swimmer, point))),
        )
        .chain(
            Creature::ALL
                .into_iter()
                .flat_map(|creature| [false, true].map(|left| Sprite::Wild(creature, left))),
        )
        .chain(people)
        .chain(carried)
        .chain(plants)
        .chain(Effect::all().map(Sprite::Effect))
        .chain(RiftKind::BREAKS.into_iter().flat_map(|kind| {
            [Sprite::Heart(kind), Sprite::Sprout(kind)]
                .into_iter()
                .chain((0..STAIN_RADII.len() as u8).map(move |size| Sprite::Stain(kind, size)))
        }))
        .chain([
            Sprite::Alert,
            Sprite::Flame,
            Sprite::Wash,
            Sprite::Dot,
            Sprite::Stake,
            Sprite::Cross,
            Sprite::Zed,
        ])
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
    pub tint: [u8; 4],
    /// Rows of it still under the ground, for what is coming up out of it.
    pub sunk: u32,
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
            tint: PLAIN,
            sunk: 0,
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

/// A frame of a file: the file, the row and the column.
type Cell = (Key, u32, u32);
/// Where in its cell what shows of a frame begins, and which picture of the atlas it is.
type Packed = ((u32, u32), usize);

/// The whole frames of a sprite, as its file holds them.
fn frames_of(art: &Art, file: &Image) -> Vec<Image> {
    let (width, height, row, column) = match art.cell {
        Some(((width, height), row, column)) => (width, height, row, column),
        None => (file.width / art.frames, file.height, 0, 0),
    };

    (0..art.frames)
        .map(|frame| file.part(((column + frame) * width, row * height), (width, height)))
        .collect()
}

impl Default for Sprites {
    fn default() -> Self {
        // Several sprites share a file, which is unpacked once.
        let mut files: BTreeMap<Key, Image> = BTreeMap::new();
        let mut wardrobe = Wardrobe::default();
        // A frame turned both ways is packed once and drawn mirrored.
        let mut packed: BTreeMap<Cell, Packed> = BTreeMap::new();
        let mut images = Vec::new();
        let mut waiting = Vec::new();

        for sprite in every_sprite() {
            let art = art(sprite);
            let file = files.entry(art.source.key()).or_insert_with(|| match art.source {
                Source::File(png) => decode(png),
                Source::Worn(outfit) => wardrobe.dress(outfit),
                Source::Painted(effect) => effect.paint(),
            });
            let mut frames = Vec::new();

            let (row, column) = art.cell.map_or((0, 0), |(_, row, column)| (row, column));

            for (step, whole) in frames_of(&art, file).into_iter().enumerate() {
                let key = (art.source.key(), row, column + step as u32);
                let (left, index) = packed.entry(key).or_insert_with(|| {
                    let (corner, cut) = whole.trimmed();

                    images.push(cut);

                    (corner, images.len() - 1)
                });
                let ((left, top), index) = (*left, *index);
                let cut = &images[index];
                let across = if art.mirrored {
                    art.anchor.0 - i64::from(whole.width) + i64::from(whole.width - left - cut.width)
                } else {
                    i64::from(left) - art.anchor.0
                };

                frames.push(((across, i64::from(top) - art.anchor.1), index));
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

    /// Every frame of a sprite as pictures of one size, each placed as it would be in the world, for showing
    /// it moving outside the world.
    pub fn images(&self, sprite: Sprite) -> Vec<Image> {
        let frames = &self.sheets[&sprite].frames;
        let left = frames.iter().map(|frame| frame.offset.0).min().unwrap_or(0);
        let top = frames.iter().map(|frame| frame.offset.1).min().unwrap_or(0);
        let right = frames
            .iter()
            .map(|frame| frame.offset.0 + i64::from(frame.size.0))
            .max()
            .unwrap_or(1);
        let bottom = frames
            .iter()
            .map(|frame| frame.offset.1 + i64::from(frame.size.1))
            .max()
            .unwrap_or(1);
        let (width, height) = ((right - left) as u32, (bottom - top) as u32);

        frames
            .iter()
            .map(|frame| {
                let cut = self.atlas.part(frame.source, frame.size);
                let (x, y) = ((frame.offset.0 - left) as u32, (frame.offset.1 - top) as u32);
                let mut rgba = vec![0; (width * height) as usize * 4];

                for row in 0..cut.height {
                    let from = (row * cut.width) as usize * 4;
                    let to = ((y + row) * width + x) as usize * 4;
                    let length = cut.width as usize * 4;

                    rgba[to..to + length].copy_from_slice(&cut.rgba[from..from + length]);
                }

                Image { width, height, rgba }
            })
            .collect()
    }

    /// Whether a spot of the world is on the thing as drawn at a moment, or right beside it.
    pub fn covers(&self, thing: Placed, seconds: f64, (x, y): (f64, f64)) -> bool {
        let quad = self.quad(thing, seconds, 0.0);
        let (column, row) = (x.floor() as i64 - quad.x, y.floor() as i64 - quad.y);
        let solid = |column: i64, row: i64| {
            if column < 0 || row < 0 || column >= i64::from(quad.width) || row >= i64::from(quad.height) {
                return false;
            }

            let column = if quad.flip {
                i64::from(quad.width) - 1 - column
            } else {
                column
            };
            let at = (quad.source.1 + row as u32) * self.atlas.width + quad.source.0 + column as u32;

            self.atlas.rgba[at as usize * 4 + 3] > 150
        };

        [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)]
            .into_iter()
            .any(|(dx, dy)| solid(column + dx, row + dy))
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
            y: thing.y - thing.lift + frame.offset.1 + i64::from(thing.sunk.min(frame.size.1)),
            width: frame.size.0,
            height: frame.size.1.saturating_sub(thing.sunk),
            flip: sheet.mirrored,
            lean: gust * sheet.sway * frame.size.1 as f32,
            tint: thing.tint,
            outline: false,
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

            let whole = match art.source {
                Source::File(png) => decode(png),
                Source::Worn(outfit) => Wardrobe::default().dress(outfit),
                Source::Painted(effect) => effect.paint(),
            };

            for frame in frames_of(&art, &whole) {
                let (width, height) = (frame.width as usize, frame.height as usize);
                let solid = |x: usize, y: usize| frame.rgba[(y * width + x) * 4 + 3] == u8::MAX;

                // Tiles of ground are meant to meet their neighbours.
                if matches!(
                    sprite,
                    Sprite::Wash | Sprite::Dot | Sprite::Thick | Sprite::Effect(_)
                ) {
                    continue;
                }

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
        let east = sprites.quad(
            Placed::new(
                Sprite::Person(Outfit::of(Job::Forager), Pose::Walk, Facing::East),
                100,
                40,
            ),
            0.0,
            0.0,
        );
        let west = sprites.quad(
            Placed::new(
                Sprite::Person(Outfit::of(Job::Forager), Pose::Walk, Facing::West),
                100,
                40,
            ),
            0.0,
            0.0,
        );

        assert!(west.flip && !east.flip);
        assert_eq!(
            (east.width, east.height, east.y),
            (west.width, west.height, west.y)
        );
        assert_eq!(east.x - 100, 100 - (west.x + i64::from(west.width)));
    }
}
