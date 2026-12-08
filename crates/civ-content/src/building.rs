//! What can be built: buildings, props and the surfaces laid on the ground. The facts the interface shows;
//! the rules add theirs when they are written (milestone 3). `tests/rules.rs` holds them to the web game's
//! tables.

use crate::age::Age;

/// Which tab of the build panel a thing is under.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Category {
    Homes,
    Food,
    Craft,
    Order,
    Decor,
}

/// What it takes to make something.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Cost {
    pub wood: u16,
    pub stone: u16,
    pub flux: u16,
}

const fn cost(wood: u16, stone: u16, flux: u16) -> Cost {
    Cost { wood, stone, flux }
}

/// One kind of building or prop.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum BuildingKind {
    HideTent,
    RoundHut,
    Cottage,
    CropPlot,
    Granary,
    Windmill,
    Storehouse,
    Woodpile,
    Smithy,
    Workshop,
    Cairn,
    GreatHall,
    FluxJar,
    FluxVault,
    WardStone,
    Campfire,
    LogSeat,
    CookPot,
    Totem,
    Lantern,
    Well,
    Shrine,
    Temple,
    FluxAltar,
    Signpost,
    MarketStall,
}

/// The facts about a kind.
#[derive(Debug, Clone, Copy)]
pub struct BuildingDef {
    /// The name used in the exported rules.
    pub key: &'static str,
    pub name: &'static str,
    pub age: Age,
    pub category: Category,
    pub cost: Cost,
    /// Ground covered, in tiles: across and deep.
    pub footprint: (u8, u8),
    /// What it is for, as told to the player.
    pub use_text: &'static str,
}

const fn def(
    key: &'static str,
    name: &'static str,
    (age, category): (Age, Category),
    cost: Cost,
    footprint: (u8, u8),
    use_text: &'static str,
) -> BuildingDef {
    BuildingDef {
        key,
        name,
        age,
        category,
        cost,
        footprint,
        use_text,
    }
}

impl BuildingKind {
    /// Every kind, in the order the rules and the art sheets list them.
    pub const ALL: [Self; 26] = [
        Self::HideTent,
        Self::RoundHut,
        Self::Cottage,
        Self::CropPlot,
        Self::Granary,
        Self::Windmill,
        Self::Storehouse,
        Self::Woodpile,
        Self::Smithy,
        Self::Workshop,
        Self::Cairn,
        Self::GreatHall,
        Self::FluxJar,
        Self::FluxVault,
        Self::WardStone,
        Self::Campfire,
        Self::LogSeat,
        Self::CookPot,
        Self::Totem,
        Self::Lantern,
        Self::Well,
        Self::Shrine,
        Self::Temple,
        Self::FluxAltar,
        Self::Signpost,
        Self::MarketStall,
    ];

