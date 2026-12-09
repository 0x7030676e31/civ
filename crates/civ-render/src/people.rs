//! The villagers, dressed from layers: body, clothes, hair, hat and tool, each rendered by `people3d/` with
//! no colour of its own. A pixel of a layer says what material it is, how lit, and how near the eye; dressing
//! somebody takes the nearest at every spot and colours it. So any of an [`Outfit`] can be changed freely.

use std::collections::BTreeMap;

use civ_content::job::Job;

use crate::picture::{Image, decode};

/// A cell of a layer and of a dressed sheet, as `people3d/layout.py` has it.
pub(crate) const CELL: (u32, u32) = (48, 48);
/// The pixel of a cell that stands on somebody's spot.
pub(crate) const ANCHOR: (i64, i64) = (24, 43);
/// Cells along a row, and the views down: from before, from behind and from the side.
const COLUMNS: u32 = 60;
const VIEWS: u32 = 3;
/// Where along a row walking and standing begin, with how many frames each has.
pub(crate) const WALK: (u32, u32) = (12, 0);
pub(crate) const STAND: (u32, u32) = (8, 12);
/// How many frames every kind of work has.
const WORK_FRAMES: u32 = 8;

const OUTLINE: [u8; 4] = [0x33, 0x19, 0x2f, 255];
const SHADOW: [u8; 4] = [0x33, 0x19, 0x2f, 70];
/// The shadow's half widths on the rows about the soles, which are on the middle one.
const SPREAD: [u32; 3] = [5, 7, 5];
const SOLES: u32 = 42;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Skin {
    Fair,
    Tan,
    Brown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum HairColour {
    Brown,
    Dark,
    Black,
    Ginger,
    White,
    Pink,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Hair {
    Short,
    Long,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Clothes {
    Tunic,
    Robe,
}

/// What cloth is dyed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Dye {
    Leaf,
    Red,
    Moss,
    Blue,
    Stone,
    Gold,
    Forest,
    Linen,
    Navy,
    Orange,
    White,
    Violet,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Hat {
    Straw,
    Hood,
    Cap,
    Band,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Tool {
    Axe,
    Pick,
    Hammer,
    Hoe,
    Basket,
    Rod,
    Bow,
    Spear,
    Staff,
}

/// All that makes one villager look unlike another.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Outfit {
    pub skin: Skin,
    pub hair: Hair,
    pub hair_colour: HairColour,
    pub clothes: Clothes,
    pub dye: Dye,
    /// The collar, the bands and the cap.
    pub trim: Dye,
    pub hat: Option<Hat>,
    pub tool: Option<Tool>,
}

impl Outfit {
    /// What somebody of a job wears.
    pub const fn of(job: Job) -> Self {
        use Dye as D;
        use Hair::{Long, Short};
        use HairColour as H;
        use Hat::{Band, Cap, Hood, Straw};
        use Skin as S;
        use Tool as T;

        match job {
            Job::Woodcutter => worn((S::Tan, Short, H::Dark), (D::Red, D::Orange), Some(Cap), T::Axe),
            Job::Stonecutter => worn(
                (S::Brown, Short, H::Black),
                (D::Stone, D::Red),
                Some(Cap),
                T::Pick,
            ),
            Job::Forager => worn(
                (S::Fair, Long, H::Brown),
                (D::Leaf, D::Red),
                Some(Straw),
                T::Basket,
            ),
            Job::Farmer => worn((S::Tan, Short, H::Dark), (D::Gold, D::Red), Some(Straw), T::Hoe),
            Job::Fisher => worn((S::Fair, Long, H::Ginger), (D::Blue, D::Red), Some(Straw), T::Rod),
            Job::Hunter => worn(
                (S::Fair, Short, H::Dark),
                (D::Moss, D::Orange),
                Some(Hood),
                T::Bow,
            ),
            Job::Builder => worn(
                (S::Brown, Short, H::Dark),
                (D::Orange, D::Red),
                Some(Band),
                T::Hammer,
            ),
            Job::Warden => worn((S::Fair, Short, H::Black), (D::Navy, D::Red), Some(Cap), T::Spear),
            Job::Priest => robed((S::Fair, Long, H::White), (D::White, D::Gold)),
            Job::FluxWeaver => robed((S::Fair, Long, H::Pink), (D::Violet, D::Gold)),
            Job::Explorer => worn(
                (S::Tan, Short, H::Brown),
                (D::Forest, D::Red),
                Some(Hood),
                T::Staff,
            ),
            Job::Idle => Self {
                tool: None,
                ..worn(
                    (S::Fair, Short, H::Brown),
                    (D::Linen, D::Red),
                    Some(Band),
                    T::Staff,
                )
            },
        }
    }

    /// The frames of the work done with what is in hand, and where along a row they begin. Empty hands
    /// gather.
    pub(crate) const fn work(self) -> (u32, u32) {
        let first = match self.tool {
            Some(Tool::Axe | Tool::Pick | Tool::Hammer | Tool::Hoe) => 20,
            Some(Tool::Basket) | None => 28,
            Some(Tool::Rod) => 36,
            Some(Tool::Bow) => 44,
            Some(Tool::Spear | Tool::Staff) => 52,
        };

        (WORK_FRAMES, first)
    }

    /// Which of the sets of rows of the body and clothes holds what this one carries.
    const fn grip(self) -> u32 {
        match self.tool {
            None => 0,
            Some(Tool::Rod | Tool::Spear | Tool::Staff) => 1,
            Some(Tool::Axe | Tool::Pick | Tool::Hammer | Tool::Hoe) => 2,
            Some(Tool::Basket) => 3,
            Some(Tool::Bow) => 4,
        }
    }
}

/// A tunic, and a tool in hand.
const fn worn(
    (skin, hair, hair_colour): (Skin, Hair, HairColour),
    (dye, trim): (Dye, Dye),
    hat: Option<Hat>,
    tool: Tool,
) -> Outfit {
    Outfit {
        skin,
        hair,
        hair_colour,
        clothes: Clothes::Tunic,
        dye,
        trim,
        hat,
        tool: Some(tool),
    }
}

/// A robe, hood and staff.
const fn robed(head: (Skin, Hair, HairColour), cloth: (Dye, Dye)) -> Outfit {
    Outfit {
        clothes: Clothes::Robe,
        ..worn(head, cloth, Some(Hat::Hood), Tool::Staff)
    }
}

macro_rules! layer {
    ($name:literal) => {
        include_bytes!(concat!("../../../assets/sprites/people/", $name, ".png"))
    };
}

impl Outfit {
    /// The layers to wear, each with the row its views start at.
    fn layers(self) -> impl Iterator<Item = (&'static [u8], u32)> {
        let held = self.grip() * VIEWS;
        let clothes: &'static [u8] = match self.clothes {
            Clothes::Tunic => layer!("tunic"),
            Clothes::Robe => layer!("robe"),
        };
        let hair: &'static [u8] = match self.hair {
            Hair::Short => layer!("hair_short"),
            Hair::Long => layer!("hair_long"),
        };
        let hat = self.hat.map(|hat| -> &'static [u8] {
            match hat {
                Hat::Straw => layer!("straw"),
                Hat::Hood => layer!("hood"),
                Hat::Cap => layer!("cap"),
                Hat::Band => layer!("band"),
            }
        });
        let tool = self.tool.map(|tool| -> &'static [u8] {
            match tool {
                Tool::Axe => layer!("axe"),
                Tool::Pick => layer!("pick"),
                Tool::Hammer => layer!("hammer"),
                Tool::Hoe => layer!("hoe"),
                Tool::Basket => layer!("basket"),
                Tool::Rod => layer!("rod"),
                Tool::Bow => layer!("bow"),
                Tool::Spear => layer!("spear"),
                Tool::Staff => layer!("staff"),
            }
        });
        let body: &'static [u8] = layer!("body");

        [(body, held), (clothes, held), (hair, 0)]
            .into_iter()
            .chain(hat.into_iter().chain(tool).map(|png| (png, 0)))
    }

    /// The four shades of each material, darkest first, in the order `people3d/render.py` numbers them.
    fn colours(self) -> [[u32; 4]; 13] {
        let skin = match self.skin {
            Skin::Fair => [0xcc8d6a, 0xe0a882, 0xf2c29c, 0xfbd4b0],
            Skin::Tan => [0xa06a50, 0xbc805c, 0xcc8d6a, 0xdca07c],
            Skin::Brown => [0x5e3a30, 0x744a3a, 0x8c5b46, 0xa06c52],
        };
        let hair = match self.hair_colour {
            HairColour::Brown => [0x4c2d28, 0x764733, 0xa56c44, 0xcc985e],
            HairColour::Dark => [0x35202a, 0x4c2d28, 0x764733, 0x8c5840],
            HairColour::Black => [0x1e141e, 0x2e1f2e, 0x4a364a, 0x5e485e],
            HairColour::Ginger => [0x8b3b2d, 0xbf5b2f, 0xe27c40, 0xf3aa51],
            HairColour::White => [0x8d838c, 0xc6bdbb, 0xe8e0d4, 0xf8f2e6],
            HairColour::Pink => [0x7d3390, 0xdf499d, 0xff91d9, 0xffbce8],
        };

        [
            skin,
            hair,
            dyed(self.dye),
            dyed(self.trim),
            // Trousers, leather, wood, metal, straw, Flux and what is pale.
            [0x3d2a30, 0x533a3c, 0x6c4c44, 0x7e5c50],
            [0x33202a, 0x4c2d28, 0x6a4030, 0x80523c],
            [0x4c2d28, 0x764733, 0xa56c44, 0xc08858],
            [0x4a4656, 0x75707c, 0xa29ca4, 0xd8d4d8],
            [0xa56c44, 0xcc985e, 0xe9cb8f, 0xf6e6bd],
            [0x7d3390, 0xb040a0, 0xdf499d, 0xff91d9],
            [0x8d838c, 0xc6bdbb, 0xe8e0d4, 0xf8f2e6],
            // Eyes and cheeks, put on by hand.
            [0x2e1f2e; 4],
            [0xd2807a; 4],
        ]
    }
}

