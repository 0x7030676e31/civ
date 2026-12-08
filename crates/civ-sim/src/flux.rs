//! Flux is caught from chaos and kept in jars and vaults. It is spent on ward stones, on feeding buildings,
//! which stains them until they wake, and on holding rifts open. All rates are by the day.

use civ_content::{age::Age, building::BuildingKind};

use crate::{
    Blocked, Sim, Tile,
    calendar::DAY_SECONDS,
    grid::{Building, Grid},
    rifts::RiftKind,
};

/// The first age in which anyone knows how to feed a building.
const KNOWN: Age = Age::Hearth;
/// How far a ward stone holds rifts off, in tiles, and what it drinks.
pub const WARD_REACH: f64 = 8.0;
pub const WARD_UPKEEP: f64 = 1.0;
/// What feeding a building takes, to begin and to keep up.
pub const FEED_COST: f64 = 10.0;
pub const FEED_UPKEEP: f64 = 2.0;
/// Share of a full stain gained while fed, shed while left alone, and shed once woken.
const TAINT_RISE: f64 = 0.12;
const TAINT_FADE: f64 = 0.2;
const WOKEN_FADE: f64 = 0.4;
/// What it costs to settle a woken building at once.
pub const SETTLE_COST: f64 = 8.0;
/// What a rift held open drinks, outside a ward.
pub const ANCHOR_UPKEEP: f64 = 1.0;
/// The chance that a brimming vessel bursts, calm and at the height of chaos.
const BURST_CALM: f64 = 0.04;
const BURST_WILD: f64 = 0.1;
/// What comes out of a woken building, when it is a rift.
const WOKEN: [RiftKind; 6] = [
    RiftKind::Leak,
    RiftKind::TimePocket,
    RiftKind::Bloom,
    RiftKind::Hollow,
    RiftKind::Echo,
    RiftKind::Silence,
];

/// How much a vessel keeps quiet.
pub const fn holds(kind: BuildingKind) -> Option<f64> {
    match kind {
        BuildingKind::FluxVault => Some(60.0),
        BuildingKind::FluxJar => Some(10.0),
        _ => None,
    }
}

/// What feeding a kind with Flux does, if it can be fed.
pub const fn boon(kind: BuildingKind) -> Option<&'static str> {
    use BuildingKind as Kind;

    Some(match kind {
        Kind::HideTent | Kind::RoundHut | Kind::Cottage => "Sleeps twice as many",
        Kind::CropPlot => "The crop grows twice as fast",
        Kind::Storehouse => "Holds twice as much",
        Kind::Woodpile => "Holds twice as much wood",
        Kind::Granary => "Twice the room and twice the saving",
        Kind::Windmill => "Adds twice as much to each load of grain",
        Kind::Smithy => "Tools add twice as much to each load",
        Kind::Workshop => "Hastens builders twice as much",
        Kind::Shrine | Kind::Temple | Kind::Totem => "Calms twice as much",
        Kind::Well => "Calms and fights fire twice as well",
        Kind::Lantern => "Calms twice as well",
        Kind::MarketStall => "Twice the trade and talk",
        Kind::Signpost => "Sends gatherers twice as much farther",
        _ => return None,
    })
}

impl Grid {
    /// Whether a tile lies within the ring of a lit ward stone.
    pub fn warded(&self, tile: Tile) -> bool {
        self.buildings
            .values()
            .filter(|ward| {
                ward.kind == BuildingKind::WardStone && ward.stands() && ward.razing.is_none() && !ward.dark
            })
            .any(|ward| {
                libm::hypot((ward.area.x - tile.x) as f64, (ward.area.y - tile.y) as f64) <= WARD_REACH
            })
    }
}

