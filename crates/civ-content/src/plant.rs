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
    /// Every kind, in the order the art sheets list them.
    pub const ALL: [PlantKind; 10] = [
        PlantKind::Oak,
        PlantKind::Pine,
        PlantKind::Palm,
        PlantKind::Jungle,
        PlantKind::Cactus,
        PlantKind::Bush,
        PlantKind::Rock,
        PlantKind::Reeds,
        PlantKind::Flowers,
        PlantKind::Tuft,
    ];

    pub const fn is_tree(self) -> bool {
        matches!(
            self,
            PlantKind::Oak | PlantKind::Pine | PlantKind::Palm | PlantKind::Jungle
        )
    }

    /// How far the wind moves it, against an oak.
    pub const fn sway(self) -> f32 {
        match self {
            PlantKind::Oak => 1.0,
            PlantKind::Pine => 0.7,
            PlantKind::Palm => 1.4,
            PlantKind::Jungle => 0.9,
            PlantKind::Reeds => 2.4,
            PlantKind::Bush => 0.5,
            PlantKind::Flowers => 2.0,
            PlantKind::Tuft => 2.6,
            PlantKind::Cactus | PlantKind::Rock => 0.0,
        }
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
