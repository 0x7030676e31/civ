//! Everything built: buildings, roads, floors and cleared ground, on the tile grid. Buildings fill their
//! tiles; street items such as lanterns stand on a path without blocking the way.

use std::{
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
};

use civ_content::{
    building::{BuildingKind, Cost, Placement, Surface},
    facing::Facing,
    plant::PlantKind,
};
use civ_world::TILE;

use crate::{
    fire::Fire,
    pairs,
    terrain::Terrain,
    tiles::{Area, Tile},
};

/// What builders carry.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum Material {
    Wood,
    Stone,
}

impl Material {
    pub const BOTH: [Material; 2] = [Material::Wood, Material::Stone];

    /// How much of it a cost asks.
    pub fn of(self, cost: Cost) -> u32 {
        u32::from(match self {
            Material::Wood => cost.wood,
            Material::Stone => cost.stone,
        })
    }
}

/// A field's crop: how far along it is, from 0 to 1, and the loads waiting once ripe.
#[derive(Debug, Clone, Copy, PartialEq, Default, serde::Serialize, serde::Deserialize)]
pub struct Crop {
    pub growth: f64,
    pub loads: u8,
}

/// Work still to be done on a building.
#[derive(Debug, Clone, Copy, PartialEq, Default, serde::Serialize, serde::Deserialize)]
#[serde(default)]
pub struct Site {
    /// Wood and stone that have arrived, and what is being carried there.
    pub delivered: [u32; 2],
    pub coming: [u32; 2],
    /// Share of the building work done, from 0 to 1.
    pub progress: f64,
    /// Something growing or lying there must be taken down first.
    pub blocked: bool,
    /// The building stands and is in use; this work makes it reach farther.
    pub widening: bool,
}

impl Site {
    /// How much of a material is still to be fetched.
    pub fn missing(&self, material: Material, cost: Cost) -> u32 {
        material
            .of(cost)
            .saturating_sub(self.delivered[material as usize] + self.coming[material as usize])
    }

    /// Whether everything has arrived.
    pub fn supplied(&self, cost: Cost) -> bool {
        Material::BOTH
            .into_iter()
            .all(|material| self.delivered[material as usize] >= material.of(cost))
    }
}

/// Something ordered for a tile of ground.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum Plan {
    Lay(Surface),
    /// Whatever paving is there is to be taken up.
    TakeUp,
}

/// A tree or boulder that stands in the way of something ordered.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Order {
    pub tree: bool,
}

/// Where a plant stands, in pixels, which names it.
pub type PlantAt = (i64, i64);

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Building {
    pub id: u32,
    pub kind: BuildingKind,
    pub area: Area,
    /// Which side the way in is on.
    pub facing: Facing,
    /// None once it stands.
    pub site: Option<Site>,
    /// The share of taking it down that is done, if it is marked for that.
    pub razing: Option<f64>,
    /// What is growing, if this is a field.
    pub crop: Option<Crop>,
    /// For a great work, the stages raised.
    pub stage: u8,
    #[serde(default)]
    pub fire: Option<Fire>,
    /// Out of use until this many seconds of play.
    #[serde(default)]
    pub stilled: f64,
    /// How many times it has been made to reach farther.
    #[serde(default)]
    pub widened: u8,
    /// Fed with Flux, which doubles its work and stains it.
    #[serde(default)]
    pub infused: bool,
    /// How stained, from 0 to 1.
    #[serde(default)]
    pub taint: f64,
    /// Stained through, and of no use until it settles.
    #[serde(default)]
    pub woken: bool,
    /// A ward stone with nothing to burn.
    #[serde(default)]
    pub dark: bool,
}

impl Building {
    /// Whether it stands and is of use just now.
    pub fn works(&self, now: f64) -> bool {
        self.stands() && self.razing.is_none() && self.stilled <= now
    }

    /// Whether it has been put up, even if it is being widened.
    pub fn stands(&self) -> bool {
        self.site.is_none_or(|site| site.widening)
    }

    /// What its work counts for: twice if fed with Flux, nothing while woken or out of use.
    pub fn worth(&self, now: f64) -> f64 {
        match () {
            () if !self.works(now) || self.woken => 0.0,
            () if self.infused => 2.0,
            () => 1.0,
        }
    }

