//! The animals of the land and how each kind lives.

use crate::biome::Biome;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum Species {
    Deer,
    Sheep,
    Boar,
    Wolf,
    Hare,
    Mammoth,
    Reindeer,
    SnowFox,
    PolarBear,
    Chicken,
}

/// When a kind sleeps: through the night, through the day, or between two hours.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Sleeps {
    Night,
    Day,
    Between(f64, f64),
}

#[derive(Debug, Clone, Copy)]
pub struct SpeciesDef {
    pub name: &'static str,
    /// Pixels a second on open ground.
    pub speed: f64,
    /// Too big to get through dense forest.
    pub large: bool,
    /// Fewest and most that keep together.
    pub herd: (i64, i64),
    /// Country it likes, and keeps to when it can.
    pub habitat: &'static [Biome],
    /// How far the herd ranges from home, and how closely the others keep to their leader, in tiles.
    pub roam: i64,
    pub keeps: i64,
    /// How near a person may come before it makes off, in tiles; 0 never.
    pub shy: f64,
    pub sleeps: Sleeps,
    /// Meat on a body.
    pub meat: u32,
    /// The most it lives, in days.
    pub days: f64,
    /// Whether it is worth hunting.
    pub game: bool,
}

const DEER: SpeciesDef = SpeciesDef {
    name: "deer",
    speed: 22.0,
    large: false,
    herd: (3, 5),
    habitat: &[Biome::Forest, Biome::Grassland, Biome::Taiga, Biome::Savanna],
    roam: 7,
    keeps: 3,
    shy: 4.0,
    sleeps: Sleeps::Night,
    meat: 10,
    days: 22.0,
    game: true,
};

const SHEEP: SpeciesDef = SpeciesDef {
    name: "sheep",
    speed: 9.0,
    large: false,
    herd: (4, 6),
    habitat: &[Biome::Grassland, Biome::Hills, Biome::Steppe],
    roam: 4,
    keeps: 2,
    shy: 0.0,
    sleeps: Sleeps::Night,
    meat: 8,
    days: 24.0,
    game: false,
};

/// Boar root about at dusk and through the night, and doze at midday.
const BOAR: SpeciesDef = SpeciesDef {
    name: "boar",
    speed: 16.0,
    large: true,
    herd: (1, 2),
    habitat: &[Biome::Forest, Biome::Savanna],
    roam: 5,
    keeps: 3,
    shy: 0.0,
    sleeps: Sleeps::Between(10.0, 16.0),
    meat: 12,
    days: 20.0,
    game: true,
};

const WOLF: SpeciesDef = SpeciesDef {
    name: "wolf",
    speed: 28.0,
    large: false,
    herd: (2, 4),
    habitat: &[Biome::Taiga, Biome::Forest, Biome::Tundra],
    roam: 11,
    keeps: 2,
    shy: 0.0,
    sleeps: Sleeps::Day,
    meat: 4,
    days: 20.0,
    game: false,
};

const HARE: SpeciesDef = SpeciesDef {
    name: "hare",
    speed: 32.0,
    large: false,
    herd: (1, 2),
    habitat: &[Biome::Grassland, Biome::Steppe, Biome::Hills],
    roam: 6,
    keeps: 5,
    shy: 5.0,
    sleeps: Sleeps::Between(11.0, 15.5),
    meat: 3,
    days: 12.0,
    game: true,
};

const MAMMOTH: SpeciesDef = SpeciesDef {
    name: "mammoth",
    speed: 11.0,
    large: true,
    herd: (2, 3),
    habitat: &[Biome::Tundra, Biome::Taiga, Biome::Steppe],
    roam: 9,
    keeps: 4,
    shy: 0.0,
    sleeps: Sleeps::Between(0.0, 4.5),
    meat: 30,
    days: 40.0,
    game: true,
};

const REINDEER: SpeciesDef = SpeciesDef {
    name: "reindeer",
    speed: 20.0,
    large: false,
    herd: (3, 6),
    habitat: &[Biome::Tundra, Biome::Taiga],
    roam: 8,
    keeps: 3,
    shy: 5.0,
    sleeps: Sleeps::Night,
    meat: 12,
    days: 20.0,
    game: true,
};

const SNOW_FOX: SpeciesDef = SpeciesDef {
    name: "snow fox",
    speed: 26.0,
    large: false,
    herd: (1, 2),
    habitat: &[Biome::Tundra, Biome::Taiga, Biome::Glacier],
    roam: 8,
    keeps: 2,
    shy: 9.0,
    sleeps: Sleeps::Day,
    meat: 3,
    days: 8.0,
    game: false,
};

const POLAR_BEAR: SpeciesDef = SpeciesDef {
    name: "polar bear",
    speed: 14.0,
    large: true,
    herd: (1, 1),
    habitat: &[Biome::Tundra, Biome::Glacier],
    roam: 6,
    keeps: 1,
    shy: 0.0,
    sleeps: Sleeps::Night,
    meat: 24,
    days: 30.0,
    game: false,
};

const CHICKEN: SpeciesDef = SpeciesDef {
    name: "chicken",
    speed: 12.0,
    large: false,
    herd: (5, 5),
    habitat: &[Biome::Grassland],
    roam: 2,
    keeps: 2,
    shy: 0.0,
    sleeps: Sleeps::Night,
    meat: 2,
    days: 16.0,
    game: false,
};

impl Species {
    pub const ALL: [Self; 10] = [
        Self::Deer,
        Self::Sheep,
        Self::Boar,
        Self::Wolf,
        Self::Hare,
        Self::Mammoth,
        Self::Reindeer,
        Self::SnowFox,
        Self::PolarBear,
        Self::Chicken,
    ];

    /// The kinds that make their homes in a biome. One listed twice is twice as likely.
    pub const fn found_in(biome: Biome) -> &'static [Self] {
        use Species as S;

        match biome {
            Biome::Forest => &[S::Deer, S::Boar, S::Hare, S::Deer, S::Wolf],
            Biome::Taiga => &[
                S::Wolf,
                S::Deer,
                S::Hare,
                S::Mammoth,
                S::Reindeer,
                S::Reindeer,
                S::SnowFox,
            ],
            Biome::Grassland => &[S::Deer, S::Hare, S::Sheep, S::Hare],
            Biome::Savanna => &[S::Deer, S::Boar],
            Biome::Steppe => &[S::Hare, S::Sheep],
            Biome::Hills => &[S::Hare, S::Boar, S::Sheep],
            Biome::Tundra => &[
                S::Mammoth,
                S::Wolf,
                S::Reindeer,
                S::Reindeer,
                S::SnowFox,
                S::PolarBear,
            ],
            Biome::Glacier => &[S::PolarBear, S::SnowFox],
            _ => &[],
        }
    }

    pub const fn def(self) -> SpeciesDef {
        match self {
            Self::Deer => DEER,
            Self::Sheep => SHEEP,
            Self::Boar => BOAR,
            Self::Wolf => WOLF,
            Self::Hare => HARE,
            Self::Mammoth => MAMMOTH,
            Self::Reindeer => REINDEER,
            Self::SnowFox => SNOW_FOX,
            Self::PolarBear => POLAR_BEAR,
            Self::Chicken => CHICKEN,
        }
    }
}