const fn dyed(dye: Dye) -> [u32; 4] {
    match dye {
        Dye::Leaf => [0x31624a, 0x4b824b, 0x73a554, 0xa3c564],
        Dye::Red => [0x5a2230, 0x7d3038, 0xb04c43, 0xd2704f],
        Dye::Moss => [0x2c3a2c, 0x43553a, 0x5c7044, 0x768a52],
        Dye::Blue => [0x2a4668, 0x35638b, 0x468ca9, 0x72bac3],
        Dye::Stone => [0x4a364a, 0x655b69, 0x8d838c, 0xaaa2a8],
        Dye::Gold => [0xbf5b2f, 0xdf8b37, 0xf2bc4c, 0xfbd975],
        Dye::Forest => [0x1c3a34, 0x24473d, 0x31624a, 0x4b824b],
        Dye::Linen => [0xa56c44, 0xcc985e, 0xe9cb8f, 0xf6e6bd],
        Dye::Navy => [0x2e2848, 0x2a4668, 0x35638b, 0x468ca9],
        Dye::Orange => [0x8b3b2d, 0xbf5b2f, 0xe27c40, 0xf3aa51],
        Dye::White => [0x8d838c, 0xc6bdbb, 0xf0e8dc, 0xffffff],
        Dye::Violet => [0x3d2154, 0x5c2870, 0x7d3390, 0xa04cb0],
    }
}

