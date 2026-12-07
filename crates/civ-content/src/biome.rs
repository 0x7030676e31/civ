//! The kinds of country, and what grows in each.

use crate::plant::PlantKind::{self, Bush, Cactus, Flowers, Jungle, Oak, Palm, Pine, Reeds, Rock, Tuft};

/// The kind of country at a place.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Biome {
    DeepOcean,
    Ocean,
    Shallows,
    Lake,
    Ice,
    Beach,
    Grassland,
    Forest,
    Taiga,
    Tundra,
    Glacier,
    Steppe,
    Desert,
    Savanna,
    Jungle,
    Swamp,
    Hills,
    Mountain,
    Volcanic,
}

/// What a kind of country is to the rules.
#[derive(Debug, Clone, Copy)]
pub struct BiomeDef {
    pub name: &'static str,
    pub water: bool,
    /// Chance for each planting spot of each plant, tried in this order.
    pub plants: &'static [(PlantKind, f64)],
    /// A tree that forms thick groves in country that is otherwise open.
    pub grove_tree: Option<PlantKind>,
}

impl Biome {
    pub const fn def(self) -> BiomeDef {
        let (name, water, plants, grove_tree): (_, _, &[(PlantKind, f64)], _) = match self {
            Biome::DeepOcean => ("Deep Ocean", true, &[], None),
            Biome::Ocean => ("Ocean", true, &[], None),
            Biome::Shallows => ("Shallows", true, &[], None),
            Biome::Lake => ("Lake", true, &[], None),
            Biome::Ice => ("Pack Ice", true, &[], None),
            Biome::Beach => ("Coast", false, &[(Palm, 0.04), (Rock, 0.01)], None),
            Biome::Grassland => (
                "Grassland",
                false,
                &[
                    (Oak, 0.012),
                    (Bush, 0.02),
                    (Flowers, 0.09),
                    (Tuft, 0.16),
                    (Rock, 0.004),
                ],
                Some(Oak),
            ),
            Biome::Forest => (
                "Temperate Forest",
                false,
                &[(Oak, 0.78), (Pine, 0.1), (Bush, 0.06), (Flowers, 0.03)],
                None,
            ),
            Biome::Taiga => ("Taiga", false, &[(Pine, 0.8), (Rock, 0.02), (Tuft, 0.05)], None),
            Biome::Tundra => (
                "Tundra",
                false,
                &[(Pine, 0.012), (Rock, 0.02), (Tuft, 0.07)],
                Some(Pine),
            ),
            Biome::Glacier => ("Glacier", false, &[(Rock, 0.006)], None),
            Biome::Steppe => (
                "Steppe",
                false,
                &[(Tuft, 0.2), (Bush, 0.012), (Rock, 0.01), (Flowers, 0.015)],
                Some(Pine),
            ),
            Biome::Desert => ("Desert", false, &[(Cactus, 0.022), (Rock, 0.012)], None),
            Biome::Savanna => (
                "Savanna",
                false,
                &[(Oak, 0.025), (Bush, 0.025), (Tuft, 0.2), (Rock, 0.006)],
                Some(Oak),
            ),
            Biome::Jungle => ("Jungle", false, &[(Jungle, 0.6), (Palm, 0.25), (Bush, 0.1)], None),
            Biome::Swamp => (
                "Swamp",
                false,
                &[(Reeds, 0.2), (Oak, 0.08), (Tuft, 0.1), (Bush, 0.03)],
                Some(Oak),
            ),
            Biome::Hills => (
                "Hills",
                false,
                &[
                    (Pine, 0.14),
                    (Oak, 0.06),
                    (Rock, 0.05),
                    (Tuft, 0.1),
                    (Flowers, 0.03),
                ],
                Some(Pine),
            ),
            Biome::Mountain => ("Mountains", false, &[], None),
            Biome::Volcanic => ("Volcanic", false, &[(Rock, 0.08)], None),
        };

        BiomeDef {
            name,
            water,
            plants,
            grove_tree,
        }
    }

    /// The name used by the TypeScript game, which the fixtures speak.
    pub const fn key(self) -> &'static str {
        match self {
            Biome::DeepOcean => "deepOcean",
            Biome::Ocean => "ocean",
            Biome::Shallows => "shallows",
            Biome::Lake => "lake",
            Biome::Ice => "ice",
            Biome::Beach => "beach",
            Biome::Grassland => "grassland",
            Biome::Forest => "forest",
            Biome::Taiga => "taiga",
            Biome::Tundra => "tundra",
            Biome::Glacier => "glacier",
            Biome::Steppe => "steppe",
            Biome::Desert => "desert",
            Biome::Savanna => "savanna",
            Biome::Jungle => "jungle",
            Biome::Swamp => "swamp",
            Biome::Hills => "hills",
            Biome::Mountain => "mountain",
            Biome::Volcanic => "volcanic",
        }
    }
}