impl Sim {
    /// The vessels standing, in the order they are filled: vaults first, then the oldest.
    fn vessels(&self) -> Vec<(u32, f64)> {
        let mut vessels: Vec<(u32, f64)> = self
            .grid
            .buildings
            .values()
            .filter(|building| building.stands() && building.razing.is_none())
            .filter_map(|building| Some((building.id, holds(building.kind)?)))
            .collect();

        vessels.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));

        vessels
    }

    /// How much Flux there is room to keep quiet.
    pub fn flux_room(&self) -> f64 {
        self.vessels().iter().map(|(_, room)| room).sum()
    }

    /// Flux with no vessel to keep it.
    pub fn loose_flux(&self) -> f64 {
        (self.stock.flux - self.flux_room()).max(0.0)
    }

    /// What a vessel holds just now.
    pub fn flux_held(&self, id: u32) -> f64 {
        let mut left = self.stock.flux;

        for (vessel, room) in self.vessels() {
            let held = left.min(room);

            if vessel == id {
                return held;
            }

            left -= held;
        }

        0.0
    }

    fn building(&self, id: u32) -> Result<&Building, Blocked> {
        self.grid.buildings.get(&id).ok_or(Blocked::NothingThere)
    }

    /// Whether a building can be fed with Flux just now.
    pub(crate) fn check_feed(&self, id: u32) -> Result<(), Blocked> {
        let building = self.building(id)?;

        if boon(building.kind).is_none()
            || !building.stands()
            || building.razing.is_some()
            || building.infused
        {
            Err(Blocked::NothingThere)
        } else if self.age < KNOWN {
            Err(Blocked::NotKnownYet)
        } else if building.woken {
            Err(Blocked::Woken)
        } else if self.stock.flux < FEED_COST {
            Err(Blocked::CannotAfford)
        } else {
            Ok(())
        }
    }

    pub(crate) fn feed(&mut self, id: u32) {
        if let Some(building) = self.grid.buildings.get_mut(&id) {
            building.infused = true;
            self.stock.flux -= FEED_COST;
        }
    }

    pub(crate) fn check_starve(&self, id: u32) -> Result<(), Blocked> {
        if self.building(id)?.infused {
            Ok(())
        } else {
            Err(Blocked::NothingThere)
        }
    }

    /// Stops feeding a building. Its stain fades with time.
    pub(crate) fn starve(&mut self, id: u32) {
        if let Some(building) = self.grid.buildings.get_mut(&id) {
            building.infused = false;
        }
    }

    pub(crate) fn check_settle(&self, id: u32) -> Result<(), Blocked> {
        if !self.building(id)?.woken {
            Err(Blocked::NothingThere)
        } else if self.stock.flux < SETTLE_COST {
            Err(Blocked::CannotAfford)
        } else {
            Ok(())
        }
    }

    /// Pays to settle a woken building at once.
    pub(crate) fn settle(&mut self, id: u32) {
        self.stock.flux -= SETTLE_COST;
        self.quiet(id, "is quiet again");
    }

    fn quiet(&mut self, id: u32, how: &str) {
        if let Some(building) = self.grid.buildings.get_mut(&id) {
            building.woken = false;
            building.infused = false;
            building.taint = 0.0;

            let name = building.kind.def().name;

            self.tell(format!("The {name} {how}."), false);
        }
    }

    /// A building stained through: it stops working, and something comes of it.
    fn wake(&mut self, id: u32) {
        let Some(building) = self.grid.buildings.get_mut(&id) else {
            return;
        };

        building.woken = true;
        building.infused = false;
        building.taint = 1.0;

        let (name, tile) = (
            building.kind.def().name,
            Tile::new(building.area.x, building.area.y),
        );

        self.stir(3.0);
        self.tell(
            format!("The infused {name} has woken. It will not work until it settles."),
            true,
        );

        let Some(&kind) = self.rng.pick(&WOKEN) else {
            return;
        };

        // Either may find nothing to take hold of, and then it is the other.
        if self.rng.chance(0.5) {
            if !self.breach(tile, kind) {
                self.turn_nearest(tile);
            }
        } else if !self.turn_nearest(tile) {
            self.breach(tile, kind);
        }
    }

    /// Opens a rift beside a place, if the ground and the wards allow one. Says whether it did.
    fn breach(&mut self, at: Tile, kind: RiftKind) -> bool {
        self.spot_near(at, 2.0, 5.0)
            .is_some_and(|spot| self.break_out(kind, Some(spot)).is_some())
    }

    /// Takes a share of Flux, if there is enough of it.
    fn drink(&mut self, amount: f64) -> bool {
        let enough = self.stock.flux >= amount;

        if enough {
            self.stock.flux -= amount;
        }

        enough
    }

    fn tend_wards(&mut self, days: f64) {
        let wards: Vec<(u32, bool)> = self
            .grid
            .buildings
            .values()
            .filter(|building| building.kind == BuildingKind::WardStone && building.stands())
            .map(|building| (building.id, building.dark))
            .collect();

        for (id, was) in wards {
            let dark = !self.drink(WARD_UPKEEP * days);

            if dark == was {
                continue;
            }

            if let Some(ward) = self.grid.buildings.get_mut(&id) {
                ward.dark = dark;
            }

            if dark {
                self.tell("A ward stone has gone dark for want of Flux.".to_owned(), true);
            }
        }
    }

    fn tend_infusions(&mut self, days: f64) {
        let stained: Vec<u32> = self
            .grid
            .buildings
            .values()
            .filter(|building| building.infused || building.woken || building.taint > 0.0)
            .map(|building| building.id)
            .collect();

        for id in stained {
            let Some(building) = self.grid.buildings.get_mut(&id) else {
                continue;
            };
            let (woken, infused, name) = (building.woken, building.infused, building.kind.def().name);
            let stands = building.stands() && building.razing.is_none();

            if woken {
                building.taint -= WOKEN_FADE * days;

                if building.taint <= 0.0 {
                    self.quiet(id, "has settled");
                }
            } else if infused {
                let fed = stands && self.drink(FEED_UPKEEP * days);
                let Some(building) = self.grid.buildings.get_mut(&id) else {
                    continue;
                };

                if fed {
                    building.taint += TAINT_RISE * days;

                    if building.taint >= 1.0 {
                        self.wake(id);
                    }
                } else {
                    building.infused = false;
                    self.tell(format!("The {name} is no longer fed with Flux."), false);
                }
            } else {
                building.taint = (building.taint - TAINT_FADE * days).max(0.0);
            }
        }
    }

    /// A brimming vessel may burst, which loses half of what it held.
    fn strain(&mut self, days: f64) {
        if self.in_grace() {
            return;
        }

        let chance = (BURST_CALM + self.chaos.level / 100.0 * (BURST_WILD - BURST_CALM)) * days;

        for (id, room) in self.vessels() {
            if self.flux_held(id) >= room - 0.5 && self.rng.chance(chance) {
                self.burst(id);

                return;
            }
        }
    }

    /// Bursts a vessel.
    pub fn burst(&mut self, id: u32) {
        let held = self.flux_held(id);
        let Some(vessel) = self.grid.buildings.get(&id) else {
            return;
        };
        let (name, tile) = (vessel.kind.def().name, Tile::new(vessel.area.x, vessel.area.y));

        self.stock.flux -= held / 2.0;
        self.stir(4.0);
        self.scar(tile, 0.4);
        self.tell(format!("A brimming {name} has burst."), true);
        self.breach(tile, RiftKind::Leak);
    }

    pub(crate) fn tend_flux(&mut self, seconds: f64) {
        let days = seconds / DAY_SECONDS;

        self.tend_wards(days);
        self.tend_infusions(days);
        self.tend_anchors(days);
        self.strain(days);
    }
}