/// The layers unpacked so far, each once however many wear it.
#[derive(Default)]
pub(crate) struct Wardrobe {
    layers: BTreeMap<*const u8, Image>,
}

impl Wardrobe {
    /// A sheet of somebody dressed: [`VIEWS`] rows of [`COLUMNS`] cells.
    pub(crate) fn dress(&mut self, outfit: Outfit) -> Image {
        let (width, height) = (CELL.0 * COLUMNS, CELL.1 * VIEWS);
        let pixels = (width * height) as usize;
        // The material and shade nearest the eye at each spot, and how near it is. No material is nought.
        let mut nearest = vec![(0_u8, 0_u8); pixels];

        for (png, first_row) in outfit.layers() {
            let layer = self.layers.entry(png.as_ptr()).or_insert_with(|| decode(png));
            let from = (first_row * CELL.1 * layer.width) as usize * 4;

            for (spot, pixel) in nearest.iter_mut().zip(layer.rgba[from..].as_chunks::<4>().0) {
                if pixel[3] > 0 && (spot.0 == 0 || pixel[1] > spot.1) {
                    *spot = (pixel[0], pixel[1]);
                }
            }
        }

        let colours = outfit.colours();
        let mut rgba = vec![0; pixels * 4];

        for (&(code, _), pixel) in nearest.iter().zip(rgba.as_chunks_mut::<4>().0) {
            if let Some(code) = usize::from(code).checked_sub(1) {
                let [_, red, green, blue] = colours[code / 4][code % 4].to_be_bytes();

                pixel.copy_from_slice(&[red, green, blue, 255]);
            }
        }

        outline(&mut rgba, &nearest, width as usize);
        shade(&mut rgba, width, height);

        Image { width, height, rgba }
    }
}

