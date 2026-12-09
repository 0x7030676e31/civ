//! The pictures the interface shows, loaded once.

use civ_content::{
    age::Age,
    animal::Species,
    breed::Breed,
    building::{BuildingKind, Category, Surface},
    facing::Facing,
    job::Job,
    place::PlaceKind,
};
use civ_render::{
    people::Outfit,
    picture::{Image, decode},
    sprites::{Gait, Pose, Sprite, Sprites},
};
use civ_sim::{frontier::Country, rifts::RiftKind};
use eframe::egui::{self, ColorImage, TextureHandle, TextureOptions};

/// The small pictures, in the order of the sheet `scripts/art/ui.ts` makes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Icon {
    Build,
    People,
    Stores,
    Research,
    Chaos,
    Menu,
    Food,
    Wood,
    Stone,
    Knowledge,
    Artifact,
    Flux,
    Lock,
    Embers,
    Hearth,
    Bronze,
    Roads,
    Floors,
    Homes,
    Fields,
    Works,
    Order,
    Street,
    Clear,
    Remove,
}

impl Icon {
    pub(crate) fn of_age(age: Age) -> Self {
        match age {
            Age::Embers => Self::Embers,
            Age::Hearth => Self::Hearth,
            Age::Bronze => Self::Bronze,
        }
    }

    pub(crate) fn of_category(category: Category) -> Self {
        match category {
            Category::Homes => Self::Homes,
            Category::Food => Self::Fields,
            Category::Craft => Self::Works,
            Category::Order => Self::Order,
            Category::Decor => Self::Street,
        }
    }
}

pub(crate) struct Art {
    icons: Vec<TextureHandle>,
    buildings: Vec<TextureHandle>,
    surfaces: Vec<TextureHandle>,
    /// People walking, a list of frames for each job; and the hearts of rifts, one for each kind.
    people: Vec<Vec<TextureHandle>>,
    hearts: Vec<Vec<TextureHandle>>,
    /// Marked animals by species, then the great beasts.
    beasts: Vec<TextureHandle>,
    /// Every species grazing, as a body and as bones.
    animals: Vec<TextureHandle>,
    /// The old places, kind by kind in each country.
    places: Vec<TextureHandle>,
}

fn texture(context: &egui::Context, name: &str, image: &Image) -> TextureHandle {
    let size = [image.width as usize, image.height as usize];
    let colours = ColorImage::from_rgba_unmultiplied(size, &image.rgba);

    context.load_texture(name, colours, TextureOptions::NEAREST)
}

/// The frames of something moving, all cut to the one box that holds every one of them, so that it does not
/// jump about and has no empty margin.
fn together(context: &egui::Context, frames: &[Image]) -> Vec<TextureHandle> {
    let (mut left, mut top, mut right, mut bottom) = (u32::MAX, u32::MAX, 0, 0);

    for ((x, y), image) in frames.iter().map(Image::trimmed) {
        (left, top) = (left.min(x), top.min(y));
        (right, bottom) = (right.max(x + image.width), bottom.max(y + image.height));
    }

    let (corner, size) = ((left, top), (right - left, bottom - top));

    frames
        .iter()
        .map(|image| texture(context, "heart", &image.part(corner, size)))
        .collect()
}

fn sheet(context: &egui::Context, name: &str, png: &[u8], cell: u32) -> Vec<TextureHandle> {
    decode(png)
        .cells(cell)
        .iter()
        .map(|image| texture(context, name, image))
        .collect()
}

