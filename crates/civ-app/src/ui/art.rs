//! The pictures the interface shows, loaded once.

use civ_content::{
    age::Age,
    building::{BuildingKind, Category, Surface},
    facing::Facing,
};
use civ_render::{
    picture::{Image, decode},
    sprites::{Sprite, Sprites},
};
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
}

fn texture(context: &egui::Context, name: &str, image: &Image) -> TextureHandle {
    let size = [image.width as usize, image.height as usize];
    let colours = ColorImage::from_rgba_unmultiplied(size, &image.rgba);

    context.load_texture(name, colours, TextureOptions::NEAREST)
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
        for (kind, sprite) in [
            (BuildingKind::HideTent, Sprite::HideTent(Facing::South)),
            (BuildingKind::Storehouse, Sprite::Storehouse(Facing::South)),
            (BuildingKind::Woodpile, Sprite::Woodpile(Facing::South)),
            (BuildingKind::Campfire, Sprite::Campfire),
        ] {
            let image = sprites.image(sprite).trimmed().1;

            buildings[kind as usize] = texture(context, "building", &image);
        }

        Self {
            icons,
            buildings,
            surfaces,
        }
    }

    pub(crate) fn icon(&self, icon: Icon) -> &TextureHandle {
        &self.icons[icon as usize]
    }

    pub(crate) fn building(&self, kind: BuildingKind) -> &TextureHandle {
        &self.buildings[kind as usize]
    }

    pub(crate) fn surface(&self, surface: Surface) -> &TextureHandle {
        &self.surfaces[surface as usize]
    }
}