    pub fn level(&self) -> u8 {
        self.widened + 1
    }

    /// The materials its site asks for.
    pub fn need(&self) -> Cost {
        let cost = self.kind.def().cost;

        if self.site.is_some_and(|site| site.widening) {
            let level = u16::from(self.level());

            Cost {
                wood: cost.wood * level,
                stone: cost.stone * level,
                flux: 0,
            }
        } else {
            cost
        }
    }
}

/// Spots from its foot that a tree's picture covers: across, and up, in pixels.
pub(crate) const CROWN: [i64; 3] = [-7, 0, 7];
pub(crate) const HEIGHTS: [i64; 3] = [1, 10, 21];
/// How near the middle line of a diagonal stretch of road a thing is in its way, in pixels.
pub(crate) const LINK_REACH: f64 = 8.0;

/// Whether a thing turned this way stands side on.
pub fn sideways(facing: Facing) -> bool {
    matches!(facing, Facing::West | Facing::East)
}

/// The ground a building covers when the tile pointed at is the middle of its near edge.
pub fn footprint_at(kind: BuildingKind, pointed: Tile, facing: Facing) -> Area {
    let (width, height) = kind.footprint(sideways(facing));
    let (width, height) = (i64::from(width), i64::from(height));

    Area {
        x: pointed.x - (width - 1) / 2,
        y: pointed.y - height + 1,
        width,
        height,
    }
}

/// The tile in front of the way in of a building of a kind, standing on an area and facing a way.
pub fn doorstep(kind: BuildingKind, area: Area, facing: Facing) -> Tile {
    let door = i64::from(kind.door().unwrap_or(0));
    let (left, top) = (area.x * TILE, area.y * TILE);
    let (across, deep) = (area.width * TILE, area.height * TILE);

    match facing {
        Facing::South => Tile::new((left + across / 2 + door).div_euclid(TILE), area.y + area.height),
        Facing::North => Tile::new((left + across / 2 - door).div_euclid(TILE), area.y - 1),
        Facing::West => Tile::new(area.x - 1, (top + deep / 2).div_euclid(TILE)),
        Facing::East => Tile::new(area.x + area.width, (top + deep / 2).div_euclid(TILE)),
    }
}

#[derive(Debug, Clone, Default, serde::Serialize, serde::Deserialize)]
pub struct Grid {
    pub buildings: BTreeMap<u32, Building>,
    /// Which building fills a tile, and which street item stands on one.
    #[serde(with = "pairs")]
    solid: BTreeMap<Tile, u32>,
    #[serde(with = "pairs")]
    street: BTreeMap<Tile, u32>,
    /// Roads and floors by tile, with their grade.
    #[serde(with = "pairs")]
    pub roads: BTreeMap<Tile, u8>,
    #[serde(with = "pairs")]
    pub floors: BTreeMap<Tile, u8>,
    /// Tiles whose vegetation has been removed.
    pub cleared: BTreeSet<Tile>,
    /// Paving ordered, and tiles the player wants cleared.
    #[serde(with = "pairs")]
    pub plans: BTreeMap<Tile, Plan>,
    pub marked: BTreeSet<Tile>,
    /// The trees and boulders that stand in the way of ordered work.
    #[serde(with = "pairs")]
    pub orders: BTreeMap<PlantAt, Order>,
    /// Single plants felled or broken up, and when each grows back.
    #[serde(with = "pairs")]
    pub felled: BTreeMap<PlantAt, f64>,
    /// How many trees stand on a tile, remembered until anything changes: walking asks very often.
    #[serde(skip)]
    trees: RefCell<BTreeMap<Tile, u8>>,
    next_id: u32,
}

impl Grid {
    /// The building or street item on a tile.
    pub fn building_at(&self, tile: Tile) -> Option<&Building> {
        self.street
            .get(&tile)
            .or_else(|| self.solid.get(&tile))
            .and_then(|id| self.buildings.get(id))
    }