    #[allow(clippy::too_many_lines)] // One entry a kind: a table, not logic.
    pub const fn def(self) -> BuildingDef {
        match self {
            Self::HideTent => def(
                "hide-tent",
                "Hide Tent",
                (Age::Embers, Category::Homes),
                cost(10, 0, 0),
                (3, 2),
                "A home for 3",
            ),
            Self::RoundHut => def(
                "round-hut",
                "Thatched Hut",
                (Age::Hearth, Category::Homes),
                cost(20, 3, 0),
                (3, 2),
                "A home for 4",
            ),
            Self::Cottage => def(
                "cottage",
                "Cottage",
                (Age::Bronze, Category::Homes),
                cost(30, 13, 0),
                (3, 2),
                "A home for 6",
            ),
            Self::CropPlot => def(
                "crop-plot",
                "Field",
                (Age::Embers, Category::Food),
                cost(8, 0, 0),
                (4, 2),
                "A field. Click it to choose what is sown there",
            ),
            Self::Granary => def(
                "granary",
                "Granary",
                (Age::Hearth, Category::Food),
                cost(28, 6, 0),
                (3, 2),
                "Room for 50 more grain and roots, and people need 6% less food. Up to 3 count",
            ),
            Self::Windmill => def(
                "windmill",
                "Windmill",
                (Age::Bronze, Category::Food),
                cost(50, 24, 0),
                (4, 2),
                "Grain harvested from fields near it comes in 2 larger",
            ),
            Self::Storehouse => def(
                "storehouse",
                "Storehouse",
                (Age::Embers, Category::Craft),
                cost(30, 3, 0),
                (3, 2),
                "Holds goods in its places. Click it to set them; it can be enlarged later",
            ),
            Self::Woodpile => def(
                "woodpile",
                "Woodpile",
                (Age::Embers, Category::Craft),
                cost(10, 0, 0),
                (2, 1),
                "Room for 40 more wood, and a place for woodcutters to drop it",
            ),
            Self::Smithy => def(
                "smithy",
                "Bronze Smithy",
                (Age::Bronze, Category::Craft),
                cost(40, 34, 0),
                (4, 2),
                "Better tools for woodcutters and stonecutters near it: loads 1 larger",
            ),
            Self::Workshop => def(
                "workshop",
                "Workshop",
                (Age::Bronze, Category::Craft),
                cost(60, 40, 0),
                (5, 2),
                "Builders working near it build 25% faster. Up to 2 count",
            ),
            Self::Cairn => def(
                "cairn",
                "Great Cairn",
                (Age::Embers, Category::Order),
                cost(12, 10, 0),
                (3, 2),
                "The great work of Embers, raised in three stages. It calms far and wide",
            ),
            Self::GreatHall => def(
                "great-hall",
                "Great Hall",
                (Age::Hearth, Category::Order),
                cost(26, 16, 0),
                (4, 3),
                "The great work of Hearth, raised in three stages. It calms far and wide",
            ),
            Self::FluxJar => def(
                "flux-jar",
                "Flux Jar",
                (Age::Hearth, Category::Craft),
                cost(0, 6, 0),
                (1, 1),
                "Keeps 10 Flux quiet. Brimming, it may burst",
            ),
            Self::FluxVault => def(
                "flux-vault",
                "Flux Vault",
                (Age::Bronze, Category::Craft),
                cost(10, 30, 0),
                (3, 2),
                "Keeps 60 Flux quiet. Brimming, it may burst",
            ),
            Self::WardStone => def(
                "ward-stone",
                "Ward Stone",
                (Age::Hearth, Category::Order),
                cost(0, 15, 5),
                (1, 1),
                "Holds rifts outside its ring while it has 1 Flux a day to burn",
            ),
            Self::Campfire => def(
                "campfire",
                "Campfire",
                (Age::Embers, Category::Order),
                cost(4, 0, 0),
                (3, 2),
                "The heart of the settlement. There is only ever one",
            ),
            Self::LogSeat => def(
                "log-seat",
                "Log Seat",
                (Age::Embers, Category::Decor),
                cost(3, 0, 0),
                (2, 1),
                "Somewhere to sit by the fire of an evening",
            ),
            Self::CookPot => def(
                "cook-pot",
                "Cooking Pot",
                (Age::Embers, Category::Decor),
                cost(3, 2, 0),
                (1, 1),
                "Something warm on the go",
            ),
            Self::Totem => def(
                "totem",
                "Totem",
                (Age::Embers, Category::Order),
                cost(12, 4, 0),
                (2, 1),
                "Something to believe in: calms a little around it",
            ),
            Self::Lantern => def(
                "lantern",
                "Lantern",
                (Age::Embers, Category::Order),
                cost(4, 0, 0),
                (1, 1),
                "Lights the way, keeps wolves wary and calms the buildings near it",
            ),
            Self::Well => def(
                "well",
                "Well",
                (Age::Hearth, Category::Order),
                cost(4, 12, 0),
                (2, 1),
                "Water to fight fires nearby, and a little calm",
            ),
            Self::Shrine => def(
                "shrine",
                "Shrine",
                (Age::Hearth, Category::Order),
                cost(8, 12, 0),
                (2, 1),
                "Calms chaos for the buildings near it. A priest can study here",
            ),
            Self::Temple => def(
                "temple",
                "Temple",
                (Age::Bronze, Category::Order),
                cost(30, 60, 0),
                (4, 2),
                "Calms chaos for the buildings far around. A priest gathers twice the knowledge",
            ),
            Self::FluxAltar => def(
                "flux-altar",
                "Flux Altar",
                (Age::Bronze, Category::Order),
                cost(5, 35, 0),
                (3, 2),
                "A flux-weaver draws Flux from it, by day or night",
            ),
            Self::Signpost => def(
                "signpost",
                "Signpost",
                (Age::Embers, Category::Decor),
                cost(2, 0, 0),
                (1, 1),
                "Marks the way: gatherers working near it roam 6 tiles farther. Up to 2 count",
            ),
            Self::MarketStall => def(
                "market-stall",
                "Market Stall",
                (Age::Hearth, Category::Decor),
                cost(12, 0, 0),
                (2, 1),
                "Talk and trade: 15% more knowledge from the homes near it. Up to 3 count",
            ),
        }
    }
}

/// A road or a foundation, laid a tile at a time.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum Surface {
    TroddenPath,
    GravelRoad,
    StoneRoad,
    PackedEarth,
    TimberFloor,
    StoneFlags,
}

#[derive(Debug, Clone, Copy)]
pub struct SurfaceDef {
    pub key: &'static str,
    pub name: &'static str,
    pub age: Age,
    /// For each tile.
    pub cost: Cost,
    pub use_text: &'static str,
}

impl Surface {
    /// Roads by grade, then floors by grade: the order of the art sheet.
    pub const ALL: [Self; 6] = [
        Self::TroddenPath,
        Self::GravelRoad,
        Self::StoneRoad,
        Self::PackedEarth,
        Self::TimberFloor,
        Self::StoneFlags,
    ];

