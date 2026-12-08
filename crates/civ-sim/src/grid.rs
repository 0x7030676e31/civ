//! Everything built: buildings, roads, floors and cleared ground, on the tile grid. Buildings fill their
//! tiles; street items such as lanterns stand on a path without blocking the way.

use std::collections::{BTreeMap, BTreeSet};

use civ_content::{
    building::{BuildingKind, Placement},
    facing::Facing,
    plant::PlantKind,
};
use civ_world::TILE;

use crate::{
    terrain::Terrain,
    tiles::{Area, Tile},
};

/// Work still to be done on a building.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Site {
    /// Material still to be brought, as wood and stone.
    pub wood: u16,
    pub stone: u16,
    /// Builder seconds already spent.
    pub progress: f64,
    /// Something growing or lying there must be taken down first.
    pub blocked: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Building {
    pub id: u32,
    pub kind: BuildingKind,
    pub area: Area,
    /// Which side the way in is on.
    pub facing: Facing,
    /// None once it stands.
    pub site: Option<Site>,
    /// Marked to be taken down.
    pub razing: bool,
    /// How far along the crop is, from 0 to 1, if this is a field.
    pub crop: Option<f64>,
}

/// Spots from its foot that a tree's picture covers: across, and up, in pixels.
const CROWN: [i64; 3] = [-7, 0, 7];
const HEIGHTS: [i64; 3] = [1, 10, 21];
/// How near the middle line of a diagonal stretch of road a thing is in its way, in pixels.
const LINK_REACH: f64 = 8.0;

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

#[derive(Debug, Clone, Default)]
pub struct Grid {
    pub buildings: BTreeMap<u32, Building>,
    /// Which building fills a tile, and which street item stands on one.
    solid: BTreeMap<Tile, u32>,
    street: BTreeMap<Tile, u32>,
    /// Roads and floors by tile, with their grade.
    pub roads: BTreeMap<Tile, u8>,
    pub floors: BTreeMap<Tile, u8>,
    /// Tiles whose vegetation has been removed.
    pub cleared: BTreeSet<Tile>,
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

    /// Whether anything rooted on an area would have to be taken down first.
    fn overgrown(&self, terrain: &Terrain, area: Area) -> bool {
        area.tiles().any(|tile| {
            terrain.at(tile).plants.iter().any(|plant| {
                (plant.kind.is_tree() || plant.kind == PlantKind::Rock)
                    && !self.is_plant_removed(plant.kind, plant.x, plant.y)
            })
        })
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
            blocked: self.overgrown(terrain, area),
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
            for tile in area.tiles() {
                self.cleared.insert(tile);

                if kind.placement() == Placement::Foundation {
                    self.floors.entry(tile).or_insert(1);
                }
            }
        }

        self.buildings.insert(
            id,
            Building {
                id,
                kind,
                area,
                facing,
                site,
                razing: false,
                crop: (kind == BuildingKind::CropPlot).then_some(0.0),
            },
        );

        id
    }

    /// Takes a building off the grid. Its floor stays.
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
        if self
            .cleared
            .contains(&Tile::new(x.div_euclid(TILE), y.div_euclid(TILE)))
        {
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

fn distance_to_segment((x, y): (f64, f64), (x1, y1): (f64, f64), (x2, y2): (f64, f64)) -> f64 {
    let (dx, dy) = (x2 - x1, y2 - y1);
    let along = (((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)).clamp(0.0, 1.0);

    libm::hypot(x - x1 - dx * along, y - y1 - dy * along)
}
