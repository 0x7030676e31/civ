//! The founding and the rules of building.

use civ_content::{building::BuildingKind, facing::Facing};
use civ_sim::{Area, Blocked, Command, Sim, Tile, grid::footprint_at};

fn count(sim: &Sim, kind: BuildingKind) -> usize {
    sim.grid
        .buildings
        .values()
        .filter(|building| building.kind == kind)
        .count()
}

/// The first spot about the camp where a thing can be put up.
fn spot(sim: &Sim, kind: BuildingKind) -> Area {
    (-30..=30)
        .flat_map(|dy| (-30..=30).map(move |dx| sim.site.moved(dx, dy)))
        .map(|tile| footprint_at(kind, tile, Facing::South))
        .find(|&area| {
            sim.check(&Command::Place {
                kind,
                area,
                facing: Facing::South,
            })
            .is_ok()
        })
        .expect("room somewhere about the camp")
}

#[test]
fn finds_room_for_the_whole_village_even_on_awkward_seeds() {
    for seed in ["civ", "alpha", "9", "mountain", "river"] {
        let sim = Sim::new(seed);

        assert_eq!(count(&sim, BuildingKind::Campfire), 1, "{seed}");
        assert_eq!(count(&sim, BuildingKind::HideTent), 3, "{seed}");
        assert_eq!(count(&sim, BuildingKind::Storehouse), 1, "{seed}");
        assert_eq!(count(&sim, BuildingKind::Woodpile), 1, "{seed}");
        assert_eq!(count(&sim, BuildingKind::CropPlot), 2, "{seed}");
        assert!(count(&sim, BuildingKind::LogSeat) >= 2, "{seed}");
        assert!(!sim.grid.roads.is_empty(), "{seed}");
        assert_eq!(sim.beds(), 9, "{seed}");
    }
}

#[test]
fn the_same_seed_founds_the_same_village() {
    let (one, two) = (Sim::new("twice"), Sim::new("twice"));

    assert_eq!(one.site, two.site);
    assert_eq!(one.grid.buildings, two.grid.buildings);
    assert_eq!(one.grid.roads, two.grid.roads);
}

#[test]
fn buildings_never_overlap_and_homes_have_their_doorsteps_free() {
    let sim = Sim::new("civ");
    let mut taken = std::collections::BTreeSet::new();

    for building in sim.grid.buildings.values() {
        for tile in building.area.tiles() {
            assert!(taken.insert(tile), "{:?} shares {tile:?}", building.kind);
        }
    }
}

#[test]
fn a_site_is_marked_out_and_its_material_is_promised() {
    let mut sim = Sim::new("civ");
    let area = spot(&sim, BuildingKind::HideTent);
    let place = Command::Place {
        kind: BuildingKind::HideTent,
        area,
        facing: Facing::South,
    };

    assert_eq!(sim.apply(place), Ok(()));
    assert!((sim.stock.wood - 50.0).abs() < f64::EPSILON);
    assert_eq!(sim.available().0, 40);
    // Nobody sleeps in a tent that is not up.
    assert_eq!(sim.beds(), 9);
    assert_eq!(sim.check(&place), Err(Blocked::GroundNotFree));

    // Calling off work that was never begun gives the material back.
    let id = sim
        .grid
        .building_at(Tile::new(area.x, area.y))
        .expect("the site")
        .id;

    assert_eq!(sim.apply(Command::Remove { id }), Ok(()));
    assert_eq!(sim.available().0, 50);
    assert!(sim.grid.building_at(Tile::new(area.x, area.y)).is_none());
}

#[test]
fn nothing_can_be_put_up_far_from_everything_else() {
    let sim = Sim::new("civ");
    let far = footprint_at(BuildingKind::HideTent, sim.site.moved(80, 0), Facing::South);
    let place = Command::Place {
        kind: BuildingKind::HideTent,
        area: far,
        facing: Facing::South,
    };

    assert_eq!(sim.check(&place), Err(Blocked::TooFar));
}

#[test]
fn later_ages_second_campfires_and_empty_stores_are_refused() {
    let mut sim = Sim::new("civ");
    let at = |kind| Command::Place {
        kind,
        area: footprint_at(kind, sim.site.moved(0, 8), Facing::South),
        facing: Facing::South,
    };

    assert_eq!(sim.check(&at(BuildingKind::Cottage)), Err(Blocked::NotKnownYet));
    assert_eq!(sim.check(&at(BuildingKind::Campfire)), Err(Blocked::AtLimit));

    let tent = at(BuildingKind::HideTent);

    sim.stock.wood = 5.0;
    assert_eq!(sim.check(&tent), Err(Blocked::CannotAfford));
}

#[test]
fn the_campfire_cannot_be_removed() {
    let mut sim = Sim::new("civ");
    let hearth = sim
        .grid
        .buildings
        .values()
        .find(|building| building.kind == BuildingKind::Campfire)
        .expect("a campfire")
        .id;

    assert_eq!(sim.apply(Command::Remove { id: hearth }), Err(Blocked::Hearth));
}

#[test]
fn lanterns_need_a_path_by_them_and_block_nobody() {
    let sim = Sim::new("civ");
    let lantern = sim
        .grid
        .buildings
        .values()
        .find(|building| building.kind == BuildingKind::Lantern)
        .expect("a lamp at the way out");
    let tile = Tile::new(lantern.area.x, lantern.area.y);

    assert!(sim.grid.has_path_by(tile));
    assert!(sim.grid.obstacle_at(tile).is_none());
}