impl Art {
    pub(crate) fn load(context: &egui::Context, sprites: &Sprites) -> Self {
        let icons = sheet(
            context,
            "icon",
            include_bytes!("../../../../assets/ui/icons.png"),
            12,
        );
        let mut buildings = sheet(
            context,
            "building",
            include_bytes!("../../../../assets/ui/buildings.png"),
            96,
        );
        let surfaces = sheet(
            context,
            "surface",
            include_bytes!("../../../../assets/ui/surfaces.png"),
            28,
        );

        // Buildings that have been redrawn show their new picture.
        for kind in [
            BuildingKind::HideTent,
            BuildingKind::Storehouse,
            BuildingKind::Woodpile,
            BuildingKind::Campfire,
            BuildingKind::RoundHut,
            BuildingKind::Cottage,
            BuildingKind::Well,
            BuildingKind::Lantern,
            BuildingKind::Signpost,
            BuildingKind::Granary,
            BuildingKind::Smithy,
            BuildingKind::Workshop,
            BuildingKind::Cairn,
            BuildingKind::GreatHall,
        ] {
            let image = sprites.image(Sprite::Building(kind, Facing::South)).trimmed().1;

            buildings[kind as usize] = texture(context, "building", &image);
        }

        let moving = |sprite| -> Vec<TextureHandle> {
            sprites
                .images(sprite)
                .iter()
                .map(|image| texture(context, "moving", image))
                .collect()
        };
        let people = Job::ALL
            .into_iter()
            .map(|job| moving(Sprite::Person(Outfit::of(job), Pose::Walk, Facing::South)))
            .collect();
        let hearts = RiftKind::BREAKS
            .into_iter()
            .map(|kind| together(context, &sprites.images(Sprite::Heart(kind))))
            .collect();

        let standing = |sprite| texture(context, "beast", &sprites.image(sprite).trimmed().1);
        let beasts = Species::ALL
            .into_iter()
            .map(|species| standing(Sprite::Marked(species, Gait::Graze, false)))
            .chain(
                Breed::ALL
                    .into_iter()
                    .map(|breed| standing(Sprite::Great(breed, Gait::Graze, false))),
            )
            .collect();

        let animals = Species::ALL
            .into_iter()
            .flat_map(|species| {
                [Gait::Graze, Gait::Body, Gait::Bones]
                    .map(|gait| standing(Sprite::Animal(species, gait, false)))
            })
            .collect();

        let places = PlaceKind::ALL
            .into_iter()
            .flat_map(|kind| {
                [Country::Temperate, Country::Arid, Country::Cold, Country::Wet]
                    .map(|country| standing(Sprite::Place(kind, country)))
            })
            .collect();

        Self {
            icons,
            buildings,
            surfaces,
            people,
            hearts,
            beasts,
            animals,
            places,
        }
    }

    pub(crate) fn icon(&self, icon: Icon) -> &TextureHandle {
        &self.icons[icon as usize]
    }

    pub(crate) fn building(&self, kind: BuildingKind) -> &TextureHandle {
        &self.buildings[kind as usize]
    }

    pub(crate) fn person(&self, job: Job, frame: usize) -> &TextureHandle {
        let frames = &self.people[job as usize];

        &frames[frame % frames.len()]
    }

    /// What has broken out. Strangers are people waiting.
    pub(crate) fn broken(&self, kind: RiftKind, frame: usize) -> &TextureHandle {
        match self.hearts.get(kind as usize) {
            Some(frames) => &frames[frame % frames.len()],
            None => self.person(Job::Idle, frame),
        }
    }

    pub(crate) fn beast(&self, species: Species, breed: Option<Breed>) -> &TextureHandle {
        let at = breed.map_or(species as usize, |breed| Species::ALL.len() + breed as usize);

        &self.beasts[at]
    }

    /// An animal chaos has not touched; any gait but body and bones shows it grazing.
    pub(crate) fn animal(&self, species: Species, gait: Gait) -> &TextureHandle {
        let lies = match gait {
            Gait::Body => 1,
            Gait::Bones => 2,
            Gait::Walk | Gait::Graze | Gait::Sleep | Gait::Coming | Gait::Going => 0,
        };

        &self.animals[species as usize * 3 + lies]
    }

    pub(crate) fn place(&self, kind: PlaceKind, country: Country) -> &TextureHandle {
        &self.places[kind as usize * 4 + country as usize]
    }

    pub(crate) fn surface(&self, surface: Surface) -> &TextureHandle {
        &self.surfaces[surface as usize]
    }
}
