/// Everything that grows or lies about in the wild.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum PlantKind {
    Oak,
    Pine,
    Palm,
    Jungle,
    Cactus,
    Bush,
    Rock,
    Reeds,
    Flowers,
    Tuft,
}

/// How many different pictures there are of each kind.
pub const PLANT_VARIANTS: u32 = 12;

impl PlantKind {
    pub const fn is_tree(self) -> bool {
        matches!(
            self,
            PlantKind::Oak | PlantKind::Pine | PlantKind::Palm | PlantKind::Jungle
        )
    }

    /// The name used in the fixtures and the art files.
    pub const fn key(self) -> &'static str {
        match self {
            PlantKind::Oak => "oak",
            PlantKind::Pine => "pine",
            PlantKind::Palm => "palm",
            PlantKind::Jungle => "jungle",
            PlantKind::Cactus => "cactus",
            PlantKind::Bush => "bush",
            PlantKind::Rock => "rock",
            PlantKind::Reeds => "reeds",
            PlantKind::Flowers => "flowers",
            PlantKind::Tuft => "tuft",
        }
    }
}
