//! The places out in the wild worth walking to.

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum PlaceKind {
    Ruin,
    Barrow,
    Camp,
    Stones,
    Grove,
    City,
    Vault,
}

#[derive(Debug, Clone, Copy)]
pub struct PlaceDef {
    pub name: &'static str,
    pub about: &'static str,
    /// What searching it would bring.
    pub promise: &'static str,
}

impl PlaceKind {
    pub const ALL: [Self; 7] = [
        Self::Ruin,
        Self::Barrow,
        Self::Camp,
        Self::Stones,
        Self::Grove,
        Self::City,
        Self::Vault,
    ];

    pub const fn def(self) -> PlaceDef {
        let (name, about, promise) = match self {
            Self::Ruin => (
                "Fallen hall",
                "Dressed stone nobody here knows how to cut, half swallowed by the ground.",
                "An artifact, stone, and something to learn",
            ),
            Self::Barrow => (
                "Barrow",
                "A long mound with a stone door that stands a little open.",
                "An artifact and raw Flux",
            ),
            Self::Camp => (
                "Abandoned camp",
                "Somebody left in a hurry and never came back for any of it.",
                "Wood and food",
            ),
            Self::Stones => (
                "Standing stones",
                "A ring of marked stones. The marks mean something.",
                "Much knowledge",
            ),
            Self::Grove => (
                "Overgrown garden",
                "Beds gone wild, with things growing that nobody planted for years.",
                "Seed of a crop you do not grow",
            ),
            Self::City => (
                "Buried city",
                "Streets of dressed stone going down into the earth, far bigger than any hall.",
                "Much stone, wood and knowledge, and two artifacts",
            ),
            Self::Vault => (
                "Sealed vault",
                "A door of metal nobody here could make, shut and humming faintly.",
                "Raw Flux, knowledge and two artifacts",
            ),
        };

        PlaceDef { name, about, promise }
    }
}