/// A dark line about what shows, a pixel wide.
fn outline(rgba: &mut [u8], nearest: &[(u8, u8)], width: usize) {
    let solid = |at: usize| nearest.get(at).is_some_and(|spot| spot.0 != 0);

    for (at, pixel) in rgba.as_chunks_mut::<4>().0.iter_mut().enumerate() {
        let column = at % width;
        let beside = (column > 0 && solid(at - 1))
            || (column + 1 < width && solid(at + 1))
            || (at >= width && solid(at - width))
            || solid(at + width);

        if !solid(at) && beside {
            pixel.copy_from_slice(&OUTLINE);
        }
    }
}

/// A soft patch under everybody's feet.
fn shade(rgba: &mut [u8], width: u32, height: u32) {
    for top in (0..height).step_by(CELL.1 as usize) {
        for left in (0..width).step_by(CELL.0 as usize) {
            for (row, half) in (top + SOLES - 1..).zip(SPREAD) {
                for column in left + CELL.0 / 2 - half..left + CELL.0 / 2 + half {
                    let at = (row * width + column) as usize * 4;

                    if rgba[at + 3] == 0 {
                        rgba[at..at + 4].copy_from_slice(&SHADOW);
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// How many pixels of a cell show.
    fn shown(sheet: &Image, column: u32, view: u32) -> usize {
        sheet
            .part((column * CELL.0, view * CELL.1), CELL)
            .rgba
            .as_chunks::<4>()
            .0
            .iter()
            .filter(|pixel| pixel[3] == 255)
            .count()
    }

    #[test]
    fn everybody_is_there_walking_standing_and_at_work() {
        let mut wardrobe = Wardrobe::default();

        for job in Job::ALL {
            let outfit = Outfit::of(job);
            let sheet = wardrobe.dress(outfit);

            for (frames, first) in [WALK, STAND, outfit.work()] {
                for view in 0..VIEWS {
                    for column in first..first + frames {
                        assert!(shown(&sheet, column, view) > 200, "{job:?} {column} {view}");
                    }
                }
            }
        }
    }

    #[test]
    fn a_change_of_clothes_or_tool_shows() {
        let mut wardrobe = Wardrobe::default();
        let plain = Outfit::of(Job::Idle);
        let before = wardrobe.dress(plain).rgba;
        let changes = [
            Outfit { hat: None, ..plain },
            Outfit {
                dye: Dye::Violet,
                ..plain
            },
            Outfit {
                clothes: Clothes::Robe,
                ..plain
            },
            Outfit {
                tool: Some(Tool::Axe),
                ..plain
            },
        ];

        for changed in changes {
            assert!(wardrobe.dress(changed).rgba != before, "{changed:?}");
        }
    }
}
