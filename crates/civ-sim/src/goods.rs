//! What is kept in store.

use crate::grid::Material;

/// A sort of goods that needs somewhere to be kept. The other crops come with the later ages.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum Good {
    Wood,
    Stone,
    Berries,
    Fish,
    Meat,
    Wheat,
    /// Carried like the rest, but it needs no room: what vessels do not hold stirs chaos instead.
    Flux,
}

impl Good {
    pub const ALL: [Good; 6] = [
        Good::Wood,
        Good::Stone,
        Good::Berries,
        Good::Fish,
        Good::Meat,
        Good::Wheat,
    ];
    /// The foods, in the order they are eaten.
    pub const FOODS: [Good; 4] = [Good::Berries, Good::Fish, Good::Meat, Good::Wheat];

    /// What one unit is worth as food.
    pub const fn nourishment(self) -> f64 {
        match self {
            Good::Berries => 0.7,
            Good::Fish => 1.1,
            Good::Wheat => 1.2,
            Good::Meat => 1.5,
            Good::Wood | Good::Stone | Good::Flux => 0.0,
        }
    }

    pub const fn name(self) -> &'static str {
        match self {
            Good::Wood => "Wood",
            Good::Stone => "Stone",
            Good::Berries => "Berries",
            Good::Fish => "Fish",
            Good::Wheat => "Wheat",
            Good::Meat => "Meat",
            Good::Flux => "Flux",
        }
    }
}

impl From<Material> for Good {
    fn from(material: Material) -> Self {
        match material {
            Material::Wood => Good::Wood,
            Material::Stone => Good::Stone,
        }
    }
}

/// How much of everything there is. Eating and spoiling take fractions.
#[derive(Debug, Clone, Copy, PartialEq, Default, serde::Serialize, serde::Deserialize)]
pub struct Stock {
    pub wood: f64,
    pub stone: f64,
    pub berries: f64,
    pub fish: f64,
    pub grain: f64,
    pub flux: f64,
    /// Needs no room.
    #[serde(default)]
    pub knowledge: f64,
    #[serde(default)]
    pub meat: f64,
}

impl Stock {
    pub fn of(&self, good: Good) -> f64 {
        match good {
            Good::Wood => self.wood,
            Good::Stone => self.stone,
            Good::Berries => self.berries,
            Good::Fish => self.fish,
            Good::Wheat => self.grain,
            Good::Meat => self.meat,
            Good::Flux => self.flux,
        }
    }

    pub fn of_mut(&mut self, good: Good) -> &mut f64 {
        match good {
            Good::Wood => &mut self.wood,
            Good::Stone => &mut self.stone,
            Good::Berries => &mut self.berries,
            Good::Fish => &mut self.fish,
            Good::Wheat => &mut self.grain,
            Good::Meat => &mut self.meat,
            Good::Flux => &mut self.flux,
        }
    }

    /// Whole units that can be taken out.
    pub fn whole(&self, good: Good) -> u32 {
        self.of(good).floor().max(0.0) as u32
    }

    /// What the food in store is worth.
    pub fn food(&self) -> f64 {
        Good::FOODS
            .into_iter()
            .map(|good| self.of(good) * good.nourishment())
            .sum()
    }

    /// Takes up to this much food value out, in eating order. Returns how much was taken.
    pub(crate) fn lose_food(&mut self, wanted: f64) -> f64 {
        let mut left = wanted;

        for good in Good::FOODS {
            let taken = (left / good.nourishment()).min(self.of(good));

            *self.of_mut(good) -= taken;
            left -= taken * good.nourishment();
        }

        wanted - left
    }
}
