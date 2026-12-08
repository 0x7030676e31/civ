//! Where a camp is founded and how it is laid out.

use civ_content::{
    biome::Biome,
    building::{BuildingKind, Placement},
    facing::Facing,
};
use civ_core::{js, rng::Rng};
use civ_world::{
    TILE,
    generator::{WorldGen, classify},
    land::LEVEL_GROUND,
    vegetation::Clearing,
};

use crate::{
    grid::{Grid, doorstep, sideways},
    path::{find_path, road_cost},
    terrain::Terrain,
    tiles::{Area, Tile},
};

/// The search budget for a camp's own paths.
const PATH_BUDGET: usize = 2500;
/// How much a site is wanted for the water, the woods and the mountains near it: the meadow's lean.
const LEAN: (f64, f64, f64) = (2.0, 1.0, 3.5);

fn buildable(biome: Biome) -> bool {
    matches!(
        biome,
        Biome::Grassland | Biome::Forest | Biome::Savanna | Biome::Steppe | Biome::Taiga
    )
}

fn watery(biome: Biome) -> bool {
    matches!(
        biome,
        Biome::Lake | Biome::Shallows | Biome::Ocean | Biome::DeepOcean
    )
}

/// Whether a whole village fits here on level, buildable ground.
fn is_open_site(world: &WorldGen, x: i64, y: i64) -> bool {
    // Coarse first, then every other tile, so that no stream slips between the samples.
    [7, 2].into_iter().all(|step| {
        (-9..=9).step_by(step).all(|dy: i64| {
            (-14..=17).step_by(step).all(|dx: i64| {
                let fields = world.fields((x + dx) as f64, (y + dy) as f64);

                buildable(classify(&fields)) && fields.elevation <= LEVEL_GROUND
            })
        })
    })
}

/// What lies around an open site, scored, or none where the village does not fit.
fn score(world: &WorldGen, x: i64, y: i64, radius: i64) -> Option<f64> {
    if !is_open_site(world, x, y) {
        return None;
    }

    let (mut water, mut woods, mut mountains) = (0, 0, 0);

    for index in 0..16 {
        let angle = f64::from(index) / 16.0 * std::f64::consts::TAU;
        let ring = |across: f64, down: f64| {
            world.biome_at(
                x + js::round(libm::cos(angle) * across) as i64,
                y + js::round(libm::sin(angle) * down) as i64,
            )
        };
        let (near, far) = (ring(22.0, 15.0), ring(34.0, 24.0));

        water += u32::from(watery(near));
        woods += u32::from(matches!(near, Biome::Forest | Biome::Taiga));
        mountains += u32::from(far == Biome::Mountain || near == Biome::Mountain);
    }

    let (wants_water, wants_woods, wants_mountains) = LEAN;

    Some(
        f64::from(water.min(3)) * wants_water
            + f64::from(woods.min(8)) * wants_woods
            + f64::from(mountains.min(6)) * wants_mountains
            - radius as f64 * 0.02,
    )
}

/// Looks outward from the middle of the world for the best open level land.
pub(crate) fn find_site(world: &WorldGen) -> Tile {
    let mut best: Option<(f64, Tile)> = None;
    let mut radius = 0;

    // Rarely none will do near by, and the search goes on.
    while radius < 260 || (best.is_none() && radius < 1600) {
        let steps = ((std::f64::consts::TAU * radius as f64) / 10.0).floor().max(1.0) as i64;

        for step in 0..steps {
            let angle = step as f64 / steps as f64 * std::f64::consts::TAU;
            let x = js::round(libm::cos(angle) * radius as f64) as i64;
            let y = js::round(libm::sin(angle) * radius as f64) as i64;

            if let Some(found) = score(world, x, y, radius)
                && best.is_none_or(|(held, _)| found > held)
            {
                best = Some((found, Tile::new(x, y)));
            }
        }

        radius += 6;
    }

    best.map_or_else(Tile::default, |(_, tile)| tile)
}

/// The meadow around a founding site, which starts free of trees.
pub(crate) fn site_clearing(site: Tile) -> Clearing {
    Clearing {
        x: (site.x * TILE + 8) as f64,
        y: (site.y * TILE + 4) as f64,
        radius_x: 275.0,
        radius_y: 175.0,
    }
}

/// One of the four ways from the middle.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Side {
    North,
    East,
    South,
    West,
}

const SIDES: [Side; 4] = [Side::North, Side::East, Side::South, Side::West];

impl Side {
    fn step(self) -> (i64, i64) {
        match self {
            Side::North => (0, -1),
            Side::East => (1, 0),
            Side::South => (0, 1),
            Side::West => (-1, 0),
        }
    }

