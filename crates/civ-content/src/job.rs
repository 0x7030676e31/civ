//! What a villager can be set to do.

use crate::age::Age;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum Job {
    Woodcutter,
    Stonecutter,
    Forager,
    Farmer,
    Fisher,
    Hunter,
    Builder,
    Warden,
    Priest,
    FluxWeaver,
    Explorer,
    Idle,
}

#[derive(Debug, Clone, Copy)]
pub struct JobDef {
    pub key: &'static str,
    pub name: &'static str,
    /// The first age the job can be given in.
    pub age: Age,
    pub hint: &'static str,
}

impl Job {
    /// Whether the work brings goods home.
    pub const fn gathers(self) -> bool {
        match self {
            Self::Woodcutter
            | Self::Stonecutter
            | Self::Forager
            | Self::Farmer
            | Self::Fisher
            | Self::Hunter
            | Self::FluxWeaver => true,
            Self::Builder | Self::Warden | Self::Priest | Self::Explorer | Self::Idle => false,
        }
    }

    pub const ALL: [Self; 12] = [
        Self::Woodcutter,
        Self::Stonecutter,
        Self::Forager,
        Self::Farmer,
        Self::Fisher,
        Self::Hunter,
        Self::Builder,
        Self::Warden,
        Self::Priest,
        Self::FluxWeaver,
        Self::Explorer,
        Self::Idle,
    ];

    /// How well somebody of the job contains chaos. Those with none cannot be sent.
    pub const fn containing(self) -> f64 {
        match self {
            Self::Warden | Self::FluxWeaver => 1.0,
            Self::Priest => 1.25,
            Self::Idle => 0.45,
            _ => 0.0,
        }
    }

    /// Whether those of the job stand their ground against beasts.
    pub const fn faces_beasts(self) -> bool {
        matches!(self, Self::Warden | Self::Hunter | Self::Explorer)
    }

    pub const fn def(self) -> JobDef {
        let (key, name, age, hint) = match self {
            Self::Woodcutter => (
                "woodcutter",
                "Woodcutter",
                Age::Embers,
                "Fells trees marked for building first, then others nearby, which grow back in time",
            ),
            Self::Stonecutter => (
                "stonecutter",
                "Stonecutter",
                Age::Embers,
                "Breaks boulders and quarries rock faces",
            ),
            Self::Forager => (
                "forager",
                "Forager",
                Age::Embers,
                "Picks berries from bushes, except in winter",
            ),
            Self::Farmer => (
                "farmer",
                "Farmer",
                Age::Embers,
                "Tends wheat plots and brings in the grain",
            ),
            Self::Fisher => (
                "fisher",
                "Fisher",
                Age::Embers,
                "Fishes from the shore while the water is open",
            ),
            Self::Hunter => ("hunter", "Hunter", Age::Embers, "Stalks wild animals for meat"),
            Self::Builder => (
                "builder",
                "Builder",
                Age::Embers,
                "Carries materials to sites, builds, and lays roads and foundations",
            ),
            Self::Warden => (
                "warden",
                "Warden",
                Age::Embers,
                "Keeps order where chaos gathers, fights fires and drives off beasts",
            ),
            Self::Priest => (
                "priest",
                "Priest",
                Age::Hearth,
                "Studies at a temple, or half as well at a shrine. Learns most while chaos is in Flow",
            ),
            Self::FluxWeaver => (
                "flux-weaver",
                "Flux-weaver",
                Age::Bronze,
                "Draws Flux at an altar, more when chaos runs high. Works through the night",
            ),
            Self::Explorer => (
                "explorer",
                "Explorer",
                Age::Embers,
                "Walks into the unknown, lifting the cloud and finding what lies under it",
            ),
            Self::Idle => (
                "idle",
                "Unassigned",
                Age::Embers,
                "Strolls about until given work",
            ),
        };

        JobDef { key, name, age, hint }
    }
}
