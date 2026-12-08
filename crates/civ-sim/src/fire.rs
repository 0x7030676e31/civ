//! Fire: how it grows, is beaten back by hands, wells and rain, takes a building and leaps to the next.

use civ_content::building::BuildingKind;
use serde::{Deserialize, Serialize};

use crate::{Sim, Tile, grid::Building, work::Work};

/// A new fire's strength, and per second: how fast it grows, damages, is beaten back by one pair of hands and
/// by rain, and the odds that a fierce one spreads.
const START: f64 = 0.35;
const GROW: f64 = 0.012;
const DAMAGE: f64 = 1.0 / 45.0;
const FOUGHT: f64 = 0.075;
const RAINED: f64 = 0.025;
const SPREAD: f64 = 0.02;
const FIERCE: f64 = 0.8;
/// How near a well must be to help, in tiles, how much it helps, and how far fire leaps.
const WELL_REACH: f64 = 9.0;
const WATERED: f64 = 1.7;
const LEAP: f64 = 5.0;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Fire {
    /// From 0, out, to 1.
    pub strength: f64,
    /// From 0 to 1, when the building is gone.
    pub damage: f64,
}

/// Whether a building can catch fire now.
pub(crate) fn flammable(building: &Building) -> bool {
    use BuildingKind as Kind;

    building.site.is_none()
        && building.fire.is_none()
        && !matches!(
            building.kind,
            Kind::Campfire
                | Kind::CropPlot
                | Kind::Lantern
                | Kind::Signpost
                | Kind::WardStone
                | Kind::FluxJar
                | Kind::LogSeat
                | Kind::CookPot
        )
}

fn apart(a: &Building, b: &Building) -> f64 {
    libm::hypot((a.area.x - b.area.x) as f64, (a.area.y - b.area.y) as f64)
}

impl Sim {
    /// Sets a building alight.
    pub fn ignite(&mut self, id: u32) {
        let Some(building) = self.grid.buildings.get_mut(&id) else {
            return;
        };
        let (tile, name) = (
            Tile::new(building.area.x, building.area.y),
            building.kind.def().name,
        );

        building.fire = Some(Fire {
            strength: START,
            damage: 0.0,
        });
        self.scar(tile, 0.4);
        self.tell(
            format!("Fire! The {name} is burning. Wardens and idle hands will fight it."),
            true,
        );
    }

    /// Buildings alight.
    pub fn burning(&self) -> impl Iterator<Item = &Building> {
        self.grid
            .buildings
            .values()
            .filter(|building| building.fire.is_some())
    }

    pub(crate) fn burn(&mut self, seconds: f64) {
        let alight: Vec<u32> = self.burning().map(|building| building.id).collect();

        for id in alight {
            let Some(building) = self.grid.buildings.get(&id) else {
                continue;
            };
            let Some(mut fire) = building.fire else {
                continue;
            };
            let fighters = self
                .people
                .iter()
                .filter(|villager| {
                    villager.is_working() && villager.task.is_some_and(|task| task.work == Work::Douse(id))
                })
                .count();
            let watered = self.grid.buildings.values().any(|well| {
                well.kind == BuildingKind::Well
                    && well.works(self.elapsed)
                    && apart(well, building) < WELL_REACH
            });
            let beaten =
                fighters as f64 * FOUGHT * if watered { WATERED } else { 1.0 } + self.sky.rain() * RAINED;
            // Stone flags keep half the harm off.
            let proof = if self.grid.floor_under(building) >= 3 {
                0.5
            } else {
                0.0
            };
            let name = building.kind.def().name;

            fire.strength = (fire.strength + (GROW - beaten) * seconds).min(1.0);
            fire.damage += fire.strength.max(0.0) * DAMAGE * (1.0 - proof) * seconds;

            if fire.strength <= 0.0 {
                self.set_fire(id, None);
                self.tell(format!("The fire at the {name} is out."), false);
            } else if fire.damage >= 1.0 {
                self.ruin(id);
            } else {
                self.set_fire(id, Some(fire));

                if fire.strength > FIERCE && self.rng.chance(SPREAD * seconds) {
                    self.spread_from(id);
                }
            }
        }
    }

    fn set_fire(&mut self, id: u32, fire: Option<Fire>) {
        if let Some(building) = self.grid.buildings.get_mut(&id) {
            building.fire = fire;
        }
    }

    fn spread_from(&mut self, id: u32) {
        let Some(from) = self.grid.buildings.get(&id) else {
            return;
        };
        let near = self
            .grid
            .buildings
            .values()
            .find(|other| other.id != id && flammable(other) && apart(from, other) < LEAP)
            .map(|other| other.id);

        if let Some(near) = near {
            self.ignite(near);
        }
    }

    /// A building lost to fire, with whoever was caught inside.
    fn ruin(&mut self, id: u32) {
        let Some(name) = self
            .grid
            .buildings
            .get(&id)
            .map(|building| building.kind.def().name)
        else {
            return;
        };

        self.tell(format!("The {name} has burned to the ground."), true);

        let inside: Vec<u32> = self
            .people
            .iter()
            .filter(|villager| villager.indoors == Some(id))
            .map(|villager| villager.id)
            .collect();

        for who in inside {
            let Some(index) = self.people.iter().position(|villager| villager.id == who) else {
                continue;
            };

            if self.rng.chance(0.2) {
                let name = self.people[index].name;

                self.remove_person(index);
                self.tell(format!("{name} died in the fire."), true);
            } else {
                self.injure(index, "escaped the flames, burned");
            }
        }

        self.stir(6.0);
        self.grid.remove(id);
        self.grid.refresh_orders(&self.terrain);
    }
}