    fn opposite(self) -> Side {
        match self {
            Side::North => Side::South,
            Side::East => Side::West,
            Side::South => Side::North,
            Side::West => Side::East,
        }
    }
}

/// Which side the stores go on, which the camp opens to, and which has room for fields.
#[derive(Debug, Clone, Copy)]
struct Survey {
    woods: Side,
    front: Side,
    open: Side,
}

fn survey(world: &WorldGen, site: Tile) -> Survey {
    // For each way: how near the water comes, and how wooded it is.
    let looks = SIDES.map(|side| {
        let (vx, vy) = side.step();
        let mut water = i64::MAX;
        let mut woods = 0.0;

        for far in (8..=44).step_by(2) {
            let reach = far as f64 * 0.6;
            let mut off = -(reach.floor() as i64);

            while off as f64 <= reach {
                let x = site.x + vx * far + if vy == 0 { 0 } else { off };
                let y = site.y + vy * far + if vx == 0 { 0 } else { off };
                let fields = world.fields(x as f64, y as f64);
                let biome = classify(&fields);

                if watery(biome) {
                    water = water.min(far);
                } else if matches!(biome, Biome::Forest | Biome::Taiga) {
                    woods += 1.0;
                } else if fields.grove > 0.12 {
                    woods += 0.6;
                }

                off += 4;
            }
        }

        (side, water, woods)
    });
    let mut wettest = looks[0];

    for look in looks {
        if look.1 < wettest.1 {
            wettest = look;
        }
    }

    let water = (wettest.1 < 40).then_some(wettest.0);
    let mut wooded: Option<(Side, f64)> = None;

    for (side, _, woods) in looks {
        if Some(side) != water && wooded.is_none_or(|(_, most)| woods > most) {
            wooded = Some((side, woods));
        }
    }

    let woods = wooded.map_or(Side::North, |(side, _)| side);
    let front = water.unwrap_or(woods.opposite());
    let open = [Side::East, Side::South, Side::West, Side::North]
        .into_iter()
        .find(|&side| side == woods.opposite() && side != front)
        .or_else(|| {
            [Side::East, Side::West, Side::South, Side::North]
                .into_iter()
                .find(|&side| side != front && side != woods)
        })
        .unwrap_or(Side::East);

    Survey { woods, front, open }
}

/// A place about the hearth: where a building's corner goes, which way it looks and which sides it is on.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Slot {
    at: (i64, i64),
    facing: Facing,
    sides: [Option<Side>; 2],
}

const fn slot(at: (i64, i64), facing: Facing, first: Side, second: Option<Side>) -> Slot {
    Slot {
        at,
        facing,
        sides: [Some(first), second],
    }
}

const NORTH: Slot = slot((-1, -7), Facing::South, Side::North, None);
const NORTH_WEST: Slot = slot((-8, -5), Facing::South, Side::North, Some(Side::West));
const NORTH_EAST: Slot = slot((6, -5), Facing::South, Side::North, Some(Side::East));
const WEST: Slot = slot((-9, 0), Facing::East, Side::West, None);
const EAST: Slot = slot((8, 0), Facing::West, Side::East, None);
const SOUTH_WEST: Slot = slot((-8, 5), Facing::East, Side::South, Some(Side::West));
const SOUTH_EAST: Slot = slot((6, 5), Facing::West, Side::South, Some(Side::East));
const SLOTS: [Slot; 7] = [NORTH, NORTH_WEST, NORTH_EAST, WEST, EAST, SOUTH_WEST, SOUTH_EAST];

fn store_slots(woods: Side) -> &'static [Slot] {
    match woods {
        Side::West => &[WEST, NORTH_WEST, SOUTH_WEST],
        Side::East => &[EAST, NORTH_EAST, SOUTH_EAST],
        Side::North => &[NORTH_EAST, NORTH_WEST, NORTH],
        Side::South => &[SOUTH_EAST, SOUTH_WEST],
    }
}

fn fields_on(open: Side) -> [(i64, i64); 2] {
    match open {
        Side::North => [(-7, -12), (2, -12)],
        Side::South => [(-7, 9), (2, 9)],
        Side::East => [(13, -3), (13, 2)],
        Side::West => [(-17, -3), (-17, 2)],
    }
}

/// Builds as close to the wanted spot as the ground allows, leaving its doorstep free.
fn place_near(
    grid: &mut Grid,
    terrain: &Terrain,
    kind: BuildingKind,
    wanted: Tile,
    facing: Facing,
) -> Option<Area> {
    let (width, height) = kind.footprint(sideways(facing));

    for radius in 0..=4_i64 {
        for dy in -radius..=radius {
            for dx in -radius..=radius {
                if dx.abs().max(dy.abs()) != radius {
                    continue;
                }

                let corner = wanted.moved(dx, dy);
                let area = Area {
                    x: corner.x,
                    y: corner.y,
                    width: i64::from(width),
                    height: i64::from(height),
                };
                let step = doorstep(kind, area, facing);

                if grid.can_build(terrain, area, kind)
                    && (kind.placement() != Placement::Foundation || grid.can_build_on(terrain, step, kind))
                {
                    grid.build(terrain, kind, area, facing, None);

                    return Some(area);
                }
            }
        }
    }

    None
}

