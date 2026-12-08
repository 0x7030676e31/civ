//! The great beasts: marked animals that are more than turned. Each does something of its own to the village,
//! and may be hunted for its Flux or let alone.

use crate::animal::Species;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum Breed {
    Mossback,
    PineRidge,
    OldOak,
    BurningStag,
    WispStag,
    LanternStag,
}

#[derive(Debug, Clone, Copy)]
pub struct BreedDef {
    pub name: &'static str,
    pub species: Species,
    /// What can be seen of it, and what it does.
    pub text: &'static str,
    pub ways: &'static str,
    /// The Flux in it, and the chance that whoever brings it down is hurt.
    pub flux: u32,
    pub risk: f64,
    /// Left alone by hunters and wardens until told otherwise.
    pub spared: bool,
    /// Days it stays before wandering off.
    pub stays: f64,
}

const MOSSBACK: BreedDef = BreedDef {
    name: "Mossback",
    species: Species::Mammoth,
    text: "A mammoth gone green, ferns and toadstools riding on its back.",
    ways: "What it brushes against is overgrown and stands idle for a while. Rich picking is left where it walks.",
    flux: 8,
    risk: 0.22,
    spared: true,
    stays: 3.0,
};

const PINE_RIDGE: BreedDef = BreedDef {
    name: "Pine ridge",
    species: Species::Mammoth,
    text: "Young pines stand rooted all along its spine.",
    ways: "Where it rests pines spring up, over paths and fields too. They are good wood close to home.",
    flux: 8,
    risk: 0.22,
    spared: true,
    stays: 3.0,
};

const OLD_OAK: BreedDef = BreedDef {
    name: "Old oak",
    species: Species::Mammoth,
    text: "An old tree grows out of its hump, roots gripping its flanks.",
    ways: "While it lives nearby the village is calmer. Nobody who comes close keeps their nerve.",
    flux: 14,
    risk: 0.35,
    spared: true,
    stays: 4.0,
};

const BURNING_STAG: BreedDef = BreedDef {
    name: "Burning stag",
    species: Species::Deer,
    text: "Every tip of its antlers carries a bud of flame.",
    ways: "After dark it sets alight what it passes.",
    flux: 6,
    risk: 0.16,
    spared: false,
    stays: 3.0,
};

const WISP_STAG: BreedDef = BreedDef {
    name: "Wisp stag",
    species: Species::Deer,
    text: "Cold loose lights drift about its antlers.",
    ways: "After dark someone may follow the lights until morning. Some come back having seen an old place.",
    flux: 6,
    risk: 0.14,
    spared: false,
    stays: 3.0,
};

const LANTERN_STAG: BreedDef = BreedDef {
    name: "Lantern stag",
    species: Species::Deer,
    text: "Ribbed pods hang from its antlers, glowing from inside.",
    ways: "It drops fruit that feeds and holds a little Flux. Now and then whoever eats it hears voices.",
    flux: 6,
    risk: 0.14,
    spared: true,
    stays: 3.0,
};

impl Breed {
    pub const ALL: [Self; 6] = [
        Self::Mossback,
        Self::PineRidge,
        Self::OldOak,
        Self::BurningStag,
        Self::WispStag,
        Self::LanternStag,
    ];

    pub const fn def(self) -> BreedDef {
        match self {
            Self::Mossback => MOSSBACK,
            Self::PineRidge => PINE_RIDGE,
            Self::OldOak => OLD_OAK,
            Self::BurningStag => BURNING_STAG,
            Self::WispStag => WISP_STAG,
            Self::LanternStag => LANTERN_STAG,
        }
    }
}
