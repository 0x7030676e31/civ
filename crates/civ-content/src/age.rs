//! The ages a settlement goes through.

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum Age {
    Embers,
    Hearth,
    Bronze,
}

#[derive(Debug, Clone, Copy)]
pub struct AgeDef {
    pub numeral: &'static str,
    pub name: &'static str,
    pub summary: &'static str,
}

impl Age {
    pub const ALL: [Self; 3] = [Self::Embers, Self::Hearth, Self::Bronze];

    pub const fn def(self) -> AgeDef {
        match self {
            Self::Embers => AgeDef {
                numeral: "I",
                name: "Embers",
                summary: "A band around a fire: tents, trodden paths and what the land gives",
            },
            Self::Hearth => AgeDef {
                numeral: "II",
                name: "Hearth",
                summary: "Settled life: huts, wells, shrines, gravel roads and timber floors",
            },
            Self::Bronze => AgeDef {
                numeral: "III",
                name: "Bronze",
                summary: "The first town: smithy, temple, stone roads, and Flux to be drawn",
            },
        }
    }
}