fn pave_way(grid: &mut Grid, terrain: &Terrain, from: Tile, to: Tile) {
    if let Some(route) = find_path(from, to, road_cost(grid, terrain), PATH_BUDGET) {
        grid.pave(terrain, std::iter::once(from).chain(route));
    }
}

/// Lays out the starting camp to suit the land. The hearth is its middle and the homes stand about it,
/// looking in. The camp opens towards water where there is any, the stores go on the side of the woods and
/// the fields on the open side.
pub(crate) fn found(grid: &mut Grid, terrain: &Terrain, site: Tile, rng: &mut Rng) {
    let Survey { woods, front, open } = survey(&terrain.world, site);
    let at = |dx, dy| site.moved(dx, dy);

    place_near(grid, terrain, BuildingKind::Campfire, at(-1, 0), Facing::South);

    // Seats on every side of the fire but the one the camp opens to.
    for (side, spot, facing) in [
        (Side::North, at(-1, -2), Facing::South),
        (Side::South, at(0, 3), Facing::North),
        (Side::West, at(-3, 0), Facing::East),
        (Side::East, at(3, 0), Facing::West),
    ] {
        if side != front {
            place_near(grid, terrain, BuildingKind::LogSeat, spot, facing);
        }
    }

    let free = |slot: &Slot| !slot.sides.contains(&Some(front));
    let store = store_slots(woods)
        .iter()
        .chain(&SLOTS)
        .find(|slot| free(slot))
        .copied()
        .unwrap_or(NORTH);
    let (sx, sy) = store.at;

    if place_near(grid, terrain, BuildingKind::Storehouse, at(sx, sy), store.facing).is_some() {
        let (vx, vy) = woods.step();

        place_near(
            grid,
            terrain,
            BuildingKind::Woodpile,
            at(sx + vx * 5, sy + vy * 4),
            Facing::South,
        );
    }

    for home in SLOTS.iter().filter(|&slot| free(slot) && *slot != store).take(3) {
        place_near(
            grid,
            terrain,
            BuildingKind::HideTent,
            at(home.at.0, home.at.1),
            home.facing,
        );
    }

    for (dx, dy) in fields_on(open) {
        place_near(grid, terrain, BuildingKind::CropPlot, at(dx, dy), Facing::South);
    }

    // The trodden ground about the hearth.
    let plaza: Vec<Tile> = (-3..=5_i64)
        .flat_map(|dy| (-5..=5_i64).map(move |dx| (dx, dy)))
        .filter(|&(dx, dy)| {
            let (across, down) = (dx as f64 / 4.6, (dy as f64 - 0.7) / 3.4);

            across * across + down * down <= 1.0
        })
        .map(|(dx, dy)| at(dx, dy))
        .collect();

    grid.pave(terrain, plaza);

    let (fx, fy) = front.step();
    let hub = at(
        fx * 4,
        match fy {
            -1 => -2,
            1 => 4,
            _ => 1,
        },
    );
    let mut doors: Vec<Tile> = grid
        .buildings
        .values()
        .filter(|building| building.kind.placement() == Placement::Foundation)
        .map(|building| doorstep(building.kind, building.area, building.facing))
        .collect();
    let apart = |door: Tile| libm::hypot((door.x - hub.x) as f64, (door.y - hub.y) as f64);

    doors.sort_by(|&a, &b| apart(a).total_cmp(&apart(b)));

    if !rng.chance(0.5) {
        doors.reverse();
    }

    for door in doors {
        pave_way(grid, terrain, hub, door);
    }

    // A short way out on the side the camp opens to, between two lamps. No road is laid beyond them.
    let gate = at(
        fx * 7,
        match fy {
            -1 => -5,
            1 => 7,
            _ => 1,
        },
    );

    pave_way(grid, terrain, hub, gate);

    for side in [-1, 1] {
        for off in 1..=3 {
            let spot = gate.moved(
                if fy == 0 { 0 } else { side * off },
                if fx == 0 { 0 } else { side * off },
            );
            let area = Area::one(spot);

            if grid.has_path_by(spot) && grid.can_build(terrain, area, BuildingKind::Lantern) {
                grid.build(terrain, BuildingKind::Lantern, area, Facing::South, None);

                break;
            }
        }
    }
}