    /// The building that blocks a tile, if any. A seat is stepped over, not walked round.
    pub fn obstacle_at(&self, tile: Tile) -> Option<&Building> {
        self.solid
            .get(&tile)
            .and_then(|id| self.buildings.get(id))
            .filter(|building| building.kind != BuildingKind::LogSeat)
    }

    pub fn is_paved(&self, tile: Tile) -> bool {
        self.roads.contains_key(&tile) || self.floors.contains_key(&tile)
    }

    /// Whether a path or floor lies on a tile or right beside it, which street items need.
    pub fn has_path_by(&self, tile: Tile) -> bool {
        (-1..=1).any(|dy| (-1..=1).any(|dx| self.is_paved(tile.moved(dx, dy))))
    }

    /// Structures need level, dry and empty ground. Street items need paving instead.
    pub fn can_build_on(&self, terrain: &Terrain, tile: Tile, kind: BuildingKind) -> bool {
        if !terrain.at(tile).level || self.building_at(tile).is_some() {
            return false;
        }

        if kind.placement() == Placement::Street {
            return self.has_path_by(tile);
        }

        // A seat is stepped over, so it may stand on a path.
        kind == BuildingKind::LogSeat || !self.roads.contains_key(&tile)
    }

    pub fn can_build(&self, terrain: &Terrain, area: Area, kind: BuildingKind) -> bool {
        area.tiles().all(|tile| self.can_build_on(terrain, tile, kind))
    }

    /// Places a structure. Without a site it stands at once and the ground is cleared for it; a site waits
    /// for builders, and first for whatever grows there to be taken down. The caller has checked that it
    /// fits.
    pub(crate) fn build(
        &mut self,
        terrain: &Terrain,
        kind: BuildingKind,
        area: Area,
        facing: Facing,
        site: Option<Site>,
    ) -> u32 {
        let site = site.map(|site| Site {
            blocked: !self.obstructions(terrain, area, false).is_empty(),
            ..site
        });
        let id = self.next_id;
        let index = if kind.placement() == Placement::Street {
            &mut self.street
        } else {
            &mut self.solid
        };

        self.next_id += 1;
        index.extend(area.tiles().map(|tile| (tile, id)));

        if site.is_none_or(|site| !site.blocked) {
            self.prepare(kind, area);
        }

        self.forget();
        self.buildings.insert(
            id,
            Building {
                id,
                kind,
                area,
                facing,
                site,
                razing: None,
                crop: (kind == BuildingKind::CropPlot).then(Crop::default),
                stage: 0,
                fire: None,
                stilled: 0.0,
                widened: 0,
                infused: false,
                taint: 0.0,
                woken: false,
                dark: false,
            },
        );

        id
    }

    /// Readies the ground under a building: cleared, and floored if it needs a foundation.
    pub(crate) fn prepare(&mut self, kind: BuildingKind, area: Area) {
        for tile in area.tiles() {
            self.cleared.insert(tile);

            if kind.placement() == Placement::Foundation {
                self.floors.entry(tile).or_insert(1);
            }
        }

        self.forget();
    }

    /// Drops what was remembered of the land as it was.
    pub(crate) fn forget(&mut self) {
        self.trees.borrow_mut().clear();
    }

    /// Takes a building off the grid. Its floor stays.
    /// The poorest floor under a building that stands on a foundation: 0 where there is none.
    pub fn floor_under(&self, building: &Building) -> u8 {
        if building.kind.placement() != Placement::Foundation {
            return 0;
        }

        building
            .area
            .tiles()
            .map(|tile| self.floors.get(&tile).copied().unwrap_or(0))
            .min()
            .unwrap_or(0)
    }

    /// The share of the weight a good foundation takes off what stands on it.
    pub(crate) fn floor_calm(&self, building: &Building) -> f64 {
        [0.0, 0.0, 0.25, 0.5][usize::from(self.floor_under(building).min(3))]
    }

    /// Where somebody beds down: homes are shared out by number, and without any it is the campfire.
    pub(crate) fn home_of(&self, who: u32) -> Option<u32> {
        let of = |wanted: fn(BuildingKind) -> bool| -> Vec<u32> {
            self.buildings
                .values()
                .filter(|building| wanted(building.kind) && building.stands())
                .map(|building| building.id)
                .collect()
        };
        let mut shelters = of(|kind| kind.beds() > 0);

        if shelters.is_empty() {
            shelters = of(|kind| kind == BuildingKind::Campfire);
        }

        shelters.get(who as usize % shelters.len().max(1)).copied()
    }

