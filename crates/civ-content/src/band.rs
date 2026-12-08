//! The four stretches of the chaos level.

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Band {
    Stagnation,
    Flow,
    Turmoil,
    Collapse,
}

#[derive(Debug, Clone, Copy)]
pub struct BandDef {
    pub name: &'static str,
    /// The lowest level, in percent, that is in this band.
    pub from: f32,
    pub summary: &'static str,
}

impl Band {
    pub const ALL: [Self; 4] = [Self::Stagnation, Self::Flow, Self::Turmoil, Self::Collapse];

    pub const fn def(self) -> BandDef {
        let (name, from, summary) = match self {
            Self::Stagnation => ("Stagnation", 0.0, "Too quiet. Nobody learns anything new"),
            Self::Flow => (
                "Flow",
                20.0,
                "The sweet spot. Knowledge comes fast, trouble is rare",
            ),
            Self::Turmoil => ("Turmoil", 60.0, "Restless. Trouble comes often and bites harder"),
            Self::Collapse => ("Collapse", 85.0, "Everything is coming apart"),
        };

        BandDef { name, from, summary }
    }

    /// The band a level of chaos, from 0 to 100, is in.
    pub fn at(level: f32) -> Self {
        Self::ALL
            .into_iter()
            .rev()
            .find(|band| level >= band.def().from)
            .unwrap_or(Self::Stagnation)
    }
}