    /// 1 for the plainest of its sort, 3 for the best.
    pub const fn grade(self) -> u8 {
        (self as u8) % 3 + 1
    }

    /// Builder seconds to lay one tile.
    pub fn work(self) -> f64 {
        0.8 + f64::from(self.grade()) * 0.6
    }

    pub const fn is_road(self) -> bool {
        matches!(self, Self::TroddenPath | Self::GravelRoad | Self::StoneRoad)
    }

    pub const fn def(self) -> SurfaceDef {
        match self {
            Self::TroddenPath => SurfaceDef {
                key: "road-1",
                name: "Trodden Path",
                age: Age::Embers,
                cost: cost(0, 0, 0),
                use_text: "Easy walking. Storms can wash it away",
            },
            Self::GravelRoad => SurfaceDef {
                key: "road-2",
                name: "Gravel Road",
                age: Age::Hearth,
                cost: cost(0, 1, 0),
                use_text: "Walking 18% faster. Washes out half as often",
            },
            Self::StoneRoad => SurfaceDef {
                key: "road-3",
                name: "Stone Road",
                age: Age::Bronze,
                cost: cost(0, 2, 0),
                use_text: "Walking 35% faster. Never washes out, carries less chaos",
            },
            Self::PackedEarth => SurfaceDef {
                key: "floor-1",
                name: "Packed Earth",
                age: Age::Embers,
                cost: cost(0, 0, 0),
                use_text: "Level ground to build on. Laid free under new buildings",
            },
            Self::TimberFloor => SurfaceDef {
                key: "floor-2",
                name: "Timber Floor",
                age: Age::Hearth,
                cost: cost(1, 0, 0),
                use_text: "Buildings on it: homes sleep 1 more, a quarter less chaos",
            },
            Self::StoneFlags => SurfaceDef {
                key: "floor-3",
                name: "Stone Flags",
                age: Age::Bronze,
                cost: cost(0, 2, 0),
                use_text: "Buildings on it: homes sleep 2 more, half the chaos, burn slowly",
            },
        }
    }
}

/// What a thing needs beneath it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Placement {
    /// A floor is laid under it, and it wants a path at its door.
    Foundation,
    /// It stands on bare earth.
    Ground,
    /// Only on or beside a path, which it does not block.
    Street,
}

impl BuildingKind {
    pub const fn placement(self) -> Placement {
        match self {
            Self::HideTent
            | Self::RoundHut
            | Self::Cottage
            | Self::Granary
            | Self::Windmill
            | Self::Storehouse
            | Self::Smithy
            | Self::Workshop
            | Self::Well
            | Self::Shrine
            | Self::Temple
            | Self::FluxAltar => Placement::Foundation,
            Self::CropPlot
            | Self::Woodpile
            | Self::Cairn
            | Self::GreatHall
            | Self::FluxJar
            | Self::FluxVault
            | Self::WardStone
            | Self::Campfire
            | Self::LogSeat
            | Self::CookPot
            | Self::Totem => Placement::Ground,
            Self::Lantern | Self::Signpost | Self::MarketStall => Placement::Street,
        }
    }

    /// Where the way in is, in pixels right of the middle of the front. None: it can be walked up to from any
    /// side.
    pub const fn door(self) -> Option<i8> {
        match self {
            Self::RoundHut => Some(-3),
            Self::Windmill => Some(-2),
            Self::HideTent
            | Self::Cottage
            | Self::Granary
            | Self::Storehouse
            | Self::Shrine
            | Self::Temple
            | Self::FluxAltar => Some(0),
            Self::Workshop => Some(2),
            Self::Smithy => Some(4),
            _ => None,
        }
    }

    /// The ground covered, in tiles, with the front turned `sideways`. Side on a thing is as wide as it was
    /// deep, unless it has a shape of its own for standing that way.
    pub const fn footprint(self, sideways: bool) -> (u8, u8) {
        let (width, depth) = self.def().footprint;

        if !sideways {
            return (width, depth);
        }

        match self {
            Self::HideTent
            | Self::RoundHut
            | Self::Cottage
            | Self::Granary
            | Self::Storehouse
            | Self::FluxVault
            | Self::Campfire
            | Self::FluxAltar => (3, 2),
            Self::Windmill | Self::Smithy | Self::Workshop | Self::Temple => (3, 3),
            _ => (depth, width),
        }
    }

    /// How many sleep in it.
    pub const fn beds(self) -> u8 {
        match self {
            Self::HideTent => 3,
            Self::RoundHut => 4,
            Self::Cottage => 6,
            _ => 0,
        }
    }

    /// The most there may ever be.
    pub const fn limit(self) -> Option<u8> {
        match self {
            Self::Cairn | Self::GreatHall | Self::Campfire => Some(1),
            Self::WardStone => Some(6),
            _ => None,
        }
    }

    /// A great work, raised in stages.
    pub const fn is_great_work(self) -> bool {
        matches!(self, Self::Cairn | Self::GreatHall)
    }
}