    pub(crate) fn remove(&mut self, id: u32) {
        if let Some(building) = self.buildings.remove(&id) {
            for tile in building.area.tiles() {
                if self.solid.get(&tile) == Some(&id) {
                    self.solid.remove(&tile);
                }

                if self.street.get(&tile) == Some(&id) {
                    self.street.remove(&tile);
                }
            }
        }

        self.forget();
    }

    /// Roads can climb hills and passes, but not cross water or cliffs.
    pub fn can_pave(&self, terrain: &Terrain, tile: Tile) -> bool {
        let ground = terrain.at(tile);

        !ground.water && !ground.steep && self.obstacle_at(tile).is_none()
    }

    /// Lays trodden path at once on every tile that will take it.
    pub(crate) fn pave(&mut self, terrain: &Terrain, tiles: impl IntoIterator<Item = Tile>) {
        for tile in tiles {
            if self.can_pave(terrain, tile) && !self.roads.contains_key(&tile) {
                self.floors.remove(&tile);
                self.roads.insert(tile, 1);
                self.cleared.insert(tile);
            }
        }

        self.forget();
    }

    /// How many trees stand on a tile.
    pub fn trees_on(&self, terrain: &Terrain, tile: Tile) -> u8 {
        if let Some(&count) = self.trees.borrow().get(&tile) {
            return count;
        }

        let count = terrain
            .at(tile)
            .plants
            .iter()
            .filter(|plant| plant.kind.is_tree() && !self.is_plant_removed(plant.kind, plant.x, plant.y))
            .count() as u8;

        self.trees.borrow_mut().insert(tile, count);

        count
    }

    fn is_built_over(&self, tile: Tile) -> bool {
        self.is_paved(tile)
            || self.solid.get(&tile).is_some_and(|id| {
                self.buildings
                    .get(id)
                    .is_some_and(|building| building.site.is_none_or(|site| !site.blocked))
            })
    }

    /// Whether something built shows at a pixel of the world, diagonal stretches of road included.
    fn is_built_at(&self, x: i64, y: i64) -> bool {
        let tile = Tile::new(x.div_euclid(TILE), y.div_euclid(TILE));

        if self.is_built_over(tile) {
            return true;
        }

        // A diagonal road between two neighbours cuts across this tile's corner.
        let road = |tile: Tile| self.roads.contains_key(&tile);
        let middle = |tile: i64| (tile as f64 + 0.5) * TILE as f64;

        [(-1, -1), (-1, 1), (1, -1), (1, 1)].iter().any(|&(sx, sy)| {
            if !road(tile.moved(sx, 0)) || !road(tile.moved(0, sy)) || road(tile.moved(sx, sy)) {
                return false;
            }

            let from = (middle(tile.x + sx), middle(tile.y));
            let to = (middle(tile.x), middle(tile.y + sy));

            distance_to_segment((x as f64, y as f64), from, to) < LINK_REACH
        })
    }

    /// Whether the plant standing at a world position is gone from the picture and out of the way.
    pub fn is_plant_removed(&self, kind: PlantKind, x: i64, y: i64) -> bool {
        let tile = Tile::new(x.div_euclid(TILE), y.div_euclid(TILE));

        if self.cleared.contains(&tile) || self.felled.contains_key(&(x, y)) {
            return true;
        }

        // A tree beside a road or building would hang its crown over it.
        self.is_built_at(x, y)
            || (kind.is_tree()
                && CROWN
                    .iter()
                    .any(|dx| HEIGHTS.iter().any(|up| self.is_built_at(x + dx, y - up))))
    }
}

pub(crate) fn distance_to_segment((x, y): (f64, f64), (x1, y1): (f64, f64), (x2, y2): (f64, f64)) -> f64 {
    let (dx, dy) = (x2 - x1, y2 - y1);
    let along = (((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)).clamp(0.0, 1.0);

    libm::hypot(x - x1 - dx * along, y - y1 - dy * along)
}
